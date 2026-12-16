'use strict';
/**
 * 移动端适配护栏（G 批次）：窄屏断点、touch-action、横屏布局与窄屏种植提示。
 * 不复制生产函数，直接加载真实脚本/读取真实样式。
 *
 * Run: node --test tests/mobile-layout.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, createStorage } = require('./helpers/browser-env');

const SRC = path.resolve(__dirname, '..', 'src');
const styles = () => fs.readFileSync(path.join(SRC, 'css', 'styles.css'), 'utf8');
const gameHtml = () => fs.readFileSync(path.join(SRC, 'game.html'), 'utf8');

function towerBoot(save = createStorage()) {
  return boot({ files: ['progress.js', 'economy.js', 'game.js'], save });
}

test('G-1 塔防样式含窄屏与横屏断点，且窄屏解除 1024 最小宽度', () => {
  const css = styles();
  assert.match(css, /@media \(max-width: 900px\)\s*\{[\s\S]*?body \{ min-width: 0;/);
  assert.match(css, /\.game-layout \{ display: flex; flex-direction: column;/);
  assert.match(css, /\.card-grid \{[^}]*overflow-x: auto;[^}]*touch-action: pan-x;/);
  assert.match(css, /@media \(max-width: 560px\) \{[\s\S]*?\.top-actions \{ width: 100%; display: grid;/);
  assert.match(css, /@media \(max-width: 900px\) and \(orientation: landscape\)\s*\{[\s\S]*?grid-template-columns: minmax\(0, 1fr\) 326px;/);
  assert.match(css, /\.card-grid \{[^}]*touch-action: pan-y;/);
  assert.match(css, /@media \(max-width: 560px\) \{[\s\S]*?\.home-brand \{ flex: 1 1 100%; \}/);
  assert.ok(gameHtml().includes('viewport-fit=cover'));
});

test('G-1 窄屏点选卡牌的状态提示改为点击种植，桌面仍是拖动文案', () => {
  const env = towerBoot();
  const api = env.global.__nailongTower;
  api.game.sound = false;
  env.global.innerWidth = 390;
  api.startLevel(1);
  api.game.custard = 500;
  const cards = env.nodes.get('cardGrid').children;
  const egg = cards.find(card => card.dataset.type === 'egg');
  assert.ok(egg, '卡牌未渲染');
  egg.click();
  assert.equal(api.game.selected, 'egg');
  assert.equal(env.nodes.get('statusText').textContent, '已选择奶蛋，点击空草地种植');
  env.global.innerWidth = 1280;
  egg.click();
  egg.click();
  assert.equal(env.nodes.get('statusText').textContent, '已选择奶蛋，拖到草地或点击空格放置');
});

test('G-2 横版页去掉最小宽度并在竖屏冻结/横屏恢复', () => {
  const html = fs.readFileSync(path.join(SRC, 'action.html'), 'utf8');
  assert.ok(html.includes('viewport-fit=cover'));
  assert.ok(html.includes('id="rotateHint"'));
  const css = fs.readFileSync(path.join(SRC, 'css', 'action.css'), 'utf8');
  assert.ok(!/body \{[^}]*min-width:\s*1024px/.test(css), '横版 body 仍保留 1024px 最小宽度');
  assert.match(css, /body\.rotate-blocked \.rotate-hint \{[^}]*display: grid;/);

  const env = boot({
    files: ['progress.js', 'economy.js', 'action-data.js', 'action-logic.js', 'action.js'],
    search: '?mode=endless',
    globals: { innerWidth: 390, innerHeight: 844 }
  });
  const api = env.global.window.__nailong;
  api.resize();
  assert.equal(api.isPortraitBlocked(), true);
  assert.ok(env.document.body.classList.contains('rotate-blocked'));
  env.global.innerWidth = 844;
  env.global.innerHeight = 390;
  api.resize();
  assert.equal(api.isPortraitBlocked(), false);
  assert.ok(!env.document.body.classList.contains('rotate-blocked'));
  assert.equal(api.state.status, 'playing', '竖屏冻结不应改成暂停状态');
});
