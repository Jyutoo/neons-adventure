/* orientation.js — 手机端游戏页面横屏控制（原生锁定 + CSS 回退）

   - 触摸设备在首次手势后请求全屏并调用 Screen Orientation API
     lock('landscape')：由系统真正锁定横屏，不受自动旋转开关影响。
   - 浏览器不支持或被拒绝时（如 iOS Safari、未进入全屏），在竖屏视口下
     给 html/body 加 force-landscape，用 orientation.css 把整页顺时针旋转
     90° 呈现横屏；转成横屏后自动移除。两种路径始终保证横屏布局可玩。
   - 每个游戏页面都加载本脚本，页面切换、返回前台、退出全屏后重新应用。 */
(function (root) {
  'use strict';

  const doc = root.document;
  const FORCE_CLASS = 'force-landscape';
  let locked = false;
  let rotated = false;
  let activating = null;
  let lastGestureAt = 0;

  function innerWidth() { return Number(root.innerWidth) || 0; }
  function innerHeight() { return Number(root.innerHeight) || 0; }

  function matches(query) {
    if (typeof root.matchMedia !== 'function') return false;
    try { return Boolean(root.matchMedia(query) && root.matchMedia(query).matches); } catch { return false; }
  }

  function isTouchDevice() {
    const nav = root.navigator || {};
    return matches('(pointer: coarse)') ||
      (Number(nav.maxTouchPoints) || 0) > 0 ||
      'ontouchstart' in root;
  }

  function isMobileViewport() {
    return isTouchDevice() || innerWidth() <= 900;
  }

  function isPortrait() {
    return innerHeight() > innerWidth();
  }

  function isFullscreen() {
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement ||
      doc.mozFullScreenElement || doc.msFullscreenElement);
  }

  function applyClasses(force) {
    if (doc.documentElement && doc.documentElement.classList) {
      doc.documentElement.classList.toggle(FORCE_CLASS, force);
    }
    if (doc.body && doc.body.classList) {
      doc.body.classList.toggle(FORCE_CLASS, force);
    }
  }

  // 竖屏且处于移动端：无论原生锁定是否成功都先给出横屏布局；原生锁定成功后
  // 系统旋转视口，下一次 sync() 会自动移除旋转类。
  function sync() {
    rotated = isMobileViewport() && isPortrait();
    applyClasses(rotated);
    return rotated;
  }

  function setLocked(value) {
    const next = Boolean(value);
    if (locked === next) return;
    locked = next;
    sync();
  }

  function requestFullscreen() {
    if (isFullscreen()) return Promise.resolve();
    const el = doc.documentElement;
    if (!el) return Promise.resolve();
    const request = el.requestFullscreen || el.webkitRequestFullscreen ||
      el.mozRequestFullScreen || el.msRequestFullscreen;
    if (typeof request !== 'function') return Promise.resolve();
    try {
      const result = request.call(el, { navigationUI: 'hide' });
      return result && typeof result.then === 'function'
        ? result.then(() => undefined, () => undefined)
        : Promise.resolve();
    } catch {
      return Promise.resolve();
    }
  }

  function lockLandscape() {
    const screenObj = root.screen;
    if (!screenObj) return Promise.resolve(false);
    try {
      const orientation = screenObj.orientation;
      if (orientation && typeof orientation.lock === 'function') {
        const result = orientation.lock('landscape');
        if (result && typeof result.then === 'function') {
          return result.then(
            () => { setLocked(true); return true; },
            () => { setLocked(false); return false; }
          );
        }
        setLocked(true);
        return Promise.resolve(true);
      }
      for (const name of ['lockOrientation', 'mozLockOrientation', 'msLockOrientation']) {
        if (typeof screenObj[name] === 'function') {
          const ok = screenObj[name]('landscape');
          setLocked(ok !== false);
          return Promise.resolve(ok !== false);
        }
      }
    } catch {}
    setLocked(false);
    return Promise.resolve(false);
  }

  // 首次手势后依次进入全屏（原生方向锁的前提）并锁定横屏。
  function activate() {
    if (activating) return activating;
    const task = requestFullscreen()
      .then(() => lockLandscape())
      .then(ok => { sync(); return ok; }, () => { setLocked(false); sync(); return false; });
    activating = task;
    const clear = () => { if (activating === task) activating = null; };
    task.then(clear, clear);
    return task;
  }

  function scheduleSync(delay) {
    const timer = typeof root.setTimeout === 'function' ? root.setTimeout : null;
    if (!timer) return;
    timer(() => sync(), delay);
  }

  function onGesture() {
    // 桌面端不请求全屏；触摸设备每次手势都确保锁定仍然生效。
    if (!isTouchDevice()) return;
    if (locked && isFullscreen()) return;
    const now = Date.now();
    if (now - lastGestureAt < 600) return;
    lastGestureAt = now;
    // 让当前点击/拖拽先完成，再切换全屏与方向。
    const timer = typeof root.setTimeout === 'function' ? root.setTimeout : setTimeout;
    timer(() => { activate(); }, 0);
  }

  function onFullscreenChange() {
    if (isFullscreen()) {
      if (!activating && isTouchDevice() && !locked) {
        lockLandscape().then(() => sync());
      }
    } else {
      setLocked(false);
    }
    sync();
  }

  function onViewportChange() {
    sync();
    if (locked && !isFullscreen()) setLocked(false);
    if (!doc.hidden && locked && isTouchDevice() && isFullscreen() && isPortrait()) {
      lockLandscape().then(() => sync());
    }
  }

  function init() {
    sync();
    if (typeof root.addEventListener === 'function') {
      root.addEventListener('resize', onViewportChange);
      root.addEventListener('orientationchange', () => {
        sync();
        scheduleSync(120);
        scheduleSync(320);
      });
      root.addEventListener('pageshow', onViewportChange);
      root.addEventListener('pointerup', onGesture, true);
      root.addEventListener('click', onGesture, true);
      root.addEventListener('keydown', onGesture, true);
    }
    if (typeof doc.addEventListener === 'function') {
      doc.addEventListener('fullscreenchange', onFullscreenChange);
      doc.addEventListener('webkitfullscreenchange', onFullscreenChange);
      doc.addEventListener('visibilitychange', onViewportChange);
    }
  }

  // 逻辑视口：竖屏旋转回退时宽高互换，供布局缩放与断点判断使用。
  function viewport() {
    sync();
    const width = innerWidth();
    const height = innerHeight();
    return rotated
      ? { width: height, height: width, rotated: true }
      : { width, height, rotated: false };
  }

  // 屏幕坐标（clientX/clientY）→ 旋转后的页面局部坐标。
  function point(clientX, clientY) {
    sync();
    if (!rotated) return { x: clientX, y: clientY };
    return { x: clientY, y: innerWidth() - clientX };
  }

  // getBoundingClientRect（屏幕坐标）→ 旋转后的页面局部矩形。
  function rect(screenRect) {
    sync();
    if (!screenRect) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    const left = Number(screenRect.left) || 0;
    const top = Number(screenRect.top) || 0;
    const width = Number(screenRect.width) || 0;
    const height = Number(screenRect.height) || 0;
    const right = Number.isFinite(screenRect.right) ? screenRect.right : left + width;
    const bottom = Number.isFinite(screenRect.bottom) ? screenRect.bottom : top + height;
    if (!rotated) {
      return { left, top, right, bottom, width, height };
    }
    const viewportWidth = innerWidth();
    return {
      left: top,
      top: viewportWidth - right,
      right: bottom,
      bottom: viewportWidth - left,
      width: height,
      height: width
    };
  }

  const api = {
    FORCE_CLASS,
    sync,
    activate,
    requestLandscapeLock: lockLandscape,
    onFullscreenChange,
    viewport,
    point,
    rect,
    isRotated: () => rotated,
    isLocked: () => locked,
    isFullscreen,
    isTouchDevice,
    isMobileViewport
  };

  root.GameOrientation = api;
  if (typeof module === 'object' && module.exports) module.exports = api;

  if (doc.readyState === 'loading' && typeof doc.addEventListener === 'function') {
    doc.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
