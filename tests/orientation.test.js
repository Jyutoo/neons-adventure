'use strict';
/**
 * 手机横屏控制（orientation.js）：
 *  - 游戏页加载共享方向模块，声明横屏方向；
 *  - 竖屏视口自动进入 CSS 横屏回退，提供互换后的逻辑视口与坐标映射；
 *  - 原生方向锁（全屏 + screen.orientation.lock）成功/失败分支；
 *  - 横版与塔防接入后竖屏不冻结、舞台按横屏缩放、塔防落点按旋转坐标计算；
 *  - 切到真实横屏后自动移除回退类。
 *
 * Run: node --test tests/orientation.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot } = require('./helpers/browser-env');

const SRC = path.resolve(__dirname, '..', 'src');
const read = (...parts) => fs.readFileSync(path.join(SRC, ...parts), 'utf8');

const ORIENTATION_SCRIPT = 'orientation.js';
const ACTION_FILES = ['progress.js', 'economy.js', 'dialog.js', ORIENTATION_SCRIPT, 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'];
const TOWER_FILES = ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', ORIENTATION_SCRIPT, 'game.js'];
const MOBILE = { userAgent: 'node', maxTouchPoints: 5 };

function bootOrientation(globals = {}) {
  return boot({
    files: [ORIENTATION_SCRIPT],
    globals: { innerWidth: 390, innerHeight: 844, navigator: MOBILE, ...globals }
  });
}

test('游戏页面均加载方向配置与共享脚本，且横版页不再显示阻塞旋转提示', () => {
  for (const page of ['game.html', 'action.html', 'action-levels.html']) {
    const html = read(page);
    assert.match(html, /<meta name="screen-orientation" content="landscape">/, `${page} 缺少横屏方向声明`);
    assert.match(html, /<meta name="x5-orientation" content="landscape">/, `${page} 缺少 X5 横屏声明`);
    assert.ok(html.includes('<link rel="stylesheet" href="css/orientation.css">'), `${page} 未加载 orientation.css`);
    assert.ok(html.includes('<script src="js/orientation.js"></script>'), `${page} 未加载 orientation.js`);
  }
  const actionHtml = read('action.html');
  assert.ok(actionHtml.indexOf('js/orientation.js') < actionHtml.indexOf('js/action-data.js'), 'action.html 方向脚本加载顺序应早于业务脚本');
  assert.ok(!actionHtml.includes('rotateHint'), '横版页仍保留阻塞式旋转提示');
  assert.ok(actionHtml.includes('viewport-fit=cover'));
  const gameHtml = read('game.html');
  assert.ok(gameHtml.indexOf('js/orientation.js') < gameHtml.indexOf('js/game.js'), 'game.html 方向脚本应早于 game.js');
  const levelsHtml = read('action-levels.html');
  assert.ok(levelsHtml.indexOf('js/orientation.js') < levelsHtml.indexOf('js/action-levels.js'), 'action-levels.html 方向脚本应早于 action-levels.js');

  const orientationCss = read('css', 'orientation.css');
  assert.match(orientationCss, /html\.force-landscape body \{[^}]*transform: rotate\(90deg\)/);
  assert.match(orientationCss, /html\.force-landscape body \{[^}]*left: 100vw/);
  assert.match(orientationCss, /html\.force-landscape body \{[^}]*transform-origin: 0 0/);

  const actionCss = read('css', 'action.css');
  assert.ok(!actionCss.includes('rotate-blocked'), '横版样式仍有 rotate-blocked 死规则');
  assert.match(actionCss, /html\.force-landscape \.hud-button \{[^}]*height: 64px/);
  const towerCss = read('css', 'styles.css');
  assert.match(towerCss, /html\.landscape-mode \.game-layout \{[^}]*grid-template-columns: clamp\(156px, 20vw, 210px\) minmax\(0, 1fr\)/);
  const levelsCss = read('css', 'action-levels.css');
  assert.match(levelsCss, /html\.force-landscape \.level-preview \{[^}]*grid-template-columns: minmax\(0, 1fr\) auto/);
});

test('竖屏移动端自动应用 force-landscape：逻辑视口互换、坐标/矩形逆旋转映射、横屏后恢复', () => {
  const env = bootOrientation();
  const o = env.global.GameOrientation;
  assert.equal(o.isRotated(), true);
  assert.ok(env.document.documentElement.classList.contains('force-landscape'));
  assert.ok(env.document.body.classList.contains('force-landscape'));

  const vp = o.viewport();
  assert.equal(vp.rotated, true);
  assert.equal(vp.width, 844);
  assert.equal(vp.height, 390);

  const point = o.point(160, 125);
  assert.equal(point.x, 125);
  assert.equal(point.y, 230);

  const rect = o.rect({ left: -110, top: 100, width: 300, height: 500, right: 190, bottom: 600 });
  assert.equal(rect.left, 100);
  assert.equal(rect.top, 200);
  assert.equal(rect.width, 500);
  assert.equal(rect.height, 300);
  assert.equal(rect.right, 600);
  assert.equal(rect.bottom, 500);

  env.global.innerWidth = 844;
  env.global.innerHeight = 390;
  assert.equal(o.sync(), false);
  assert.ok(!env.document.documentElement.classList.contains('force-landscape'));
  assert.ok(!env.document.body.classList.contains('force-landscape'));
  const landscape = o.viewport();
  assert.equal(landscape.rotated, false);
  assert.equal(landscape.width, 844);
  assert.equal(landscape.height, 390);
  const identity = o.point(120, 80);
  assert.equal(identity.x, 120);
  assert.equal(identity.y, 80);
});

test('原生横屏：手势激活请求全屏并锁定 landscape；旋转视口后移除回退类', async () => {
  const lockModes = [];
  const env = bootOrientation({
    screen: { orientation: { lock(mode) { lockModes.push(mode); return Promise.resolve(); } } }
  });
  const o = env.global.GameOrientation;
  let fullscreenRequested = false;
  env.document.documentElement.requestFullscreen = () => {
    fullscreenRequested = true;
    env.document.fullscreenElement = env.document.documentElement;
    return Promise.resolve();
  };

  const ok = await o.activate();
  assert.equal(ok, true);
  assert.ok(fullscreenRequested, '未请求全屏，原生方向锁在手机上无法生效');
  assert.deepEqual(Array.from(lockModes), ['landscape']);
  assert.equal(o.isLocked(), true);

  env.global.innerWidth = 844;
  env.global.innerHeight = 390;
  o.sync();
  assert.equal(o.isRotated(), false);
  assert.ok(!env.document.documentElement.classList.contains('force-landscape'));

  // 退出全屏后原生锁释放，若仍竖屏则回退类重新接管横屏展示。
  env.global.innerWidth = 390;
  env.global.innerHeight = 844;
  env.document.fullscreenElement = null;
  o.onFullscreenChange();
  assert.equal(o.isLocked(), false);
  assert.equal(o.isRotated(), true);
  assert.ok(env.document.documentElement.classList.contains('force-landscape'));
});

test('原生锁定被拒绝或不支持时自动回退 CSS 横屏', async () => {
  const env = bootOrientation({
    screen: { orientation: { lock() { return Promise.reject(new Error('unsupported')); } } }
  });
  const o = env.global.GameOrientation;
  env.document.documentElement.requestFullscreen = () => Promise.resolve();
  const ok = await o.activate();
  assert.equal(ok, false);
  assert.equal(o.isLocked(), false);
  assert.equal(o.isRotated(), true);
  assert.ok(env.document.body.classList.contains('force-landscape'));
});

test('设备识别：触屏笔记本与桌面窄窗口按桌面处理，不进入手机横屏/触控布局', () => {
  const desktopMedia = query => ({
    matches: /pointer:\s*fine|hover:\s*hover|any-pointer:\s*fine|any-hover:\s*hover/.test(query) && !/coarse/.test(query),
    addEventListener() {},
    removeEventListener() {}
  });
  // 带触摸屏的 Windows 笔记本：maxTouchPoints > 0，但主指针是鼠标/触控板
  const laptop = bootOrientation({
    innerWidth: 1280, innerHeight: 800, navigator: { userAgent: 'node', maxTouchPoints: 10 }, matchMedia: desktopMedia
  });
  const lo = laptop.global.GameOrientation;
  assert.equal(lo.isTouchDevice(), false, '触屏笔记本不应被识别为触摸设备');
  assert.equal(lo.isMobileViewport(), false);
  assert.equal(lo.isRotated(), false);
  assert.ok(!laptop.document.documentElement.classList.contains('force-landscape'));
  assert.ok(!laptop.document.body.classList.contains('landscape-mode'));
  const action = boot({
    files: ACTION_FILES,
    search: '?mode=endless',
    globals: { innerWidth: 1280, innerHeight: 800, navigator: { userAgent: 'node', maxTouchPoints: 10 }, matchMedia: desktopMedia }
  });
  assert.ok(!action.document.body.classList.contains('touch-ui'), '触屏笔记本不应显示手机虚拟按键');

  // 桌面窄窗口（屏幕缩放或半屏）同样不旋转、不套手机紧凑布局
  const narrow = bootOrientation({
    innerWidth: 820, innerHeight: 1000, navigator: { userAgent: 'node', maxTouchPoints: 0 }, matchMedia: desktopMedia
  });
  const no = narrow.global.GameOrientation;
  assert.equal(no.isMobileViewport(), false);
  assert.equal(no.isRotated(), false);
  assert.ok(!narrow.document.body.classList.contains('force-landscape'));
  assert.ok(!narrow.document.body.classList.contains('landscape-mode'));
});

test('横版接入：竖屏旋转布局不冻结、舞台按横屏缩放、操作照常', () => {
  const env = boot({
    files: ACTION_FILES,
    search: '?mode=endless',
    globals: { innerWidth: 390, innerHeight: 844, navigator: MOBILE }
  });
  const api = env.global.window.__nailong;
  api.state.sound = false;
  assert.ok(env.document.documentElement.classList.contains('force-landscape'));
  assert.ok(env.document.body.classList.contains('force-landscape'));
  assert.ok(!env.document.body.classList.contains('rotate-blocked'));
  assert.ok(env.document.body.classList.contains('touch-ui'));
  const viewport = api.effectiveViewport();
  assert.equal(viewport.rotated, true);
  assert.equal(viewport.width, 844);
  assert.equal(viewport.height, 390);
  assert.match(env.nodes.get('stage').style.transform, /scale\(0\.5416666/);

  api.resetActionGame();
  api.state.sound = false;
  const x0 = api.state.player.x;
  api.pressTouch('ArrowRight', 11);
  api.update(0.1);
  assert.ok(api.state.player.x > x0, '自动横屏后触控移动应正常生效，不应冻结');
  api.releaseTouch(11);

  env.global.innerWidth = 844;
  env.global.innerHeight = 390;
  api.resize();
  assert.ok(!env.document.documentElement.classList.contains('force-landscape'));
  assert.equal(api.effectiveViewport().rotated, false);
  assert.match(env.nodes.get('stage').style.transform, /scale\(0\.5416666/);
});

test('塔防接入：旋转坐标下 cellFromPoint 仍命中正确行列', () => {
  const env = boot({
    files: TOWER_FILES,
    globals: { innerWidth: 390, innerHeight: 844, navigator: MOBILE }
  });
  const api = env.global.window.__nailongTower;
  assert.ok(env.document.documentElement.classList.contains('force-landscape'));
  assert.equal(api.isCompactViewport(), true);

  // 局部网格 (left 100, top 200, 500×300) 旋转 90° 后的屏幕 AABB。
  env.nodes.get('grid').getBoundingClientRect = () => ({
    left: -110, top: 100, width: 300, height: 500, right: 190, bottom: 600
  });
  const center = api.cellFromPoint(40, 350);
  assert.equal(center.row, 2);
  assert.equal(center.col, 4);
  const corner = api.cellFromPoint(160, 125);
  assert.equal(corner.row, 0);
  assert.equal(corner.col, 0);
  assert.equal(api.cellFromPoint(340, 50), null, '网格外坐标不应命中');
});
