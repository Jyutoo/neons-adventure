'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const TowerData = require('../src/js/tower-data.js');
const BabyVideo = require('../src/js/baby-video.js');
const ActionTouch = require('../src/js/action-touch.js');
const ActionBoss = require('../src/js/action-boss.js');
const GameAudio = require('../src/js/audio.js');

const SRC = path.resolve(__dirname, '..', 'src');

test('模块拆分：塔防配置与奶娃演出独立成模块，页面按依赖顺序加载', () => {
  assert.ok(TowerData.TYPES.egg && TowerData.TYPES.dog && TowerData.ZOMBIES.boss);
  assert.equal(TowerData.TYPES.rooster.cost, 90);
  assert.equal(TowerData.DEATH_DURATION.basic, 850);
  assert.equal(TowerData.UNIT_ORDER.length, 13);
  assert.deepEqual(BabyVideo.CROP, { x: 48, y: 304, width: 504, height: 696 });
  assert.equal(BabyVideo.CANVAS_WIDTH, 176);
  assert.equal(BabyVideo.CANVAS_HEIGHT, 243);

  const calls = [];
  const context = {
    clearRect(...args) { calls.push(['clear', args.length]); },
    drawImage(...args) { calls.push(['draw', args.length]); },
    getImageData(x, y, width, height) {
      calls.push(['read', width, height]);
      return { data: new Uint8ClampedArray(width * height * 4) };
    },
    putImageData() { calls.push(['put']); }
  };
  const canvas = { width: 176, height: 243 };
  BabyVideo.drawFrame({ readyState: 2, videoWidth: 592 }, canvas, context);
  assert.deepEqual(calls.map(c => c[0]), ['clear', 'draw', 'read', 'put']);
  assert.equal(calls[1][1], 9, 'drawImage 应传递视频、裁切框与画布目标');

  const html = fs.readFileSync(path.join(SRC, 'game.html'), 'utf8');
  const order = ['js/audio.js', 'js/tower-data.js', 'js/baby-video.js', 'js/game.js'].map(x => html.indexOf(x));
  assert.ok(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1])), `塔防脚本顺序异常：${order}`);
  const actionHtml = fs.readFileSync(path.join(SRC, 'action.html'), 'utf8');
  const actionOrder = ['js/action-touch.js', 'js/action-boss.js', 'js/audio.js', 'js/action.js'].map(x => actionHtml.indexOf(x));
  assert.ok(actionOrder.every((v, i) => v > 0 && (i === 0 || v > actionOrder[i - 1])), `横版脚本顺序异常：${actionOrder}`);
});

test('action-touch 纯工具：默认布局、边界钳制、显隐与 v1→v2 迁移保持既有行为', () => {
  const defaults = ActionTouch.defaultTouchSettings();
  assert.equal(defaults.dirMode, 'dpad');
  assert.deepEqual(defaults.buttons.KeyJ, { x: null, y: null, size: 125, opacity: 90 });
  assert.equal(ActionTouch.isControlVisible('Joystick', 'dpad'), false);
  assert.equal(ActionTouch.isControlVisible('ArrowLeft', 'joystick'), false);
  assert.equal(ActionTouch.isControlVisible('Joystick', 'joystick'), true);

  const vp = { width: 844, height: 390 };
  const resolved = ActionTouch.resolveControl('KeyJ', defaults.buttons.KeyJ, vp, 0);
  assert.ok(resolved.w > 90 && resolved.h > 90);
  assert.ok(resolved.x + resolved.w / 2 <= vp.width - 4 + 1e-9);
  assert.ok(resolved.y + resolved.h / 2 <= vp.height - 4 + 1e-9);

  const clamped = ActionTouch.resolveControl('Jump', { x: 0, y: 0, size: 160, opacity: 90 }, vp, 80);
  assert.ok(clamped.y - clamped.h / 2 >= 80 + 4 - 1e-9, '顶部工具栏内边距应钳制按钮');

  const migrated = ActionTouch.sanitizeTouchSettings({ dirMode: 'joystick', size: 140, opacity: 60, leftX: 20 });
  assert.equal(migrated.dirMode, 'joystick');
  for (const id of ActionTouch.TOUCH_CONTROL_IDS) {
    assert.deepEqual(migrated.buttons[id], { x: null, y: null, size: 140, opacity: 60 });
  }

  const merged = ActionTouch.mergeTouchSettings(defaults, { dirMode: 'joystick', buttons: { KeyL: { size: 150 } } });
  assert.equal(merged.dirMode, 'joystick');
  assert.equal(merged.buttons.KeyL.size, 150);
  assert.equal(merged.buttons.KeyJ.size, 125);
  assert.equal(defaults.buttons.KeyL.size, 125, '原设置不可被修改');
});

test('action-boss 纯规则：连续同招换招、积寒增伤与冰甲削减', () => {
  const pick = (last, count, value) => ActionBoss.pickNextAction(last, count, () => value);
  assert.deepEqual(pick(null, 0, 0), { action: 'charge', repeatCount: 1 });
  assert.deepEqual(pick('charge', 1, 0), { action: 'charge', repeatCount: 2 }, '同一招最多连续两次');
  assert.deepEqual(pick('charge', 2, 0), { action: 'slam', repeatCount: 1 }, '连续两次后强制换招');
  assert.deepEqual(pick('slam', 1, 0.99), { action: 'slam', repeatCount: 2 });
  assert.deepEqual(pick('slam', 2, 0.99), { action: 'charge', repeatCount: 1 }, '重砸连续两次后也强制换招');

  assert.equal(ActionBoss.chillDamage(48, 0.25, 0), 48);
  assert.equal(ActionBoss.chillDamage(48, 0.25, 1), 60);
  assert.equal(ActionBoss.chillDamage(48, 0.25, 2), 72);
  assert.equal(ActionBoss.chillDamage(48, 0, 2), 48);
  assert.equal(ActionBoss.wardChip(1000, 0.32), 320);
  assert.equal(ActionBoss.wardChip(0, 0.32), 0);
});

test('共享音效模块导出完整，新增动作与反馈音效均可播放', () => {
  for (const name of ['shield', 'ice', 'landing', 'hit-heavy', 'swing', 'fire', 'dash', 'heavy', 'boss', 'win', 'lose']) {
    assert.equal(GameAudio.has(name), true, `缺少 ${name}`);
  }
  assert.ok(GameAudio.names().length >= 30);
});
