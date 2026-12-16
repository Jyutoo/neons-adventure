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

test('N-1 横版页：平铺触控键 + 全屏操控设置（拖动摆放 + 选中后调大小/透明度）', () => {
  const html = read('action.html');
  assert.ok(html.includes('id="touchSettingsButton"'), '缺少设置按钮');
  assert.ok(html.includes('id="touchSettings"'), '缺少操控设置面板');
  assert.ok(html.includes('id="touchJoystick"'), '缺少虚拟摇杆');
  assert.ok(html.includes('id="touchBars"'), '缺少设置浮动工具栏');
  assert.ok(html.includes('id="tsSizeInput"'), '缺少选中按钮大小滑杆');
  assert.ok(html.includes('id="tsOpacityInput"'), '缺少选中按钮透明度滑杆');
  assert.ok(html.includes('id="tsSelectedName"'), '缺少当前按钮名称');
  assert.ok(html.includes('data-ts="size"') && html.includes('data-ts="opacity"'));
  assert.ok(!html.includes('data-ts="leftX"') && !html.includes('data-ts="rightY"'), '旧的位置偏移滑杆应移除');
  assert.ok(html.includes('data-dir-mode="dpad"'));
  assert.ok(html.includes('data-dir-mode="joystick"'));
  assert.ok(html.includes('id="touchSettingsReset"'));
  assert.ok(html.includes('id="touchSettingsDone"'));
  assert.ok(!html.includes('touch-cluster'), '触控键应改为独立自由定位，不再受集群网格约束');

  const css = read('css', 'action.css');
  assert.match(css, /\.touch-btn, \.touch-joystick \{ position: absolute; left: var\(--ctrl-x, 50%\); top: var\(--ctrl-y, 50%\); transform: translate\(-50%, -50%\); \}/);
  assert.match(css, /\.touch-btn \{[^}]*width: var\(--ctrl-w, 80px\);[^}]*height: var\(--ctrl-h, 80px\);[^}]*opacity: var\(--ctrl-opacity, \.9\);/);
  assert.match(css, /\.touch-joystick \{[^}]*width: var\(--ctrl-w, 170px\);[^}]*height: var\(--ctrl-h, 88px\);/);
  assert.match(css, /body\.joystick-mode \.touch-joystick \{ display: block; \}/);
  assert.match(css, /body\.joystick-mode \.touch-btn\[data-touch="ArrowLeft"\][^{]*\{ display: none; \}/);
  assert.match(css, /body\.touch-ui\.touch-settings-open \.touch-controls \{[^}]*display: block; z-index: 85;/);
  assert.match(css, /\.touch-settings \{[^}]*position: fixed;[^}]*display: none;/);
  assert.match(css, /\.touch-settings\.visible \{ display: block; \}/);
  assert.match(css, /\.ts-bars \{[^}]*position: fixed;[^}]*z-index: 90;/);
  assert.match(css, /body\.touch-settings-open \.touch-btn\.layout-selected, body\.touch-settings-open \.touch-joystick\.layout-selected \{[^}]*outline:/);
  assert.match(css, /\.hud-button\.hud-settings-button \{ display: none; \}/);
  assert.match(css, /body\.touch-ui \.hud-button\.hud-settings-button \{ display: inline-flex; \}/);
});

const plain = value => JSON.parse(JSON.stringify(value));

test('N-1 默认布局与旧版一致；每按钮独立变量、持久化与范围收敛', () => {
  const save = createStorage();
  const env = actionBoot(844, 390, save);
  const api = env.global.window.__nailong;
  const style = env.document.documentElement.style._props;

  const defaults = api.getTouchSettings();
  assert.equal(defaults.dirMode, 'dpad');
  for (const id of api.TOUCH_CONTROL_IDS) {
    assert.deepEqual(plain(defaults.buttons[id]), { x: null, y: null, size: 125, opacity: 90 }, `${id} 默认设置异常`);
  }
  assert.equal(api.TOUCH_SETTINGS_KEY, 'nailong-action-touch-settings-v2');
  assert.ok(!env.document.body.classList.contains('joystick-mode'));
  // 默认位置：左下移动/跳跃/冲刺，右下普攻/重击/音波，与历史 844×390 布局一致
  const layout = api.getTouchControlLayout();
  assert.equal(Math.round(layout.ArrowLeft.centerX), 54);
  assert.equal(Math.round(layout.ArrowLeft.centerY), 338);
  assert.equal(Math.round(layout.Jump.centerX), 144);
  assert.equal(Math.round(layout.Jump.centerY), 248);
  assert.equal(Math.round(layout.KeyJ.centerX), 782);
  assert.equal(Math.round(layout.KeyJ.centerY), 330);
  assert.equal(Math.round(layout.KeyJ.width), 96);
  assert.equal(Math.round(layout.KeyK.centerX), 684);
  assert.equal(Math.round(layout.KeyL.centerY), 338);
  assert.equal(style['--touch-arrowleft-x'], '6.40%');
  assert.equal(style['--touch-arrowleft-y'], '86.67%');
  assert.equal(style['--touch-keyj-scale'], '1.25');
  assert.equal(style['--touch-keyj-opacity'], '0.9');

  // 只改选中按钮：不影响其他按钮
  const updated = api.setTouchSettings({
    dirMode: 'joystick',
    buttons: { KeyJ: { x: 0.5, y: 0.4, size: 140, opacity: 60 } }
  });
  assert.equal(updated.dirMode, 'joystick');
  assert.deepEqual(plain(updated.buttons.KeyJ), { x: 0.5, y: 0.4, size: 140, opacity: 60 });
  assert.deepEqual(plain(updated.buttons.Jump), { x: null, y: null, size: 125, opacity: 90 });
  assert.equal(style['--touch-keyj-scale'], '1.4');
  assert.equal(style['--touch-keyj-opacity'], '0.6');
  assert.equal(style['--touch-keyj-x'], '50.00%');
  assert.equal(style['--touch-jump-scale'], '1.25');
  assert.ok(env.document.body.classList.contains('joystick-mode'));
  assert.deepEqual(JSON.parse(env.save.data['nailong-action-touch-settings-v2']).buttons.KeyJ, { x: 0.5, y: 0.4, size: 140, opacity: 60 });

  // 旧调用顶层 size/opacity 统一作用于所有按钮，单按钮 patch 覆盖其后；范围收敛
  const clamped = api.setTouchSettings({
    size: 999, opacity: 5, dirMode: 'weird',
    buttons: { KeyK: { size: 10, opacity: 200, x: 5, y: -2 } }
  });
  assert.equal(clamped.dirMode, 'joystick', '非法方向模式应保留原值');
  for (const id of api.TOUCH_CONTROL_IDS) {
    if (id === 'KeyK') continue;
    assert.equal(clamped.buttons[id].size, 160, `${id} 大小应钳制到 160`);
    assert.equal(clamped.buttons[id].opacity, 30, `${id} 透明度应钳制到 30`);
  }
  assert.equal(clamped.buttons.KeyK.size, 80);
  assert.equal(clamped.buttons.KeyK.opacity, 100);
  assert.equal(clamped.buttons.KeyK.x, 1);
  assert.equal(clamped.buttons.KeyK.y, 0);
  assert.equal(clamped.buttons.Jump.x, null, '未拖动的按钮保持默认位置');

  // 持久化：重新加载后恢复每按钮位置 / 大小 / 透明度
  api.setTouchSettings({ buttons: { KeyJ: { x: 0.42, y: 0.36, size: 150, opacity: 70 } } });
  const saved = api.getTouchSettings();
  const reloaded = actionBoot(844, 390, save);
  assert.deepEqual(plain(reloaded.global.window.__nailong.getTouchSettings()), plain(saved));
  assert.equal(reloaded.document.documentElement.style._props['--touch-keyj-scale'], '1.5');
  assert.equal(reloaded.document.documentElement.style._props['--touch-keyj-opacity'], '0.7');
});

test('N-1 旧版 v1 设置迁移：保留方向模式与全局大小/透明度，位置恢复默认', () => {
  const save = createStorage({
    'nailong-action-touch-settings-v1': JSON.stringify({
      dirMode: 'joystick', size: 140, opacity: 60, leftX: 24, leftY: 12, rightX: 30, rightY: 8
    })
  });
  const env = actionBoot(844, 390, save);
  const api = env.global.window.__nailong;
  const migrated = api.getTouchSettings();
  assert.equal(migrated.dirMode, 'joystick');
  for (const id of api.TOUCH_CONTROL_IDS) {
    assert.deepEqual(plain(migrated.buttons[id]), { x: null, y: null, size: 140, opacity: 60 });
  }
  assert.ok(env.document.body.classList.contains('joystick-mode'));
  assert.deepEqual(JSON.parse(save.data['nailong-action-touch-settings-v2']), plain(migrated), '迁移结果应写入 v2 键');
});

test('N-1 选中按钮后独立调大小/透明度；真实拖动改位置并钳制在可视区与工具栏下方', () => {
  const env = actionBoot(844, 390);
  const api = env.global.window.__nailong;
  api.resetActionGame();
  api.state.sound = false;
  env.nodes.get('touchSettingsButton').click();
  const panel = env.document.getElementById('touchSettings');
  assert.ok(panel.classList.contains('visible'));
  assert.ok(env.document.body.classList.contains('touch-settings-open'));
  assert.equal(api.state.status, 'paused');
  assert.equal(api.getSelectedTouchControl(), null);
  assert.equal(env.document.getElementById('tsSizeInput').disabled, true, '未选中按钮时大小滑杆不可用');
  assert.equal(env.document.getElementById('tsOpacityInput').disabled, true);
  assert.equal(env.document.getElementById('tsSelectedName').textContent, '未选择');

  // 选中普攻
  api.selectTouchControl('KeyJ');
  assert.equal(api.getSelectedTouchControl(), 'KeyJ');
  assert.equal(env.document.getElementById('tsSelectedName').textContent, '普攻');
  assert.equal(env.document.getElementById('tsSizeInput').disabled, false);
  assert.equal(env.document.getElementById('tsSizeInput').value, '125');
  assert.equal(env.document.getElementById('tsSizeOut').textContent, '125%');
  assert.equal(env.document.getElementById('tsOpacityInput').value, '90');

  // 大小与透明度只改当前按钮；随后再选其他按钮仍保持自己的值
  api.setTouchSettings({ buttons: { KeyJ: { size: 150, opacity: 55 } } });
  const layout1 = api.getTouchControlLayout();
  assert.equal(Math.round(layout1.KeyJ.width), 115);
  assert.equal(layout1.KeyJ.opacity, 55);
  assert.equal(Math.round(layout1.Jump.width), 80, '其他按钮大小不应变化');
  assert.equal(layout1.Jump.opacity, 90, '其他按钮透明度不应变化');
  assert.equal(env.document.getElementById('tsSizeInput').value, '150');
  assert.equal(env.document.getElementById('tsOpacityOut').textContent, '55%');
  api.selectTouchControl('Jump');
  assert.equal(env.document.getElementById('tsSelectedName').textContent, '跳跃');
  assert.equal(env.document.getElementById('tsSizeInput').value, '125');
  assert.equal(env.document.getElementById('tsOpacityInput').value, '90');

  // 拖动普攻：从当前中心拖到 (430, 250)
  api.selectTouchControl('KeyJ');
  const start = api.getTouchControlLayout().KeyJ;
  assert.equal(api.beginTouchDrag('KeyJ', start.centerX, start.centerY, 7), true);
  const moved = api.moveTouchDrag(430, 250, 7);
  assert.ok(Math.abs(moved.x - 0.5095) < 1e-3 && Math.abs(moved.y - 0.641) < 1e-3, `落点比例异常：${JSON.stringify(moved)}`);
  const afterDrag = api.getTouchControlLayout();
  assert.ok(Math.abs(afterDrag.KeyJ.centerX - 430) < 0.5 && Math.abs(afterDrag.KeyJ.centerY - 250) < 0.5, '按钮应跟随指针移动');
  assert.equal(afterDrag.Jump.x, null, '未拖动的按钮保持默认布局');
  assert.equal(api.beginTouchDrag('NotExist', 0, 0, 8), false);
  assert.equal(api.moveTouchDrag(430, 250, 999), null, '其他指针不应拖动当前按钮');
  assert.equal(api.endTouchDrag(7), true);

  // 拖出左上角：钳制在视口内且不进入顶部工具栏
  const layout2 = api.getTouchControlLayout().KeyJ;
  assert.equal(api.beginTouchDrag('KeyJ', layout2.centerX, layout2.centerY, 9), true);
  api.moveTouchDrag(10, 10, 9);
  api.endTouchDrag(9);
  const clamped = api.getTouchControlLayout().KeyJ;
  assert.ok(clamped.centerX >= clamped.width / 2 + 4 - 1e-6, '左边界未钳制');
  assert.ok(clamped.centerX <= 844 - clamped.width / 2 - 4 + 1e-6, '右边界未钳制');
  assert.ok(clamped.centerY >= clamped.height / 2 + 4 + 60, '顶部工具栏区域未钳制');
  assert.ok(clamped.centerY <= 390 - clamped.height / 2 - 4 + 1e-6, '下边界未钳制');

  // 摇杆也可选中与拖动
  api.setTouchSettings({ dirMode: 'joystick' });
  api.selectTouchControl('ArrowLeft');
  assert.equal(api.getSelectedTouchControl(), null, '切换到摇杆后隐藏的方向键自动取消选中');
  api.selectTouchControl('Joystick');
  assert.equal(env.document.getElementById('tsSelectedName').textContent, '虚拟摇杆');
  assert.equal(api.beginTouchDrag('Joystick', 99, 334, 11), true);
  api.moveTouchDrag(300, 220, 11);
  api.endTouchDrag(11);
  const joy = api.getTouchControlLayout().Joystick;
  assert.ok(Math.abs(joy.centerX - 300) < 0.5 && Math.abs(joy.centerY - 220) < 0.5);
  api.setTouchSettings({ dirMode: 'dpad' });
  assert.equal(api.getSelectedTouchControl(), null, '切换回方向键后摇杆自动取消选中');

  // 关闭设置：恢复对局、清除选中、保留布局
  env.nodes.get('touchSettingsDone').click();
  assert.equal(api.state.status, 'playing');
  assert.ok(!panel.classList.contains('visible'));
  assert.ok(!env.document.body.classList.contains('touch-settings-open'));
  assert.equal(api.getSelectedTouchControl(), null);
  assert.equal(env.document.getElementById('tsSizeInput').disabled, true);
  assert.ok(Math.abs(api.getTouchControlLayout().KeyJ.centerX - clamped.centerX) < 0.5, '关闭设置后布局应保留');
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

  // 设置按钮打开：暂停、显示全屏编辑层并释放摇杆按住的方向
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

  // 恢复默认按钮：清空位置、大小、透明度与方向模式
  api.setTouchSettings({ dirMode: 'joystick', buttons: { KeyJ: { x: 0.3, y: 0.4, size: 150, opacity: 50 } } });
  env.nodes.get('touchSettingsReset').click();
  const restored = api.getTouchSettings();
  assert.equal(restored.dirMode, 'dpad');
  for (const id of api.TOUCH_CONTROL_IDS) {
    assert.deepEqual(plain(restored.buttons[id]), { x: null, y: null, size: 125, opacity: 90 }, `${id} 未恢复默认`);
  }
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
