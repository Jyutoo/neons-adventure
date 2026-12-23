/* action-touch.js — 模式B 触控设置的纯配置/布局工具（无 DOM 依赖，供 action.js 与测试共用）。
   负责存储格式、v1→v2 迁移、按钮边界求解与默认布局；实际拖动与输入编排保留在 action.js。 */
(function (root) {
  'use strict';

  const TOUCH_SETTINGS_KEY = 'nailong-action-touch-settings-v2';
  const TOUCH_SETTINGS_LEGACY_KEY = 'nailong-action-touch-settings-v1';
  const TOUCH_DEFAULT_SIZE = 125;
  const TOUCH_DEFAULT_OPACITY = 90;
  const TOUCH_CONTROL_IDS = Object.freeze(['ArrowLeft', 'ArrowRight', 'Jump', 'Dash', 'KeyJ', 'KeyK', 'KeyL', 'Joystick']);
  // 100% 大小时的基准像素尺寸与字号；默认 125% 对应历史 80px / 96px 按钮与 170×88 摇杆。
  const TOUCH_CONTROL_BASES = Object.freeze({
    ArrowLeft: { w: 64, h: 64, font: 20 },
    ArrowRight: { w: 64, h: 64, font: 20 },
    Jump: { w: 64, h: 64, font: 13 },
    Dash: { w: 64, h: 64, font: 11 },
    KeyJ: { w: 76.8, h: 76.8, font: 17 },
    KeyK: { w: 64, h: 64, font: 11 },
    KeyL: { w: 64, h: 64, font: 11 },
    Joystick: { w: 136, h: 70.4, font: 0 }
  });

  function clampSetting(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, Math.round(num)));
  }

  function sanitizeFraction(value) {
    if (value === null || value === undefined || value === '') return null;
    const num = Number(value);
    if (!Number.isFinite(num)) return null;
    return Math.max(0, Math.min(1, Math.round(num * 10000) / 10000));
  }

  function defaultButtonSetting() {
    return { x: null, y: null, size: TOUCH_DEFAULT_SIZE, opacity: TOUCH_DEFAULT_OPACITY };
  }

  function defaultTouchSettings() {
    const buttons = {};
    for (const id of TOUCH_CONTROL_IDS) buttons[id] = defaultButtonSetting();
    return { dirMode: 'dpad', buttons };
  }

  function sanitizeButtonSetting(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      x: sanitizeFraction(src.x),
      y: sanitizeFraction(src.y),
      size: clampSetting(src.size, 80, 160, TOUCH_DEFAULT_SIZE),
      opacity: clampSetting(src.opacity, 30, 100, TOUCH_DEFAULT_OPACITY)
    };
  }

  function sanitizeTouchSettings(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const hasButtons = Boolean(source.buttons && typeof source.buttons === 'object');
    const out = { dirMode: source.dirMode === 'joystick' ? 'joystick' : 'dpad', buttons: {} };
    for (const id of TOUCH_CONTROL_IDS) {
      const src = hasButtons && source.buttons[id] ? source.buttons[id] : null;
      const btn = sanitizeButtonSetting(src);
      // 旧版 v1 只有全局 size/opacity，迁移为每个按钮的初始大小与透明度（旧偏移不再使用）。
      if (!hasButtons) {
        if (source.size !== undefined && source.size !== null) btn.size = clampSetting(source.size, 80, 160, TOUCH_DEFAULT_SIZE);
        if (source.opacity !== undefined && source.opacity !== null) btn.opacity = clampSetting(source.opacity, 30, 100, TOUCH_DEFAULT_OPACITY);
      }
      out.buttons[id] = btn;
    }
    return out;
  }

  function cloneTouchSettings(settings) {
    const source = settings || defaultTouchSettings();
    const buttons = {};
    for (const id of TOUCH_CONTROL_IDS) {
      buttons[id] = { ...(source.buttons && source.buttons[id] ? source.buttons[id] : defaultButtonSetting()) };
    }
    return { dirMode: source.dirMode === 'joystick' ? 'joystick' : 'dpad', buttons };
  }

  function readTouchSettings() {
    try {
      const storage = root.localStorage;
      const read = key => storage && typeof storage.getItem === 'function' ? storage.getItem(key) : null;
      const rawV2 = read(TOUCH_SETTINGS_KEY);
      if (rawV2) return sanitizeTouchSettings(JSON.parse(rawV2));
      const legacy = read(TOUCH_SETTINGS_LEGACY_KEY);
      if (legacy) {
        const migrated = sanitizeTouchSettings(JSON.parse(legacy));
        if (storage && typeof storage.setItem === 'function') {
          storage.setItem(TOUCH_SETTINGS_KEY, JSON.stringify(migrated));
        }
        return migrated;
      }
      return defaultTouchSettings();
    } catch {
      return defaultTouchSettings();
    }
  }

  function storeTouchSettings(settings) {
    try {
      if (root.localStorage && typeof root.localStorage.setItem === 'function') {
        root.localStorage.setItem(TOUCH_SETTINGS_KEY, JSON.stringify(settings));
      }
    } catch {}
  }

  function controlPixelSize(id, sizePct) {
    const base = TOUCH_CONTROL_BASES[id] || TOUCH_CONTROL_BASES.Jump;
    const scale = clampSetting(sizePct, 80, 160, TOUCH_DEFAULT_SIZE) / 100;
    return { w: base.w * scale, h: base.h * scale, font: base.font * scale };
  }

  function defaultControlCenter(id, vw, vh) {
    const u = 64 * (TOUCH_DEFAULT_SIZE / 100);
    const gap = 8 * (TOUCH_DEFAULT_SIZE / 100);
    const padX = 14;
    const padY = 12;
    const topRowY = vh - padY - (2 * u + gap) + u / 2;
    const bottomRowY = vh - padY - u / 2;
    const leftCol1 = padX + u / 2;
    const leftCol2 = padX + u + gap + u / 2;
    const rightEdge = vw - padX;
    const attack = u * 1.2;
    switch (id) {
      case 'ArrowLeft': return { x: leftCol1, y: bottomRowY };
      case 'ArrowRight': return { x: leftCol2, y: bottomRowY };
      case 'Jump': return { x: leftCol2, y: topRowY };
      case 'Dash': return { x: leftCol1, y: topRowY };
      case 'KeyJ': return { x: rightEdge - attack / 2, y: vh - padY - attack / 2 };
      case 'KeyK': return { x: rightEdge - attack - gap - u / 2, y: topRowY };
      case 'KeyL': return { x: rightEdge - attack - gap - u / 2, y: bottomRowY };
      case 'Joystick': return { x: padX + (2 * u + gap) / 2, y: vh - padY - (70.4 * (TOUCH_DEFAULT_SIZE / 100)) / 2 };
      default: return { x: vw / 2, y: vh / 2 };
    }
  }

  function resolveControl(id, btn, vp, topInset = 0) {
    const dims = vp;
    const size = controlPixelSize(id, btn.size);
    let cx;
    let cy;
    if (btn.x !== null && btn.x !== undefined && btn.y !== null && btn.y !== undefined) {
      cx = btn.x * dims.width;
      cy = btn.y * dims.height;
    } else {
      const d = defaultControlCenter(id, dims.width, dims.height);
      cx = d.x;
      cy = d.y;
    }
    const halfW = size.w / 2;
    const halfH = size.h / 2;
    const minX = halfW + 4;
    const maxX = dims.width - halfW - 4;
    const minY = Math.max(0, Number(topInset) || 0) + halfH + 4;
    const maxY = dims.height - halfH - 4;
    if (minX > maxX) cx = dims.width / 2;
    else cx = Math.max(minX, Math.min(maxX, cx));
    if (minY > maxY) cy = dims.height / 2;
    else cy = Math.max(minY, Math.min(maxY, cy));
    return { x: cx, y: cy, w: size.w, h: size.h, font: size.font };
  }

  function isControlVisible(id, dirMode) {
    if (dirMode === 'joystick') return id !== 'ArrowLeft' && id !== 'ArrowRight';
    return id !== 'Joystick';
  }

  function mergeTouchSettings(base, patch) {
    const next = cloneTouchSettings(base);
    if (!patch || typeof patch !== 'object') return next;
    if (patch.dirMode === 'joystick' || patch.dirMode === 'dpad') next.dirMode = patch.dirMode;
    // 兼容旧调用：顶层 size / opacity 视为所有按钮的统一调整。
    for (const id of TOUCH_CONTROL_IDS) {
      if (patch.size !== undefined && patch.size !== null) next.buttons[id].size = patch.size;
      if (patch.opacity !== undefined && patch.opacity !== null) next.buttons[id].opacity = patch.opacity;
    }
    if (patch.buttons && typeof patch.buttons === 'object') {
      for (const id of TOUCH_CONTROL_IDS) {
        const item = patch.buttons[id];
        if (item && typeof item === 'object') next.buttons[id] = { ...next.buttons[id], ...item };
      }
    }
    return next;
  }

  const api = {
    TOUCH_SETTINGS_KEY, TOUCH_SETTINGS_LEGACY_KEY, TOUCH_DEFAULT_SIZE, TOUCH_DEFAULT_OPACITY,
    TOUCH_CONTROL_IDS, TOUCH_CONTROL_BASES,
    clampSetting, sanitizeFraction, defaultButtonSetting, defaultTouchSettings,
    sanitizeButtonSetting, sanitizeTouchSettings, cloneTouchSettings,
    readTouchSettings, storeTouchSettings, controlPixelSize, defaultControlCenter,
    resolveControl, isControlVisible, mergeTouchSettings
  };
  root.ActionTouch = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
