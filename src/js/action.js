(function () {
  const DATA = window.ACTION_DATA;
  const Logic = window.ActionLogic;
  const Orientation = window.GameOrientation;
  const Pose = window.ActionPose || null;

  const PLAYER_BODY_HEIGHT = 128;
  const ENEMY_BODY_HEIGHT = 118;
  const enemyBodyHeight = enemy => ENEMY_BODY_HEIGHT * enemy.cfg.scale;
  const FIRE_MOUTH_OFFSET = 70;
  const FIRE_BAND_HEIGHT = 92;
  const FIRE_BACK_TOLERANCE = 20;

  const stage = document.getElementById('stage');
  const world = document.getElementById('world');
  const parallax = Array.from(document.querySelectorAll('.parallax'));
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
  function tone(freq, duration, type = 'sine', volume = 0.03, delay = 0) {
    if (!state.sound || !audioContext) return;
    const start = audioContext.currentTime + delay;
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(audioContext.destination);
    osc.start(start);
    osc.stop(start + duration);
  }
  function sound(name) {
    if (!state.sound || !audioContext) return;
    const map = {
      jump: () => tone(420, 0.1, 'sine'),
      swing: () => tone(260, 0.05, 'triangle'),
      hit: () => tone(120, 0.06, 'square', 0.02),
      heavy: () => { tone(90, 0.12, 'sawtooth', 0.03); tone(60, 0.18, 'sawtooth', 0.02, 0.05); },
      fire: () => tone(600, 0.15, 'sine', 0.025),
      dash: () => tone(520, 0.08, 'triangle', 0.015),
      hurt: () => tone(110, 0.15, 'square', 0.02),
      death: () => tone(180, 0.12, 'triangle', 0.02),
      levelup: () => [523, 659, 784].forEach((f, i) => tone(f, 0.18, 'sine', 0.025, i * 0.09)),
      boss: () => tone(70, 0.5, 'sawtooth', 0.04),
      win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'sine', 0.03, i * 0.12)),
      lose: () => [300, 240, 180].forEach((f, i) => tone(f, 0.3, 'triangle', 0.03, i * 0.15))
    };
    map[name]?.();
  }

  const params = new URLSearchParams(location.search);
  const mode = params.get('mode') === 'endless' ? 'endless' : 'level';
  const levelParam = Math.max(1, Math.min(DATA.level.maxLevel, parseInt(params.get('level')) || 1));
  if (mode === 'level' && levelParam > ProgressStore.actionLevelsUnlocked(ProgressStore.load().endlessBest.wave)) {
    window.location.href = 'action-levels.html';
    return;
  }
  const levelFlow = mode === 'level' ? Logic.levelConfig(levelParam) : null;

  function prefersReducedMotion() {
    return typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function loadActionProgress() {
    return ProgressStore.load();
  }

  function getUpgradeMultiplier(totalLevels, percentPerLevel) {
    return 1 + (totalLevels * percentPerLevel / 100);
  }

  function applyModeBUpgrades() {
    const progress = loadActionProgress();
    const upgrades = progress.upgrades || {};
    return {
      autoHealPerSec: (upgrades.egg || 0) * 1,
      skillCooldownMul: 1 - Math.min(0.7,
        ((upgrades.rat || 0) + (upgrades.rabbit || 0) + (upgrades.rooster || 0)) * 0.1
      ),
      attackDamageMul: getUpgradeMultiplier(
        (upgrades.ox || 0) + (upgrades.tiger || 0) + (upgrades.monkey || 0), 15
      ),
      dotDamageMul: getUpgradeMultiplier(
        (upgrades.snake || 0) + (upgrades.dragon || 0), 20
      ),
      healOnKill: ((upgrades.horse || 0) + (upgrades.goat || 0)) * 2,
      shieldHp: ((upgrades.dog || 0) + (upgrades.pig || 0)) * 30
    };
  }

  function createPlayer(mode) {
    const upgradeEffects = applyModeBUpgrades();
    return {
      x: mode === 'level' ? DATA.level.startX : DATA.arena.endlessStartX,
      y: DATA.arena.groundY,
      vy: 0,
      facing: 1,
      onGround: true,
      jumps: 0,
      hp: DATA.player.maxHp,
      maxHpBase: DATA.player.maxHp,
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
      moving: false,
      hurtUntil: 0,
      ghostTimer: 0,
      // 纯视觉跑步状态：只驱动关键帧循环与过渡，不参与位移/碰撞/命中计算。
      runPhase: 0,
      runBlend: 0,
      runTurn: 0,
      runFacing: 1,
      runSpeedNorm: 1
    };
  }

  const state = {
    mode,
    levelParam,
    levelFlow,
    status: 'playing',
    sound: true,
    helpReturn: null,
    time: 0,
    cameraX: 0,
    shake: 0,
    hitstop: 0,
    worldWidth: levelFlow ? levelFlow.worldWidth : DATA.arena.width,
    levelPhase: 'combat',
    screenIndex: 0,
    screenCleared: false,
    spawnQueue: [],
    wave: 0,
    bossCount: 0,
    intermission: 0,
    kills: 0,
    combo: { count: 0, timer: 0, max: 0 },
    level: 1,
    xp: 0,
    pendingLevelUps: 0,
    ownedUpgrades: [],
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

  // ---------- 触控设置（I-2 / I-3）：仅作用于触控按键，不影响键盘与玩法 ----------
  const TOUCH_SETTINGS_KEY = 'nailong-action-touch-settings-v1';
  const DEFAULT_TOUCH_SETTINGS = Object.freeze({
    dirMode: 'dpad', size: 125, opacity: 90, leftX: 0, leftY: 0, rightX: 0, rightY: 0
  });
  const JOY_DEADZONE = 0.28;
  const joystickState = { pointerId: null, axis: 0, left: false, right: false };
  let settingsReturnStatus = null;

  function clampSetting(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, Math.round(num)));
  }

  function sanitizeTouchSettings(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    return {
      dirMode: source.dirMode === 'joystick' ? 'joystick' : 'dpad',
      size: clampSetting(source.size, 80, 160, DEFAULT_TOUCH_SETTINGS.size),
      opacity: clampSetting(source.opacity, 30, 100, DEFAULT_TOUCH_SETTINGS.opacity),
      leftX: clampSetting(source.leftX, 0, 160, 0),
      leftY: clampSetting(source.leftY, 0, 160, 0),
      rightX: clampSetting(source.rightX, 0, 160, 0),
      rightY: clampSetting(source.rightY, 0, 160, 0)
    };
  }

  function readTouchSettings() {
    try {
      const storage = window.localStorage;
      const raw = storage && typeof storage.getItem === 'function' ? storage.getItem(TOUCH_SETTINGS_KEY) : null;
      return sanitizeTouchSettings(raw ? JSON.parse(raw) : null);
    } catch {
      return { ...DEFAULT_TOUCH_SETTINGS };
    }
  }

  function syncTouchSettingsControls() {
    document.querySelectorAll('[data-ts]').forEach(input => {
      const key = input.dataset.ts;
      if (Object.prototype.hasOwnProperty.call(touchSettings, key)) input.value = String(touchSettings[key]);
    });
    document.querySelectorAll('[data-ts-out]').forEach(output => {
      const key = output.dataset.tsOut;
      const value = touchSettings[key];
      output.textContent = key === 'size' || key === 'opacity' ? `${value}%` : String(value);
    });
    document.querySelectorAll('[data-dir-mode]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.dirMode === touchSettings.dirMode));
    });
  }

  function applyTouchSettings(next) {
    touchSettings = sanitizeTouchSettings(next);
    const style = document.documentElement && document.documentElement.style;
    if (style && typeof style.setProperty === 'function') {
      style.setProperty('--touch-scale', String(touchSettings.size / 100));
      style.setProperty('--touch-opacity', String(touchSettings.opacity / 100));
      style.setProperty('--touch-left-x', `${touchSettings.leftX}px`);
      style.setProperty('--touch-left-y', `${-touchSettings.leftY}px`);
      style.setProperty('--touch-right-x', `${-touchSettings.rightX}px`);
      style.setProperty('--touch-right-y', `${-touchSettings.rightY}px`);
    }
    if (document.body && document.body.classList) {
      document.body.classList.toggle('joystick-mode', touchSettings.dirMode === 'joystick');
    }
    return touchSettings;
  }

  function saveTouchSettings(patch) {
    const previousMode = touchSettings.dirMode;
    applyTouchSettings({ ...touchSettings, ...(patch || {}) });
    if (previousMode === 'joystick' && touchSettings.dirMode !== 'joystick') resetJoystick();
    try {
      if (window.localStorage && typeof window.localStorage.setItem === 'function') {
        window.localStorage.setItem(TOUCH_SETTINGS_KEY, JSON.stringify(touchSettings));
      }
    } catch {}
    syncTouchSettingsControls();
    return { ...touchSettings };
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
        const offset = Math.round(32 * (touchSettings.size / 100));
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
    document.body.classList.add('touch-settings-open');
    syncTouchSettingsControls();
    DialogA11y.open(touchSettingsPanel, { onEscape: closeTouchSettings });
  }

  function closeTouchSettings() {
    if (!touchSettingsPanel) return;
    if (touchSettingsPanel.classList.contains('visible')) DialogA11y.close(touchSettingsPanel);
    document.body.classList.remove('touch-settings-open');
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
    run: 'assets/baby/poses/run.png',
    runA: 'assets/baby/poses/runA.png',
    runB: 'assets/baby/poses/runB.png',
    runC: 'assets/baby/poses/runC.png',
    runD: 'assets/baby/poses/runD.png',
    punch: 'assets/baby/poses/punch.png',
    punchB: 'assets/baby/poses/punchB.png',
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
  }

  function clampPlayerX() {
    const p = state.player;
    const minX = state.mode === 'endless' ? DATA.arena.minX : DATA.level.edgeMargin;
    const maxX = state.mode === 'endless' ? DATA.arena.maxX : state.worldWidth - DATA.level.edgeMargin;
    p.x = Math.max(minX, Math.min(maxX, p.x));
  }

  function startJump() {
    const p = state.player;
    p.vy = DATA.player.jumpVelocity;
    p.onGround = false;
    p.coyote = 0;
    p.jumps += 1;
    sound('jump');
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
    clampPlayerX();
    updateRunVisual(p, dt, prevX, prevPhase);
  }

  function startAttack(index) {
    const p = state.player;
    const step = DATA.player.combo[index];
    p.action = 'attack';
    p.comboIndex = index;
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
    if (!p.onGround) { startDive(); return; }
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
    let remaining = amount;
    if (enemy.shield > 0) {
      const absorbed = Math.min(enemy.shield, remaining);
      enemy.shield -= absorbed;
      remaining -= absorbed;
      spawnEffect(`-${Math.ceil(absorbed)}盾`, enemy.x, enemy.y - 130, 'combat-text shield');
      if (enemy.shield <= 0) {
        enemy.shield = 0;
        spawnEffect('破盾！', enemy.x, enemy.y - 160, 'combat-text shield');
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
    if (knockback > 0) sound('hit');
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
      if (state.stats.lifesteal > 0) healPlayer(state.stats.lifesteal);
      if (state.player.healOnKill > 0) healPlayer(state.player.healOnKill);
      gainXp(enemy.cfg.xp);
    }
  }

  function gainXp(amount) {
    state.xp += amount;
    while (state.xp >= Logic.xpToNext(state.level)) {
      state.xp -= Logic.xpToNext(state.level);
      state.level += 1;
      state.pendingLevelUps += 1;
      sound('levelup');
    }
    if (state.pendingLevelUps > 0 && state.status === 'playing') openUpgrade();
  }

  function openUpgrade() {
    if (state.status !== 'playing') return;
    state.status = 'upgrading';
    keys.clear();
    state.upgradeChoices = Logic.rollUpgrades(DATA.upgrades, state.ownedUpgrades, 3);
    const cards = state.upgradeChoices.map((id, index) => {
      if (id === 'recover') {
        return `<button class="upgrade-option" data-upgrade="recover"><b>${index + 1}</b><strong>元气恢复</strong><span>回复 30% 最大生命</span></button>`;
      }
      const up = DATA.upgrades.find(item => item.id === id);
      return `<button class="upgrade-option" data-upgrade="${id}"><b>${index + 1}</b><strong>${up.name}</strong><span>${up.desc}</span></button>`;
    }).join('');
    openOverlay(`
      <div class="upgrade-card">
        <span class="eyebrow">LEVEL ${state.level}</span>
        <h2>选择一项强化</h2>
        <div class="upgrade-grid">${cards}</div>
      </div>`);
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
        if (upgrade.apply.maxHpAdd) state.player.hp = state.stats.maxHp;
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
      return `<span class="upgrade-chip" title="${up.name} ×${count}">${up.name.slice(0, 2)}${count > 1 ? `×${count}` : ''}</span>`;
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
    el.dataset.cd = ratio > 0 ? String(Math.ceil(remaining)) : '';
  }

  function updateSkillHud() {
    const p = state.player;
    document.getElementById('skillJ').style.setProperty('--ratio', '0');
    setSkillRatio(skillK, p.heavyReadyAt - state.time, DATA.player.heavy.cooldown * state.stats.skillCooldownMul);
    setSkillRatio(skillL, p.fireReadyAt - state.time, DATA.player.fire.cooldown * state.stats.fireCooldownMul);
    setSkillRatio(skillShift, p.dashReadyAt - state.time, DATA.player.dashCooldown * state.stats.dashCooldownMul);
  }

  function resolveAttackHit(range, damage, knockback) {
    const box = playerHitbox(range);
    const p = state.player;
    const heavyHit = Math.abs(knockback) >= 100;
    let landed = 0;
    let contactX = 0;
    let contactY = 0;
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0 || p.hitIds.has(enemy.id)) continue;
      const width = 68 * enemy.cfg.scale;
      const height = enemyBodyHeight(enemy);
      const body = { x: enemy.x - width / 2, y: enemy.y - height, w: width, h: height };
      if (!Logic.rectsOverlap(box, body)) continue;
      p.hitIds.add(enemy.id);
      damageEnemy(enemy, damage, knockback, p.facing);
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
    p.action = 'dive';
    p.actionTimer = 0;
    p.hitIds.clear();
    p.queuedCombo = false;
    p.vy = Math.max(p.vy, 420);
    sound('swing');
  }

  function tryDash() {
    if (state.status !== 'playing') return;
    const p = state.player;
    if (state.time < p.dashReadyAt || p.action) return;
    p.action = 'dash';
    p.actionTimer = 0;
    p.dashUntil = state.time + DATA.player.dashDuration;
    p.dashIframesUntil = state.time + DATA.player.dashIframes + state.stats.dashIframesBonus;
    p.dashReadyAt = state.time + DATA.player.dashCooldown * state.stats.dashCooldownMul;
    sound('dash');
  }

  function tryHeavy() {
    if (state.status !== 'playing') return;
    const p = state.player;
    if (p.action || state.time < p.heavyReadyAt) return;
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
    const box = {
      x: p.facing > 0 ? p.x - FIRE_BACK_TOLERANCE : p.x - fire.range - FIRE_BACK_TOLERANCE,
      y: p.y - FIRE_MOUTH_OFFSET - FIRE_BAND_HEIGHT / 2,
      w: fire.range + FIRE_BACK_TOLERANCE,
      h: FIRE_BAND_HEIGHT
    };
    for (const enemy of [...state.enemies]) {
      if (enemy.hp <= 0) continue;
      const width = 68 * enemy.cfg.scale;
      const height = enemyBodyHeight(enemy);
      const body = { x: enemy.x - width / 2, y: enemy.y - height, w: width, h: height };
      if (!Logic.rectsOverlap(box, body)) continue;
      const wasResonating = enemy.resonanceUntil > state.time;
      damageEnemy(enemy, fire.damage * state.stats.fireDamageMul * state.stats.attackDamageMul, 30, p.facing, false, 'ranged');
      if (enemy.hp > 0) {
        enemy.resonanceUntil = state.time + fire.resonanceSeconds;
        enemy.resonanceTick = state.time + 1;
        if (!wasResonating) spawnEffect('震荡', enemy.x, enemy.y - 130, 'combat-text sonic');
      }
    }
    spawnEffect('', p.x + p.facing * (fire.range / 2), p.y - FIRE_MOUTH_OFFSET, 'sound-wave', fire.range);
  }

  function updatePlayerAction(dt) {
    const p = state.player;
    if (p.action === 'attack') {
      p.actionTimer += dt;
      const step = DATA.player.combo[p.comboIndex];
      if (!p.hitResolved && p.actionTimer >= step.windup) {
        p.hitResolved = true;
        const isThird = p.comboIndex === 2;
        const damage = step.damage * state.stats.attackDamageMul * (isThird ? state.stats.thirdHitDamageMul : 1);
        const range = step.range * (isThird ? state.stats.thirdHitRangeMul : 1);
        resolveAttackHit(range, damage, step.knockback);
        if (!prefersReducedMotion()) {
          spawnEffect('', p.x + p.facing * 56, p.y - 70, isThird ? 'punch-arc heavy' : 'punch-arc');
        }
      }
      if (p.actionTimer >= p.actionTotal) {
        const nextIndex = p.comboIndex + 1;
        const queued = p.queuedCombo && nextIndex < 3;
        p.action = null;
        p.hitResolved = false;
        if (queued) {
          startAttack(nextIndex);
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
        resolveAttackHit(
          DATA.player.dive.range * state.stats.diveRangeMul,
          DATA.player.dive.damage * state.stats.diveDamageMul * state.stats.attackDamageMul,
          DATA.player.dive.knockback
        );
        spawnEffect('', p.x, p.y, 'dirt-burst');
        p.action = null;
      }
    } else if (p.action === 'dash') {
      p.actionTimer += dt;
      p.x += p.facing * DATA.player.dashSpeed * dt;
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
      healedUntil: 0,
      throwUntil: 0,
      phase2: false,
      auraTimer: 0.5,
      shield: 0,
      maxShield: 0,
      shieldTimer: 1.5,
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
    const cfg = DATA.boss;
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
      shootTimer: 1.2,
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
    announceWave('奶康登场 · 降维打击！');
    state.shake = Math.max(state.shake, 0.6);
    sound('boss');
    playNaikangEntranceAudio();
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
    boss.cooldown = DATA.boss.attackInterval * (boss.phase2 ? DATA.boss.phase2IntervalMul : 1);
  }

  function chooseBossAction(boss) {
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
    const options = ['charge', 'slam'];
    let pick = options[Math.floor(Math.random() * options.length)];
    if (pick === boss.lastAction && boss.repeatCount >= 2) {
      pick = options.find(option => option !== pick);
    }
    if (pick === boss.lastAction) boss.repeatCount += 1;
    else { boss.lastAction = pick; boss.repeatCount = 1; }
    const reduce = boss.phase2 ? DATA.boss.phase2WindupReduce : 0;
    startBossAction(boss, pick, DATA.boss[pick].windup - reduce);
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
      announceWave('奶康暴怒');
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
        hurtPlayer(enemyDamage(boss, DATA.boss.charge.damage));
        state.shake = Math.max(state.shake, 0.3);
      }
      if ((boss.facing > 0 && boss.x >= bounds.max) || (boss.facing < 0 && boss.x <= bounds.min)) {
        boss.stunUntil = state.time + DATA.boss.charge.stunOnWall;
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

  function createShockwave(x, direction, damage = DATA.boss.slam.damage) {
    const el = document.createElement('div');
    el.className = 'shockwave';
    enemyLayer.appendChild(el);
    state.shockwaves.push({ x, direction, speed: DATA.boss.slam.waveSpeed, damage, hit: false, el });
  }

  function updateShockwaves(dt) {
    for (const wave of state.shockwaves) {
      wave.x += wave.speed * wave.direction * dt;
      if (!wave.hit && state.player.onGround && Math.abs(wave.x - state.player.x) < 60) {
        wave.hit = true;
        hurtPlayer(wave.damage);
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
      && !other.dying && other.hp > 0
      && Math.hypot(other.x - enemy.x, other.y - enemy.y) <= aura.radius);
  }

  function enemyDamage(enemy, baseDamage) {
    const aura = DATA.enemies.cone.aura;
    return Math.round(baseDamage * (isEnemyBuffed(enemy) ? aura.attackMul : 1));
  }

  function updateEnemySupport(dt) {
    const living = state.enemies.filter(enemy => !enemy.dying && enemy.hp > 0);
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
          const amount = Math.min(ally.maxHp - ally.hp, heal.amount);
          ally.hp += amount;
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
          ally.maxShield = Math.max(ally.maxShield || 0, aura.amount);
          const current = ally.shield || 0;
          if (current >= aura.amount) return;
          const gained = aura.amount - current;
          ally.shield = aura.amount;
          ally.shieldFlashUntil = state.time + 0.6;
          spawnEffect(`+${gained}盾`, ally.x, ally.y - 150, 'combat-text shield');
        });
      }
    }
    for (const enemy of living) {
      if (enemy.type !== 'brute') continue;
      enemy.auraTimer -= dt;
      if (enemy.auraTimer > 0) continue;
      const aura = DATA.enemies.brute.aura;
      while (enemy.auraTimer <= 0) {
        enemy.auraTimer += aura.interval;
        if (state.status !== 'playing') break;
        if (Math.hypot(state.player.x - enemy.x, state.player.y - enemy.y) <= aura.radius) {
          drainPlayer(enemyDamage(enemy, aura.damage));
        }
      }
    }
  }

  function drainPlayer(amount) {
    if (state.status !== 'playing' || amount <= 0) return;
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
    if (p.hp <= 0) loseGame();
  }

  function spawnEnemyShot(enemy, kind, damage, speed) {
    const dir = state.player.x >= enemy.x ? 1 : -1;
    const originX = enemy.x + dir * 46 * enemy.cfg.scale;
    const originY = state.player.y - PLAYER_BODY_HEIGHT / 2;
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
        hurtPlayer(shot.damage);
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
    if (dist > ranged.range) {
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
        if (inReach) hurtPlayer(enemyDamage(enemy, enemy.cfg.damage));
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

  function hurtPlayer(amount) {
    if (state.status !== 'playing') return;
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
    if (p.hp <= 0) loseGame();
  }

  function healPlayer(amount) {
    state.player.hp = Math.min(state.stats.maxHp, state.player.hp + amount);
  }

  function openOverlay(html) {
    releaseTouchInputs();
    overlay.innerHTML = html;
    document.body.classList.add('overlay-open');
    DialogA11y.open(overlay);
  }

  function closeOverlay() {
    overlay.innerHTML = '';
    document.body.classList.remove('overlay-open');
    DialogA11y.close(overlay);
  }

  function winLevel() {
    if (state.status !== 'playing') return;
    state.status = 'won';
    keys.clear();
    // 闯关通关结算奶币：只在模式B 关卡模式结算，无尽不经过这里。
    let settlement = { firstClear: false, reward: 0 };
    if (state.mode === 'level') {
      ProgressStore.update(saved => {
        settlement = GameEconomy.settleActionLevel(saved, state.levelParam);
      });
    }
    const milkCoin = ProgressStore.load().milkCoin;
    const total = Math.floor(state.time);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    const rewardLine = state.mode === 'level'
      ? `<p class="result-reward">${settlement.firstClear ? '首次通关奖励' : '重复通关奖励（30%）'}：<strong>+${settlement.reward} 奶币</strong> · 奶币余额 ${milkCoin}</p>`
      : '';
    openOverlay(`
      <div class="result-card">
        <span class="eyebrow">闯关成功</span>
        <h2>第 ${state.levelParam} 关通过！</h2>
        <p>用时 ${minutes} 分 ${seconds} 秒，击杀 ${state.kills} 只敌人，最高连击 ${state.combo.max}，达到 Lv.${state.level}。</p>
        ${rewardLine}
        <div class="result-actions">
          <button id="retryButton" class="primary-button">再玩一次</button>
          <a class="primary-button ghost" href="action-levels.html">返回关卡选择</a>
        </div>
      </div>`);
    document.getElementById('retryButton').addEventListener('click', resetActionGame);
    sound('win');
  }

  function resetActionGame() {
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
    state.screenIndex = 0;
    state.screenCleared = false;
    state.levelPhase = 'combat';
    state.wave = 0;
    state.bossCount = 0;
    state.intermission = 0;
    state.kills = 0;
    state.combo = { count: 0, timer: 0, max: 0 };
    state.level = 1;
    state.xp = 0;
    state.pendingLevelUps = 0;
    state.ownedUpgrades = [];
    state.upgradeChoices = [];
    state.time = 0;
    state.cameraX = 0;
    state.shake = 0;
    state.hitstop = 0;
    state.status = 'playing';
    state.helpReturn = null;
    clearEnemyShots();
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

    playerEl.classList.remove('hurt', 'invulnerable', 'flip');
    keys.clear();
    closeOverlay();
    updateSoundButton();
    if (state.mode === 'level') {
      startScreen(0);
    } else {
      state.intermission = 1.5;
      stageLabel.textContent = '准备中';
    }
    renderUpgradeChips();
    renderHud();
  }

  function loseGame() {
    if (state.status !== 'playing') return;
    state.status = 'lost';
    sound('lose');
    keys.clear();
    if (state.mode === 'endless') {
      finishEndless();
      return;
    }
    openOverlay(`
    <div class="result-card">
      <span class="eyebrow">本局结束</span>
      <h2>奶娃倒下了</h2>
      <p>到达第 ${Math.min(state.screenIndex + 1, state.levelFlow.screens.length)} 屏，击杀 ${state.kills} 只敌人，最高连击 ${state.combo.max}，达到 Lv.${state.level}。</p>
      <p class="result-reward muted">本局未获得奶币；通关关卡才能获得奶币奖励。</p>
      <div class="result-actions">
        <button id="retryButton" class="primary-button">重新挑战</button>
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
      enemy.el.classList.toggle('windup', enemy.state === 'windup' && windupRemaining < 0.3);
      enemy.el.classList.toggle('hurt', enemy.hurt > 0);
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
      enemy.el.classList.toggle('flip', enemy.type === 'boss' && enemy.facing < 0);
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

  function startScreen(index) {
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
      stageLabel.textContent = '奶康';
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

  function startWave(wave) {
    state.wave = wave;
    state.intermission = 0;
    const cfg = Logic.waveConfig(wave, state.bossCount);
    const types = ['basic', 'cone', 'bucket', 'runner'];
    if (wave >= 2) types.push('spitter');
    if (wave >= 3) types.push('brute');
    for (let i = 0; i < cfg.count; i++) {
      const type = types[Math.floor(Math.random() * types.length)];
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
    announceWave(`第 ${wave} 波`);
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

  function finishEndless() {
    const previousBest = ProgressStore.load().endlessBest.wave;
    const newRecord = state.wave > previousBest;
    if (newRecord) {
      ProgressStore.update(saved => {
        saved.endlessBest = {
          wave: state.wave,
          kills: state.kills,
          date: new Date().toISOString().slice(0, 10)
        };
      });
    }
    openOverlay(`
      <div class="result-card">
        <span class="eyebrow">无尽模式</span>
        <h2>${newRecord ? '新纪录！' : '挑战结束'}</h2>
        <p>坚持到第 ${state.wave} 波，击杀 ${state.kills} 只敌人，最高连击 ${state.combo.max}，达到 Lv.${state.level}。</p>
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
        stageLabel.textContent = '前往奶康';
        announceWave('前方就是奶康');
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
    // Auto heal from egg upgrade
    if (state.player.autoHealPerSec > 0 && state.status === 'playing') {
      state.player.hp = Math.min(state.stats.maxHp,
        state.player.hp + state.player.autoHealPerSec * dt);
    }
    updatePlayerAction(dt);
    if (state.mode === 'level') updateLevelFlow();
    else updateEndless(dt);
    updateEnemySupport(dt);
    updateEnemyShots(dt);
    for (const enemy of [...state.enemies]) {
      if (enemy.type === 'boss') updateBoss(enemy, dt);
      else updateEnemy(enemy, dt);
    }
    updateShockwaves(dt);
    syncEnemyElements();
    if (state.mode === 'level' && state.levelPhase === 'boss' && state.status === 'playing') {
      const bossDead = state.boss?.dead || (state.boss && state.boss.hp <= 0 && state.boss.dying <= 0);
      if (bossDead) {
        state.levelPhase = 'cleared';
        winLevel();
      }
    }
    updateCamera(dt);
    renderHud();
  }

  function renderHud() {
    const p = state.player;
    hpFill.style.width = `${Math.max(0, p.hp / state.stats.maxHp) * 100}%`;
    hpText.textContent = `${Math.max(0, Math.ceil(p.hp))} / ${state.stats.maxHp}`;
    if (p.maxShield > 0) {
      shieldTrack.hidden = false;
      shieldFill.style.width = `${Math.max(0, p.shield / p.maxShield) * 100}%`;
      shieldText.textContent = `护盾 ${Math.max(0, Math.ceil(p.shield))} / ${p.maxShield}`;
    } else {
      shieldTrack.hidden = true;
    }
    levelText.textContent = `Lv.${state.level}`;
    xpFill.style.width = `${Math.min(1, state.xp / Logic.xpToNext(state.level)) * 100}%`;
    comboText.textContent = state.combo.count > 1 ? `${state.combo.count} 连击` : '';
    comboText.classList.toggle('show', state.combo.count > 1);
    playerEl.classList.toggle('slowed', state.time < p.slowUntil);
    if (state.boss && state.boss.hp > 0) {
      bossBar.classList.add('visible');
      bossFill.style.width = `${Math.max(0, state.boss.hp / state.boss.maxHp) * 100}%`;
    } else {
      bossBar.classList.remove('visible');
    }
    updateSkillHud();
  }

  function render() {
    const shakeX = !prefersReducedMotion() && state.shake > 0 ? (Math.random() - 0.5) * state.shake * 26 : 0;
    world.style.transform = `translate3d(${-state.cameraX + shakeX}px, 0, 0)`;
    parallax.forEach(el => {
      el.style.transform = `translate3d(${-state.cameraX * Number(el.dataset.factor) + shakeX * 0.4}px, 0, 0)`;
    });
    const p = state.player;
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
    requestAnimationFrame(frame);
  }

  function updateSoundButton() {
    if (naikangEntranceAudio) naikangEntranceAudio.muted = !state.sound;
    document.getElementById('soundButton').textContent = state.sound ? '音效开' : '音效关';
  }

  function openPauseOverlay() {
    openOverlay(`
      <div class="result-card">
        <span class="eyebrow">休息一下</span>
        <h2>游戏已暂停</h2>
        <div class="result-actions">
          <button id="resumeButton" class="primary-button">继续游戏</button>
          <button id="pauseHelp" class="primary-button ghost">玩法说明</button>
          <button id="pauseRestart" class="primary-button ghost">重新开始</button>
          <a class="primary-button ghost" href="index.html">返回主菜单</a>
        </div>
        <small>Esc 或 P 继续</small>
      </div>`);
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
    state.helpReturn = state.status;
    state.status = 'paused';
    keys.clear();
    openOverlay(`
      <div class="result-card help-card">
        <span class="eyebrow">玩法说明</span>
        <h2>奶家人的奇妙冒险</h2>
        <p>A/D 或方向键移动，空格跳跃（获得二段跳后可再跳一次），J 挥拳三连（普攻），空中 J 跳劈，K 重击，L 音波，Shift 冲刺，Esc / P 暂停。</p>
        <p>手机进入对局会自动切换并保持横屏：左下是移动、跳跃、冲刺，右下是普攻、重击、音波，按住普攻可自动连招。点右上角「设置」可在方向键与虚拟摇杆之间切换，并调节按钮大小、透明度与位置。</p>
        <p>击杀敌人获得经验，升级时三选一强化。闯关模式逐段清怪后挑战奶康；无尽模式波次无限增强，每 5 波精英、每 10 波奶康。</p>
        <p>敌方机制：豆脚被近战击倒会减速奶娃（远程击杀不触发）；奶豆治疗、肥嘟嘟加攻、牛来套盾附近敌人；噜噜投掷橘子；唐包降智光环持续扣血且无视受击无敌帧；咕咕嘎嘎半血后转近战狂暴；奶康发射降维子弹（可起跳躲避）并召唤援军。</p>
        <p>通关闯关关卡可获得奶币：首次通关全额，重复通关 30%；失败或无尽模式不产出奶币。奶币只能在主菜单的「强化奶娃」中用于永久强化，与局内资源互不通用。</p>
        <div class="result-actions"><button id="helpClose" class="primary-button">知道了</button></div>
      </div>`);
    document.getElementById('helpClose').addEventListener('click', () => {
      state.helpReturn = null;
      openPauseOverlay();
    });
  }

  const GAME_KEYS = new Set(['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyJ', 'KeyK', 'KeyL', 'ShiftLeft', 'ShiftRight', 'KeyP', 'Escape']);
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
      if (state.status === 'playing' || state.status === 'paused') togglePause();
      return;
    }
    if (state.status === 'upgrading') {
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
      initAudio();
      if (typeof button.setPointerCapture === 'function') {
        try { button.setPointerCapture(event.pointerId); } catch {}
      }
      button.classList.add('pressed');
      pressTouch(code, event.pointerId);
    });
    const end = event => {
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
      if (joystickState.pointerId !== event.pointerId) return;
      event.preventDefault();
      setJoystickAxis(joystickAxisFromEvent(event), true);
    };
    const endJoystick = event => {
      if (joystickState.pointerId !== event.pointerId) return;
      resetJoystick();
    };
    joystickEl.addEventListener('pointerdown', event => {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      initAudio();
      joystickState.pointerId = event.pointerId;
      if (typeof joystickEl.setPointerCapture === 'function') {
        try { joystickEl.setPointerCapture(event.pointerId); } catch {}
      }
      setJoystickAxis(joystickAxisFromEvent(event), true);
    });
    joystickEl.addEventListener('pointermove', moveJoystick);
    joystickEl.addEventListener('pointerup', endJoystick);
    joystickEl.addEventListener('pointercancel', endJoystick);
    joystickEl.addEventListener('lostpointercapture', endJoystick);
    joystickEl.addEventListener('contextmenu', event => event.preventDefault());
  }

  if (touchSettingsPanel) {
    touchSettingsPanel.addEventListener('click', event => {
      if (event.target === touchSettingsPanel) closeTouchSettings();
    });
  }
  document.getElementById('touchSettingsButton')?.addEventListener('click', openTouchSettings);
  document.getElementById('touchSettingsDone')?.addEventListener('click', closeTouchSettings);
  document.getElementById('touchSettingsReset')?.addEventListener('click', () => {
    saveTouchSettings({ ...DEFAULT_TOUCH_SETTINGS });
  });
  document.querySelectorAll('[data-dir-mode]').forEach(button => {
    button.addEventListener('click', () => saveTouchSettings({ dirMode: button.dataset.dirMode }));
  });
  document.querySelectorAll('[data-ts]').forEach(input => {
    const key = input.dataset.ts;
    const update = () => saveTouchSettings({ [key]: Number(input.value) });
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
  window.addEventListener('blur', () => {
    keys.clear();
    if (state.status === 'playing') togglePause();
  });
  window.addEventListener('pointerdown', initAudio);

  document.getElementById('soundButton').addEventListener('click', () => {
    state.sound = !state.sound;
    updateSoundButton();
  });
  document.getElementById('pauseButton').addEventListener('click', togglePause);
  updateSoundButton();

  world.style.width = `${state.worldWidth}px`;
  resize();
  if (state.mode === 'level') {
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
    setTouchSettings: saveTouchSettings, getTouchSettings: () => ({ ...touchSettings }),
    DEFAULT_TOUCH_SETTINGS: { ...DEFAULT_TOUCH_SETTINGS }, TOUCH_SETTINGS_KEY,
    setJoystickAxis, openTouchSettings, closeTouchSettings, joystickAxisFromEvent,
    applyModeBUpgrades, getUpgradeMultiplier, tryHeavy, tryFire, tryDash, showHelp,
    tryAttack, renderFrame: render, getPlayerSpriteSrc: () => playerSprite.src
  };
})();
