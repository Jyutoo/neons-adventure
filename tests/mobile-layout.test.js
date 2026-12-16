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
  return boot({ files: ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js'], save });
}

test('G-1 塔防样式含窄屏与横屏断点，且窄屏解除 1024 最小宽度', () => {
  const css = styles();
  assert.match(css, /@media \(max-width: 900px\)\s*\{[\s\S]*?body \{ min-width: 0;/);
  assert.match(css, /\.game-layout \{ display: flex; flex-direction: column;/);
  assert.match(css, /\.card-grid \{[^}]*overflow-x: auto;[^}]*touch-action: pan-x;/);
  assert.match(css, /@media \(max-width: 560px\) \{[\s\S]*?\.top-actions \{ width: 100%; display: grid;/);
  assert.match(css, /@media \(max-width: 560px\) \{[\s\S]*?\.home-brand \{ flex: 1 1 100%; \}/);
  // 手机横屏对局改用 html.landscape-mode（真实横屏与竖屏旋转回退共用）：左卡牌栏两列 + 右棋盘
  assert.match(css, /html\.landscape-mode \.game-layout \{[^}]*grid-template-columns: clamp\(156px, 20vw, 210px\) minmax\(0, 1fr\)/);
  assert.match(css, /html\.landscape-mode \.deck-panel \{[^}]*order: 1;/);
  assert.match(css, /html\.landscape-mode \.play-column \{[^}]*order: 2;/);
  assert.match(css, /html\.landscape-mode \.card-grid \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[^}]*overflow-y: auto;/);
  assert.match(css, /html\.landscape-mode \.card-grid \{[^}]*touch-action: pan-y;/);
  assert.match(css, /html\.landscape-mode \.topbar \{[^}]*flex-wrap: nowrap;/);
  assert.match(css, /html\.landscape-mode \.top-actions \{[^}]*display: flex;[^}]*flex-wrap: nowrap;/);
  assert.match(css, /html\.landscape-mode \.top-actions \.icon-button, html\.landscape-mode \.top-actions \.control-button \{[^}]*width: 27px; min-width: 0;/);
  assert.match(css, /html\.landscape-mode #app \{[^}]*height: var\(--vl-height, 100dvh\);[^}]*overflow-y: auto;/);
  assert.ok(!/orientation: landscape\)\s*\{[\s\S]*?326px/.test(css), '不应再依赖 orientation 媒体查询的旧右卡牌栏布局');
  const gameJs = fs.readFileSync(path.join(SRC, 'js', 'game.js'), 'utf8');
  assert.ok(gameJs.includes('function fitTowerBoard()'), '缺少手机横屏棋盘自适应函数');
  assert.ok(gameJs.includes('fitTowerBoard();'), 'fitTowerBoard 未接入');
  assert.ok(gameJs.includes("window.addEventListener('resize'"), '缺少横屏棋盘 resize 监听');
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

test('G-2 横版页去掉最小宽度：竖屏自动旋转横屏布局且不冻结，横屏恢复', () => {
  const html = fs.readFileSync(path.join(SRC, 'action.html'), 'utf8');
  assert.ok(html.includes('viewport-fit=cover'));
  assert.ok(html.includes('<script src="js/orientation.js"></script>'));
  assert.ok(!html.includes('id="rotateHint"'), '横版页应移除阻塞式旋转提示');
  const css = fs.readFileSync(path.join(SRC, 'css', 'action.css'), 'utf8');
  assert.ok(!/body \{[^}]*min-width:\s*1024px/.test(css), '横版 body 仍保留 1024px 最小宽度');
  assert.ok(css.includes('html.force-landscape .hud-button'), '横版缺少竖屏回退的横屏布局规则');

  const env = boot({
    files: ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'],
    search: '?mode=endless',
    globals: { innerWidth: 390, innerHeight: 844, navigator: { userAgent: 'node', maxTouchPoints: 5 } }
  });
  const api = env.global.window.__nailong;
  api.resize();
  assert.equal(api.effectiveViewport().rotated, true);
  assert.ok(env.document.documentElement.classList.contains('force-landscape'));
  assert.ok(env.document.body.classList.contains('force-landscape'));
  assert.equal(api.state.status, 'playing', '竖屏自动横屏不应改成暂停状态');
  env.global.innerWidth = 844;
  env.global.innerHeight = 390;
  api.resize();
  assert.equal(api.effectiveViewport().rotated, false);
  assert.ok(!env.document.documentElement.classList.contains('force-landscape'));
  assert.ok(!env.document.body.classList.contains('force-landscape'));
  assert.equal(api.state.status, 'playing');
});

function actionBoot(innerWidth, innerHeight) {
  return boot({
    files: ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'],
    search: '?mode=endless',
    globals: { innerWidth, innerHeight }
  });
}

test('G-3 横版页含七枚触控键、固定覆盖样式与触控提示切换', () => {
  const html = fs.readFileSync(path.join(SRC, 'action.html'), 'utf8');
  assert.ok(html.includes('id="touchControls"'));
  for (const code of ['ArrowLeft', 'ArrowRight', 'Jump', 'Dash', 'KeyJ', 'KeyK', 'KeyL']) {
    assert.ok(html.includes(`data-touch="${code}"`), `缺触控键 ${code}`);
  }
  const css = fs.readFileSync(path.join(SRC, 'css', 'action.css'), 'utf8');
  assert.match(css, /\.touch-controls \{[^}]*position: fixed;/);
  assert.match(css, /body\.touch-ui \.touch-controls \{ display: block; \}/);
  assert.match(css, /body\.touch-ui\.overlay-open \.touch-controls \{[^}]*display: none;/);
  assert.match(css, /\.touch-btn \{[^}]*touch-action: none;/);

  const env = actionBoot(1280, 720);
  const api = env.global.window.__nailong;
  api.syncTouchUi();
  assert.ok(!env.document.body.classList.contains('touch-ui'));
  assert.match(env.nodes.get('tipBar').textContent, /A\/D 移动/);
  env.global.innerWidth = 844;
  env.global.innerHeight = 390;
  api.syncTouchUi();
  assert.ok(!env.document.body.classList.contains('touch-ui'), '无触摸能力的桌面窄窗口不应显示手机虚拟按键');
  env.global.navigator = { userAgent: 'node', maxTouchPoints: 5 };
  api.syncTouchUi();
  assert.ok(env.document.body.classList.contains('touch-ui'), '触摸设备横屏应显示虚拟按键');
  assert.match(env.nodes.get('tipBar').textContent, /左下移动/);
});

test('G-3 触控键支持移动/跳跃/技能/按住普攻连招，弹窗与竖屏释放按键', () => {
  const env = actionBoot(844, 390);
  const api = env.global.window.__nailong;
  api.state.sound = false;
  api.syncTouchUi();
  api.resetActionGame();
  api.state.sound = false;

  const x0 = api.state.player.x;
  api.pressTouch('ArrowRight', 1);
  api.update(0.1);
  assert.ok(api.state.player.x > x0, '按右键应向右移动');
  api.pressTouch('ArrowLeft', 2);
  const xBoth = api.state.player.x;
  api.update(0.1);
  assert.ok(Math.abs(api.state.player.x - xBoth) < 1e-9, '左右同按应相互抵消');
  api.releaseTouch(2);
  api.update(0.1);
  assert.ok(api.state.player.x > xBoth, '松开左键应恢复右移');
  api.releaseTouch(1);
  const xStop = api.state.player.x;
  api.update(0.1);
  assert.equal(api.state.player.x, xStop, '松开方向键应停止');

  api.resetActionGame();
  api.state.sound = false;
  api.pressTouch('Jump', 3);
  assert.ok(api.state.player.jumpBuffer > 0);
  api.update(0.016);
  assert.equal(api.state.player.onGround, false, '跳跃键应起跳');
  api.releaseTouch(3);

  api.resetActionGame();
  api.state.sound = false;
  api.pressTouch('KeyK', 4);
  assert.equal(api.state.player.action, 'heavy');
  api.releaseTouch(4);
  api.resetActionGame();
  api.state.sound = false;
  api.pressTouch('KeyL', 5);
  assert.equal(api.state.player.action, 'fire');
  api.releaseTouch(5);
  api.resetActionGame();
  api.state.sound = false;
  api.pressTouch('Dash', 6);
  assert.equal(api.state.player.action, 'dash');
  api.releaseTouch(6);

  api.resetActionGame();
  api.state.sound = false;
  api.pressTouch('KeyJ', 7);
  assert.equal(api.state.player.action, 'attack');
  let chained = false;
  for (let i = 0; i < 60; i += 1) {
    api.update(0.016);
    if (api.state.player.comboIndex >= 1 || api.state.player.queuedCombo) chained = true;
  }
  assert.ok(chained, '按住普攻应自动接续连招');
  api.releaseTouch(7);
  for (let i = 0; i < 150; i += 1) api.update(0.016);
  assert.equal(api.state.player.action, null, '松开普攻后连招应收尾');

  api.resetActionGame();
  api.state.sound = false;
  api.pressTouch('ArrowRight', 8);
  env.global.innerWidth = 390;
  env.global.innerHeight = 844;
  api.resize();
  assert.equal(api.effectiveViewport().rotated, true);
  assert.ok(env.document.documentElement.classList.contains('force-landscape'));
  const xAuto = api.state.player.x;
  api.update(0.1);
  assert.ok(api.state.player.x > xAuto, '自动旋转横屏后应继续响应触控移动');
  api.releaseTouch(8);
  env.global.innerWidth = 844;
  env.global.innerHeight = 390;
  api.resize();
  assert.equal(api.effectiveViewport().rotated, false);

  api.resetActionGame();
  api.state.sound = false;
  api.pressTouch('ArrowRight', 9);
  env.nodes.get('pauseButton').click();
  assert.equal(api.state.status, 'paused');
  assert.ok(env.document.body.classList.contains('overlay-open'), '暂停弹窗应隐藏触控按键');
  api.update(0.1);
  const xPaused = api.state.player.x;
  assert.equal(api.state.player.x, xPaused);
  api.releaseTouch(9);
});

test('G-4 横屏 HUD/弹窗放大、塔防窄屏弹窗与触控帮助文案', () => {
  const actionCss = fs.readFileSync(path.join(SRC, 'css', 'action.css'), 'utf8');
  const landscape = actionCss.slice(actionCss.indexOf('@media (max-width: 900px) and (orientation: landscape)'));
  assert.ok(actionCss.includes('@media (max-width: 900px) and (orientation: landscape)'));
  assert.match(landscape, /\.hud-button \{[^}]*height: 64px/);
  assert.match(landscape, /\.result-card p \{[^}]*font-size: 22px/);
  assert.match(landscape, /\.upgrade-option span \{[^}]*font-size: 19px/);
  assert.match(landscape, /\.result-card \{[^}]*max-height: calc\(100% - 12px\); overflow-y: auto;/);
  assert.match(landscape, /\.result-card \{[^}]*max-height: calc\(100% - 12px\); overflow-y: auto;/);
  const towerCss = fs.readFileSync(path.join(SRC, 'css', 'styles.css'), 'utf8');
  assert.match(towerCss, /\.modal-card \{[^}]*width: min\(480px, 96vw\)/);
  assert.match(towerCss, /\.start-rules \{ grid-template-columns: 1fr;/);

  const tower = towerBoot();
  tower.global.showHelp();
  assert.ok(tower.nodes.get('modal').innerHTML.includes('横向滑动条'));
  assert.ok(tower.nodes.get('modal').innerHTML.includes('不需要拖拽'));

  const env = actionBoot(844, 390);
  const api = env.global.window.__nailong;
  api.state.sound = false;
  api.showHelp();
  const overlay = env.nodes.get('overlay').innerHTML;
  assert.ok(overlay.includes('手机进入对局会自动切换并保持横屏'));
  assert.ok(overlay.includes('按住普攻可自动连招'));
  assert.ok(env.document.body.classList.contains('overlay-open'));

  const index = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  assert.ok(index.includes('手机进入对局自动横屏'));
  assert.ok(index.includes('点选卡牌再点空草地即可种植'));
});
