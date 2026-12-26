(function () {
  const DATA = window.ACTION_DATA;
  const Logic = window.ActionLogic;
  const Orientation = window.GameOrientation;
  const Pose = window.ActionPose || null;
  const BossLogic = window.ActionBoss;

  const PLAYER_BODY_HEIGHT = 128;
  const ENEMY_BODY_HEIGHT = 118;
  const enemyBodyHeight = enemy => ENEMY_BODY_HEIGHT * enemy.cfg.scale;
  const FIRE_MOUTH_OFFSET = 70;
  const FIRE_BAND_HEIGHT = 92;
  const FIRE_BACK_TOLERANCE = 20;
  // 以下仅为特效视觉挂点（相对 p.x / p.y 偏移），不参与命中盒或伤害判定：
  // firePush 双掌中心在锚点前约 +56px、最远指尖 +71px、高度约距地 92px，音波从掌前向外推出；
  // 三段轻击拳峰分别在锚点前 +68/+58/+50px、高度距地 87/83/120px，拳风贴合各自拳位。
  const FIRE_WAVE_START_OFFSET = 64;
  const FIRE_WAVE_Y_OFFSET = 88;
  const PUNCH_FX_OFFSETS = [[78, 87], [70, 83], [62, 114]];

  const stage = document.getElementById('stage');
  const world = document.getElementById('world');
  const landscape = document.getElementById('landscape');
  const road = document.getElementById('road');
  const weather = document.getElementById('weather');
  const playerLayer = document.getElementById('playerLayer');
  const enemyLayer = document.getElementById('enemyLayer');
  const effectLayer = document.getElementById('effectLayer');
  const hpFill = document.getElementById('hpFill');
  const hpText = document.getElementById('hpText');
  const shieldTrack = document.getElementById('shieldTrack');
  const shieldFill = document.getElementById('shieldFill');
  const shieldText = document.getElementById('shieldText');
  const levelText = document.getElementById('levelText');
  const xpFill = document.getElementById('xpFill');
  const stageLabel = document.getElementById('stageLabel');
  const comboText = document.getElementById('comboText');
  const bossBar = document.getElementById('bossBar');
  const bossFill = document.getElementById('bossFill');
  const wardFill = document.getElementById('wardFill');
  const bossPath = document.getElementById('bossPath');
  const bossCue = document.getElementById('bossCue');
  const featureEl = document.getElementById('seasonFeature');
  const bossName = document.getElementById('bossName');
  const bossZones = document.getElementById('bossZones');
  const bossCues = {
    slam: '重砸 · 起跳躲开冲击波',
    charge: '冲锋 · 离开路线',
    shoot: '降维子弹 · 留意弹道',
    summon: '召唤 · 援军将至'
  };
  const overlay = document.getElementById('overlay');
  const touchSettingsPanel = document.getElementById('touchSettings');
  const joystickEl = document.getElementById('touchJoystick');

  let audioContext;
  let naikangEntranceAudio;
  function playNaikangEntranceAudio() {
    if (!state.sound) return;
    if (!naikangEntranceAudio) {
      naikangEntranceAudio = new Audio('assets/naikang-entrance.mp3');
      naikangEntranceAudio.preload = 'auto';
    }
    naikangEntranceAudio.muted = false;
    naikangEntranceAudio.currentTime = 0;
    naikangEntranceAudio.play().catch(() => {});
  }
  function initAudio() {
    if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
  }
  // 音效统一交给共享 audio.js 合成（与塔防同一套噪声+音高打击层次）；未加载模块时静默降级。
  function sound(name) {
    if (!state.sound || !audioContext || !window.GameAudio) return;
    window.GameAudio.play(name, audioContext, true);
  }

  const params = new URLSearchParams(location.search);
  const requestedMode = params.get('mode');
  const mode = ['endless', 'duel', 'rush'].includes(requestedMode) ? requestedMode : 'level';
  const isTrial = mode === 'duel' || mode === 'rush';
  const levelParam = mode === 'rush' ? DATA.trial.levels[0] : mode === 'duel' ? Number(params.get('level'))
    : Math.max(1, Math.min(DATA.level.maxLevel, parseInt(params.get('level')) || 1));
  const entryProgress = ProgressStore.load();
  const unlocked = ProgressStore.actionLevelsUnlocked(entryProgress.endlessBest.wave, entryProgress.actionCleared);
  const access = Logic.trialAccess(unlocked, entryProgress.actionCleared);
  if ((mode === 'level' && levelParam > unlocked) || (mode === 'rush' && !access.rush)
      || (mode === 'duel' && !access.practice.includes(levelParam))) {
    window.location.href = 'action-levels.html';
    return;
  }
  const levelFlow = isTrial ? Logic.trialFight(levelParam) : mode === 'level' ? Logic.levelConfig(levelParam) : null;

  function prefersReducedMotion() {
    return typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  const { getUpgradeMultiplier } = Logic;
  function applyModeBUpgrades() {
    return Logic.modeBUpgrades(ProgressStore.load().upgrades);
  }

  function createPlayer(mode) {
    const upgradeEffects = isTrial ? DATA.trial.kit : applyModeBUpgrades();
    const maxHp = isTrial ? DATA.trial.startHp : DATA.player.maxHp;
    return {
      x: mode === 'endless' ? DATA.arena.endlessStartX : DATA.level.startX,
      y: DATA.arena.groundY,
      vy: 0,
      facing: 1,
      onGround: true,
      jumps: 0,
      hp: maxHp,
      maxHpBase: maxHp,
      shield: upgradeEffects.shieldHp,
      maxShield: upgradeEffects.shieldHp,
      coyote: 0,
      jumpBuffer: 0,
      action: null,
      actionTimer: 0,
      actionWindup: 0,
      actionTotal: 0,
      comboIndex: 0,
      comboTimer: 0,
      queuedCombo: false,
      airAttack: false,
      hitIds: new Set(),
      hitResolved: false,
      heavyReadyAt: 0,
      fireReadyAt: 0,
      dashReadyAt: 0,
      dashUntil: 0,
      dashIframesUntil: 0,
      invulnUntil: 0,
      autoHealPerSec: upgradeEffects.autoHealPerSec,
      healOnKill: upgradeEffects.healOnKill,
      persistentAttackDamageMul: upgradeEffects.attackDamageMul,
      persistentDotDamageMul: upgradeEffects.dotDamageMul,
      persistentSkillCooldownMul: upgradeEffects.skillCooldownMul,
      slowUntil: 0,
      slowMul: 0.55,
      // 唐包降智光环的共享结算锁：0.5 秒内所有唐包只结算一次伤害。
      auraLockUntil: 0,
      moving: false,
      hurtUntil: 0,
      ghostTimer: 0,
      // 纯视觉跑步/空中状态：只驱动关键帧循环与过渡，不参与位移/碰撞/命中计算。
      runPhase: 0,
      runBlend: 0,
      runTurn: 0,
      runFacing: 1,
      runSpeedNorm: 1,
      landTimer: 0,
      airJumpTimer: -1
    };
  }

  const state = {
    mode,
    levelParam,
    levelFlow,
    splits: [],
    status: 'playing',
    sound: SeasonMusic.soundEnabled(),
    time: 0,
    cameraX: 0,
    shake: 0,
    hitstop: 0,
    worldWidth: levelFlow ? levelFlow.worldWidth : DATA.arena.width,
    levelPhase: 'combat',
    screenIndex: 0,
    screenCleared: false,
    feature: null,
    spawnQueue: [],
    wave: 0,
    bossCount: 0,
    intermission: 0,
    kills: 0,
    combo: { count: 0, timer: 0, max: 0 },
    level: 1,
    xp: 0,
    pendingLevelUps: 0,
    upgradeDeadline: 0,
    ownedUpgrades: [],
    synergies: new Map(),
    rerolls: 1,
    upgradeChoices: [],
    enemies: [],
    enemyShots: [],
    shockwaves: [],
    boss: null,
    player: createPlayer(mode),
    stats: { ...DATA.player.baseStats },
    nextId: 1
  };

  // Apply persistent upgrade multipliers to stats (stack multiplicatively with roguelike)
  const p = state.player;
  state.stats.maxHp = p.maxHpBase;
  state.stats.attackDamageMul *= p.persistentAttackDamageMul;
  state.stats.fireDamageMul *= p.persistentDotDamageMul;
  state.stats.skillCooldownMul *= p.persistentSkillCooldownMul;
  state.stats.fireCooldownMul *= p.persistentSkillCooldownMul;
  state.stats.dashCooldownMul *= p.persistentSkillCooldownMul;

  const keys = new Set();
  const touchPointers = new Map();   // pointerId -> 触控动作码
  const touchHeld = new Map();       // 动作码 -> 按住该键的手指数
  const KEYBOARD_TIP = 'A/D 移动 · 空格跳跃 · J 挥拳 · K 重击 · L 音波 · Shift 冲刺';
  const TOUCH_TIP = '左下移动/跳跃/冲刺 · 右下普攻/重击/音波';

  // ---------- 触控布局与设置（N-1）：每个按钮可拖动自由摆放，选中后调大小/透明度 ----------
  // 仅作用于触控按键的视觉层，不改变键盘、玩法数值与输入逻辑。
  const ActionTouch = window.ActionTouch;
  const {
    TOUCH_SETTINGS_KEY, TOUCH_SETTINGS_LEGACY_KEY, TOUCH_DEFAULT_SIZE, TOUCH_DEFAULT_OPACITY,
    TOUCH_CONTROL_IDS, TOUCH_CONTROL_BASES, clampSetting, sanitizeFraction,
    defaultButtonSetting, defaultTouchSettings, sanitizeButtonSetting, sanitizeTouchSettings,
    controlPixelSize, defaultControlCenter, resolveControl
  } = ActionTouch;
  const TOUCH_CONTROL_LABELS = Object.freeze({
    ArrowLeft: '左移', ArrowRight: '右移', Jump: '跳跃', Dash: '冲刺',
    KeyJ: '普攻', KeyK: '重击', KeyL: '音波', Joystick: '虚拟摇杆'
  });
  const JOY_DEADZONE = 0.28;
  const joystickState = { pointerId: null, axis: 0, left: false, right: false };
  const touchButtonEls = {};
  document.querySelectorAll('[data-touch]').forEach(button => { touchButtonEls[button.dataset.touch] = button; });
  let settingsReturnStatus = null;
  let selectedControlId = null;
  let dismissHelp = null;
  let controlDrag = null;

  const DEFAULT_TOUCH_SETTINGS = defaultTouchSettings();

  function cloneTouchSettings(settings) {
    return ActionTouch.cloneTouchSettings(settings || touchSettings);
  }

  function readTouchSettings() {
    return ActionTouch.readTouchSettings();
  }

  function storeTouchSettings() {
    ActionTouch.storeTouchSettings(touchSettings);
  }

  function touchViewport() {
    const vp = effectiveViewport();
    return {
      width: Math.max(1, Number(vp.width) || 1),
      height: Math.max(1, Number(vp.height) || 1)
    };
  }

  function controlElement(id) {
    if (id === 'Joystick') return joystickEl || null;
    return touchButtonEls[id] || null;
  }

  function isControlVisible(id) {
    return ActionTouch.isControlVisible(id, touchSettings.dirMode);
  }

  function applySelectionClasses() {
    for (const id of TOUCH_CONTROL_IDS) {
      const el = controlElement(id);
      if (el && el.classList) el.classList.toggle('layout-selected', selectedControlId === id);
    }
  }

  function syncTouchSettingsControls() {
    const btn = selectedControlId ? touchSettings.buttons[selectedControlId] : null;
    const nameEl = document.getElementById('tsSelectedName');
    if (nameEl) nameEl.textContent = selectedControlId ? (TOUCH_CONTROL_LABELS[selectedControlId] || selectedControlId) : '未选择';
    const sizeInput = document.getElementById('tsSizeInput');
    const sizeOut = document.getElementById('tsSizeOut');
    const opacityInput = document.getElementById('tsOpacityInput');
    const opacityOut = document.getElementById('tsOpacityOut');
    if (sizeInput) {
      sizeInput.disabled = !btn;
      if (btn) sizeInput.value = String(btn.size);
    }
    if (sizeOut) sizeOut.textContent = btn ? `${btn.size}%` : '--';
    if (opacityInput) {
      opacityInput.disabled = !btn;
      if (btn) opacityInput.value = String(btn.opacity);
    }
    if (opacityOut) opacityOut.textContent = btn ? `${btn.opacity}%` : '--';
    document.querySelectorAll('[data-dir-mode]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.dirMode === touchSettings.dirMode));
    });
  }

  // Convert controls into stage coordinates only on layout changes.
  const controlRects = [];
  function applyTouchSettings(next) {
    touchSettings = sanitizeTouchSettings(next);
    if (selectedControlId && !touchSettings.buttons[selectedControlId]) selectedControlId = null;
    if (document.body && document.body.classList) {
      document.body.classList.toggle('joystick-mode', touchSettings.dirMode === 'joystick');
    }
    const vp = touchViewport();
    const topInset = isTouchEditing() ? selectorTopInset() : 0;
    controlRects.length = 0;
    const scale = Math.min(vp.width / DATA.arena.width, vp.height / DATA.arena.height);
    const rootStyle = document.documentElement && document.documentElement.style;
    for (const id of TOUCH_CONTROL_IDS) {
      const btn = touchSettings.buttons[id];
      const resolved = resolveControl(id, btn, vp, topInset);
      const key = id.toLowerCase();
      const xPct = ((resolved.x / vp.width) * 100).toFixed(2);
      const yPct = ((resolved.y / vp.height) * 100).toFixed(2);
      if (rootStyle && typeof rootStyle.setProperty === 'function') {
        rootStyle.setProperty(`--touch-${key}-x`, `${xPct}%`);
        rootStyle.setProperty(`--touch-${key}-y`, `${yPct}%`);
        rootStyle.setProperty(`--touch-${key}-scale`, String(btn.size / 100));
        rootStyle.setProperty(`--touch-${key}-opacity`, String(btn.opacity / 100));
      }
      const el = controlElement(id);
      if (el && el.style && typeof el.style.setProperty === 'function') {
        if (isControlVisible(id) && document.body.classList.contains('touch-ui')) {
          controlRects.push({
            el,
            x: (resolved.x - resolved.w / 2 - vp.width / 2) / scale + DATA.arena.width / 2,
            y: (resolved.y - resolved.h / 2 - vp.height / 2) / scale + DATA.arena.height / 2,
            w: resolved.w / scale, h: resolved.h / scale
          });
        }
        el.style.setProperty('--ctrl-x', `${xPct}%`);
        el.style.setProperty('--ctrl-y', `${yPct}%`);
        el.style.setProperty('--ctrl-w', `${resolved.w.toFixed(1)}px`);
        el.style.setProperty('--ctrl-h', `${resolved.h.toFixed(1)}px`);
        el.style.setProperty('--ctrl-font', `${Math.max(9, resolved.font).toFixed(1)}px`);
        el.style.setProperty('--ctrl-opacity', String(btn.opacity / 100));
      }
    }
    applySelectionClasses();
    return touchSettings;
  }

  function mergeTouchSettings(base, patch) {
    return ActionTouch.mergeTouchSettings(base, patch);
  }

  function saveTouchSettings(patch) {
    const previousMode = touchSettings.dirMode;
    applyTouchSettings(mergeTouchSettings(touchSettings, patch));
    if (previousMode === 'joystick' && touchSettings.dirMode !== 'joystick') resetJoystick();
    if (selectedControlId && !isControlVisible(selectedControlId)) selectedControlId = null;
    applySelectionClasses();
    storeTouchSettings();
    syncTouchSettingsControls();
    return cloneTouchSettings(touchSettings);
  }

  function resetTouchSettings() {
    selectedControlId = null;
    const settings = defaultTouchSettings();
    return saveTouchSettings(settings);
  }

  function setJoystickAxis(axis, active = true) {
    const value = active ? Math.max(-1, Math.min(1, Number(axis) || 0)) : 0;
    joystickState.axis = value;
    const left = Boolean(active) && value <= -JOY_DEADZONE;
    const right = Boolean(active) && value >= JOY_DEADZONE;
    if (left !== joystickState.left) {
      joystickState.left = left;
      if (left) keys.add('ArrowLeft'); else keys.delete('ArrowLeft');
    }
    if (right !== joystickState.right) {
      joystickState.right = right;
      if (right) keys.add('ArrowRight'); else keys.delete('ArrowRight');
    }
    if (joystickEl) {
      joystickEl.classList.toggle('active', Boolean(active));
      joystickEl.classList.toggle('left', left);
      joystickEl.classList.toggle('right', right);
      if (joystickEl.style && typeof joystickEl.style.setProperty === 'function') {
        const heightPx = Number(TOUCH_CONTROL_BASES.Joystick.h) * (touchSettings.buttons.Joystick.size / 100);
        const offset = heightPx * 0.45;
        joystickEl.style.setProperty('--joy-x', `${value * offset}px`);
      }
    }
    return value;
  }

  function resetJoystick() {
    joystickState.pointerId = null;
    setJoystickAxis(0, false);
  }

  // 把指针事件换算成摇杆所在元素的局部水平轴（兼容 force-landscape 旋转）。
  function joystickAxisFromEvent(event) {
    if (!joystickEl) return 0;
    const screenRect = joystickEl.getBoundingClientRect();
    let localRect = screenRect;
    let point = { x: event.clientX, y: event.clientY };
    if (Orientation && typeof Orientation.rect === 'function' && typeof Orientation.point === 'function') {
      localRect = Orientation.rect(screenRect);
      point = Orientation.point(event.clientX, event.clientY);
    }
    const center = localRect.left + localRect.width / 2;
    const max = Math.max(28, localRect.width / 2 - localRect.height * 0.45);
    return Math.max(-1, Math.min(1, (point.x - center) / max));
  }

  function touchLocalPoint(clientX, clientY) {
    if (Orientation && typeof Orientation.point === 'function') return Orientation.point(clientX, clientY);
    return { x: clientX, y: clientY };
  }

  function touchLocalRect(rect) {
    if (Orientation && typeof Orientation.rect === 'function' && rect) return Orientation.rect(rect);
    return rect || { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  }

  function isTouchEditing() {
    return Boolean(touchSettingsPanel && touchSettingsPanel.classList.contains('visible'));
  }

  function selectorTopInset() {
    if (!isTouchEditing()) return 0;
    const vp = touchViewport();
    const fallback = Math.min(92, vp.height * 0.34);
    const bars = document.getElementById('touchBars');
    if (!bars || typeof bars.getBoundingClientRect !== 'function') return fallback;
    const rect = touchLocalRect(bars.getBoundingClientRect());
    const height = Number(rect.height) || 0;
    if (!(height > 0) || height > vp.height * 0.6) return fallback;
    return Math.max(0, Number(rect.bottom) || height) + 4;
  }

  function selectTouchControl(id) {
    const valid = id && touchSettings.buttons[id] && isControlVisible(id);
    selectedControlId = valid ? id : null;
    applySelectionClasses();
    syncTouchSettingsControls();
    return selectedControlId;
  }

  function beginTouchDrag(id, clientX, clientY, pointerId) {
    if (!touchSettings.buttons[id] || !isControlVisible(id)) return false;
    selectTouchControl(id);
    const vp = touchViewport();
    const resolved = resolveControl(id, touchSettings.buttons[id], vp, isTouchEditing() ? selectorTopInset() : 0);
    const point = touchLocalPoint(clientX, clientY);
    controlDrag = {
      id,
      pointerId: pointerId === undefined ? null : pointerId,
      offsetX: resolved.x - point.x,
      offsetY: resolved.y - point.y,
      moved: false
    };
    const el = controlElement(id);
    if (el && el.classList) el.classList.add('layout-dragging');
    return true;
  }

  function moveTouchDrag(clientX, clientY, pointerId) {
    if (!controlDrag) return null;
    if (pointerId !== undefined && controlDrag.pointerId !== null && controlDrag.pointerId !== pointerId) return null;
    const vp = touchViewport();
    const btn = touchSettings.buttons[controlDrag.id];
    const size = controlPixelSize(controlDrag.id, btn.size);
    const point = touchLocalPoint(clientX, clientY);
    const halfW = size.w / 2;
    const halfH = size.h / 2;
    const top = selectorTopInset();
    const minX = halfW + 4;
    const maxX = vp.width - halfW - 4;
    const minY = top + halfH + 4;
    const maxY = vp.height - halfH - 4;
    let cx = point.x + controlDrag.offsetX;
    let cy = point.y + controlDrag.offsetY;
    if (minX > maxX) cx = vp.width / 2;
    else cx = Math.max(minX, Math.min(maxX, cx));
    if (minY > maxY) cy = (minY + maxY) / 2;
    else cy = Math.max(minY, Math.min(maxY, cy));
    btn.x = Math.max(0, Math.min(1, Math.round((cx / vp.width) * 10000) / 10000));
    btn.y = Math.max(0, Math.min(1, Math.round((cy / vp.height) * 10000) / 10000));
    controlDrag.moved = true;
    applyTouchSettings(touchSettings);
    storeTouchSettings();
    syncTouchSettingsControls();
    const saved = touchSettings.buttons[controlDrag.id];
    return { id: controlDrag.id, x: saved.x, y: saved.y };
  }

  function endTouchDrag(pointerId) {
    if (!controlDrag) return false;
    if (pointerId !== undefined && controlDrag.pointerId !== null && controlDrag.pointerId !== pointerId) return false;
    const el = controlElement(controlDrag.id);
    if (el && el.classList) el.classList.remove('layout-dragging');
    controlDrag = null;
    return true;
  }

  function openTouchSettings() {
    if (!touchSettingsPanel) return;
    if (state.status === 'playing') {
      settingsReturnStatus = 'playing';
      state.status = 'paused';
    } else {
      settingsReturnStatus = null;
    }
    keys.clear();
    releaseTouchInputs();
    selectedControlId = null;
    controlDrag = null;
    document.body.classList.add('touch-settings-open');
    syncTouchSettingsControls();
    DialogA11y.open(touchSettingsPanel, { onEscape: closeTouchSettings });
    applyTouchSettings(touchSettings);
  }

  function closeTouchSettings() {
    if (!touchSettingsPanel) return;
    controlDrag = null;
    selectedControlId = null;
    if (touchSettingsPanel.classList.contains('visible')) DialogA11y.close(touchSettingsPanel);
    document.body.classList.remove('touch-settings-open');
    applyTouchSettings(touchSettings);
    syncTouchSettingsControls();
    if (settingsReturnStatus === 'playing' && state.status === 'paused') state.status = 'playing';
    settingsReturnStatus = null;
  }

  let touchSettings = readTouchSettings();
  applyTouchSettings(touchSettings);
  syncTouchSettingsControls();

  function pressTouch(code, pointerId) {
    if (!touchPointers.has(pointerId)) touchPointers.set(pointerId, code);
    touchHeld.set(code, (touchHeld.get(code) || 0) + 1);
    if (code === 'ArrowLeft' || code === 'ArrowRight') keys.add(code);
    else if (code === 'KeyJ') tryAttack();
    else if (code === 'KeyK') tryHeavy();
    else if (code === 'KeyL') tryFire();
    else if (code === 'Jump') state.player.jumpBuffer = DATA.player.jumpBuffer;
    else if (code === 'Dash') tryDash();
  }

  function releaseTouch(pointerId) {
    const code = touchPointers.get(pointerId);
    if (!code) return;
    touchPointers.delete(pointerId);
    const left = (touchHeld.get(code) || 1) - 1;
    if (left > 0) {
      touchHeld.set(code, left);
      return;
    }
    touchHeld.delete(code);
    if (code === 'ArrowLeft' || code === 'ArrowRight') keys.delete(code);
  }

  let releaseTouchInputs = () => {
    touchPointers.clear();
    touchHeld.clear();
    keys.delete('ArrowLeft');
    keys.delete('ArrowRight');
    resetJoystick();
    document.querySelectorAll('[data-touch]').forEach(button => button.classList.remove('pressed'));
  };
  const POSE_FRAMES = (Pose && Pose.frames) || {
    idle: 'assets/baby/poses/idle.png',
    run01: 'assets/baby/poses/run_01.png',
    run02: 'assets/baby/poses/run_02.png',
    run04: 'assets/baby/poses/run_04.png',
    run05: 'assets/baby/poses/run_05.png',
    jump: 'assets/baby/poses/jump.png',
    apex: 'assets/baby/poses/apex.png',
    fall: 'assets/baby/poses/fall.png',
    land: 'assets/baby/poses/land.png',
    dash: 'assets/baby/poses/dash.png',
    dive: 'assets/baby/poses/dive.png',
    skid: 'assets/baby/poses/skid.png',
    doubleJump: 'assets/baby/poses/doubleJump.png',
    punchPrep: 'assets/baby/poses/punchPrep.png',
    punch1: 'assets/baby/poses/punch1.png',
    punch2: 'assets/baby/poses/punch2.png',
    punch3: 'assets/baby/poses/punch3.png',
    fireCharge: 'assets/baby/poses/fireCharge.png',
    firePush: 'assets/baby/poses/firePush.png',
    kick: 'assets/baby/poses/kick.png'
  };
  const playerEl = document.createElement('div');
  playerEl.className = 'player';
  // 固定画布关键帧：rig 负责翻转与根位移，lean 绕髋部前倾，body-wrap 负责脚底挤压，sprite 逐帧切换。
  const playerRig = document.createElement('div');
  playerRig.className = 'player-rig';
  const playerShadow = document.createElement('div');
  playerShadow.className = 'player-shadow';
  const playerLean = document.createElement('div');
  playerLean.className = 'rig-lean';
  const playerBody = document.createElement('div');
  playerBody.className = 'rig-body-wrap';
  const playerSprite = document.createElement('img');
  playerSprite.className = 'player-sprite';
  playerSprite.src = POSE_FRAMES.idle;
  playerSprite.alt = '奶娃';
  playerSprite.draggable = false;
  playerBody.appendChild(playerSprite);
  playerLean.appendChild(playerBody);
  playerRig.appendChild(playerLean);
  playerEl.appendChild(playerShadow);
  playerEl.appendChild(playerRig);
  playerLayer.appendChild(playerEl);
  let currentSpriteSrc = POSE_FRAMES.idle;
  if (typeof Image === 'function') {
    Object.keys(POSE_FRAMES).forEach(key => {
      try {
        const preload = new Image();
        preload.src = POSE_FRAMES[key];
      } catch (error) {
        // 预加载失败时按需加载
      }
    });
  }

  function effectiveViewport() {
    if (Orientation && typeof Orientation.viewport === 'function') return Orientation.viewport();
    return { width: window.innerWidth, height: window.innerHeight, rotated: false };
  }

  function syncTouchUi() {
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const viewport = effectiveViewport();
    const touchDevice = Orientation && typeof Orientation.isTouchDevice === 'function'
      ? Orientation.isTouchDevice()
      : coarse;
    // 仅触摸设备或竖屏旋转回退时显示虚拟按键；桌面窄窗口不再退化成手机触控界面。
    const enabled = Boolean(touchDevice || coarse || viewport.rotated);
    document.body.classList.toggle('touch-ui', enabled);
    const tip = document.getElementById('tipBar');
    if (tip) tip.textContent = enabled ? TOUCH_TIP : KEYBOARD_TIP;
  }

  function resize() {
    if (Orientation && typeof Orientation.sync === 'function') Orientation.sync();
    const viewport = effectiveViewport();
    const scale = Math.min(viewport.width / DATA.arena.width, viewport.height / DATA.arena.height);
    stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
    syncTouchUi();
    if (touchSettings) applyTouchSettings(touchSettings);
  }

  function clampPlayerX() {
    const p = state.player;
    const minX = state.mode === 'endless' ? DATA.arena.minX : DATA.level.edgeMargin;
    const maxX = state.mode === 'endless' ? DATA.arena.maxX : state.worldWidth - DATA.level.edgeMargin;
    p.x = Math.max(minX, Math.min(maxX, p.x));
  }

  function startJump() {
    const p = state.player;
    // 已消耗一次跳跃后再触发即二段跳（普通跳与土狼时间的首次空中跳都不会命中）。
    const airJump = p.jumps > 0;
    if (!airJump) useFeature('jump');
    p.vy = DATA.player.jumpVelocity;
    p.onGround = false;
    p.coyote = 0;
    p.jumps += 1;
    p.landTimer = 0;
    p.airJumpTimer = airJump ? 0 : -1;
    sound('jump');
    if (airJump) spawnJumpJet(p);
  }

  function updateRunVisual(p, dt, prevX, prevPhase) {
    const cfg = DATA.player.pose || {};
    const enterTime = Math.max(0.001, Number(cfg.runEnterTime) || 0.08);
    const exitTime = Math.max(0.001, Number(cfg.runExitTime) || 0.12);
    const turnTime = Math.max(0.001, Number(cfg.runTurnTime) || 0.1);
    const stride = Math.max(1, Number(cfg.runStride) || 144);
    const running = p.onGround && p.moving && !p.action && state.status === 'playing' && !(state.time < (p.hurtUntil || 0));
    if (p.facing !== p.runFacing) {
      if (running && p.runBlend > 0.25) p.runTurn = turnTime;
      p.runFacing = p.facing;
    }
    p.runTurn = Math.max(0, (p.runTurn || 0) - dt);
    if (running) {
      const dx = Math.abs(p.x - prevX);
      const phase = (((p.runPhase || 0) + (dx / stride) * Math.PI * 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      p.runPhase = phase;
      p.runBlend = Math.min(1, (p.runBlend || 0) + dt / enterTime);
      const baseSpeed = Math.max(1, DATA.player.speed * (state.stats.moveSpeedMul || 1));
      const speedNorm = dx / Math.max(dt, 1e-4) / baseSpeed;
      p.runSpeedNorm = Math.max(0.6, Math.min(1.3, Number.isFinite(speedNorm) ? speedNorm : 1));
      const stepIndex = Math.floor(phase / Math.PI);
      const prevStepIndex = Math.floor(prevPhase / Math.PI);
      const crossedStep = phase < prevPhase || stepIndex !== prevStepIndex;
      if (crossedStep && dx > 0.01 && p.runBlend > 0.6 && !prefersReducedMotion()) {
        spawnEffect('', p.x - p.facing * 12, p.y, 'run-dust');
      }
    } else {
      p.runBlend = Math.max(0, (p.runBlend || 0) - dt / exitTime);
      p.runSpeedNorm = 1;
    }
  }

  function updatePlayer(dt) {
    const p = state.player;
    const prevX = p.x;
    const prevPhase = p.runPhase || 0;
    const wasOnGround = p.onGround;
    const slowed = state.time < p.slowUntil ? p.slowMul : 1;
    const speed = DATA.player.speed * state.stats.moveSpeedMul * slowed;
    let dir = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) dir -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) dir += 1;
    if (dir !== 0 && p.action !== 'dash') {
      p.facing = dir;
      p.x += dir * speed * dt;
    }
    p.moving = dir !== 0 && p.action !== 'dash';
    const maxJumps = state.stats.doubleJump ? 2 : 1;
    if (p.jumpBuffer > 0) {
      p.jumpBuffer -= dt;
      if (p.onGround || p.coyote > 0 || (p.jumps > 0 && p.jumps < maxJumps)) {
        startJump();
        p.jumpBuffer = 0;
      }
    }
    p.vy += DATA.player.gravity * dt;
    p.y += p.vy * dt;
    if (p.y >= DATA.arena.groundY) {
      p.y = DATA.arena.groundY;
      p.vy = 0;
      p.onGround = true;
      p.jumps = 0;
      p.coyote = DATA.player.coyoteTime;
    } else {
      p.onGround = false;
      p.coyote = Math.max(0, p.coyote - dt);
    }
    // 纯视觉落地缓冲与二段跳上升计时：移动、离地或起跳立即打断落地蹲，不写回 p.y/p.vy/p.action。
    if (p.onGround) {
      p.airJumpTimer = -1;
      if (!wasOnGround) p.landTimer = Math.max(0.01, Number(DATA.player.pose?.landTime) || 0.09);
      else p.landTimer = Math.max(0, (p.landTimer || 0) - dt);
      if (p.moving) p.landTimer = 0;
    } else {
      p.landTimer = 0;
      if (Number.isFinite(p.airJumpTimer) && p.airJumpTimer >= 0) p.airJumpTimer += dt;
    }
    clampPlayerX();
    updateRunVisual(p, dt, prevX, prevPhase);
  }

  function startAttack(index) {
    const p = state.player;
    const step = DATA.player.combo[index];
    p.landTimer = 0;
    p.action = 'attack';
    p.airAttack = false;
    p.comboIndex = index;
    p.actionWindup = step.windup;
    p.actionTotal = step.windup + step.recover;
    p.actionTimer = 0;
    p.hitResolved = false;
    p.hitIds.clear();
    p.queuedCombo = false;
    sound('swing');
  }

  // 上升段空中按 J：短前冲轻拳，不再强制下坠；只有下坠/↓+J 才进入跳劈。
  function startAirPoke() {
    const p = state.player;
    const step = DATA.player.combo[0];
    p.landTimer = 0;
    p.action = 'attack';
    p.airAttack = true;
    p.comboIndex = 0;
    p.actionWindup = step.windup;
    p.actionTotal = step.windup + step.recover;
    p.actionTimer = 0;
    p.hitResolved = false;
    p.hitIds.clear();
    p.queuedCombo = false;
    sound('swing');
  }

  function tryAttack() {
    if (state.status !== 'playing') return;
    const p = state.player;
    if (p.action === 'attack') {
      if (p.onGround && p.comboIndex < 2) p.queuedCombo = true;
      return;
    }
    if (p.action) return;
    if (!p.onGround) {
      const down = keys.has('ArrowDown') || keys.has('KeyS');
      if (down || p.vy > 0) { startDive(); return; }
      startAirPoke();
      return;
    }
    startAttack(p.comboTimer > 0 ? p.comboIndex : 0);
  }

  function playerHitbox(range) {
    const p = state.player;
    return {
      x: p.facing > 0 ? p.x + 6 : p.x - range - 6,
      y: p.y - PLAYER_BODY_HEIGHT,
      w: range,
      h: PLAYER_BODY_HEIGHT
    };
  }

  function damageEnemy(enemy, amount, knockback, direction, isDot = false, source = 'melee') {
    if (enemy.hp <= 0) return;
    if (enemy.plan && source !== 'ward') amount *= enemy.actionResolved ? DATA.boss.counterMul : DATA.boss.guardMul;
    // 构筑效果：破盾专精只对带盾目标生效，首领克星覆盖精英与首领，共振易伤在共振持续期间增伤。
    const stats = state.stats;
    if (enemy.shield > 0) amount *= stats.shieldBreakMul || 1;
    if (enemy.type === 'elite' || enemy.type === 'boss') amount *= stats.bossDamageMul || 1;
    if (enemy.resonanceUntil > state.time && stats.resonanceVuln) amount *= 1 + stats.resonanceVuln;
    let remaining = amount;
    if (enemy.shield > 0) {
      const absorbed = Math.min(enemy.shield, remaining);
      enemy.shield -= absorbed;
      remaining -= absorbed;
      spawnEffect(`-${Math.ceil(absorbed)}盾`, enemy.x, enemy.y - 130, 'combat-text shield');
      if (enemy.shield <= 0) {
        enemy.shield = 0;
        // 破盾后至少 2 秒内不能再被任何牛来补盾（同时不缩短首次套盾的 6 秒单目标锁定）。
        const breakDelay = DATA.enemies.bucket.shieldAura.breakDelay || 0;
        enemy.shieldLockUntil = Math.max(enemy.shieldLockUntil || 0, state.time + breakDelay);
        spawnEffect('破盾！', enemy.x, enemy.y - 160, 'combat-text shield');
        sound('shield');
      }
      if (remaining <= 0) return;
    }
    amount = remaining;
    enemy.hp -= amount;
    let heavyHit = false;
    if (!isDot) {
      enemy.hurt = 0.2;
      enemy.hitAt = state.time;
      enemy.hitDir = direction < 0 ? -1 : 1;
      enemy.hitPower = Math.max(0, Math.min(1, Math.abs(knockback) / 110));
      heavyHit = Math.abs(knockback) >= 100;
      state.combo.count += 1;
      state.combo.timer = 2;
      state.combo.max = Math.max(state.combo.max, state.combo.count);
      if (!prefersReducedMotion()) {
        state.hitstop = Math.max(state.hitstop, heavyHit ? 0.06 : 0.045);
        state.shake = Math.max(state.shake, heavyHit ? 0.2 : 0.14);
      }
    }
    enemy.x += knockback * enemy.cfg.knockbackResist * direction;
    if (enemy.type === 'boss') {
      const { min, max } = bossBounds();
      enemy.x = Math.max(min, Math.min(max, enemy.x));
    }
    if (knockback > 0) sound(heavyHit ? 'hit-heavy' : 'hit');
    spawnEffect(`-${Math.round(amount)}`, enemy.x, enemy.y - 130, heavyHit ? 'damage-number heavy' : 'damage-number');
    if (enemy.hp <= 0) {
      enemy.dying = 0.4;
      enemy.state = 'dying';
      state.kills += 1;
      sound('death');
      if (enemy.type === 'runner' && source === 'melee' && !isDot) {
        state.player.slowUntil = state.time + 2.5;
        spawnEffect('减速！', state.player.x, state.player.y - 150, 'combat-text slow');
      }
      const healing = state.stats.lifesteal + state.player.healOnKill;
      if (healing > 0) {
        const p = state.player;
        const overflow = Math.max(0, p.hp + healing - state.stats.maxHp);
        healPlayer(healing);
        if (overflow && state.synergies.has('guard')) {
          p.shield = Math.min(p.maxShield, p.shield + overflow);
        }
      }
      gainXp(enemy.cfg.xp);
    }
  }

  // The last 0.4s are a defeat animation. No posthumous damage or upgrade draft.
  function guardianDefeated() {
    return state.levelFlow && state.levelPhase === 'boss' && state.boss?.hp <= 0;
  }

  function gainXp(amount) {
    if (isTrial || guardianDefeated()) return;
    state.xp += amount;
    while (state.xp >= Logic.xpToNext(state.level)) {
      state.xp -= Logic.xpToNext(state.level);
      state.level += 1;
      state.pendingLevelUps += 1;
      sound('levelup');
    }
    if (state.pendingLevelUps > 0 && state.status === 'playing') scheduleUpgrade();
  }

  function scheduleUpgrade() {
    if (state.status !== 'playing' || state.pendingLevelUps <= 0) return;
    // 普攻/跳劈未收招时先不硬断动作：收招即弹，最长等待 0.6 秒。
    if (!state.player.action) {
      state.upgradeDeadline = 0;
      openUpgrade();
      return;
    }
    if (!state.upgradeDeadline) state.upgradeDeadline = state.time + 0.6;
  }

  function openUpgrade() {
    if (state.status !== 'playing') return;
    state.upgradeDeadline = 0;
    state.status = 'upgrading';
    keys.clear();
    offerUpgrades(DATA.upgrades);
  }

  function rerollUpgrades() {
    if (state.status !== 'upgrading' || !state.rerolls) return;
    state.rerolls--;
    offerUpgrades(DATA.upgrades.filter(up => !state.upgradeChoices.includes(up.id)));
  }

  function offerUpgrades(pool) {
    state.upgradeChoices = Logic.rollUpgrades(pool, state.ownedUpgrades);
    const cards = state.upgradeChoices.map((id, index) => {
      if (id === 'recover') {
        return `<button class="upgrade-option" data-upgrade="recover"><b>${index + 1}</b><i class="perk recover" aria-hidden="true"></i><strong>元气恢复</strong><span>回复 30% 最大生命</span></button>`;
      }
      const up = DATA.upgrades.find(item => item.id === id);
      const link = DATA.synergies.find(item => item.pair.includes(id));
      const partner = link && DATA.upgrades.find(item => item.id !== id && link.pair.includes(item.id));
      const ready = partner && state.ownedUpgrades.includes(partner.id);
      const hint = !link || state.synergies.has(link.id) ? '' : ready
        ? `<small class="link-ready">激活${link.name} · ${link.desc}</small>`
        : `<small>搭配${partner.name} · ${link.name}</small>`;
      return `<button class="upgrade-option" data-upgrade="${id}"><b>${index + 1}</b><i class="perk ${id}" aria-hidden="true"></i><strong>${up.name}</strong><span>${up.desc}</span>${hint}</button>`;
    }).join('');
    openOverlay(`
      <div class="upgrade-card">
        <span class="eyebrow">奶娃升至 ${state.level} 级</span>
        <h2>选择一项强化</h2>
        <div class="upgrade-grid">${cards}</div>
        ${state.rerolls ? '<button class="reroll" id="rerollButton">换一批 · 本局剩 1 次 <kbd>R</kbd></button>' : ''}
      </div>`);
    document.getElementById('rerollButton')?.addEventListener('click', rerollUpgrades);
    overlay.querySelectorAll('[data-upgrade]').forEach(button => {
      button.addEventListener('click', () => pickUpgrade(button.dataset.upgrade));
    });
  }

  function pickUpgrade(id) {
    if (state.status !== 'upgrading') return;
    if (id === 'recover') {
      healPlayer(state.stats.maxHp * 0.3);
    } else {
      const upgrade = DATA.upgrades.find(item => item.id === id);
      if (upgrade) {
        state.stats = Logic.applyUpgrade(state.stats, upgrade);
        state.ownedUpgrades.push(id);
        const link = Logic.synergyFor(id, state.ownedUpgrades);
        if (link && !state.synergies.has(link.id)) {
          state.synergies.set(link.id, link);
          if (link.shield) state.player.maxShield += link.shield;
          if (link.multiply) {
            for (const [key, value] of Object.entries(link.multiply)) {
              state.stats[key] = (state.stats[key] || 1) * value;
            }
          }
          announceWave(link.name);
        }
        if (upgrade.apply.maxHpAdd) state.player.hp = state.stats.maxHp;
        if (upgrade.apply.shieldAdd) {
          state.player.maxShield += upgrade.apply.shieldAdd;
          state.player.shield = Math.min(state.player.maxShield, state.player.shield + upgrade.apply.shieldAdd);
        }
      }
    }
    state.pendingLevelUps = Math.max(0, state.pendingLevelUps - 1);
    closeOverlay();
    state.status = 'playing';
    renderUpgradeChips();
    if (state.pendingLevelUps > 0) openUpgrade();
  }

  function renderUpgradeChips() {
    const unique = [...new Set(state.ownedUpgrades)];
    const chips = unique.map(id => {
      const up = DATA.upgrades.find(item => item.id === id);
      const count = state.ownedUpgrades.filter(item => item === id).length;
      const short = up.short || up.name.slice(0, 2);
      return `<span class="upgrade-chip" title="${up.name} ×${count}" aria-label="${up.name} ×${count}"><i class="perk ${id}" aria-hidden="true"></i><span class="chip-name">${short}</span>${count > 1 ? `<b>×${count}</b>` : ''}</span>`;
    });
    document.getElementById('upgradeChips').innerHTML = chips.join('');
  }

  const skillK = document.getElementById('skillK');
  const skillL = document.getElementById('skillL');
  const skillShift = document.getElementById('skillShift');

  function setSkillRatio(el, remaining, total) {
    const ratio = Math.max(0, Math.min(1, remaining / total));
    el.style.setProperty('--ratio', String(ratio));
    el.classList.toggle('cooling', ratio > 0);
    const label = ratio > 0 ? String(Math.ceil(remaining)) : '';
    if (el.dataset.cd !== label) {
      el.dataset.cd = label;
      const key = el === skillK ? 'KeyK' : el === skillL ? 'KeyL' : 'Dash';
      if (touchButtonEls[key]) touchButtonEls[key].dataset.cd = label;
    }
  }

  function updateSkillHud() {
    const p = state.player;
    document.getElementById('skillJ').style.setProperty('--ratio', '0');
    setSkillRatio(skillK, p.heavyReadyAt - state.time, DATA.player.heavy.cooldown * state.stats.skillCooldownMul);
    setSkillRatio(skillL, p.fireReadyAt - state.time, DATA.player.fire.cooldown * state.stats.fireCooldownMul);
    setSkillRatio(skillShift, p.dashReadyAt - state.time, DATA.player.dashCooldown * state.stats.dashCooldownMul);
  }

  function comboDamageMul() {
    const count = state.combo.count;
    if (count >= 25) return 1.2;
    if (count >= 10) return 1.1;
    return 1;
  }

  function rollDirectDamage(base) {
    const stats = state.stats;
    let amount = base;
    let crit = false;
    if ((stats.critChance || 0) > 0 && Math.random() < stats.critChance) {
      amount *= stats.critMul || 1.6;
      crit = true;
    }
    return { amount, crit };
  }

  function resolveAttackHit(range, damage, knockback) {
    const box = playerHitbox(range);
    const p = state.player;
    const heavyHit = Math.abs(knockback) >= 100;
    let landed = 0;
    let contactX = 0;
    let contactY = 0;
    const comboMul = comboDamageMul();
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0 || p.hitIds.has(enemy.id)) continue;
      const width = 68 * enemy.cfg.scale;
      const height = enemyBodyHeight(enemy);
      const body = { x: enemy.x - width / 2, y: enemy.y - height, w: width, h: height };
      if (!Logic.rectsOverlap(box, body)) continue;
      p.hitIds.add(enemy.id);
      const rolled = rollDirectDamage(damage * comboMul);
      damageEnemy(enemy, rolled.amount, knockback, p.facing);
      if (rolled.crit) spawnEffect('暴击', enemy.x, enemy.y - 154, 'combat-text damage crit');
      landed += 1;
      contactX = enemy.x - p.facing * width * 0.18;
      contactY = enemy.y - height * 0.56;
    }
    if (landed > 0 && !prefersReducedMotion()) {
      spawnEffect('', contactX, contactY, heavyHit ? 'impact-burst heavy' : 'impact-burst');
    }
    return landed;
  }

  function startDive() {
    const p = state.player;
    p.landTimer = 0;
    p.action = 'dive';
    p.airAttack = false;
    p.actionTimer = 0;
    p.hitIds.clear();
    p.queuedCombo = false;
    p.vy = Math.max(p.vy, 420);
    sound('swing');
  }

  function canDashCancel(p) {
    return Boolean(p.action && p.hitResolved && ['attack', 'heavy', 'fire'].includes(p.action));
  }

  function tryDash() {
    if (state.status !== 'playing') return;
    const p = state.player;
    if (state.time < p.dashReadyAt) return;
    if (p.action && !canDashCancel(p)) return;
    if (p.action) {
      // 命中已结算，允许用冲刺取消攻击/重击/音波的后摇。
      p.action = null;
      p.hitResolved = false;
      p.queuedCombo = false;
      p.airAttack = false;
      p.comboIndex = 0;
      p.comboTimer = 0;
    }
    p.landTimer = 0;
    p.action = 'dash';
    p.actionTimer = 0;
    p.dashUntil = state.time + DATA.player.dashDuration;
    p.dashIframesUntil = state.time + DATA.player.dashIframes + state.stats.dashIframesBonus;
    p.dashReadyAt = state.time + DATA.player.dashCooldown * state.stats.dashCooldownMul;
    const breeze = state.synergies.get('breeze');
    if (breeze && p.fireReadyAt > state.time) {
      p.fireReadyAt = Math.max(state.time, p.fireReadyAt - breeze.seconds);
    }
    sound('dash');
  }

  function tryHeavy() {
    if (state.status !== 'playing') return;
    const p = state.player;
    if (p.action || state.time < p.heavyReadyAt) return;
    p.landTimer = 0;
    p.action = 'heavy';
    p.actionTimer = 0;
    p.hitResolved = false;
    p.hitIds.clear();
    p.queuedCombo = false;
    p.heavyReadyAt = state.time + DATA.player.heavy.cooldown * state.stats.skillCooldownMul;
    sound('heavy');
  }

  function tryFire() {
    if (state.status !== 'playing') return;
    const p = state.player;
    if (p.action || state.time < p.fireReadyAt) return;
    p.landTimer = 0;
    p.action = 'fire';
    p.actionTimer = 0;
    p.hitResolved = false;
    p.hitIds.clear();
    p.queuedCombo = false;
    p.fireReadyAt = state.time + DATA.player.fire.cooldown * state.stats.fireCooldownMul;
    sound('fire');
  }

  function resolveSoundWave() {
    const p = state.player;
    const fire = DATA.player.fire;
    const echo = state.synergies.get('echo');
    const box = {
      x: p.facing > 0 ? p.x - FIRE_BACK_TOLERANCE : p.x - fire.range - FIRE_BACK_TOLERANCE,
      y: p.y - FIRE_MOUTH_OFFSET - FIRE_BAND_HEIGHT / 2,
      w: fire.range + FIRE_BACK_TOLERANCE,
      h: FIRE_BAND_HEIGHT
    };
    const damage = fire.damage * state.stats.fireDamageMul * state.stats.attackDamageMul;
    const comboMul = comboDamageMul();
    const resonanceBonus = state.synergies.get('echoing')?.seconds || 0;
    const back = echo && { ...box, x: p.facing > 0 ? p.x - fire.range : p.x, w: fire.range };
    useFeature('fire', [box, back]);
    // 视觉波纹从双掌前缘（FIRE_WAVE_START_OFFSET）向出招方向扩散至原射程末端，亮端紧贴手掌；
    // 命中盒 box / back 仍使用上面的原坐标与宽度，完全不随视觉挂点改变。
    const waveLength = Math.max(40, fire.range - FIRE_WAVE_START_OFFSET);
    const waveY = p.y - FIRE_WAVE_Y_OFFSET;
    if (echo) {
      const echoDir = -p.facing;
      spawnEffect('', p.x + echoDir * FIRE_WAVE_START_OFFSET, waveY, echoDir > 0 ? 'sound-wave echo' : 'sound-wave echo reverse', waveLength);
    }
    for (const enemy of [...state.enemies]) {
      if (enemy.hp <= 0) continue;
      const width = 68 * enemy.cfg.scale;
      const height = enemyBodyHeight(enemy);
      const body = { x: enemy.x - width / 2, y: enemy.y - height, w: width, h: height };
      if (!Logic.rectsOverlap(box, body)) {
        // The echo hits only targets missed by the main wave.
        if (back && Logic.rectsOverlap(back, body)) {
          const backHit = rollDirectDamage(damage * echo.ratio * comboMul);
          damageEnemy(enemy, backHit.amount, 18, -p.facing, false, 'ranged');
          if (backHit.crit) spawnEffect('暴击', enemy.x, enemy.y - 154, 'combat-text damage crit');
        }
        continue;
      }
      const wasResonating = enemy.resonanceUntil > state.time;
      const rolled = rollDirectDamage(damage * comboMul);
      damageEnemy(enemy, rolled.amount, 30, p.facing, false, 'ranged');
      if (rolled.crit) spawnEffect('暴击', enemy.x, enemy.y - 154, 'combat-text damage crit');
      if (enemy.hp > 0) {
        enemy.resonanceUntil = state.time + fire.resonanceSeconds + resonanceBonus;
        enemy.resonanceTick = state.time + 1;
        if (!wasResonating) spawnEffect('震荡', enemy.x, enemy.y - 130, 'combat-text sonic');
      }
    }
    spawnEffect('', p.x + p.facing * FIRE_WAVE_START_OFFSET, waveY, p.facing > 0 ? 'sound-wave' : 'sound-wave reverse', waveLength);
  }

  function updatePlayerAction(dt) {
    const p = state.player;
    if (p.action === 'attack') {
      p.actionTimer += dt;
      const step = DATA.player.combo[p.comboIndex];
      if (p.airAttack && p.actionTimer <= step.windup) {
        p.x += p.facing * 150 * dt;
        clampPlayerX();
      }
      if (!p.hitResolved && p.actionTimer >= step.windup) {
        p.hitResolved = true;
        const isThird = p.comboIndex === 2;
        const airMul = p.airAttack ? 0.75 : 1;
        const damage = step.damage * airMul * state.stats.attackDamageMul * (isThird ? state.stats.thirdHitDamageMul : 1);
        const range = step.range * (p.airAttack ? 0.85 : 1) * (isThird ? state.stats.thirdHitRangeMul : 1);
        const hits = resolveAttackHit(range, damage, step.knockback);
        if (hits && isThird && state.synergies.has('finisher')) p.heavyReadyAt = state.time;
        if (!prefersReducedMotion()) {
          const fx = PUNCH_FX_OFFSETS[p.comboIndex] || PUNCH_FX_OFFSETS[0];
          spawnEffect('', p.x + p.facing * fx[0], p.y - fx[1], isThird ? 'punch-arc heavy' : 'punch-arc');
        }
      }
      if (p.actionTimer >= p.actionTotal) {
        const nextIndex = p.comboIndex + 1;
        const queued = p.queuedCombo && nextIndex < 3;
        const wasAir = p.airAttack;
        p.action = null;
        p.hitResolved = false;
        p.airAttack = false;
        if (queued) {
          startAttack(nextIndex);
        } else if (wasAir) {
          p.comboIndex = 0;
          p.comboTimer = 0;
        } else if (nextIndex < 3) {
          p.comboIndex = nextIndex;
          p.comboTimer = DATA.player.comboWindow;
        } else {
          p.comboIndex = 0;
          p.comboTimer = 0;
        }
      }
    } else if (p.action === 'heavy') {
      p.actionTimer += dt;
      if (!p.hitResolved && p.actionTimer >= DATA.player.heavy.windup) {
        p.hitResolved = true;
        resolveAttackHit(
          DATA.player.heavy.range,
          DATA.player.heavy.damage * state.stats.heavyDamageMul * state.stats.attackDamageMul,
          DATA.player.heavy.knockback * state.stats.heavyKnockbackMul
        );
        if (!prefersReducedMotion()) {
          spawnEffect('', p.x + p.facing * 66, p.y - 62, 'kick-arc');
        }
      }
      if (p.actionTimer >= DATA.player.heavy.windup + DATA.player.heavy.recover) {
        p.action = null;
        p.hitResolved = false;
      }
    } else if (p.action === 'fire') {
      p.actionTimer += dt;
      if (!p.hitResolved && p.actionTimer >= DATA.player.fire.windup) {
        p.hitResolved = true;
        resolveSoundWave();
      }
      if (p.actionTimer >= DATA.player.fire.windup + (DATA.player.pose?.fireWindow || 0.35)) {
        p.action = null;
        p.hitResolved = false;
      }
    } else if (p.action === 'dive') {
      p.actionTimer += dt;
      if (p.onGround) {
        p.airAttack = false;
        const hits = resolveAttackHit(
          DATA.player.dive.range * state.stats.diveRangeMul,
          DATA.player.dive.damage * state.stats.diveDamageMul * state.stats.attackDamageMul,
          DATA.player.dive.knockback
        );
        if (hits && state.synergies.has('landing')) p.dashReadyAt = state.time;
        spawnEffect('', p.x, p.y, 'dirt-burst');
        p.action = null;
      }
    } else if (p.action === 'dash') {
      p.actionTimer += dt;
      p.x += p.facing * DATA.player.dashSpeed * dt;
      useFeature('dash');
      clampPlayerX();
      p.ghostTimer = (p.ghostTimer || 0) - dt;
      if (p.ghostTimer <= 0 && !prefersReducedMotion()) {
        p.ghostTimer = 0.055;
        spawnEffect('', p.x, p.y, p.facing < 0 ? 'dash-ghost flip' : 'dash-ghost');
      }
      if (state.time >= p.dashUntil) p.action = null;
    }
    if (p.action !== 'attack' && p.comboTimer > 0) {
      p.comboTimer -= dt;
      if (p.comboTimer <= 0) p.comboIndex = 0;
    }
  }

  function spawnEnemy(type, x, overrides = {}) {
    const base = state.levelFlow
      ? Logic.scaleEnemy(DATA.enemies[type], state.levelFlow.scaling)
      : DATA.enemies[type];
    const cfg = { ...base, ...overrides };
    const enemy = {
      id: state.nextId++,
      type,
      cfg,
      x,
      y: DATA.arena.groundY,
      hp: cfg.hp,
      maxHp: cfg.hp,
      state: 'walk',
      windup: cfg.windup,
      cooldown: 0,
      hurt: 0,
      dying: 0,
      resonanceUntil: 0,
      resonanceTick: 0,
      healTimer: 0.5,
      healLockUntil: 0,
      healedUntil: 0,
      throwUntil: 0,
      phase2: false,
      auraTimer: 0.5,
      shield: 0,
      maxShield: 0,
      shieldTimer: 1.5,
      shieldLockUntil: 0,
      shieldFlashUntil: 0,
      el: null
    };
    state.enemies.push(enemy);
    return enemy;
  }

  function bossBounds() {
    if (state.mode === 'endless') return { min: DATA.arena.minX, max: DATA.arena.maxX };
    return { min: state.worldWidth - DATA.arena.width + 40, max: state.worldWidth - 90 };
  }

  function spawnBoss() {
    const cfg = state.levelFlow ? { ...DATA.boss, ...state.levelFlow.guardian } : DATA.boss;
    const bounds = bossBounds();
    const hp = state.levelFlow ? state.levelFlow.bossHp : cfg.hp;
    const boss = {
      id: state.nextId++,
      type: 'boss',
      cfg,
      x: Math.max(bounds.min, Math.min(bounds.max, state.player.x + 700)),
      y: DATA.arena.groundY,
      facing: -1,
      hp,
      maxHp: hp,
      state: 'idle',
      action: null,
      actionTimer: 0,
      windup: 0,
      actionResolved: false,
      actionStartX: 0,
      targetX: 0,
      cooldown: 1.2,
      stunUntil: 0,
      phase2: false,
      summonIndex: 0,
      shootTimer: cfg.signature ? Infinity : 1.2,
      plan: null,
      castIndex: 0,
      chill: 0,
      signatureNext: Boolean(cfg.signature),
      shotsFired: 0,
      lastAction: null,
      repeatCount: 0,
      chargeDamageDone: false,
      hurt: 0,
      dying: 0,
      dead: false,
      resonanceUntil: 0,
      resonanceTick: 0,
      el: null
    };
    state.boss = boss;
    state.enemies.push(boss);
    if (cfg.signature) boss.cooldown = .75;
    announceWave(cfg.art ? cfg.name + '登场' : '奶康登场 · 降维打击！');
    state.shake = Math.max(state.shake, 0.6);
    sound('boss');
    if (!cfg.art) playNaikangEntranceAudio();
    return boss;
  }

  function startBossAction(boss, action, windup) {
    boss.action = action;
    boss.actionTimer = 0;
    boss.windup = windup;
    boss.actionResolved = false;
    boss.chargeDamageDone = false;
    boss.actionStartX = boss.x;
    boss.facing = state.player.x >= boss.x ? 1 : -1;
    const bounds = bossBounds();
    boss.targetX = Math.max(bounds.min, Math.min(bounds.max, state.player.x));
    if (action === 'slam') {
      boss.targetX = Math.max(boss.actionStartX - 500, Math.min(boss.actionStartX + 500, boss.targetX));
    }
    boss.state = 'windup';
  }

  function finishBossAction(boss) {
    boss.action = null;
    boss.actionTimer = 0;
    boss.actionResolved = false;
    boss.chargeDamageDone = false;
    boss.y = DATA.arena.groundY;
    boss.state = 'idle';
    boss.cooldown = DATA.boss.attackInterval * (boss.phase2 ? DATA.boss.phase2IntervalMul : 1);
    if (boss.cfg.signature) {
      // In the finale the first four echoes link without generic attacks in between.
      const chain = state.levelFlow.index === 12 && boss.phase2 && boss.castIndex < DATA.boss.echoes.length;
      if (chain) boss.signatureNext = true;
      boss.cooldown = chain ? .18 : boss.phase2 ? .48 : .75;
      boss.plan = null;
    }
  }

  function chooseBossAction(boss) {
    if (boss.signatureNext) {
      boss.signatureNext = false;
      const plan = Logic.signaturePlan(state.levelFlow.index, boss.phase2, boss.castIndex++, state.player.x, bossBounds());
      startBossAction(boss, 'signature', plan.windup);
      boss.plan = plan;
      boss.releases = 0;
      return;
    }
    boss.signatureNext = Boolean(boss.cfg.signature);
    const hpRatio = boss.hp / boss.maxHp;
    const mods = state.levelFlow && state.levelFlow.bossMods;
    const thresholds = (mods && mods.summonThresholds) || DATA.boss.summon.thresholds;
    if (boss.summonIndex < thresholds.length &&
        hpRatio <= thresholds[boss.summonIndex]) {
      boss.summonIndex += 1;
      boss.lastAction = 'summon';
      boss.repeatCount = 1;
      startBossAction(boss, 'summon', DATA.boss.summon.windup);
      return;
    }
    // Keep a short, predictable bridge between chapter moves.
    if (boss.cfg.signature) {
      const technique = { berry: 'charge', tide: 'slam', maple: 'charge', ice: 'shoot' }[boss.cfg.signature];
      startBossAction(boss, technique, DATA.boss[technique].windup);
      return;
    }
    const picked = BossLogic.pickNextAction(boss.lastAction, boss.repeatCount);
    boss.lastAction = picked.action;
    boss.repeatCount = picked.repeatCount;
    const reduce = boss.phase2 ? DATA.boss.phase2WindupReduce : 0;
    startBossAction(boss, picked.action, DATA.boss[picked.action].windup - reduce);
  }

  function updateSignature(boss) {
    const plan = boss.plan;
    const interval = plan.interval || 0;
    const next = plan.windup + boss.releases * interval;
    if (boss.releases < plan.count && boss.actionTimer >= next) {
      boss.releases++;
      const damage = enemyDamage(boss, plan.damage);
      if (plan.kind === 'tide') {
        for (const dir of [-1, 1]) createShockwave(boss.x, dir, damage, plan.speed);
      } else {
        const p = state.player;
        const avoided = !Logic.signatureHits(plan, p.x, p.y) || state.time < p.dashIframesUntil;
        if (!avoided) {
          const chill = DATA.boss.chill;
          const step = chill[state.levelFlow.index] || 0;
          const hit = hurtPlayer(BossLogic.chillDamage(damage, step, boss.chill),
            boss.cfg.name + ' · ' + plan.title + '，' + plan.cue + (boss.chill ? '可解除积寒。' : '。'));
          if (hit && step) {
            boss.chill = Math.min(chill.cap, boss.chill + 1);
            spawnEffect('积寒 ×' + boss.chill, p.x, p.y - 181, 'combat-text shield');
          }
        } else if (boss.chill) {
          boss.chill = 0;
          spawnEffect('驱寒', p.x, p.y - 182, 'combat-text shield');
        }
        if (avoided && boss.ward && boss.shield > 0) {
          // Chip only the ward. Route absorption through the normal shield path.
          const chip = Math.min(boss.shield, BossLogic.wardChip(boss.ward, DATA.boss.wardBreak));
          damageEnemy(boss, chip, 0, 1, true, 'ward');
          spawnEffect('闪避破冰', p.x, p.y - 145, 'combat-text shield');
          sound('ice');
        }
      }
      sound(plan.kind === 'tide' ? 'dash' : 'heavy');
      boss.actionResolved = boss.releases === plan.count;
    }
    const last = plan.windup + (plan.count - 1) * interval;
    const since = boss.actionTimer - plan.windup - (boss.releases - 1) * interval;
    boss.state = boss.releases && since < .48 ? 'cast' : boss.actionResolved ? 'recover' : 'windup';
    if (boss.actionTimer >= last + DATA.boss.counterDuration) finishBossAction(boss);
  }

  function updateBoss(boss, dt) {
    if (boss.hp <= 0) {
      boss.dying = Math.max(0, boss.dying - dt);
      if (boss.dying <= 0) boss.dead = true;
      return;
    }
    if (boss.resonanceUntil > state.time && state.time >= boss.resonanceTick) {
      boss.resonanceTick += 1;
      damageEnemy(boss, DATA.player.fire.resonanceDps * state.player.persistentDotDamageMul, 0, 1, true);
      if (boss.hp <= 0) return;
    }
    if (!boss.phase2 && boss.hp <= boss.maxHp * DATA.boss.phase2At) {
      boss.phase2 = true;
      stage.classList.add('boss-phase2');
      if (boss.cfg.signature) {
        boss.signatureNext = true;
        boss.castIndex = 0;
        const armor = DATA.boss.frostWard[state.levelFlow.index];
        if (armor) {
          boss.ward = Math.round(boss.maxHp * armor);
          boss.shield = boss.maxShield = boss.ward;
          spawnEffect('冰甲', boss.x, boss.y - 240, 'combat-text shield');
        }
        boss.cooldown = Math.min(boss.cooldown, .35);
      }
      announceWave(boss.cfg.name + (state.levelFlow?.index === 12 ? ' · 四季轮转' : '暴怒'));
      state.shake = Math.max(state.shake, 0.5);
    }
    // Hurt is a visual flash only: it must not pause windup or action timers.
    if (boss.hurt > 0) boss.hurt = Math.max(0, boss.hurt - dt);
    if (state.time < boss.stunUntil) {
      boss.state = 'stun';
      return;
    }
    boss.cooldown -= dt;
    if (!boss.action) {
      boss.shootTimer -= dt;
      if (boss.shootTimer <= 0) {
        boss.shootTimer = boss.phase2 ? DATA.boss.shoot.phase2Interval : DATA.boss.shoot.interval;
        startBossAction(boss, 'shoot', DATA.boss.shoot.windup);
        return;
      }
      if (boss.cooldown <= 0) {
        chooseBossAction(boss);
        return;
      }
      const dx = state.player.x - boss.x;
      if (Math.abs(dx) > 200) {
        const speed = DATA.boss.speed * (boss.phase2 ? DATA.boss.phase2SpeedMul : 1);
        boss.facing = Math.sign(dx) || boss.facing;
        boss.x += Math.sign(dx) * speed * dt;
        boss.state = 'walk';
      } else {
        boss.state = 'idle';
      }
      return;
    }
    boss.actionTimer += dt;
    if (boss.plan) {
      updateSignature(boss);
      return;
    }
    if (boss.action === 'shoot') {
      if (boss.actionTimer < boss.windup) {
        boss.state = 'windup';
        return;
      }
      if (!boss.actionResolved) {
        boss.actionResolved = true;
        const mods = state.levelFlow && state.levelFlow.bossMods;
        const shootDamage = mods && mods.shootDamage != null ? mods.shootDamage : DATA.boss.shoot.damage;
        spawnEnemyShot(boss, 'boss-shot', enemyDamage(boss, shootDamage), DATA.boss.shoot.speed);
        boss.shotsFired = (boss.shotsFired || 0) + 1;
      }
      boss.state = 'shoot';
      if (boss.actionTimer >= boss.windup + DATA.boss.shoot.recover) {
        finishBossAction(boss);
        boss.cooldown = Math.min(boss.cooldown, 0.45);
      }
      return;
    }
    if (boss.action === 'charge') {
      if (boss.actionTimer < boss.windup) {
        boss.state = 'windup';
        return;
      }
      const bounds = bossBounds();
      boss.state = 'charge';
      boss.x += DATA.boss.charge.speed * boss.facing * dt;
      boss.x = Math.max(bounds.min, Math.min(bounds.max, boss.x));
      if (!boss.chargeDamageDone
          && Math.abs(boss.x - state.player.x) < 90
          && Logic.verticalOverlap(state.player.y, PLAYER_BODY_HEIGHT, boss.y, enemyBodyHeight(boss))) {
        boss.chargeDamageDone = true;
        hurtPlayer(enemyDamage(boss, DATA.boss.charge.damage), boss.cfg.name + ' · 冲锋，跃过箭头，等它撞墙后反击。');
        state.shake = Math.max(state.shake, 0.3);
      }
      if ((boss.facing > 0 && boss.x >= bounds.max) || (boss.facing < 0 && boss.x <= bounds.min)) {
        boss.stunUntil = state.time + DATA.boss.charge.stunOnWall;
        sound('landing');
        finishBossAction(boss);
        return;
      }
      if (boss.actionTimer >= boss.windup + DATA.boss.charge.duration) finishBossAction(boss);
      return;
    }
    if (boss.action === 'slam') {
      const t = Math.min(1, boss.actionTimer / boss.windup);
      boss.x = boss.actionStartX + (boss.targetX - boss.actionStartX) * t;
      boss.y = DATA.arena.groundY - Math.sin(t * Math.PI) * DATA.boss.slam.jumpHeight;
      if (!boss.actionResolved && boss.actionTimer >= boss.windup) {
        boss.actionResolved = true;
        boss.y = DATA.arena.groundY;
        spawnEffect('', boss.x, boss.y, 'dirt-burst');
        sound('landing');
        state.shake = Math.max(state.shake, 0.45);
        createShockwave(boss.x, -1, enemyDamage(boss, DATA.boss.slam.damage));
        createShockwave(boss.x, 1, enemyDamage(boss, DATA.boss.slam.damage));
      }
      if (boss.actionTimer >= boss.windup + DATA.boss.slam.recover) finishBossAction(boss);
      return;
    }
    if (boss.action === 'summon') {
      boss.state = 'summon';
      if (!boss.actionResolved && boss.actionTimer >= boss.windup) {
        boss.actionResolved = true;
        const dir = state.player.x < boss.x ? -1 : 1;
        const mods = state.levelFlow && state.levelFlow.bossMods;
        const adds = (mods && mods.summonAdds) || DATA.boss.summon.adds;
        adds.forEach((type, index) => {
          spawnEnemy(type, boss.x + dir * (90 + index * 60));
        });
      }
      if (boss.actionTimer >= boss.windup + 0.4) finishBossAction(boss);
    }
  }

  function createShockwave(x, direction, damage = DATA.boss.slam.damage, speed = DATA.boss.slam.waveSpeed) {
    const el = document.createElement('div');
    el.className = speed === DATA.signatures.tide.speed ? 'shockwave tide' : 'shockwave';
    enemyLayer.appendChild(el);
    state.shockwaves.push({ x, direction, speed, damage, hit: false, el });
  }

  function updateShockwaves(dt) {
    for (const wave of state.shockwaves) {
      wave.x += wave.speed * wave.direction * dt;
      if (!wave.hit && state.player.onGround && Math.abs(wave.x - state.player.x) < 60) {
        wave.hit = true;
        const skill = DATA.signatures.tide;
        const tip = wave.speed === skill.speed ? skill.title + '，' + skill.cue : '重砸，等冲击波靠近再跳';
        hurtPlayer(wave.damage, state.boss.cfg.name + ' · ' + tip + '。');
      }
      wave.el.style.transform = `translate3d(${wave.x}px, ${DATA.arena.groundY}px, 0) translate(-50%, -100%)`;
      wave.el.classList.toggle('spent', wave.hit);
    }
    state.shockwaves = state.shockwaves.filter(wave => {
      if (wave.x < -100 || wave.x > state.worldWidth + 100) {
        wave.el.remove();
        return false;
      }
      return true;
    });
  }

  function isEnemyBuffed(enemy) {
    const aura = DATA.enemies.cone.aura;
    return state.enemies.some(other => other !== enemy && other.type === 'cone'
      && !other.dying && other.hp > 0 && !(other.frozenUntil > state.time)
      && Math.hypot(other.x - enemy.x, other.y - enemy.y) <= aura.radius);
  }

  function enemyDamage(enemy, baseDamage) {
    const aura = DATA.enemies.cone.aura;
    return Math.round(baseDamage * (isEnemyBuffed(enemy) ? aura.attackMul : 1));
  }

  function updateEnemySupport(dt) {
    const living = state.enemies.filter(enemy => !enemy.dying && enemy.hp > 0 && !(enemy.frozenUntil > state.time));
    for (const enemy of living) {
      if (enemy.type !== 'basic') continue;
      enemy.healTimer -= dt;
      if (enemy.healTimer > 0) continue;
      const heal = DATA.enemies.basic.heal;
      while (enemy.healTimer <= 0) {
        enemy.healTimer += heal.interval;
        living.forEach(ally => {
          if (ally === enemy || ally.hp >= ally.maxHp) return;
          if (Math.hypot(ally.x - enemy.x, ally.y - enemy.y) > heal.radius) return;
          // 同一目标在 heal.interval 内只接受一个奶豆的治疗，多只奶豆不再叠加回血。
          if (state.time + 1e-4 < (ally.healLockUntil || 0)) return;
          const amount = Math.min(ally.maxHp - ally.hp, heal.amount);
          ally.hp += amount;
          ally.healLockUntil = state.time + heal.interval;
          ally.healedUntil = state.time + 0.6;
          // 多只奶豆的治疗数值照常叠加，但同一目标每秒只弹一条 +N 飘字降噪。
          if (state.time >= (ally.healFloatUntil || 0)) {
            ally.healFloatUntil = state.time + 1;
            spawnEffect(`+${amount}`, ally.x, ally.y - 150, 'combat-text heal');
          }
        });
      }
    }
    for (const enemy of living) {
      if (enemy.type !== 'bucket') continue;
      enemy.shieldTimer -= dt;
      if (enemy.shieldTimer > 0) continue;
      const aura = DATA.enemies.bucket.shieldAura;
      while (enemy.shieldTimer <= 0) {
        enemy.shieldTimer += aura.interval;
        living.forEach(ally => {
          if (ally === enemy || ally.hp <= 0 || ally.dying) return;
          if (Math.hypot(ally.x - enemy.x, ally.y - enemy.y) > aura.radius) return;
          // 同一目标每 aura.interval 秒最多获得一次牛来护盾，多只牛来不能错峰轮流刷新。
          if (state.time + 1e-4 < (ally.shieldLockUntil || 0)) return;
          ally.maxShield = Math.max(ally.maxShield || 0, aura.amount);
          const current = ally.shield || 0;
          if (current >= aura.amount) return;
          const gained = aura.amount - current;
          ally.shield = aura.amount;
          ally.shieldLockUntil = state.time + aura.interval;
          ally.shieldFlashUntil = state.time + 0.6;
          spawnEffect(`+${gained}盾`, ally.x, ally.y - 150, 'combat-text shield');
        });
      }
    }
    // 唐包降智光环：每 0.5 秒共享一跳，范围内多只唐包只结算伤害最高的一只（保留无视受击无敌帧）。
    const bruteAura = DATA.enemies.brute.aura;
    const brutes = living.filter(enemy => enemy.type === 'brute');
    if (brutes.length && state.status === 'playing') {
      const player = state.player;
      const inRange = brutes.filter(enemy =>
        Math.hypot(player.x - enemy.x, player.y - enemy.y) <= bruteAura.radius);
      if (inRange.length && state.time + 1e-4 >= (player.auraLockUntil || 0)) {
        const damage = inRange.reduce((max, enemy) =>
          Math.max(max, enemyDamage(enemy, bruteAura.damage)), 0);
        drainPlayer(damage);
        player.auraLockUntil = state.time + bruteAura.interval;
      }
    }
  }

  function drainPlayer(amount) {
    if (state.status !== 'playing' || amount <= 0 || guardianDefeated()) return;
    const p = state.player;
    let remaining = amount;
    if (p.shield > 0) {
      const absorbed = Math.min(p.shield, remaining);
      p.shield -= absorbed;
      remaining -= absorbed;
      if (absorbed > 0) spawnEffect(`-${Math.ceil(absorbed)}盾`, p.x, p.y - 150, 'combat-text shield');
    }
    if (remaining > 0) p.hp -= remaining;
    spawnEffect(`降智 -${Math.round(amount)}`, p.x, p.y - 172, 'combat-text aura');
    if (p.hp <= 0) loseGame('唐包 · 降智光环会持续扣血，拉远距离用音波打。');
  }

  function spawnEnemyShot(enemy, kind, damage, speed) {
    const dir = state.player.x >= enemy.x ? 1 : -1;
    const originX = enemy.x + dir * 46 * enemy.cfg.scale;
    // 普通与精英子弹从敌人胸口发出；奶康的降维子弹固定在贴地基准高度，
    // 玩家起跳后双脚离开该高度即可躲开，不再跟随玩家当前高度刷在脸上。
    const originY = kind === 'boss-shot'
      ? DATA.arena.groundY - PLAYER_BODY_HEIGHT * 0.55
      : enemy.y - enemyBodyHeight(enemy) * 0.55;
    const el = document.createElement('div');
    el.className = `enemy-shot ${kind}`;
    el.style.transform = `translate3d(${originX}px, ${originY}px, 0) translate(-50%, -50%)`;
    enemyLayer.appendChild(el);
    state.enemyShots.push({ id: state.nextId++, kind, x: originX, y: originY, dir, speed, damage, life: 3, el });
    if (enemy.type === 'spitter') enemy.throwUntil = state.time + 0.55;
    const caption = kind === 'orange' ? '橘子！' : kind === 'elite-shot' ? '远程射击！' : '降维子弹！';
    spawnEffect(caption, enemy.x, enemy.y - enemyBodyHeight(enemy) - 20, 'combat-text enemy-shot');
    sound('fire');
  }

  function updateEnemyShots(dt) {
    if (!state.enemyShots.length) return;
    const p = state.player;
    const playerBox = { x: p.x - 27, y: p.y - PLAYER_BODY_HEIGHT, w: 54, h: PLAYER_BODY_HEIGHT };
    state.enemyShots = state.enemyShots.filter(shot => {
      shot.life -= dt;
      shot.x += shot.dir * shot.speed * dt;
      if (shot.el) shot.el.style.transform = `translate3d(${shot.x}px, ${shot.y}px, 0) translate(-50%, -50%)`;
      const shotBox = { x: shot.x - 16, y: shot.y - 12, w: 32, h: 24 };
      let remove = shot.life <= 0 || shot.x < -80 || shot.x > state.worldWidth + 80;
      if (!remove && state.status === 'playing' && Logic.rectsOverlap(playerBox, shotBox)) {
        const source = shot.kind === 'orange' ? '噜噜 · 橘子' :
          shot.kind === 'elite-shot' ? '咕咕嘎嘎 · 远程射击' : '奶康 · 降维子弹';
        hurtPlayer(shot.damage, source + '，看准弹道高度再起跳或冲刺。');
        remove = true;
      }
      if (remove && shot.el) shot.el.remove();
      return !remove;
    });
  }

  function clearEnemyShots() {
    state.enemyShots.forEach(shot => shot.el?.remove());
    state.enemyShots = [];
  }

  function updateRangedEnemy(enemy, dt, dx) {
    const ranged = enemy.cfg.ranged;
    if (!ranged) return;
    const dist = Math.abs(dx);
    // Spawn and knockback can leave ranged enemies outside the locked screen.
    // Require the body to enter before aiming, even when the player hugs an edge.
    const left = state.screenIndex * DATA.level.screenWidth;
    const halfWidth = 34 * enemy.cfg.scale;
    const outside = enemy.x < left + halfWidth || enemy.x > left + DATA.arena.width - halfWidth;
    if (outside || dist > ranged.range) {
      enemy.state = 'walk';
      enemy.x += Math.sign(dx) * enemy.cfg.speed * dt;
      return;
    }
    if (enemy.state === 'windup') {
      enemy.windup -= dt;
      if (enemy.windup <= 0) {
        const kind = enemy.type === 'elite' ? 'elite-shot' : 'orange';
        spawnEnemyShot(enemy, kind, enemyDamage(enemy, enemy.cfg.damage * (ranged.damageMul || 1)), ranged.shotSpeed);
        enemy.state = 'idle';
        enemy.cooldown = ranged.interval;
      }
      return;
    }
    if (enemy.cooldown > 0) {
      enemy.cooldown -= dt;
      enemy.state = 'idle';
      return;
    }
    enemy.state = 'windup';
    enemy.windup = ranged.windup;
  }

  function updateEnemy(enemy, dt) {
    if (enemy.hp <= 0) { enemy.dying = Math.max(0, enemy.dying - dt); return; }
    if (enemy.resonanceUntil > state.time && state.time >= enemy.resonanceTick) {
      enemy.resonanceTick += 1;
      damageEnemy(enemy, DATA.player.fire.resonanceDps * state.player.persistentDotDamageMul, 0, 1, true);
      if (enemy.hp <= 0) return;
    }
    if (enemy.frozenUntil > state.time) return;
    if (enemy.hurt > 0) {
      enemy.hurt = Math.max(0, enemy.hurt - dt);
      // Regular enemies flinch; elites keep their windup running while flashing.
      if (enemy.type !== 'elite') {
        enemy.state = 'hurt';
        return;
      }
    }
    const p = state.player;
    const dx = p.x - enemy.x;
    if (enemy.type === 'spitter') { updateRangedEnemy(enemy, dt, dx); return; }
    if (enemy.type === 'elite') {
      if (!enemy.phase2 && enemy.hp <= enemy.maxHp * (enemy.cfg.phase2At || 0.5)) {
        enemy.phase2 = true;
        enemy.state = 'idle';
        enemy.cooldown = Math.max(enemy.cooldown || 0, 0.25);
        spawnEffect('近战狂暴！', enemy.x, enemy.y - enemyBodyHeight(enemy) - 20, 'combat-text enemy-shot');
        sound('boss');
      }
      if (!enemy.phase2) { updateRangedEnemy(enemy, dt, dx); return; }
    }
    if (enemy.state === 'windup') {
      enemy.windup -= dt;
      if (enemy.windup <= 0) {
        const inReach = Math.abs(p.x - enemy.x) <= enemy.cfg.range + 12
          && Logic.verticalOverlap(p.y, PLAYER_BODY_HEIGHT, enemy.y, enemyBodyHeight(enemy));
        if (inReach) hurtPlayer(enemyDamage(enemy, enemy.cfg.damage), enemy.cfg.name + ' · 近身攻击，打完一套就冲刺拉开。');
        enemy.windup = enemy.cfg.windup;
        enemy.cooldown = enemy.cfg.interval * (enemy.type === 'elite' && enemy.phase2 ? (enemy.cfg.phase2IntervalMul || 1) : 1);
        enemy.state = 'idle';
      }
      return;
    }
    if (Math.abs(dx) <= enemy.cfg.range + 8) {
      enemy.state = 'idle';
      if (enemy.cooldown > 0) {
        enemy.cooldown -= dt;
        return;
      }
      enemy.state = 'windup';
      enemy.windup = enemy.cfg.windup;
      return;
    }
    enemy.state = 'walk';
    const speedMul = enemy.type === 'elite' && enemy.phase2 ? (enemy.cfg.phase2SpeedMul || 1) : 1;
    enemy.x += Math.sign(dx) * enemy.cfg.speed * speedMul * dt;
  }

  function hurtPlayer(amount, tip) {
    if (state.status !== 'playing' || guardianDefeated()) return;
    const p = state.player;
    if (state.time < p.invulnUntil || state.time < p.dashIframesUntil) return;
    let remaining = amount;
    if (p.shield > 0) {
      const absorbed = Math.min(p.shield, remaining);
      p.shield -= absorbed;
      remaining -= absorbed;
      if (absorbed > 0) {
        spawnEffect(`-${Math.ceil(absorbed)}盾`, p.x, p.y - 150, 'combat-text shield');
      }
    }
    if (remaining > 0) p.hp -= remaining;
    p.invulnUntil = state.time + DATA.player.hurtIframes;
    p.hurtUntil = state.time + (DATA.player.pose?.hurtTime || 0.28);
    sound('hurt');
    playerEl.classList.remove('hurt');
    void playerEl.offsetWidth;
    playerEl.classList.add('hurt');
    state.shake = Math.max(state.shake, 0.2);
    if (p.hp <= 0) loseGame(tip);
    return true;
  }

  function healPlayer(amount) {
    state.player.hp = Math.min(state.stats.maxHp, state.player.hp + amount);
  }

  function openOverlay(html) {
    releaseTouchInputs();
    dismissHelp = null;
    overlay.innerHTML = html;
    document.body.classList.add('overlay-open');
    DialogA11y.open(overlay);
  }

  function closeOverlay() {
    dismissHelp = null;
    overlay.innerHTML = '';
    document.body.classList.remove('overlay-open');
    DialogA11y.close(overlay);
  }

  function trialSplits() {
    return `<div class="trial-splits">${state.splits.map((ms, i) => {
      const level = mode === 'duel' ? levelParam : DATA.trial.levels[i];
      const guardian = Logic.levelConfig(level).guardian;
      return `<div><img src="${guardian.image}" alt="${guardian.name}"><strong>${Logic.trialTime(ms)}</strong></div>`;
    }).join('')}</div>`;
  }

  function trialResult(won, tip) {
    const total = Math.round(state.time * 1000);
    const rush = mode === 'rush';
    let title = won ? (rush ? '四季制霸' : '练习完成') : '再接再厉';
    let note = won ? '单场练习不计入关卡进度' : tip || state.levelFlow.guardian.name + ' · ' + state.levelFlow.guardian.tip;
    if (won && rush) {
      let record = false;
      const saved = ProgressStore.update(p => {
        record = !p.rushBestMs || total < p.rushBestMs;
        if (record) p.rushBestMs = total;
      });
      if (!saved) return showSaveFailure('连战纪录尚未保存。', () => trialResult(true));
      if (record) title = '连战新纪录！';
      note = '个人最佳 ' + Logic.trialTime(saved.rushBestMs);
    }
    openOverlay(`
      <div class="result-card trial-card">
        <img class="trial-emblem" src="assets/guardians/drum.webp" alt="">
        <span class="eyebrow">${rush ? '一命四战' : '首领练习'} · ${Logic.trialTime(total)}</span>
        <h2>${title}</h2>
        ${trialSplits()}
        <p>${note}</p>
        <div class="result-actions">
          <button class="primary-button" id="retryButton">再战一次</button>
          <a class="primary-button ghost" href="action-levels.html#trialPanel">返回擂台</a>
        </div>
      </div>`);
    document.getElementById('retryButton').addEventListener('click', resetActionGame);
    if (won) sound('win');
  }

  function nextDuel(rest) {
    if (state.status !== 'break') return;
    const { hp, shield } = state.player;
    clearArena();
    state.player = createPlayer(mode);
    state.player.hp = Math.min(state.stats.maxHp, hp + (rest ? DATA.trial.rest : 0));
    state.player.shield = shield;
    if (!rest) state.stats.attackDamageMul *= DATA.trial.power;
    state.combo.count = state.combo.timer = 0;
    state.shake = state.hitstop = 0;
    state.levelParam = DATA.trial.levels[state.splits.length];
    state.levelFlow = Logic.trialFight(state.levelParam);
    setSeason(state.splits.length);
    closeOverlay();
    state.status = 'playing';
    startScreen(0);
    renderHud();
  }

  function finishDuel() {
    const elapsed = Math.round(state.time * 1000);
    state.splits.push(elapsed - state.splits.reduce((a, b) => a + b, 0));
    if (mode === 'duel' || state.splits.length === DATA.trial.levels.length) {
      state.status = 'won';
      trialResult(true);
      return;
    }
    state.status = 'break';
    const next = Logic.levelConfig(DATA.trial.levels[state.splits.length]).guardian;
    const recovery = Math.min(DATA.trial.rest, Math.ceil(state.stats.maxHp - state.player.hp));
    openOverlay(`
      <div class="result-card trial-card">
        <span class="eyebrow">一命四战 · 已过 ${state.splits.length} 场 · 计时暂停</span>
        <h2>下一战 · ${next.name}</h2>
        ${trialSplits()}
        <p>${next.tip}</p>
        <p>生命 ${Math.ceil(state.player.hp)} / ${state.stats.maxHp}　护盾 ${Math.ceil(state.player.shield)}</p>
        <div class="result-actions">
          <button class="primary-button" id="trialPower">追击 · 余下各战增伤 20%</button>
          <button class="primary-button ghost" id="trialRest" ${recovery ? '' : 'disabled'}>${recovery ? '休整 · 回复 ' + recovery + ' 生命' : '生命已满'}</button>
        </div>
      </div>`);
    document.getElementById('trialPower').addEventListener('click', () => nextDuel(false));
    document.getElementById('trialRest').addEventListener('click', () => nextDuel(true));
  }

  function winLevel() {
    if (state.status !== 'playing') return;
    if (isTrial) {
      keys.clear();
      finishDuel();
      return;
    }
    state.status = 'won';
    keys.clear();
    settleWin();
  }

  function showSaveFailure(message, retrySave) {
    openOverlay(`
      <div class="result-card">
        <h2>保存失败</h2>
        <p>${message}请检查浏览器存储空间后重试。</p>
        <div class="result-actions">
          <button class="primary-button" id="retrySave">重新保存</button>
          <a class="primary-button ghost" href="${state.mode !== 'endless' ? 'action-levels.html' : 'index.html'}">放弃保存并返回</a>
        </div>
      </div>`);
    const retry = document.getElementById('retrySave');
    retry.addEventListener('click', () => {
      retry.disabled = true;
      retrySave();
    });
  }

  function settleWin() {
    const { chain, healthy, stars } = Logic.victoryStars(state);
    let progress;
    let settlement = { firstClear: false, reward: 0 };
    if (state.mode === 'level') {
      progress = ProgressStore.update(saved => {
        settlement = GameEconomy.settleActionLevel(saved, state.levelParam);
        saved.stars.action[state.levelParam] = Math.max(stars, saved.stars.action[state.levelParam] || 0);
      });
      if (!progress) return showSaveFailure('已通关，进度和奶币尚未保存。', settleWin);
    }
    const milkCoin = progress?.milkCoin;
    const next = state.levelParam + 1;
    const canAdvance = progress && next <= ProgressStore.actionLevelsUnlocked(
      progress.endlessBest.wave, progress.actionCleared);
    const total = Math.floor(state.time);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    const rewardLine = state.mode === 'level'
      ? `<p class="result-reward">${settlement.firstClear ? '首次通关奖励' : '重复通关奖励（30%）'}：<strong>+${settlement.reward} 奶币</strong> · 奶币余额 ${milkCoin}</p>`
      : '';
    openOverlay(`
      <div class="result-card">
        <i class="reaction victory" aria-hidden="true"></i>
        <span class="eyebrow">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} 闯关成功 · ${levelFlow.encounter.title}</span>
        <h2>第 ${state.levelParam} 关通过！</h2>
        <p>用时 ${minutes} 分 ${seconds} 秒，击杀 ${state.kills} 只敌人，最高连击 ${state.combo.max}，达到 Lv.${state.level}。</p>
        <div class="star-goals">${chain ? '★' : '○'} 8 连击　${healthy ? '★' : '○'} 剩余生命 ≥ 60%</div>
        ${rewardLine}
        <div class="result-actions">
          ${canAdvance ? `<a id="nextActionLevel" class="primary-button" href="action.html?mode=level&level=${next}">下一关 · 第 ${next} 关</a>` : ''}
          <button id="retryButton" class="primary-button${canAdvance ? ' ghost' : ''}">再玩一次</button>
          <a class="primary-button ghost" href="action-levels.html">返回关卡选择</a>
        </div>
      </div>`);
    document.getElementById('retryButton').addEventListener('click', resetActionGame);
    if (canAdvance) {
      document.getElementById('nextActionLevel').addEventListener('click', () => {
        ProgressStore.update(saved => { saved.actionSelectedLevel = next; });
      });
    }
    sound('win');
  }

  function clearArena() {
    for (const enemy of state.enemies) enemy.el?.remove();
    for (const wave of state.shockwaves) wave.el.remove();
    enemyLayer.innerHTML = '';
    effectLayer.innerHTML = '';
    stage.querySelectorAll('.wave-announce').forEach(el => el.remove());
    stage.classList.remove('boss-phase2');

    state.enemies = [];
    state.shockwaves = [];
    state.boss = null;
    state.spawnQueue = [];
    clearEnemyShots();
    playerEl.classList.remove('hurt', 'invulnerable', 'flip', 'chilled');
  }

  function resetActionGame() {
    clearArena();
    state.splits = [];
    state.levelParam = levelParam;
    state.levelFlow = levelFlow;
    if (isTrial) setSeason(Math.floor((levelParam - 1) / 3));
    state.screenIndex = 0;
    state.screenCleared = false;
    state.levelPhase = 'combat';
    state.wave = 0;
    if (!levelFlow) setSeason(0);
    state.bossCount = 0;
    state.intermission = 0;
    state.kills = 0;
    state.combo = { count: 0, timer: 0, max: 0 };
    state.level = 1;
    state.xp = 0;
    state.pendingLevelUps = 0;
    state.upgradeDeadline = 0;
    state.ownedUpgrades = [];
    state.synergies.clear();
    state.rerolls = 1;
    state.upgradeChoices = [];
    state.time = 0;
    state.cameraX = 0;
    state.shake = 0;
    state.hitstop = 0;
    state.status = 'playing';
    state.stats = { ...DATA.player.baseStats };

    state.player = createPlayer(state.mode);

    // Re-apply persistent upgrade multipliers to stats after reset
    const rp = state.player;
    state.stats.maxHp = rp.maxHpBase;
    state.stats.attackDamageMul *= rp.persistentAttackDamageMul;
    state.stats.fireDamageMul *= rp.persistentDotDamageMul;
    state.stats.skillCooldownMul *= rp.persistentSkillCooldownMul;
    state.stats.fireCooldownMul *= rp.persistentSkillCooldownMul;
    state.stats.dashCooldownMul *= rp.persistentSkillCooldownMul;

    keys.clear();
    closeOverlay();
    updateSoundButton();
    if (state.levelFlow) {
      startScreen(0);
    } else {
      state.intermission = 1.5;
      stageLabel.textContent = '准备中';
    }
    renderUpgradeChips();
    renderHud();
  }

  function loseGame(tip) {
    if (state.status !== 'playing') return;
    state.status = 'lost';
    sound('lose');
    keys.clear();
    if (isTrial) {
      trialResult(false, tip);
      return;
    }
    if (state.mode === 'endless') {
      finishEndless(tip);
      return;
    }
    openOverlay(`
    <div class="result-card">
      <i class="reaction defeat" aria-hidden="true"></i>
      <h2>奶娃倒下了</h2>
      ${tip ? `<p class="defeat-tip">${tip}</p>` : ''}
      <p>到达第 ${Math.min(state.screenIndex + 1, state.levelFlow.screens.length)} 屏，击杀 ${state.kills} 只敌人，最高连击 ${state.combo.max}，达到 Lv.${state.level}。</p>
      <p class="result-reward muted">本局未获得奶币；通关关卡才能获得奶币奖励。</p>
      <div class="result-actions">
        <button id="retryButton" class="primary-button">重新挑战</button>
        ${state.levelPhase === 'boss' && DATA.trial.levels.includes(state.levelParam)
          ? `<a class="primary-button ghost" href="action.html?mode=duel&level=${state.levelParam}">首领练习</a>` : ''}
        <a class="primary-button ghost" href="action-levels.html">返回关卡选择</a>
      </div>
    </div>`);
    document.getElementById('retryButton').addEventListener('click', resetActionGame);
  }

  function pruneEffects() {
    while (effectLayer.childElementCount >= 40) {
      effectLayer.firstElementChild.remove();
    }
  }

  function spawnEffect(text, x, y, className, width) {
    pruneEffects();
    const el = document.createElement('div');
    el.className = className;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    if (width) el.style.width = `${width}px`;
    effectLayer.appendChild(el);
    const life = className.startsWith('damage-number') ? 700 : (className.startsWith('dash-ghost') ? 320 : (className.startsWith('run-dust') ? 340 : 900));
    setTimeout(() => el.remove(), life);
  }

  // 二段跳气流：起跳同帧在脚下生成两层向外扩散的空气环 + 四道向下张开的短气流。
  // 节点放在 effectLayer 且 z-index 低于敌人(2)/角色(3)，位置只在脚底下方，不遮挡角色、敌人与操作。
  function spawnJumpJet(p) {
    if (prefersReducedMotion()) return;
    pruneEffects();
    const el = document.createElement('div');
    el.className = 'jump-jet';
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y + 2}px`;
    for (const cls of ['jet-ring', 'jet-ring r2', 'jet-streak s1', 'jet-streak s2', 'jet-streak s3', 'jet-streak s4']) {
      const part = document.createElement('span');
      part.className = cls;
      el.appendChild(part);
    }
    effectLayer.appendChild(el);
    setTimeout(() => el.remove(), 520);
  }

  function syncEnemyElements() {
    const reduced = prefersReducedMotion();
    for (const enemy of state.enemies) {
      if (!enemy.el) {
        const el = document.createElement('div');
        el.className = `enemy ${enemy.type}`;
        el.style.width = `${72 * enemy.cfg.scale}px`;
        el.style.height = `${124 * enemy.cfg.scale}px`;
        el.innerHTML = `<div class="enemy-figure"><img src="${enemy.cfg.image}" alt="${enemy.cfg.name}"></div><div class="enemy-shield"><div></div></div><div class="enemy-hp"><div></div></div>`;
        enemy.el = el;
        enemyLayer.appendChild(el);
      }
      enemy.el.style.transform = `translate3d(${enemy.x}px, ${enemy.y}px, 0) translate(-50%, -100%)`;
      const windupRemaining = enemy.type === 'boss'
        ? Math.max(0, enemy.windup - enemy.actionTimer)
        : enemy.windup;
      // 首领保留最后 0.3 秒高亮；普通敌人全程显示渐强蓄力环，唐包/牛来等长前摇更易读。
      const windupTotal = enemy.type === 'boss' ? enemy.windup : (enemy.cfg.windup || 0.5);
      const windupRatio = windupTotal > 0 ? Math.max(0, Math.min(1, 1 - windupRemaining / windupTotal)) : 1;
      enemy.el.style.setProperty('--windup', windupRatio.toFixed(2));
      enemy.el.classList.toggle('windup', enemy.state === 'windup'
        && (enemy.type === 'boss' ? windupRemaining < 0.3 : true));
      enemy.el.classList.toggle('hurt', enemy.hurt > 0);
      enemy.el.classList.toggle('frozen', enemy.frozenUntil > state.time);
      enemy.el.classList.toggle('resonating', enemy.resonanceUntil > state.time);
      enemy.el.classList.toggle('healed', enemy.healedUntil > state.time);
      enemy.el.classList.toggle('buffed', !enemy.dying && enemy.hp > 0 && isEnemyBuffed(enemy));
      enemy.el.classList.toggle('throwing', enemy.throwUntil > state.time);
      enemy.el.classList.toggle('phase2', Boolean(enemy.phase2));
      enemy.el.classList.toggle('dying', enemy.dying > 0);
      enemy.el.style.opacity = enemy.dying > 0 ? String(Math.max(0, enemy.dying / 0.4)) : '1';
      enemy.el.querySelector('.enemy-hp > div').style.width = `${Math.max(0, enemy.hp / enemy.maxHp) * 100}%`;
      const hasShield = enemy.shield > 0 && enemy.hp > 0;
      enemy.el.classList.toggle('shielded', hasShield);
      const enemyShieldBar = enemy.el.querySelector('.enemy-shield');
      if (enemyShieldBar) {
        enemyShieldBar.style.display = hasShield ? 'block' : 'none';
        const shieldFill = enemyShieldBar.querySelector('div');
        if (shieldFill) shieldFill.style.width = `${Math.min(100, enemy.shield / Math.max(1, enemy.maxShield) * 100)}%`;
      }
      if (enemy.type === 'boss') {
        enemy.el.classList.toggle('phase2', enemy.phase2);
        enemy.el.classList.toggle('charging', enemy.state === 'charge');
      }
      if (enemy.cfg.art) {
        const throwing = enemy.plan?.kind === 'berry' && enemy.actionTimer >= enemy.windup * .36;
        const frame = throwing || enemy.state === 'cast' || enemy.state === 'charge' ? '-cast'
          : enemy.state === 'windup' ? '-ready' : '';
        if (enemy.el.dataset.frame !== frame) {
          enemy.el.dataset.frame = frame;
          enemy.el.classList.add('guardian');
          enemy.el.querySelector('img').src = 'assets/guardians/' + enemy.cfg.art + frame + '.webp';
        }
      }
      enemy.el.classList.toggle('flip', enemy.type === 'boss' && (enemy.cfg.art ? enemy.facing > 0 : enemy.facing < 0));
      const recoil = Pose
        ? Pose.hitRecoil(
            enemy.hitAt === undefined ? -1 : state.time - enemy.hitAt,
            enemy.hitPower || 0,
            enemy.hitDir || 1,
            { resist: enemy.cfg.knockbackResist, reducedMotion: reduced }
          )
        : { active: false, dx: 0, rot: 0, sx: 1, sy: 1 };
      enemy.el.style.setProperty('--hit-dx', `${recoil.dx.toFixed(2)}px`);
      enemy.el.style.setProperty('--hit-rot', `${recoil.rot.toFixed(2)}deg`);
      enemy.el.style.setProperty('--hit-sx', recoil.sx.toFixed(3));
      enemy.el.style.setProperty('--hit-sy', recoil.sy.toFixed(3));
      enemy.el.classList.toggle('hit', recoil.active);
      enemy.el.classList.toggle('hit-heavy', recoil.active && (enemy.hitPower || 0) >= 0.9);
    }
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0 && enemy.dying <= 0) {
        enemy.el?.remove();
        enemy.el = null;
      }
    }
    state.enemies = state.enemies.filter(enemy => !(enemy.hp <= 0 && enemy.dying <= 0));
  }

  function announceWave(text) {
    state.lastAnnouncement = text;
    stage.querySelectorAll('.wave-announce').forEach(el => el.remove());
    const el = document.createElement('div');
    el.className = 'wave-announce';
    el.textContent = text;
    stage.appendChild(el);
    setTimeout(() => el.remove(), 1600);
  }

  function showFeature(index) {
    const f = state.feature = Logic.chapterFeature(state.levelFlow, index);
    featureEl.hidden = !f;
    if (!f) return;
    featureEl.dataset.season = f.season;
    featureEl.style.left = f.x + 'px';
    featureEl.style.top = f.y + 'px';
    featureEl.querySelector('img').src = 'assets/guardians/' + f.season + '.webp';
    featureEl.querySelector('span').textContent = f.label;
    featureEl.title = f.hint;
  }

  function useFeature(trigger, boxes) {
    const f = state.feature;
    const p = state.player;
    if (!Logic.featureContact(f, p, trigger, boxes)) return;
    if (trigger === 'walk' && p.hp >= state.stats.maxHp) return;
    f.used = true;
    featureEl.hidden = true;
    if (trigger === 'walk') {
      const amount = Math.min(state.stats.maxHp - p.hp, f.heal);
      healPlayer(amount);
      spawnEffect('+' + Math.ceil(amount), p.x, p.y - 145, 'combat-text heal');
    } else if (trigger === 'fire') {
      clearEnemyShots();
      for (const enemy of state.enemies) {
        if (enemy.hp > 0) enemy.frozenUntil = state.time + f.seconds;
      }
      spawnEffect('冰封', f.x, f.y - 126, 'combat-text shield');
    } else {
      const dash = trigger === 'dash';
      if (dash) p.dashReadyAt = state.time;
      else clearEnemyShots();
      const x = dash ? p.x + p.facing * f.range / 2 : f.x;
      const range = dash ? f.range : f.range * 2;
      const burst = { x: x - range / 2, y: f.y - 138, w: range, h: 138 };
      for (const enemy of state.enemies) {
        const width = 68 * enemy.cfg.scale;
        const height = enemyBodyHeight(enemy);
        if (enemy.hp <= 0 || !Logic.rectsOverlap(burst, { x: enemy.x - width / 2, y: enemy.y - height, w: width, h: height })) continue;
        damageEnemy(enemy, f.damage, 40, Math.sign(enemy.x - p.x) || p.facing, false, 'ranged');
      }
      spawnEffect('', x, f.y - 42, 'garden-burst ' + f.season, range);
      spawnEffect(dash ? '枫刃 · 冲刺恢复' : '莲浪', p.x, p.y - 155, 'combat-text sonic');
    }
    sound('jump');
  }

  function startScreen(index) {
    showFeature(index);
    state.screenIndex = index;
    state.screenCleared = false;
    state.levelPhase = 'combat';
    clearEnemyShots();
    state.spawnQueue = [];
    const screen = state.levelFlow.screens[index];
    const boundary = (index + 1) * DATA.level.screenWidth;
    // 关卡配置可指定更慢的出兵节奏（第 1 关 2.0s / 0.9s），未指定沿用全局配置。
    const pacing = state.levelFlow.pacing || DATA.level;
    if (screen.boss) {
      state.levelPhase = 'boss';
      stageLabel.textContent = mode === 'rush' ? `连战 ${state.splits.length + 1} / 4`
        : mode === 'duel' ? '首领练习' : state.levelFlow.encounter.title;
      state.spawnQueue = [{ boss: true, at: state.time + pacing.batchDelay }];
      return;
    }
    let offset = 0;
    screen.batches.forEach(batch => {
      batch.forEach((type, i) => {
        state.spawnQueue.push({
          type,
          x: boundary + DATA.level.spawnOffset + i * DATA.level.spawnSpacing,
          at: state.time + pacing.spawnInterval + offset + i * pacing.spawnInterval
        });
      });
      offset += pacing.batchDelay;
    });
    state.spawnQueue.sort((a, b) => a.at - b.at);
    stageLabel.textContent = `第 ${index + 1} / ${state.levelFlow.screens.length - 1} 段`;
  }

  function pickWeightedType(types, weights, random) {
    const weightOf = type => Math.max(0, Number(weights[type]) || 1);
    const total = types.reduce((sum, type) => sum + weightOf(type), 0);
    if (total <= 0) return types[types.length - 1];
    let roll = random() * total;
    for (const type of types) {
      roll -= weightOf(type);
      if (roll < 0) return type;
    }
    return types[types.length - 1];
  }

  function startWave(wave) {
    state.wave = wave;
    const index = Math.floor((wave - 1) / DATA.endless.eliteEvery) % DATA.level.chapters.length;
    if (seasonIndex !== index) setSeason(index);
    state.intermission = 0;
    const cfg = Logic.waveConfig(wave, state.bossCount);
    const types = ['basic', 'cone', 'bucket', 'runner'];
    if (wave >= 2) types.push('spitter');
    if (wave >= 3) types.push('brute');
    const weights = DATA.endless.spawnWeights || {};
    const maxBrutes = Math.max(0, Number(DATA.endless.maxBrutePerWave ?? 2));
    const nonBruteTypes = types.filter(type => type !== 'brute');
    let brutes = 0;
    for (let i = 0; i < cfg.count; i++) {
      let type = pickWeightedType(types, weights, Math.random);
      if (type === 'brute' && brutes >= maxBrutes) {
        type = pickWeightedType(nonBruteTypes, weights, Math.random);
      }
      if (type === 'brute') brutes += 1;
      spawnEnemy(type, DATA.arena.width + 80 + i * 70, Logic.scaleEnemy(DATA.enemies[type], cfg));
    }
    if (cfg.hasElite) {
      spawnEnemy('elite', DATA.arena.width + 120, Logic.scaleEnemy(DATA.enemies.elite, cfg));
    }
    if (cfg.hasBoss) {
      const boss = spawnBoss();
      boss.hp = cfg.bossHp;
      boss.maxHp = cfg.bossHp;
      state.bossCount += 1;
    }
    stageLabel.textContent = `第 ${wave} 波`;
    announceWave((wave - 1) % DATA.endless.eliteEvery === 0
      ? `${DATA.level.chapters[index].name} · 第 ${wave} 波` : `第 ${wave} 波`);
  }

  function updateEndless(dt) {
    if (state.intermission > 0) {
      state.intermission -= dt;
      if (state.intermission <= 0) startWave(state.wave + 1);
      return;
    }
    if (!state.enemies.some(enemy => enemy.hp > 0)) {
      healPlayer(state.stats.maxHp * DATA.endless.healRatio);
      state.intermission = DATA.endless.rest;
    }
  }

  function finishEndless(tip) {
    const previousBest = ProgressStore.load().endlessBest.wave;
    const newRecord = state.wave > previousBest;
    if (newRecord) {
      const updated = ProgressStore.update(saved => {
        saved.endlessBest = {
          wave: state.wave,
          kills: state.kills,
          date: new Date().toISOString().slice(0, 10)
        };
      });
      if (!updated) return showSaveFailure('无尽新纪录尚未保存。', () => finishEndless(tip));
    }
    const milestone = Logic.endlessMilestone(state.wave);
    openOverlay(`
      <div class="result-card">
        <i class="reaction ${newRecord ? 'victory' : 'defeat'}" aria-hidden="true"></i>
        <span class="eyebrow">无尽模式</span>
        <h2>${newRecord ? '新纪录！' : '挑战结束'}</h2>
        ${tip ? `<p class="defeat-tip">${tip}</p>` : ''}
        <p>坚持到第 ${state.wave} 波，击杀 ${state.kills} 只敌人，最高连击 ${state.combo.max}，达到 Lv.${state.level}。</p>
        ${milestone ? `<p class="result-reward">无尽里程碑：<strong>${milestone.name}</strong>（第 ${milestone.wave} 波）</p>` : ''}
        <p class="result-reward muted">无尽模式不产出奶币；通关闯关关卡才能获得奶币。</p>
        <div class="result-actions">
          <button id="retryButton" class="primary-button">再来一局</button>
          <a class="primary-button ghost" href="index.html">返回主菜单</a>
        </div>
      </div>`);
    document.getElementById('retryButton').addEventListener('click', resetActionGame);
  }

  function updateLevelFlow() {
    const p = state.player;
    const screens = state.levelFlow.screens;
    const boundary = (state.screenIndex + 1) * DATA.level.screenWidth;

    if (state.levelPhase !== 'advance') {
      const screenStart = state.screenIndex * DATA.level.screenWidth;
      p.x = Math.max(p.x, screenStart + DATA.level.edgeMargin);
      p.x = Math.min(p.x, boundary - DATA.level.rightMargin);
    }

    while (state.spawnQueue.length && state.spawnQueue[0].at <= state.time) {
      const next = state.spawnQueue.shift();
      if (next.boss) spawnBoss();
      else spawnEnemy(next.type, next.x);
    }

    if (state.levelPhase === 'advance') {
      if (state.screenIndex < screens.length - 1 && p.x >= boundary + DATA.level.edgeMargin) {
        startScreen(state.screenIndex + 1);
      }
      return;
    }

    // Only combat screens advance on a wipe. The win check needs levelPhase to
    // stay 'boss' until the boss dies, and the boss is often the last enemy.
    if (state.levelPhase !== 'combat') return;

    if (!state.spawnQueue.length && !state.enemies.some(enemy => enemy.hp > 0)) {
      state.screenCleared = true;
      state.levelPhase = 'advance';
      // 清完一段战斗屏回复 20% 最大生命，只在离开 combat 进入 advance 时结算一次。
      const clearHeal = DATA.level.clearHealRatio;
      if (clearHeal > 0) healPlayer(state.stats.maxHp * clearHeal);
      if (state.screenIndex === screens.length - 2) {
        stageLabel.textContent = '前往' + state.levelFlow.guardian.name;
        announceWave('前方就是' + state.levelFlow.guardian.name);
      } else {
        stageLabel.textContent = '本段清空，继续前进';
        announceWave('本段清空，继续前进');
      }
    }
  }

  function updateCamera(dt) {
    if (state.mode === 'endless') {
      state.cameraX = 0;
      return;
    }
    const target = state.levelPhase === 'advance'
      ? Logic.clampCamera(state.player.x - DATA.arena.width / 2, state.worldWidth, DATA.arena.width)
      : Logic.clampCamera(state.screenIndex * DATA.level.screenWidth, state.worldWidth, DATA.arena.width);
    state.cameraX += (target - state.cameraX) * Math.min(1, dt * 8);
  }

  function update(dt) {
    state.time += dt;
    state.shake = Math.max(0, state.shake - dt * 1.4);
    if (state.combo.timer > 0) {
      state.combo.timer -= dt;
      if (state.combo.timer <= 0) state.combo.count = 0;
    }
    if (state.hitstop > 0) {
      state.hitstop -= dt;
      renderHud();
      return;
    }
    if (state.status === 'playing' && touchHeld.get('KeyJ')) tryAttack();
    updatePlayer(dt);
    useFeature('walk');
    // Auto heal from egg upgrade
    if (state.player.autoHealPerSec > 0 && state.status === 'playing') {
      state.player.hp = Math.min(state.stats.maxHp,
        state.player.hp + state.player.autoHealPerSec * dt);
    }
    updatePlayerAction(dt);
    if (state.status === 'playing' && state.pendingLevelUps > 0 && state.upgradeDeadline
        && (!state.player.action || state.time >= state.upgradeDeadline)) {
      openUpgrade();
    }
    if (state.levelFlow) updateLevelFlow();
    else updateEndless(dt);
    updateEnemySupport(dt);
    updateEnemyShots(dt);
    for (const enemy of [...state.enemies]) {
      if (enemy.type === 'boss') updateBoss(enemy, dt);
      else updateEnemy(enemy, dt);
    }
    updateShockwaves(dt);
    syncEnemyElements();
    if (state.levelFlow && state.levelPhase === 'boss' && state.status === 'playing') {
      const bossDead = state.boss?.dead || (state.boss && state.boss.hp <= 0 && state.boss.dying <= 0);
      if (bossDead) {
        state.levelPhase = 'cleared';
        winLevel();
      }
    }
    updateCamera(dt);
    renderHud();
  }

  function setHudText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  let drawnPlan = null;
  function renderSignature(boss) {
    const plan = boss.plan;
    const interval = plan.interval || 0;
    const first = boss.releases === 0;
    const duration = first ? plan.windup : interval;
    const left = plan.windup + boss.releases * interval - boss.actionTimer;
    const recovery = boss.actionTimer - plan.windup - (plan.count - 1) * interval;
    const ratio = boss.actionResolved
      ? Math.max(0, 1 - recovery / DATA.boss.counterDuration)
      : 1 - left / duration;
    bossCue.hidden = false;
    bossCue.dataset.counter = String(boss.actionResolved);
    bossCue.style.setProperty('--cast', ratio);
    const number = plan.count > 1 ? ' ' + (boss.releases + 1) + '/' + plan.count : '';
    const counter = plan.kind === 'tide' ? '跳过末浪 · 反击 +35%' : '反击！伤害 +35%';
    setHudText(bossCue, boss.actionResolved ? counter : plan.title + number + ' · ' + plan.cue);
    bossZones.hidden = recovery > .32 || !plan.zones.length;
    if (bossZones.hidden) return;
    if (plan !== drawnPlan) {
      drawnPlan = plan;
      bossZones.dataset.kind = plan.kind;
      bossZones.style.top = DATA.arena.groundY + 'px';
      bossZones.innerHTML = plan.zones.map(z =>
        `<div class="cast-zone${z.safe ? ' safe' : ''}" style="left:${z.left}px;width:${z.right - z.left}px;--dx:${boss.actionStartX - (z.x || 0)}px"><i></i></div>`
      ).join('');
    }
    const t = Math.min(1, boss.actionTimer / plan.windup);
    bossZones.style.setProperty('--cast', t);
    if (plan.kind === 'berry') {
      const flight = Math.max(0, (t - .36) / .64);
      bossZones.style.setProperty('--flight', flight);
      bossZones.style.setProperty('--lift', (-130 * (1 - flight) - 210 * Math.sin(flight * Math.PI)) + 'px');
    }
    bossZones.classList.toggle('impact', boss.actionResolved);
  }

  function renderBossWarning(boss) {
    if (boss?.hp > 0 && boss.plan) {
      bossPath.hidden = true;
      renderSignature(boss);
      return;
    }
    bossZones.hidden = true;
    bossCue.dataset.counter = 'false';
    const cue = boss && Logic.bossWarning(boss, bossBounds());
    if (!cue) {
      if (!bossCue.hidden) bossCue.hidden = true;
      if (!bossPath.hidden) bossPath.hidden = true;
      return;
    }
    bossCue.hidden = false;
    setHudText(bossCue, bossCues[cue.action]);
    bossCue.style.setProperty('--cast', cue.ratio);
    bossPath.hidden = !cue.width;
    if (cue.width) {
      bossPath.dataset.action = cue.action;
      bossPath.style.left = `${cue.left}px`;
      bossPath.style.top = `${DATA.arena.groundY}px`;
      bossPath.style.width = `${cue.width}px`;
      bossPath.style.setProperty('--direction', boss.facing);
      bossPath.style.setProperty('--cast', cue.ratio);
    }
  }

  function renderHud() {
    const p = state.player;
    hpFill.style.width = `${Math.max(0, p.hp / state.stats.maxHp) * 100}%`;
    setHudText(hpText, `${Math.max(0, Math.ceil(p.hp))} / ${state.stats.maxHp}`);
    if (p.maxShield > 0) {
      shieldTrack.hidden = false;
      shieldFill.style.width = `${Math.max(0, p.shield / p.maxShield) * 100}%`;
      setHudText(shieldText, `护盾 ${Math.max(0, Math.ceil(p.shield))} / ${p.maxShield}`);
    } else {
      shieldTrack.hidden = true;
    }
    setHudText(levelText, isTrial ? Logic.trialTime(Math.floor(state.time * 1000)) : `Lv.${state.level}`);
    const progress = isTrial ? state.splits.length / DATA.trial.levels.length : state.xp / Logic.xpToNext(state.level);
    xpFill.style.width = `${Math.min(1, progress) * 100}%`;
    setHudText(comboText, state.combo.count > 1 ? `${state.combo.count} 连击` : '');
    comboText.classList.toggle('show', state.combo.count > 1);
    playerEl.classList.toggle('slowed', state.time < p.slowUntil);
    playerEl.classList.toggle('chilled', Boolean(state.boss && state.boss.chill > 0));
    renderBossWarning(state.boss);
    if (state.boss && state.boss.hp > 0) {
      bossBar.classList.add('visible');
      const frost = state.boss.ward && state.boss.shield > 0;
      const chill = state.boss.chill;
      const armor = frost ? ' · 冰甲 ' + Math.ceil(state.boss.shield) : state.boss.phase2 ? ' · 狂暴' : '';
      const warning = chill ? '　积寒×' + chill + ' 躲红区驱寒' : frost ? '　躲开红区可破冰' : '';
      setHudText(bossName, state.boss.cfg.name + armor + warning);
      wardFill.style.width = frost ? Math.min(1, state.boss.shield / state.boss.ward) * 100 + '%' : '0%';
      bossFill.style.width = `${Math.max(0, state.boss.hp / state.boss.maxHp) * 100}%`;
    } else {
      bossBar.classList.remove('visible');
    }
    updateSkillHud();
  }

  function render() {
    const shakeX = !prefersReducedMotion() && state.shake > 0 ? (Math.random() - 0.5) * state.shake * 26 : 0;
    world.style.transform = `translate3d(${-state.cameraX + shakeX}px, 0, 0)`;
    // 14% overscan reserves 2% at either edge for camera shake.
    const travel = state.worldWidth - DATA.arena.width;
    const pan = travel ? state.cameraX / travel : 0.5;
    const offset = DATA.arena.width * (0.02 + 0.10 * pan);
    landscape.style.transform = `translate3d(${-offset + shakeX * 0.4}px, 0, 0)`;
    const p = state.player;
    if (controlRects.length && !isTouchEditing()) {
      const body = { x: p.x - state.cameraX - 52, y: p.y - 132, w: 104, h: 132 };
      for (const rect of controlRects) {
        rect.el.classList.toggle('over-player', Logic.rectsOverlap(rect, body));
      }
    }
    playerEl.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -100%)`;
    playerEl.classList.toggle('flip', p.facing < 0);
    playerEl.classList.toggle('invulnerable', state.time < p.invulnUntil || state.time < p.dashIframesUntil);
    const combatRange = DATA.player.pose?.combatRange || 300;
    const inCombat = state.enemies.some(enemy => enemy.hp > 0 && Math.abs(enemy.x - p.x) <= combatRange);
    const pose = Pose
      ? Pose.poseFor({
          action: p.action,
          actionTimer: p.actionTimer,
          comboIndex: p.comboIndex,
          onGround: p.onGround,
          vy: p.vy,
          moving: Boolean(p.moving),
          runPhase: p.runPhase || 0,
          runBlend: p.runBlend || 0,
          runSpeedNorm: p.runSpeedNorm || 1,
          runTurn: p.runTurn || 0,
          landTimer: p.landTimer || 0,
          airJumpTimer: p.airJumpTimer,
          time: state.time,
          hurt: state.time < (p.hurtUntil || 0),
          hurtRemaining: (p.hurtUntil || 0) - state.time,
          dead: state.status === 'lost',
          reducedMotion: prefersReducedMotion(),
          combat: inCombat
        })
      : { pose: 'idle', stage: 'loop', frame: 'idle', rigX: 0, rigY: 0, bodyRot: 0, hipRot: 0, bodySX: 1, bodySY: 1 };
    playerEl.dataset.pose = pose.pose;
    playerEl.dataset.stage = pose.stage;
    playerEl.dataset.frame = pose.frame;
    const frameSrc = POSE_FRAMES[pose.frame] || POSE_FRAMES.idle;
    if (frameSrc !== currentSpriteSrc) {
      currentSpriteSrc = frameSrc;
      playerSprite.src = frameSrc;
    }
    const ps = playerEl.style;
    ps.setProperty('--rig-x', `${pose.rigX.toFixed(2)}px`);
    ps.setProperty('--rig-y', `${pose.rigY.toFixed(2)}px`);
    ps.setProperty('--body-rot', `${pose.bodyRot.toFixed(2)}deg`);
    ps.setProperty('--hip-rot', `${(pose.hipRot || 0).toFixed(2)}deg`);
    ps.setProperty('--body-sx', pose.bodySX.toFixed(3));
    ps.setProperty('--body-sy', pose.bodySY.toFixed(3));
    const bounceRange = Math.max(1, Number(DATA.player.pose?.runBounce) || 6);
    const lift = Math.min(1, Math.max(0, -pose.rigY / bounceRange));
    ps.setProperty('--shadow-s', (1 - lift * 0.18).toFixed(3));
    ps.setProperty('--shadow-o', (0.3 - lift * 0.12).toFixed(3));
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (state.status === 'playing') update(dt);
    render();
    SeasonMusic.sync(audioContext, state.sound && state.status === 'playing',
      seasonIndex, Boolean(state.boss && state.boss.hp > 0));
    requestAnimationFrame(frame);
  }

  function updateSoundButton() {
    if (naikangEntranceAudio) naikangEntranceAudio.muted = !state.sound;
    document.getElementById('soundButton').textContent = state.sound ? '声音开' : '声音关';
  }

  function buildJournal() {
    const owned = new Set(state.ownedUpgrades);
    const list = DATA.synergies.map(link => {
      const active = state.synergies.has(link.id);
      const pair = link.pair.map(id => {
        const name = DATA.upgrades.find(up => up.id === id).name;
        return `<span class="${owned.has(id) ? 'owned' : ''}"><i class="perk ${id}" aria-hidden="true"></i>${name}</span>`;
      });
      return `<li class="${active ? 'active' : ''}">
        <div>${pair.join(' + ')}</div>
        <strong>${active ? '已激活 · ' : ''}${link.name}</strong>${link.desc}
      </li>`;
    });
    return `<details class="journal">
      <summary tabindex="0">本局搭配 · 已激活 ${state.synergies.size} / ${DATA.synergies.length}</summary>
      <ul>${list.join('')}</ul>
    </details>`;
  }

  function openPauseOverlay() {
    openOverlay(`
      <div class="result-card">
        <i class="reaction rest" aria-hidden="true"></i>
        <h2>游戏已暂停</h2>
        ${isTrial ? `<p>擂台使用统一能力，暂停和休整期间停止计时。<br>${state.levelFlow.guardian.name} · ${state.levelFlow.guardian.tip}</p>` : state.levelFlow ? `<p>${state.levelFlow.chapter.feature.label} · ${state.levelFlow.chapter.feature.hint}</p><p>${state.levelFlow.guardian.name} · ${state.levelFlow.guardian.tip}</p>` : ''}
        <div class="result-actions">
          <button id="resumeButton" class="primary-button">继续游戏</button>
          <button id="pauseHelp" class="primary-button ghost">玩法说明</button>
          <button id="pauseRestart" class="primary-button ghost">重新开始</button>
          <a class="primary-button ghost" href="index.html">返回主菜单</a>
        </div>
        ${isTrial ? trialSplits() : buildJournal()}
        <button class="music-toggle" id="musicToggle" type="button"></button>
        <small>Esc 或 P 继续</small>
      </div>`);
    SeasonMusic.bind(document.getElementById('musicToggle'));
    document.getElementById('resumeButton').addEventListener('click', resumeGame);
    document.getElementById('pauseHelp').addEventListener('click', showHelp);
    document.getElementById('pauseRestart').addEventListener('click', resetActionGame);
  }

  function togglePause() {
    if (state.status === 'playing') {
      state.status = 'paused';
      keys.clear();
      openPauseOverlay();
    } else if (state.status === 'paused') {
      resumeGame();
    }
  }

  function resumeGame() {
    if (state.status !== 'paused') return;
    state.status = 'playing';
    closeOverlay();
  }

  function showHelp() {
    state.status = 'paused';
    keys.clear();
    openOverlay(`
      <div class="result-card help-card">
        <button type="button" class="help-close" id="helpCloseTop" aria-label="关闭玩法说明">×</button>
        <div class="help-head">
          <span class="eyebrow">玩法说明</span>
          <h2>奶家人的奇妙冒险</h2>
        </div>
        <div class="help-scroll">
          <div class="help-sections">
            <section><h3>键位与连招</h3><p>A/D 或方向键移动，空格跳跃（获得二段跳后可再跳一次），J 挥拳三连（普攻）；空中 ↓+J 或下落阶段按 J 才是跳劈，上升段按 J 为短前冲轻拳。K 重击，L 音波，Shift 冲刺，Esc / P 暂停。普攻/重击/音波命中后可立刻按 Shift 取消后摇；连击达到 10 / 25 层时直接伤害额外 +10% / +20%。</p></section>
            <section><h3>手机横屏与触控</h3><p>手机进入对局会自动切换并保持横屏：左下是移动、跳跃、冲刺，右下是普攻、重击、音波，按住普攻可自动连招。点右上角「设置」可在方向键与虚拟摇杆之间切换；设置中直接拖动按钮即可自由摆放位置，点选某个按钮后可单独调节它的大小与透明度。</p></section>
            <section><h3>构筑与首领</h3><p>击杀敌人获得经验，升级时三选一强化（正在出招时会在收招后弹出，最长等待 0.6 秒）。每局可换一批（R），凑齐搭配后自动生效，在暂停菜单查看。强化池含护盾、暴击、破盾、首领克星与共振易伤，共 8 组搭配。闯关模式逐段清怪后挑战本章首领。首领蓄力时减伤，收招后攻击可多打 35% 伤害。无尽模式波次无限增强，每 5 波精英、每 10 波奶康。</p></section>
            <section><h3>四季擂台与积寒</h3><p>四季擂台使用固定能力，不给奶币或星星。一命四战保留生命与护盾，场间可以回血或加攻。冬章奶康半血时披上冰甲。连续被红区招式击中会积寒，最多两层，每层让下一次红区伤害提高 15% / 35% / 25%（第 10～12 关）。躲开一次即可清除，还会削弱冰甲。</p></section>
            <section><h3>敌方机制</h3><p>豆脚被近战击倒会减速奶娃（远程击杀不触发）；奶豆治疗、肥嘟嘟加攻、牛来套盾附近敌人；噜噜投掷橘子；唐包降智光环持续扣血且无视受击无敌帧；咕咕嘎嘎半血后转近战狂暴；奶康发射降维子弹（可起跳躲避）并召唤援军。</p></section>
            <section><h3>奶币与强化</h3><p>通关闯关关卡可获得奶币：首次通关全额，重复通关 30%；失败或无尽模式不产出奶币。奶币只能在主菜单的「强化奶娃」中用于永久强化，与局内资源互不通用。</p></section>
          </div>
        </div>
        <div class="result-actions help-footer"><button id="helpClose" class="primary-button">知道了</button></div>
      </div>`);
    const dismiss = () => {
      if (dismissHelp !== dismiss) return;
      dismissHelp = null;
      openPauseOverlay();
    };
    dismissHelp = dismiss;
    document.getElementById('helpClose').addEventListener('click', dismiss);
    document.getElementById('helpCloseTop').addEventListener('click', dismiss);
  }

  const GAME_KEYS = new Set(['KeyA', 'KeyD', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'Space', 'KeyJ', 'KeyK', 'KeyL', 'ShiftLeft', 'ShiftRight', 'KeyP', 'Escape']);
  window.addEventListener('keydown', event => {
    if (touchSettingsPanel && touchSettingsPanel.classList.contains('visible')) {
      if (event.code === 'Escape') {
        event.preventDefault();
        closeTouchSettings();
      }
      return;
    }
    const overlayOpen = overlay.classList.contains('visible');
    const interactive = event.target && typeof event.target.closest === 'function'
      && event.target.closest('button, a, input, select, textarea');
    // 弹窗内焦点在按钮/链接上时，不拦截空格/回车，保证可以键盘确认。
    if (overlayOpen && interactive && (event.code === 'Space' || event.code === 'Enter')) return;
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    initAudio();
    if (event.code === 'Escape' || event.code === 'KeyP') {
      // 帮助弹窗是暂停菜单的下一层：Esc / P 只退回暂停菜单，不直接恢复对局。
      if (dismissHelp) {
        dismissHelp();
        return;
      }
      if (state.status === 'playing' || state.status === 'paused') togglePause();
      return;
    }
    if (state.status === 'upgrading') {
      if (event.code === 'KeyR') rerollUpgrades();
      if (['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
        const index = Number(event.code.slice(-1)) - 1;
        const id = state.upgradeChoices[index];
        if (id) pickUpgrade(id);
      }
      return;
    }
    if (state.status !== 'playing') return;
    keys.add(event.code);
    if (event.code === 'Space') state.player.jumpBuffer = DATA.player.jumpBuffer;
    else if (event.code === 'KeyJ') tryAttack();
    else if (event.code === 'KeyK') tryHeavy();
    else if (event.code === 'KeyL') tryFire();
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') tryDash();
  });
  window.addEventListener('keyup', event => {
    keys.delete(event.code);
  });
  document.querySelectorAll('[data-touch]').forEach(button => {
    const code = button.dataset.touch;
    button.addEventListener('pointerdown', event => {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      if (typeof button.setPointerCapture === 'function') {
        try { button.setPointerCapture(event.pointerId); } catch {}
      }
      if (isTouchEditing()) {
        beginTouchDrag(code, event.clientX, event.clientY, event.pointerId);
        return;
      }
      initAudio();
      button.classList.add('pressed');
      pressTouch(code, event.pointerId);
    });
    const end = event => {
      if (controlDrag && controlDrag.id === code && (controlDrag.pointerId === null || controlDrag.pointerId === event.pointerId)) {
        endTouchDrag(event.pointerId);
        return;
      }
      if (touchPointers.get(event.pointerId) !== code) return;
      button.classList.remove('pressed');
      releaseTouch(event.pointerId);
    };
    button.addEventListener('pointerup', end);
    button.addEventListener('pointercancel', end);
    button.addEventListener('lostpointercapture', end);
    button.addEventListener('contextmenu', event => event.preventDefault());
  });

  if (joystickEl) {
    const moveJoystick = event => {
      if (controlDrag && controlDrag.id === 'Joystick' && (controlDrag.pointerId === null || controlDrag.pointerId === event.pointerId)) {
        event.preventDefault();
        moveTouchDrag(event.clientX, event.clientY, event.pointerId);
        return;
      }
      if (joystickState.pointerId !== event.pointerId) return;
      event.preventDefault();
      setJoystickAxis(joystickAxisFromEvent(event), true);
    };
    const endJoystick = event => {
      if (controlDrag && controlDrag.id === 'Joystick' && (controlDrag.pointerId === null || controlDrag.pointerId === event.pointerId)) {
        endTouchDrag(event.pointerId);
        return;
      }
      if (joystickState.pointerId !== event.pointerId) return;
      resetJoystick();
    };
    joystickEl.addEventListener('pointerdown', event => {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      if (typeof joystickEl.setPointerCapture === 'function') {
        try { joystickEl.setPointerCapture(event.pointerId); } catch {}
      }
      if (isTouchEditing()) {
        beginTouchDrag('Joystick', event.clientX, event.clientY, event.pointerId);
        return;
      }
      initAudio();
      joystickState.pointerId = event.pointerId;
      setJoystickAxis(joystickAxisFromEvent(event), true);
    });
    joystickEl.addEventListener('pointermove', moveJoystick);
    joystickEl.addEventListener('pointerup', endJoystick);
    joystickEl.addEventListener('pointercancel', endJoystick);
    joystickEl.addEventListener('lostpointercapture', endJoystick);
    joystickEl.addEventListener('contextmenu', event => event.preventDefault());
  }

  // 拖拽中指针离开按钮（或未成功捕获）时仍可在窗口层继续拖动并收尾。
  window.addEventListener('pointermove', event => {
    if (!controlDrag || controlDrag.pointerId === null || controlDrag.pointerId !== event.pointerId) return;
    event.preventDefault();
    moveTouchDrag(event.clientX, event.clientY, event.pointerId);
  }, { passive: false });
  window.addEventListener('pointerup', event => {
    if (controlDrag && controlDrag.pointerId === event.pointerId) endTouchDrag(event.pointerId);
  });
  window.addEventListener('pointercancel', event => {
    if (controlDrag && controlDrag.pointerId === event.pointerId) endTouchDrag(event.pointerId);
  });

  if (touchSettingsPanel) {
    touchSettingsPanel.addEventListener('click', event => {
      // 点击遮罩空白处取消选中（不关闭编辑模式，避免拖动时误退出）
      if (event.target === touchSettingsPanel) selectTouchControl(null);
    });
  }
  document.getElementById('touchSettingsButton')?.addEventListener('click', openTouchSettings);
  document.getElementById('touchSettingsDone')?.addEventListener('click', closeTouchSettings);
  document.getElementById('touchSettingsReset')?.addEventListener('click', () => {
    resetTouchSettings();
  });
  document.querySelectorAll('[data-dir-mode]').forEach(button => {
    button.addEventListener('click', () => saveTouchSettings({ dirMode: button.dataset.dirMode }));
  });
  document.querySelectorAll('[data-ts]').forEach(input => {
    const key = input.dataset.ts;
    const update = () => {
      if (!selectedControlId) return;
      saveTouchSettings({ buttons: { [selectedControlId]: { [key]: Number(input.value) } } });
    };
    input.addEventListener('input', update);
    input.addEventListener('change', update);
  });

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => {
    if (Orientation && typeof Orientation.sync === 'function') Orientation.sync();
    resize();
    setTimeout(resize, 160);
    setTimeout(resize, 360);
  });
  function pauseOnBlur() {
    keys.clear();
    if (state.status === 'playing') togglePause();
  }
  window.addEventListener('blur', pauseOnBlur);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseOnBlur();
  });
  window.addEventListener('pointerdown', initAudio);

  // 帮助弹窗允许点击遮罩退回暂停菜单（不会误触恢复对局；升级/结算弹窗不支持点外关闭）。
  overlay.addEventListener('click', event => {
    if (event.target === overlay && dismissHelp) dismissHelp();
  });

  document.getElementById('soundButton').addEventListener('click', () => {
    state.sound = !state.sound;
    SeasonMusic.saveSound(state.sound);
    updateSoundButton();
  });
  document.getElementById('pauseButton').addEventListener('click', togglePause);
  updateSoundButton();

  let seasonIndex;
  function setSeason(index) {
    const chapter = DATA.level.chapters[index];
    seasonIndex = index;
    document.body.style.setProperty('--chapter-art', `url("../${chapter.image}")`);
    weather.dataset.season = chapter.season;
  }
  setSeason(levelFlow ? Math.floor((levelParam - 1) / 3) : 0);
  for (let i = 0; i < 12; i++) {
    const mote = document.createElement('i');
    mote.style.left = `${(i * 37) % 104}%`;
    mote.style.animationDelay = `-${i * 1.7}s`;
    mote.style.animationDuration = `${8 + (i * 3) % 7}s`;
    weather.appendChild(mote);
  }
  // Alternate mirrored strips to join the road at matching pixels.
  for (let i = 0; i < (levelFlow ? levelFlow.screens.length : 1); i++) {
    road.appendChild(document.createElement('div'));
  }
  world.style.width = `${state.worldWidth}px`;
  resize();
  if (state.levelFlow) {
    startScreen(0);
  } else {
    state.intermission = 1.5;
    stageLabel.textContent = '准备中';
  }
  renderHud();
  requestAnimationFrame(frame);
  setTimeout(() => document.getElementById('tipBar').classList.add('hidden'), 8000);

  window.__nailong = {
    state, spawnEnemy, spawnBoss, damageEnemy, update, updateLevelFlow,
    startScreen, hurtPlayer, gainXp, winLevel, finishEndless, resetActionGame,
    resize, pressTouch, releaseTouch, syncTouchUi, effectiveViewport,
    setTouchSettings: saveTouchSettings, getTouchSettings: () => cloneTouchSettings(),
    resetTouchSettings, selectTouchControl, getSelectedTouchControl: () => selectedControlId,
    beginTouchDrag, moveTouchDrag, endTouchDrag,
    getTouchControlLayout: () => {
      const vp = touchViewport();
      const topInset = isTouchEditing() ? selectorTopInset() : 0;
      const layout = {};
      for (const id of TOUCH_CONTROL_IDS) {
        const btn = touchSettings.buttons[id];
        const r = resolveControl(id, btn, vp, topInset);
        layout[id] = {
          ...btn,
          centerX: r.x, centerY: r.y, width: r.w, height: r.h,
          xPct: Number(((r.x / vp.width) * 100).toFixed(2)),
          yPct: Number(((r.y / vp.height) * 100).toFixed(2))
        };
      }
      return layout;
    },
    DEFAULT_TOUCH_SETTINGS: cloneTouchSettings(DEFAULT_TOUCH_SETTINGS),
    TOUCH_SETTINGS_KEY, TOUCH_SETTINGS_LEGACY_KEY, TOUCH_CONTROL_IDS: [...TOUCH_CONTROL_IDS],
    setJoystickAxis, openTouchSettings, closeTouchSettings, joystickAxisFromEvent,
    applyModeBUpgrades, getUpgradeMultiplier, tryHeavy, tryFire, tryDash, showHelp,
    tryAttack, renderFrame: render, getPlayerSpriteSrc: () => playerSprite.src
  };
})();
