/* orientation.js — 全站手机端横屏控制（原生锁定 + CSS 旋转回退）

   - 全部页面（首页、强化、塔防、横版、选关）都加载本脚本；触摸设备在首次
     手势后请求全屏并调用 Screen Orientation API lock('landscape')：由系统
     真正锁定横屏，不受自动旋转开关影响（Android Chrome / 部分 X5 内核）。
   - 浏览器不支持或被拒绝时（iOS Safari、iOS 微信、未进入全屏），在竖屏
     视口下给 html/body 加 force-landscape：用 orientation.css 把整页顺时针
     旋转 90° 呈现横屏，转成真实横屏后自动移除。
   - sync() 会把实测视口写入 CSS 变量（--ol-width/--ol-height 为旋转后
     body 的宽高，--vl-width/--vl-height 为逻辑横屏视口），并在移动端横屏
     （真实横屏或旋转回退）时加 landscape-mode 类，供各页紧凑布局与滚动修复
     共用，避免 100vh 在微信内置浏览器里与可视区域不一致。
   - 每个页面切换、返回前台、退出全屏、可视视口变化后都会重新应用。 */
(function (root) {
  'use strict';

  const doc = root.document;
  const FORCE_CLASS = 'force-landscape';
  const LANDSCAPE_CLASS = 'landscape-mode';
  let locked = false;
  let rotated = false;
  let landscapeMode = false;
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
    const touchPoints = Number(nav.maxTouchPoints) || 0;
    const coarse = matches('(pointer: coarse)');
    const fine = matches('(pointer: fine)') || matches('(any-pointer: fine)');
    // 桌面鼠标/触控板为主指针时按桌面处理：带触摸屏的 Windows 笔记本也会报告
    // maxTouchPoints > 0 与 ontouchstart，不能因此把整站切成手机横屏模式。
    if (fine) return false;
    if (coarse) return true;
    // 无 pointer 媒体查询环境（旧设备/测试桩）退回触摸点判断；桌面悬停设备不误判。
    return touchPoints > 0 && !matches('(hover: hover)');
  }

  function isMobileViewport() {
    if (isTouchDevice()) return true;
    // 桌面窄窗口（屏幕缩放/半屏）具备精细指针与悬停能力时不再套用手机布局。
    const desktopPointer = matches('(any-pointer: fine)') || matches('(any-hover: hover)');
    return innerWidth() <= 900 && !desktopPointer;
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

  function applyLandscapeClass(value) {
    if (doc.documentElement && doc.documentElement.classList) {
      doc.documentElement.classList.toggle(LANDSCAPE_CLASS, value);
    }
    if (doc.body && doc.body.classList) {
      doc.body.classList.toggle(LANDSCAPE_CLASS, value);
    }
  }

  function setMetric(name, value) {
    const style = doc.documentElement && doc.documentElement.style;
    if (!style || typeof style.setProperty !== 'function') return;
    try { style.setProperty(name, `${value}px`); } catch {}
  }

  // 同步实测视口到 CSS 变量；用 px 而不是 100vh/100vw，避免微信内置浏览器
  // 地址栏/工具栏导致旋转后的容器高于可视区域、底部按钮被裁掉。
  function applyMetrics(width, height, isRotated) {
    const logicalWidth = isRotated ? height : width;
    const logicalHeight = isRotated ? width : height;
    setMetric('--ol-width', isRotated ? height : width);
    setMetric('--ol-height', isRotated ? width : height);
    setMetric('--vl-width', logicalWidth);
    setMetric('--vl-height', logicalHeight);
  }

  // 竖屏移动端自动应用旋转回退；真实横屏或桌面不旋转，只维护横屏模式类。
  function sync() {
    const width = innerWidth();
    const height = innerHeight();
    rotated = isMobileViewport() && height > width;
    const logicalWidth = rotated ? height : width;
    const logicalHeight = rotated ? width : height;
    landscapeMode = isMobileViewport() && logicalWidth > logicalHeight;
    applyClasses(rotated);
    applyLandscapeClass(landscapeMode);
    applyMetrics(width, height, rotated);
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
      root.addEventListener('touchend', onGesture, true);
      root.addEventListener('click', onGesture, true);
      root.addEventListener('keydown', onGesture, true);
    }
    if (typeof doc.addEventListener === 'function') {
      doc.addEventListener('fullscreenchange', onFullscreenChange);
      doc.addEventListener('webkitfullscreenchange', onFullscreenChange);
      doc.addEventListener('visibilitychange', onViewportChange);
    }
    // iOS 微信地址栏伸缩只触发 visualViewport resize，不一定会触发 window.resize。
    if (root.visualViewport && typeof root.visualViewport.addEventListener === 'function') {
      root.visualViewport.addEventListener('resize', onViewportChange);
    }
    try {
      if (root.screen && root.screen.orientation && typeof root.screen.orientation.addEventListener === 'function') {
        root.screen.orientation.addEventListener('change', onViewportChange);
      }
    } catch {}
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
    LANDSCAPE_CLASS,
    sync,
    activate,
    requestLandscapeLock: lockLandscape,
    onFullscreenChange,
    viewport,
    point,
    rect,
    isRotated: () => rotated,
    isLandscapeMode: () => landscapeMode,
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
