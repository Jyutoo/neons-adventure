'use strict';
/**
 * 模式A 奶娃演出（baby-laugh.mp4 → canvas）的资源回收护栏：
 * 视频加载失败、被自动播放策略拦截、或既不 ended 也不 error 卡住时，
 * 都必须移除演出容器、取消 rAF 循环并清理活动视频记录，不能无限占用 CPU。
 *
 * Run:  node --test tests/baby-performance.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, createStorage } = require('./helpers/browser-env');
const ProgressStore = require('../src/js/progress.js');

const TOWER_FILES = ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js'];
const V3 = ProgressStore.SAVE_KEY;

function bootTowerWithLoops() {
  const save = createStorage({
    [V3]: JSON.stringify({ highestCleared: 1, selectedLevel: 1, upgrades: { egg: 2 } })
  });
  const rafQueue = new Map();
  let rafId = 1;
  const timers = new Map();
  let timerId = 1;
  const env = boot({
    files: TOWER_FILES,
    save,
    globals: {
      requestAnimationFrame(callback) { const id = rafId++; rafQueue.set(id, callback); return id; },
      cancelAnimationFrame(id) { rafQueue.delete(id); },
      setTimeout(callback, ms) { const id = timerId++; timers.set(id, { callback, ms }); return id; },
      clearTimeout(id) { timers.delete(id); }
    }
  });
  const api = env.global.__nailongTower;
  api.game.sound = false;
  api.startLevel(1);
  api.spawnZombie('basic', 0);
  const layer = env.document.getElementById('babyPerformanceLayer');
  rafQueue.clear(); // 只观察演出自身启动的 rAF（启动页面的主循环 / 关卡轨道已排队）
  return { env, api, layer, rafQueue, timers };
}

function triggerPerformance(api) {
  api.game.babies[0].element.click();
}

function performanceVideo(layer) {
  const container = layer.children[0];
  assert.ok(container, '点击奶娃后应生成演出容器');
  return { container, video: container.children[1] };
}

function flushRaf(queue) {
  let guard = 0;
  while (queue.size && guard < 20) {
    guard += 1;
    const pending = [...queue.values()];
    queue.clear();
    pending.forEach(callback => callback(0));
  }
  return queue.size;
}

test('演出视频 error：移除容器、取消待执行 rAF，且循环不再续排', () => {
  const { api, layer, rafQueue } = bootTowerWithLoops();
  triggerPerformance(api);
  const { video } = performanceVideo(layer);
  assert.equal(layer.children.length, 1);
  assert.ok(rafQueue.size > 0, '演出应启动逐帧绘制循环');

  video.dispatch('error');

  assert.equal(layer.children.length, 0, '视频加载失败后演出容器应被移除');
  assert.equal(rafQueue.size, 0, '视频加载失败后应取消待执行的 rAF');
  assert.equal(flushRaf(rafQueue), 0, '清理后 rAF 循环不得再次排队');
});

test('演出视频 ended：正常结束同样回收容器与 rAF', () => {
  const { api, layer, rafQueue } = bootTowerWithLoops();
  triggerPerformance(api);
  const { video } = performanceVideo(layer);

  video.dispatch('ended');

  assert.equal(layer.children.length, 0);
  assert.equal(rafQueue.size, 0);
  assert.equal(flushRaf(rafQueue), 0);
});

test('play() 两次都被拒绝（自动播放拦截）时回收演出，不留下卡住的画布', async () => {
  const { env, api, layer, rafQueue } = bootTowerWithLoops();
  const createElement = env.document.createElement;
  env.document.createElement = tag => {
    const node = createElement(tag);
    if (tag === 'video') node.play = () => Promise.reject(new Error('autoplay blocked'));
    return node;
  };
  triggerPerformance(api);
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(layer.children.length, 0, '无法播放时应移除演出容器');
  assert.equal(rafQueue.size, 0, '无法播放时应取消 rAF 循环');
  assert.equal(flushRaf(rafQueue), 0);
});

test('视频既不 ended 也不 error 时，兜底超时回收容器与 rAF', () => {
  const { api, layer, rafQueue, timers } = bootTowerWithLoops();
  triggerPerformance(api);
  assert.equal(layer.children.length, 1);
  const pending = [...timers.values()].filter(timer => timer.ms >= 3000);
  assert.ok(pending.length > 0, '应设置演出兜底超时');
  pending.forEach(timer => timer.callback());

  assert.equal(layer.children.length, 0, '兜底超时后应移除演出容器');
  flushRaf(rafQueue);
  assert.equal(rafQueue.size, 0, '兜底清理后 rAF 循环应停止');
});

test('重新开局 stopBabyPerformances 会移除演出并取消 rAF 与兜底定时器', () => {
  const { api, layer, rafQueue, timers } = bootTowerWithLoops();
  triggerPerformance(api);
  const fallbackEntry = [...timers.entries()].find(([, timer]) => timer.ms >= 3000);
  assert.ok(fallbackEntry, '演出应登记兜底定时器');
  const fallbackId = fallbackEntry[0];

  api.resetGame(false);

  assert.equal(layer.children.length, 0, '重开应清理残留演出容器');
  assert.equal(timers.has(fallbackId), false, '重开应清除演出的兜底定时器');
  // resetGame 会切回主页并排队关卡轨道的 rAF；把剩余回调跑完，演出的绘制循环不得续排。
  assert.equal(flushRaf(rafQueue), 0, '重开后演出的 rAF 循环不应继续排队');
});
