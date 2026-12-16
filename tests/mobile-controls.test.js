'use strict';
/**
 * 移动端横屏与触控设置（I 批次）：
 *  - 全部页面强制横屏 + 旋转回退的视口变量与滚动修复；
 *  - 横版触控设置（大小 / 透明度 / 位置 / 方向键与摇杆切换）即时生效与持久化；
 *  - 设置面板焦点与暂停恢复、滚动布局护栏。
 *
 * Run: node --test tests/mobile-controls.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, createStorage } = require('./helpers/browser-env');

const SRC = path.resolve(__dirname, '..', 'src');
const read = (...parts) => fs.readFileSync(path.join(SRC, ...parts), 'utf8');
const MOBILE = { userAgent: 'node', maxTouchPoints: 5 };
const ACTION_FILES = ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'];
const TOWER_FILES = ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js'];

function actionBoot(innerWidth = 844, innerHeight = 390, save = createStorage()) {
  return boot({
    files: ACTION_FILES,
    search: '?mode=endless',
    save,
    globals: { innerWidth, innerHeight, navigator: MOBILE }
  });
}

test('I-1 五个页面统一横屏声明、方向脚本与回退样式', () => {
  const mains = {
    'index.html': 'js/menu.js',
    'upgrade.html': 'js/upgrade.js',
    'game.html': 'js/game.js',
    'action.html': 'js/action.js',
    'action-levels.html': 'js/action-levels.js'
  };
  for (const [page, mainScript] of Object.entries(mains)) {
    const html = read(page);
    assert.ok(html.includes('viewport-fit=cover'), `${page} 缺少 viewport-fit=cover`);
    assert.match(html, /<meta name="screen-orientation" content="landscape">/, `${page} 缺少横屏方向声明`);
    assert.match(html, /<meta name="x5-orientation" content="landscape">/, `${page} 缺少 X5 横屏声明`);
    assert.match(html, /<meta name="x5-fullscreen" content="true">/, `${page} 缺少 X5 全屏声明`);
    assert.match(html, /<meta name="full-screen" content="yes">/, `${page} 缺少 full-screen 声明`);
    assert.ok(html.includes('<link rel="stylesheet" href="css/orientation.css">'), `${page} 未加载 orientation.css`);
    assert.ok(html.includes('<script src="js/orientation.js"></script>'), `${page} 未加载 orientation.js`);
    assert.ok(html.indexOf('js/orientation.js') < html.indexOf(mainScript), `${page} 方向脚本应早于业务脚本`);
  }
});

test('I-1 方向模块输出视口变量、横屏模式类，旋转/真实横屏/桌面正确切换', () => {
  const env = boot({
    files: ['orientation.js'],
    globals: { innerWidth: 390, innerHeight: 844, navigator: MOBILE }
  });
  const o = env.global.GameOrientation;
  const rootStyle = env.document.documentElement.style._props;
  assert.ok(env.document.documentElement.classList.contains('force-landscape'));
  assert.ok(env.document.documentElement.classList.contains('landscape-mode'));
  assert.ok(env.document.body.classList.contains('landscape-mode'));
  assert.equal(o.isRotated(), true);
  assert.equal(rootStyle['--ol-width'], '844px');
  assert.equal(rootStyle['--ol-height'], '390px');
  assert.equal(rootStyle['--vl-width'], '844px');
  assert.equal(rootStyle['--vl-height'], '390px');

  env.global.innerWidth = 844;
  env.global.innerHeight = 390;
  o.sync();
  assert.ok(!env.document.documentElement.classList.contains('force-landscape'));
  assert.ok(env.document.documentElement.classList.contains('landscape-mode'));
  assert.equal(o.isRotated(), false);
  assert.equal(o.viewport().width, 844);
  assert.equal(rootStyle['--ol-width'], '844px');
  assert.equal(rootStyle['--ol-height'], '390px');

  const desktop = boot({
    files: ['orientation.js'],
    globals: { innerWidth: 1280, innerHeight: 720, navigator: { userAgent: 'node', maxTouchPoints: 0 } }
  });
  assert.ok(!desktop.document.documentElement.classList.contains('force-landscape'));
  assert.ok(!desktop.document.documentElement.classList.contains('landscape-mode'));
  assert.equal(desktop.global.GameOrientation.isRotated(), false);
});

test('I-1 回退样式用视口变量定位 body 并允许内部滚动', () => {
  const css = read('css', 'orientation.css');
  assert.match(css, /html\.force-landscape body \{[^}]*left: var\(--ol-height/);
  assert.match(css, /html\.force-landscape body \{[^}]*width: var\(--ol-width/);
  assert.match(css, /html\.force-landscape body \{[^}]*height: var\(--ol-height/);
  assert.match(css, /html\.force-landscape body \{[^}]*transform: rotate\(90deg\)/);
  assert.match(css, /html\.force-landscape body \{[^}]*overflow-y: auto/);
  assert.match(css, /html\.force-landscape body \{[^}]*touch-action: pan-y/);
  assert.match(css, /html\.force-landscape body \{[^}]*overflow-y: auto[^}]*-webkit-overflow-scrolling: touch|html\.force-landscape body \{[^}]*-webkit-overflow-scrolling: touch/);
});

test('I-1 首页/强化页/塔防选关横屏紧凑适配与可滚动容器', () => {
  const menu = read('css', 'menu.css');
  assert.match(menu, /html\.landscape-mode \.menu-shell \{/);
  assert.match(menu, /html\.landscape-mode \.hero \{[^}]*min-height: 0/);
  assert.match(menu, /html\.landscape-mode \.mode-card \{[^}]*min-height: 100px/);
  assert.match(menu, /html\.landscape-mode \.modal-card \{[^}]*max-height: calc\(var\(--vl-height/);

  const tower = read('css', 'styles.css');
  assert.match(tower, /html\.landscape-mode \.home-main \{[^}]*grid-template-columns: minmax\(0, 1\.55fr\)/);
  assert.match(tower, /html\.landscape-mode \.home-start-button \{[^}]*min-height: 34px/);
  assert.match(tower, /html\.force-landscape \.home-screen \{[^}]*position: absolute/);
  assert.match(tower, /html\.landscape-mode \.home-screen \{[^}]*overflow-y: auto/);
  assert.match(tower, /html\.landscape-mode \.home-screen \{[^}]*touch-action: pan-y/);
  assert.match(tower, /html\.landscape-mode \.modal-card \{[^}]*max-height: calc\(var\(--vl-height/);

  const upgrade = read('css', 'upgrade.css');
  assert.match(upgrade, /html\.landscape-mode \.upgrade-shell \{/);
  const levels = read('css', 'action-levels.css');
  assert.match(levels, /html\.landscape-mode \.level-preview \{/);
});

test('I-2/I-3 横版页包含操控设置面板、虚拟摇杆与设置入口', () => {
  const html = read('action.html');
  assert.ok(html.includes('id="touchSettingsButton"'), '缺少设置按钮');
  assert.ok(html.includes('id="touchSettings"'), '缺少操控设置面板');
  assert.ok(html.includes('id="touchJoystick"'), '缺少虚拟摇杆');
  for (const key of ['size', 'opacity', 'leftX', 'leftY', 'rightX', 'rightY']) {
    assert.ok(html.includes(`data-ts="${key}"`), `缺少设置滑杆 ${key}`);
    assert.ok(html.includes(`data-ts-out="${key}"`), `缺少设置读数 ${key}`);
  }
  assert.ok(html.includes('data-dir-mode="dpad"'));
  assert.ok(html.includes('data-dir-mode="joystick"'));
  assert.ok(html.includes('id="touchSettingsReset"'));
  assert.ok(html.includes('id="touchSettingsDone"'));

  const css = read('css', 'action.css');
  assert.match(css, /--touch-scale:/);
  assert.match(css, /--touch-opacity:/);
  assert.match(css, /\.touch-cluster \{[^}]*var\(--touch-scale\)/);
  assert.match(css, /\.touch-move \{[^}]*translate\(var\(--touch-left-x\), var\(--touch-left-y\)\)/);
  assert.match(css, /\.touch-actions \{[^}]*translate\(calc\(-1 \* var\(--touch-right-x\)\), calc\(-1 \* var\(--touch-right-y\)\)\)/);
  assert.match(css, /body\.joystick-mode \.touch-joystick \{ display: block; \}/);
  assert.match(css, /body\.joystick-mode \.touch-btn\[data-touch="ArrowLeft"\][^{]*\{ display: none; \}/);
  assert.match(css, /body\.touch-ui\.touch-settings-open \.touch-controls \{[^}]*display: none;/);
  assert.match(css, /\.touch-settings \{[^}]*position: fixed;/);
  assert.match(css, /\.touch-settings\.visible \{ display: flex; \}/);
  assert.match(css, /\.hud-button\.hud-settings-button \{ display: none; \}/);
  assert.match(css, /body\.touch-ui \.hud-button\.hud-settings-button \{ display: inline-flex; \}/);
});

test('I-2 触控设置默认更大、即时写入变量与类、持久化并做范围收敛', () => {
  const save = createStorage();
  const env = actionBoot(844, 390, save);
  const api = env.global.window.__nailong;
  const style = env.document.documentElement.style._props;

  assert.deepEqual(JSON.parse(JSON.stringify(api.getTouchSettings())), {
    dirMode: 'dpad', size: 125, opacity: 90, leftX: 0, leftY: 0, rightX: 0, rightY: 0
  });
  assert.equal(style['--touch-scale'], '1.25');
  assert.equal(style['--touch-opacity'], '0.9');
  assert.equal(style['--touch-left-x'], '0px');
  assert.equal(style['--touch-left-y'], '0px');
  assert.ok(!env.document.body.classList.contains('joystick-mode'));

  const updated = api.setTouchSettings({
    dirMode: 'joystick', size: 140, opacity: 60, leftX: 24, leftY: 12, rightX: 30, rightY: 8
  });
  assert.equal(updated.dirMode, 'joystick');
  assert.equal(style['--touch-scale'], '1.4');
  assert.equal(style['--touch-opacity'], '0.6');
  assert.equal(style['--touch-left-x'], '24px');
  assert.equal(style['--touch-left-y'], '-12px');
  assert.equal(style['--touch-right-x'], '-30px');
  assert.equal(style['--touch-right-y'], '-8px');
  assert.ok(env.document.body.classList.contains('joystick-mode'));
  assert.equal(env.save.data['nailong-action-touch-settings-v1'], JSON.stringify(updated));

  const clamped = api.setTouchSettings({ size: 999, opacity: 5, leftX: -50, leftY: 999, rightX: -1, rightY: 999, dirMode: 'weird' });
  assert.equal(clamped.size, 160);
  assert.equal(clamped.opacity, 30);
  assert.equal(clamped.leftX, 0);
  assert.equal(clamped.leftY, 160);
  assert.equal(clamped.rightX, 0);
  assert.equal(clamped.rightY, 160);
  assert.equal(clamped.dirMode, 'dpad');

  api.setTouchSettings({ dirMode: 'joystick', size: 135, opacity: 75, leftX: 10, leftY: 20, rightX: 15, rightY: 5 });
  const reloaded = actionBoot(844, 390, save);
  assert.deepEqual(JSON.parse(JSON.stringify(reloaded.global.window.__nailong.getTouchSettings())), {
    dirMode: 'joystick', size: 135, opacity: 75, leftX: 10, leftY: 20, rightX: 15, rightY: 5
  });
  assert.ok(reloaded.document.body.classList.contains('joystick-mode'));
  assert.equal(reloaded.document.documentElement.style._props['--touch-scale'], '1.35');
});

test('I-3 摇杆轴驱动左右移动，归零停止；设置面板暂停/恢复并释放输入', () => {
  const env = actionBoot(844, 390);
  const api = env.global.window.__nailong;
  api.resetActionGame();
  api.state.sound = false;

  const x0 = api.state.player.x;
  api.setJoystickAxis(-1, true);
  api.update(0.1);
  assert.ok(api.state.player.x < x0, '摇杆向左应向左移动');
  api.setJoystickAxis(1, true);
  const x1 = api.state.player.x;
  api.update(0.1);
  assert.ok(api.state.player.x > x1, '摇杆向右应向右移动');
  api.setJoystickAxis(0, false);
  const xStop = api.state.player.x;
  api.update(0.1);
  assert.equal(api.state.player.x, xStop, '摇杆回中应停止移动');
  // 死区内不移动
  api.setJoystickAxis(0.1, true);
  api.update(0.1);
  assert.equal(api.state.player.x, xStop, '死区内不应触发移动');
  api.setJoystickAxis(0, false);

  // 设置按钮打开：暂停、显示面板、隐藏触控按键，并释放摇杆按住的方向
  api.resetActionGame();
  api.state.sound = false;
  api.setJoystickAxis(1, true);
  env.nodes.get('touchSettingsButton').click();
  const panel = env.document.getElementById('touchSettings');
  assert.equal(api.state.status, 'paused');
  assert.ok(panel.classList.contains('visible'));
  assert.ok(env.document.body.classList.contains('touch-settings-open'));
  assert.equal(panel.getAttribute('role'), 'dialog');
  assert.equal(panel.getAttribute('aria-modal'), 'true');
  assert.ok(panel.getAttribute('aria-labelledby'), '设置面板应有关联标题');

  // 关闭面板后输入已释放，不应残留摇杆方向
  env.nodes.get('touchSettingsDone').click();
  assert.equal(api.state.status, 'playing');
  assert.ok(!panel.classList.contains('visible'));
  assert.ok(!env.document.body.classList.contains('touch-settings-open'));
  const afterClose = api.state.player.x;
  api.update(0.1);
  assert.equal(api.state.player.x, afterClose, '关闭设置后不应残留摇杆方向');

  // 恢复默认按钮
  api.setTouchSettings({ dirMode: 'joystick', size: 150, opacity: 50, leftX: 20 });
  env.nodes.get('touchSettingsReset').click();
  const restored = api.getTouchSettings();
  assert.equal(restored.dirMode, 'dpad');
  assert.equal(restored.size, 125);
  assert.equal(restored.opacity, 90);
  assert.equal(restored.leftX, 0);
  assert.ok(!env.document.body.classList.contains('joystick-mode'));
});

test('I-4 塔防横屏回退下主页滚动与开始按钮入口保留', () => {
  const env = boot({
    files: TOWER_FILES,
    globals: { innerWidth: 390, innerHeight: 844, navigator: MOBILE }
  });
  const api = env.global.__nailongTower;
  api.game.sound = false;
  assert.ok(env.document.body.classList.contains('home-open'));
  assert.ok(env.document.body.classList.contains('landscape-mode'));
  const homeHtml = env.document.getElementById('levelPreview').innerHTML;
  assert.ok(homeHtml.includes('id="homeStartButton"'), '塔防选关主页缺少开始按钮');
  assert.ok(env.document.getElementById('homeScreen').classList.contains('visible'));
  // 首页同样接入横屏回退后不再停留在竖屏
  const index = read('index.html');
  assert.ok(index.includes('css/orientation.css'));
  assert.ok(index.includes('id="actionModeCard"'));
});
