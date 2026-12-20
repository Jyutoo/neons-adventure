const TowerLogic = window.TowerLogic;
const Orientation = window.GameOrientation;
const {
  BOARD_W, BOARD_H, GRID_LEFT, COL_W, ROW_H, ROWS, COLS,
  levelWaveCount, levelWaveConfig, levelWaves, levelScaling, enemyTypesForLevel,
  difficultyLabel, getUpgradeMultiplier, buildQueue, xForCol, yForRow, pctX, pctY,
  zombieOccupiesRow, zombieLaneRows, PACING, GARDENS, CHAPTER_ENDS, isGardenPlot
} = TowerLogic;

const TYPES = {
  egg: { name: '奶蛋', role: '奶黄生产', cost: 60, hp: 160, cooldown: 5, rate: 10, produce: 20, description: '每隔 10 秒生成 20 奶黄，需要更谨慎地规划阵容。' },
  rat: { name: '奶鼠', role: '远程投石', cost: 120, hp: 190, cooldown: 5, rate: 1.15, damage: 30, range: Infinity, projectile: 'rock', description: '向本行最近的敌人丢石头，稳定单体输出。' },
  snake: { name: '奶蛇', role: '毒液持续伤害', cardRole: '持续毒伤', cost: 90, hp: 160, cooldown: 7, rate: 1.7, damage: 16, range: Infinity, projectile: 'glob', description: '喷出毒液，命中后造成 4 秒持续毒伤。' },
  dragon: { name: '奶龙', role: '范围火焰', cost: 210, hp: 280, cooldown: 11, rate: 1.9, damage: 48, range: 330, projectile: 'fire', description: '喷出奶香火焰，对目标及附近敌人造成范围伤害，并让目标持续灼烧。' },
  rabbit: { name: '奶兔', role: '群体治疗', cost: 90, hp: 170, cooldown: 9, rate: 3, description: '每 3 秒治疗自身及周围八格的奶家人 24 点耐久。' },
  tiger: { name: '奶虎', role: '近战爆发', cost: 210, hp: 330, cooldown: 9, rate: .95, damage: 62, range: 100, description: '近距离猛击敌人，单次伤害高，但投入更高。' },
  ox: { name: '奶牛', role: '高耐久防线', cardRole: '肉盾防线', cost: 90, hp: 900, cooldown: 11, rate: 2.2, damage: 20, range: 90, description: '拥有 900 点耐久，能长时间挡住敌人并近身顶撞。' },
  monkey: { name: '奶猴', role: '双目标攻击', cardRole: '双发果核', cost: 150, hp: 200, cooldown: 8, rate: 1.4, damage: 24, range: Infinity, projectile: 'seed', description: '灵活投掷果核，本行有 2 个目标时同时各投 1 颗果核；本行只有 1 个目标时只投 1 颗。' },
  goat: { name: '奶羊', role: '击退控制', cost: 150, hp: 250, cooldown: 9, rate: 2.2, damage: 38, range: 135, description: '用头槌造成伤害并击退敌人，击退后敌人会获得短暂抗性。' },
  horse: { name: '奶马', role: '冲锋突击', cost: 180, hp: 250, cooldown: 10, rate: 3.4, damage: 65, range: 310, description: '向远处敌人发起冲锋，造成高伤害并将其撞退，击退后有抗性窗口。' },
  rooster: { name: '奶鸡', role: '攻速增益', cost: 120, hp: 180, cooldown: 10, rate: 0, description: '晨鸣助威，使本行其他奶家人的攻击速度提高 25%。' },
  pig: { name: '奶猪', role: '奶黄寻宝', cost: 110, hp: 320, cooldown: 9, rate: 10, produce: 30, description: '每 10 秒拱出 30 奶黄，耐久比奶蛋更高，回本更快。' },
  dog: { name: '奶狗', role: '减速守卫', cost: 120, hp: 260, cooldown: 8, rate: 4.5, damage: 30, range: 120, description: '吠叫使本行敌人减速；敌人靠近时会直接撕咬。' }
};

const ZOMBIES = {
  basic: { name: '奶豆', image: 'assets/enemies/naidou.png', hp: 190, speed: 11, bite: 24, heal: { radius: 220, amount: 10, interval: 1 } },
  cone: { name: '肥嘟嘟', image: 'assets/enemies/feidudu.png', hp: 325, speed: 11, bite: 27, aura: { radius: 220, attackMul: 1.25 } },
  bucket: { name: '牛来', image: 'assets/enemies/niulai.png', hp: 525, speed: 9, bite: 31, shieldAura: { radius: 220, amount: 60, interval: 4 } },
  runner: { name: '豆脚', image: 'assets/enemies/doujiao.png', hp: 155, speed: 16, bite: 22, deathHaste: { mul: 1.6, seconds: 4 } },
  brute: { name: '唐包', image: 'assets/enemies/tangbao.png', hp: 1100, speed: 5.5, bite: 60, aura: { radius: 190, damage: 5, interval: .5 } },
  spitter: { name: '噜噜', image: 'assets/enemies/lulu.png', hp: 260, speed: 8, bite: 24, range: 340, rate: 2.8, damage: 35 },
  jumper: { name: '咕咕嘎嘎', image: 'assets/enemies/gugugaga.png', hp: 190, speed: 20, bite: 26, range: 300, rate: 2.2, damage: 22, phase2At: .5, phase2SpeedMul: 1.55 },
  boss: { name: '奶康', image: 'assets/enemies/naikang.png', hp: 4200, speed: 3.8, bite: 70,
    counter: '点红圈暖灯驱寒', maxSquads: 3, frostSeconds: 3.5 },
  bear: { name: '莓罐熊', image: 'assets/guardians/bear.webp', hp: 860, speed: 7, bite: 34,
    skill: '莓罐投掷', counter: '点红圈反弹莓罐', damage: 105 },
  frog: { name: '荷笠蛙', image: 'assets/guardians/frog.webp', hp: 1210, speed: 7.2, bite: 42,
    skill: '潮涌加速', counter: '点红圈荷花退潮', haste: 1.65 },
  fox: { name: '枫扇狐', image: 'assets/guardians/fox.webp', hp: 1470, speed: 7.5, bite: 48,
    skill: '枫叶护阵', counter: '点红圈引风破阵', shield: 135 }
};

const LAUGH_DAMAGE = { brute: 650, boss: 1400, bear: 380, frog: 535, fox: 650 };
const { DRAGON_BURN } = TowerLogic;
const HEAL_PULSE_INTERVAL = 5;
const DEATH_DURATION = { basic: 850, cone: 850, bucket: 850, runner: 850, spitter: 850, jumper: 850, brute: 1050, boss: 1400 };

const STARTING_UNITS = ProgressStore.STARTING_UNITS;
const UNIT_ORDER = ['egg', 'snake', 'ox', 'monkey', 'rat', 'rabbit', 'dog', 'tiger', 'goat', 'rooster', 'pig', 'horse', 'dragon'];
const CHARACTER_UNLOCK_LEVELS = ProgressStore.CHARACTER_UNLOCK_LEVELS;
const MAX_LEVEL = ProgressStore.MAX_LEVEL;
function saveProgress(mutator) {
  const updated = ProgressStore.update(mutator);
  if (updated) progress = updated;
  return Boolean(updated);
}

let progress = ProgressStore.load();
let previewLevel = progress.selectedLevel;
let lastResult = null;

function isUnlocked(key) {
  return ProgressStore.isCharacterUnlocked(key, progress);
}

// `progress.unlocked` is completed by ProgressStore.normalize() from
// `highestCleared`; this only reports characters that were not owned before
// this settlement (pass the pre-save snapshot so the toast stays accurate).
function checkCharacterUnlocks(knownUnlocked = progress.unlocked) {
  const known = new Set(knownUnlocked);
  const newUnlocks = [];
  for (const [char, level] of Object.entries(CHARACTER_UNLOCK_LEVELS)) {
    if (progress.highestCleared >= level && !known.has(char)) {
      newUnlocks.push(TYPES[char].name);
    }
  }
  if (newUnlocks.length > 0) toast(`解锁新角色：${newUnlocks.join('、')}`);
}

function firstClearReward(level) {
  return GameEconomy.firstClearReward(level);
}

function repeatReward(level) {
  return GameEconomy.repeatReward(level);
}

const applyModeAUpgrades = () => TowerLogic.modeAUpgrades(progress.upgrades || {});

const $ = id => document.getElementById(id);
const layers = {
  plants: $('plantLayer'),
  zombies: $('zombieLayer'),
  projectiles: $('projectileLayer'),
  enemyProjectiles: $('enemyProjectileLayer'),
  custards: $('custardLayer')
};
const entityDom = { plants: new Map(), zombies: new Map(), projectiles: new Map(), enemyProjectiles: new Map(), custards: new Map() };
const cardDom = new Map();
let nextId = 1;
let toastTimer;
let audioContext;
const activeBabyVideos = new Set();
const activeBabyRenderers = new Map();
const activeBabyCleanups = new Map();
// 裁切框是 baby-laugh.mp4 的原始像素坐标（592×1280 手机录屏），
// 取这个矩形是为了同时躲开状态栏、录屏胶囊、底部"停止"按钮和左边缘 1px 黑边。
const BABY_VIDEO_CROP = { x: 48, y: 304, width: 504, height: 696 };
const BABY_CANVAS_WIDTH = 176;
const BABY_CANVAS_HEIGHT = 243;
let noiseBuffer;
let lastFrame = performance.now();
let cardPress = null;
let dragState = null;
let dragClickUntil = 0;

const game = {
  state: 'ready',
  levelIndex: progress.selectedLevel,
  waves: [],
  scaling: levelScaling(progress.selectedLevel),
  time: 0,
  custard: GameEconomy.START_CUSTARD,
  speed: 1,
  sound: SeasonMusic.soundEnabled(),
  plants: [],
  zombies: [],
  projectiles: [],
  enemyProjectiles: [],
  custards: [],
  babies: [],
  cooldowns: {},
  selected: null,
  queue: [],
  total: 0,
  spawned: 0,
  kills: 0,
  collected: 0,
  placed: 0,
  wave: -1,
  naturalTimer: PACING.naturalDropStart,
  healTimer: HEAL_PULSE_INTERVAL
};

function randomBetween(min, max) { return min + Math.random() * (max - min); }

function initGrid() {
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const cell = document.createElement('button');
      cell.className = `cell ${(row + col) % 2 ? 'alt' : ''}`;
      cell.dataset.row = row;
      cell.dataset.col = col;
      cell.setAttribute('aria-label', `第 ${row + 1} 行第 ${col + 1} 格`);
      const preview = document.createElement('img');
      preview.className = 'cell-preview';
      preview.alt = '';
      cell.appendChild(preview);
      cell.addEventListener('click', () => useCell(row, col));
      cell.addEventListener('mouseenter', () => updateCellPreview(cell, row, col));
      cell.addEventListener('mouseleave', () => preview.classList.remove('visible'));
      $('grid').appendChild(cell);
    }
  }
}

function initCards() {
  UNIT_ORDER.forEach(key => {
    const type = TYPES[key];
    const card = document.createElement('button');
    card.className = 'unit-card';
    card.dataset.type = key;
    card.innerHTML = `
      <img src="assets/${key}.png" alt="${type.name}" draggable="false">
      <span class="card-name">${type.name}</span>
      <span class="card-role">${type.cardRole || type.role}</span>
      <span class="card-cost">${type.cost}</span>
      <span class="cooldown-mask"></span>
      <span class="cooldown-text"></span>
      <span class="card-lock"><svg><use href="#i-lock"></use></svg>未解锁</span>`;
    card.addEventListener('pointerdown', event => beginCardPress(event, key, card));
    card.addEventListener('click', () => {
      if (performance.now() < dragClickUntil) return;
      selectUnit(key);
    });
    card.addEventListener('dragstart', event => event.preventDefault());
    card.addEventListener('mouseenter', () => {
      if (!dragState) showUnitDetail(key);
    });
    $('cardGrid').appendChild(card);
    cardDom.set(key, card);
    game.cooldowns[key] = 0;
  });
  applyCardLocks();
}

function applyCardLocks() {
  cardDom.forEach((card, key) => {
    const locked = !isUnlocked(key);
    card.classList.toggle('locked', locked);
    card.setAttribute('aria-disabled', String(locked));
    card.title = locked && CHARACTER_UNLOCK_LEVELS[key] ? `通关第 ${CHARACTER_UNLOCK_LEVELS[key]} 关解锁${TYPES[key].name}` : '';
  });
  $('cardGrid').classList.toggle('small-hand', progress.unlocked.length <= 6);
  $('unitCount').textContent = `可用 ${progress.unlocked.length} / ${Object.keys(TYPES).length}`;
}

function effectiveViewport() {
  if (Orientation && typeof Orientation.viewport === 'function') return Orientation.viewport();
  return { width: window.innerWidth || 0, height: window.innerHeight || 0, rotated: false };
}

function isCompactViewport() {
  return effectiveViewport().width <= 900;
}

function localPoint(clientX, clientY) {
  if (Orientation && typeof Orientation.point === 'function') return Orientation.point(clientX, clientY);
  return { x: clientX, y: clientY };
}

function localRect(rect) {
  if (Orientation && typeof Orientation.rect === 'function') return Orientation.rect(rect);
  const width = Number(rect?.width) || 0;
  const height = Number(rect?.height) || 0;
  const left = Number(rect?.left) || 0;
  const top = Number(rect?.top) || 0;
  return {
    left, top,
    right: Number.isFinite(rect?.right) ? rect.right : left + width,
    bottom: Number.isFinite(rect?.bottom) ? rect.bottom : top + height,
    width, height
  };
}

function beginCardPress(event, key, card) {
  if (event.button !== 0 || event.isPrimary === false || game.state !== 'running' || !isUnlocked(key)) return;
  cardPress = { key, card, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY };
}

function startCardDrag(event) {
  if (!cardPress || game.state !== 'running' || !isUnlocked(cardPress.key)) return cancelCardDrag();
  const { key, card } = cardPress;
  const type = TYPES[key];
  const ghost = document.createElement('div');
  ghost.className = 'drag-ghost';
  ghost.innerHTML = `<img src="assets/${key}.png" alt="" draggable="false">`;
  document.body.appendChild(ghost);
  document.body.classList.add('is-card-dragging');
  card.classList.add('dragging');
  game.selected = null;
  $('shovelButton').classList.remove('selected');
  showUnitDetail(key);
  updateCards();
  $('statusText').textContent = isCompactViewport() ? `已选择${type.name}，点击空草地种植` : `拖动${type.name}到空草地，松手即可种植`;
  sound('select');
  dragState = { ...cardPress, active: true, ghost, cell: null, row: -1, col: -1, valid: false, issue: '' };
  updateCardDrag(event);
}

function cellFromPoint(clientX, clientY) {
  const grid = $('grid');
  const point = localPoint(clientX, clientY);
  const rect = localRect(grid.getBoundingClientRect());
  if (point.x < rect.left || point.x > rect.right || point.y < rect.top || point.y > rect.bottom) return null;
  const col = Math.min(COLS - 1, Math.max(0, Math.floor((point.x - rect.left) / rect.width * COLS)));
  const row = Math.min(ROWS - 1, Math.max(0, Math.floor((point.y - rect.top) / rect.height * ROWS)));
  return { row, col, cell: grid.children[row * COLS + col] };
}

function clearDropHighlights() {
  document.querySelectorAll('.cell.drop-valid, .cell.drop-invalid').forEach(cell => {
    cell.classList.remove('drop-valid', 'drop-invalid');
  });
}

function updateCardDrag(event) {
  if (!dragState) return;
  const ghostPoint = localPoint(event.clientX, event.clientY);
  dragState.ghost.style.left = `${ghostPoint.x}px`;
  dragState.ghost.style.top = `${ghostPoint.y}px`;
  const target = cellFromPoint(event.clientX, event.clientY);
  clearDropHighlights();
  dragState.cell = target?.cell || null;
  dragState.row = target?.row ?? -1;
  dragState.col = target?.col ?? -1;
  if (!target) {
    dragState.valid = false;
    dragState.issue = '拖到草地上才能种植';
    dragState.deny = false;
  } else {
    const problem = placementProblem(dragState.key, target.row, target.col);
    dragState.valid = !problem;
    dragState.issue = problem?.message || '';
    dragState.deny = Boolean(problem?.deny);
    target.cell.classList.add(problem ? 'drop-invalid' : 'drop-valid');
  }
  dragState.ghost.classList.toggle('invalid', !dragState.valid);
  dragState.ghost.dataset.hint = dragState.valid ? '' : dragState.issue;
}

function finishCardDrag(event) {
  if (!dragState) return;
  updateCardDrag(event);
  const finished = dragState;
  dragState = null;
  cardPress = null;
  dragClickUntil = performance.now() + 250;
  finished.ghost.remove();
  finished.card.classList.remove('dragging');
  document.body.classList.remove('is-card-dragging');
  clearDropHighlights();
  if (finished.valid) {
    placeUnit(finished.key, finished.row, finished.col);
  } else {
    toast(finished.issue || '这里不能种植');
    if (finished.deny) {
      shakeCard(finished.key);
      sound('deny');
    }
    $('statusText').textContent = isCompactViewport() ? '点击卡牌选择，再点击空草地种植' : '拖动卡牌到空草地即可种植';
  }
  updateCards();
}

function cancelCardDrag() {
  if (dragState) {
    dragState.ghost.remove();
    dragState.card.classList.remove('dragging');
    clearDropHighlights();
    dragClickUntil = performance.now() + 250;
  }
  dragState = null;
  cardPress = null;
  document.body.classList.remove('is-card-dragging');
  updateCards();
}

window.addEventListener('pointermove', event => {
  if (!cardPress) return;
  if (event.pointerId !== cardPress.pointerId) return;
  if (!dragState) {
    if (Math.hypot(event.clientX - cardPress.startX, event.clientY - cardPress.startY) < 6) return;
    startCardDrag(event);
  }
  event.preventDefault();
  updateCardDrag(event);
}, { passive: false });
window.addEventListener('pointerup', event => {
  if (!cardPress || event.pointerId !== cardPress.pointerId) return;
  if (dragState) finishCardDrag(event);
  else cardPress = null;
});
window.addEventListener('pointercancel', () => cancelCardDrag());
function pauseOnBlur() {
  if (game.state === 'running') togglePause();
}
window.addEventListener('blur', pauseOnBlur);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseOnBlur();
});
document.addEventListener('click', event => {
  if (performance.now() >= dragClickUntil) return;
  event.preventDefault();
  event.stopPropagation();
}, true);

function showUnitDetail(key) {
  const type = TYPES[key];
  if (!isUnlocked(key)) {
    $('unitDetail').innerHTML = `
      <div class="detail-title"><strong>${type.name}</strong><span>${type.role}</span></div>
      <p>${type.description}</p>
      <div class="detail-stats"><span>未解锁</span><span>通关第 ${CHARACTER_UNLOCK_LEVELS[key]} 关解锁</span></div>`;
    return;
  }
  $('unitDetail').innerHTML = `
    <div class="detail-title"><strong>${type.name}</strong><span>${type.role}</span></div>
    <p>${type.description}</p>
    <div class="detail-stats"><span>耐久 ${type.hp}</span><span>冷却 ${type.cooldown} 秒</span></div>`;
}

function selectUnit(key) {
  if (game.state !== 'running') return;
  const type = TYPES[key];
  showUnitDetail(key);
  if (!isUnlocked(key)) {
    toast(`${type.name}尚未解锁，通关第 ${CHARACTER_UNLOCK_LEVELS[key]} 关后解锁`);
    shakeCard(key);
    sound('deny');
    return;
  }
  if (game.cooldowns[key] > 0) {
    toast(`${type.name}还在休息，${Math.ceil(game.cooldowns[key])} 秒后可用`);
    return;
  }
  if (game.custard < type.cost) {
    toast(`奶黄不足，还需要 ${type.cost - game.custard}`);
    shakeCard(key);
    sound('deny');
    return;
  }
  game.selected = game.selected === key ? null : key;
  $('shovelButton').classList.remove('selected');
  $('statusText').textContent = game.selected ? (isCompactViewport() ? `已选择${type.name}，点击空草地种植` : `已选择${type.name}，拖到草地或点击空格放置`) : '已取消选择';
  sound('select');
  updateCards();
}

function updateCellPreview(cell, row, col) {
  const preview = cell.querySelector('.cell-preview');
  preview.classList.remove('visible');
  cell.classList.remove('valid', 'invalid');
  if (!game.selected || game.state !== 'running') return;
  if (game.selected === 'shovel') {
    cell.classList.add(plantAt(row, col) ? 'valid' : 'invalid');
    return;
  }
  const occupied = Boolean(plantAt(row, col));
  cell.classList.add(occupied ? 'invalid' : 'valid');
  if (!occupied) {
    preview.src = `assets/${game.selected}.png`;
    preview.classList.add('visible');
  }
}

function placementProblem(key, row, col) {
  if (game.state !== 'running') return { message: '游戏暂停中，先继续游戏吧' };
  if (!isUnlocked(key)) return { message: `${TYPES[key].name}尚未解锁，先去主页解锁`, deny: true };
  const type = TYPES[key];
  if (plantAt(row, col)) return { message: '这里已经有奶家人了' };
  if (game.cooldowns[key] > 0) {
    return { message: `${type.name}还在休息，${Math.ceil(game.cooldowns[key])} 秒后可用`, deny: true };
  }
  if (game.custard < type.cost) {
    return { message: `奶黄不足，还需要 ${type.cost - game.custard}`, deny: true };
  }
  return null;
}

function placeUnit(key, row, col) {
  const problem = placementProblem(key, row, col);
  if (problem) {
    toast(problem.message);
    if (problem.deny) {
      shakeCard(key);
      sound('deny');
    }
    return false;
  }
  const type = TYPES[key];
  game.custard -= type.cost;
  game.cooldowns[key] = type.cooldown;
  game.placed++;
  game.plants.push({
    id: nextId++, type: key, row, col,
    x: xForCol(col), y: yForRow(row),
    hp: type.hp, maxHp: type.hp,
    timer: key === 'egg' || key === 'pig' ? 4 : .35
  });
  if (game.garden.season === 'winter') lightLantern(row);
  game.selected = null;
  $('shovelButton').classList.remove('selected');
  $('statusText').textContent = `${type.name}已就位，继续布置防线吧`;
  spawnEffect('', xForCol(col), yForRow(row) + 30, 'dirt-burst');
  sound('plant');
  render();
  return true;
}

function boardCell(row, col) {
  return $('grid').children[row * COLS + col];
}

function markGardenPlots(reset = false) {
  const icon = 'assets/guardians/' + game.garden.season + '.webp';
  $('gardenIcon').src = icon;
  $('gardenIcon').title = game.garden.hint;
  $('board').style.setProperty('--plot-art', 'url("../' + icon + '")');
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const cell = boardCell(row, col);
      const active = isGardenPlot(game.levelIndex, row, col, game.windCol);
      cell.classList.toggle('season-plot', active);
      if (reset) cell.classList.remove('warn-plot');
      cell.title = active || game.garden.season === 'autumn' ? game.garden.hint : '';
      cell.setAttribute('aria-label', `第 ${row + 1} 行第 ${col + 1} 格` + (active ? '，' + game.garden.label : ''));
    }
  }
}

function lightLantern(row) {
  const wave = Math.max(0, game.wave);
  if (game.litWaves[row] === wave) return;
  const allies = game.plants.filter(plant => plant.row === row);
  if (!allies.some(plant => isGardenPlot(game.levelIndex, row, plant.col))) return;
  game.litWaves[row] = wave;
  for (const plant of allies) plant.shield = Math.max(plant.shield || 0, game.garden.shield);
  spawnEffect('暖灯护盾', xForCol(2), yForRow(row) - 30, 'combat-text shield');
}

function surge(row) {
  const enemies = game.zombies.filter(z => !z.dying && zombieOccupiesRow(z, row));
  if (!enemies.length) return false;
  for (const z of enemies) {
    z.x = Math.min(BOARD_W, z.x + game.garden.push);
    z.slowUntil = Math.max(z.slowUntil, game.time + game.garden.slow);
    z.eating = false;
  }
  spawnEffect('', BOARD_W / 2, yForRow(row), 'lotus-surge', BOARD_W);
  sound('wave');
  return true;
}

function useGarden(row, col) {
  const { garden } = game;
  const target = game.zombies.find(z => !z.dying && z.cast?.row === row && z.cast.col === col);
  if (target) {
    clearGuardianCast(target);
    if (target.type === 'frog') surge(row);
    if (target.type === 'fox') {
      game.windCol = col;
      markGardenPlots();
    }
    if (target.type === 'boss') {
      for (const plant of game.plants) {
        if (zombieOccupiesRow(target, plant.row)) plant.shield = Math.max(plant.shield || 0, game.garden.shield);
      }
    }
    target.nextSkill = game.time + (target.type === 'boss' ? 4 : 9);
    target.slowUntil = Math.max(target.slowUntil, game.time + 4);
    damageZombie(target, Math.floor(target.maxHp * (target.type === 'boss' ? .075 : .14)));
    spawnEffect('反击！', target.x, target.y - 45, 'combat-text damage');
    sound('hit');
    return true;
  }
  // A marked counter takes priority, even while a card or shovel is armed.
  if (game.selected) return false;
  if (garden.season === 'summer' && !isGardenPlot(game.levelIndex, row, col)) return false;
  if (!garden.cooldown) {
    if (!isGardenPlot(game.levelIndex, row, col)) return false;
    toast(garden.hint);
    return true;
  }
  if (game.time < game.gardenReadyAt) {
    toast(garden.label + '还需 ' + Math.ceil(game.gardenReadyAt - game.time) + ' 秒');
    return true;
  }
  if (garden.season === 'summer') {
    if (!surge(row)) {
      toast('这行没有敌人，涌泉已保留');
      return true;
    }
  } else {
    if (col === game.windCol) {
      toast('这一列已经有风了');
      return true;
    }
    game.windCol = col;
    markGardenPlots();
    spawnEffect('引风', xForCol(col), yForRow(row), 'combat-text haste');
    sound('wave');
  }
  game.gardenReadyAt = game.time + garden.cooldown;
  return true;
}

function useCell(row, col) {
  if (performance.now() < dragClickUntil) return;
  if (game.state === 'running' && useGarden(row, col)) return;
  if (game.state !== 'running' || !game.selected) {
    if (game.state === 'running') toast(isCompactViewport() ? '点击卡牌选择，再点击空草地种植' : '拖动卡牌到空草地即可种植');
    return;
  }
  const existing = plantAt(row, col);
  if (game.selected === 'shovel') {
    if (!existing) return toast('这块草地上没有奶家人');
    removePlant(existing);
    game.selected = null;
    $('shovelButton').classList.remove('selected');
    $('statusText').textContent = '已移除角色，可以重新布置阵容';
    sound('shovel');
    return;
  }
  placeUnit(game.selected, row, col);
}

function plantAt(row, col) {
  return game.plants.find(plant => plant.row === row && plant.col === col);
}

function resetGame(autostart = false, level = progress.selectedLevel) {
  progress = ProgressStore.load();
  nextId = 1;
  cancelCardDrag();
  dragClickUntil = 0;
  lastResult = null;
  const waves = levelWaves(level);
  const queue = buildQueue(waves);
  // 局内奶黄每局固定从 0 开始，不读取也不改写存档奶币。
  Object.assign(game, {
    state: autostart ? 'running' : 'ready',
    levelIndex: level,
    garden: GARDENS[Math.floor((level - 1) / 3)],
    gardenReadyAt: 0, windCol: 2, litWaves: Array(ROWS).fill(-1),
    waves,
    scaling: levelScaling(level),
    time: 0, custard: GameEconomy.START_CUSTARD, speed: 1,
    plants: [], zombies: [], projectiles: [], enemyProjectiles: [], custards: [], babies: [],
    selected: null, queue, spawned: 0, kills: 0,
    collected: 0, placed: 0, lostPlants: 0, autoLaughs: 0, wave: -1, naturalTimer: PACING.naturalDropStart, healTimer: HEAL_PULSE_INTERVAL,
    total: queue.length
  });
  Object.keys(game.cooldowns).forEach(key => game.cooldowns[key] = 0);
  stopBabyPerformances();
  $('babyLayer').innerHTML = '';
  $('effectLayer').innerHTML = '';
  const upgradeEffects = applyModeAUpgrades();
  for (let row = 0; row < ROWS; row++) {
    const baby = { row, usesLeft: upgradeEffects.babyUses, maxUses: upgradeEffects.babyUses, cooldownUntil: 0, element: document.createElement('button') };
    baby.element.className = 'baby-button';
    baby.element.style.left = pctX(62);
    baby.element.style.top = pctY(yForRow(row));
    baby.element.innerHTML = `<img src="assets/baby-glance.png" alt="第 ${row + 1} 行奶娃">`;
    baby.element.title = `奶娃 (${baby.usesLeft}/${baby.maxUses} 次)`;
    baby.element.addEventListener('click', () => triggerBaby(row, false));
    $('babyLayer').appendChild(baby.element);
    game.babies.push(baby);
  }
  $('speedButton').textContent = '1×';
  $('shovelButton').classList.remove('selected');
  $('statusText').textContent = '先放奶蛋攒奶黄，再布置攻击角色';
  const garden = game.garden;
  $('board').dataset.season = garden.season;
  markGardenPlots(true);
  $('guardMark').hidden = true;
  $('brandLevel').textContent = `第 ${level} 关 · ${garden.name}`;
  applyCardLocks();
  hideModal();
  updatePauseButton();
  render();
  lastFrame = performance.now();
  if (autostart) hideHome(); else showHome();
}

function startLevel(level) {
  progress = ProgressStore.load();
  const target = Math.max(1, Math.floor(Number(level) || 1));
  if (target > MAX_LEVEL) {
    toast(`第 ${MAX_LEVEL} 关就是最终关，可以重复挑战`);
    sound('deny');
    return;
  }
  if (target > progress.highestCleared + 1) {
    toast(`先通关第 ${nextChallengeLevel()} 关才能继续`);
    sound('deny');
    return;
  }
  const remembered = saveProgress(saved => { saved.selectedLevel = target; });
  resetGame(true, target);
  initAudio();
  sound('start');
  const hint = target === 1 ? '点落下的奶黄，再种奶蛋' : game.garden.hint;
  toast(remembered ? `第 ${target} 关 · ${hint}` : '选关保存失败，本局仍可继续');
}

function restartLevel() {
  startLevel(game.levelIndex || progress.selectedLevel);
}

function showHome() {
  game.state = 'ready';
  hideModal();
  document.body.classList.add('home-open');
  $('homeScreen').classList.add('visible');
  previewLevel = progress.selectedLevel;
  renderHome();
  updatePauseButton();
  lastFrame = performance.now();
}

function hideHome() {
  $('homeScreen').classList.remove('visible');
  document.body.classList.remove('home-open');
  fitTowerBoard();
}

// 手机横屏对局：棋盘保持 1080:550 比例，并按视口剩余高度约束宽度，
// 保证五条行与底部状态栏都在同一屏内；极端矮视口下由 #app 纵向滚动兜底。
function fitTowerBoard() {
  const root = document.documentElement;
  const frame = document.querySelector('.board-frame');
  const play = document.querySelector('.play-column');
  if (!frame || !play) return;
  if (!root.classList || !root.classList.contains('landscape-mode')) {
    frame.style.width = '';
    return;
  }
  if (typeof window.getComputedStyle !== 'function') return;
  const cs = window.getComputedStyle(frame);
  const playH = Number(play.clientHeight) || 0;
  const playW = Number(play.clientWidth) || 0;
  if (!playH || !playW) return;
  const strip = document.querySelector('.level-strip');
  const footer = document.querySelector('.board-footer');
  const gap = 3;
  const border = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
  const pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const chromeH = border + pad || 8;
  const availH = playH - (strip ? strip.offsetHeight : 0) - (footer ? footer.offsetHeight : 0) - gap * 2;
  const ratio = 1080 / 550;
  const byHeight = (availH - chromeH) * ratio + chromeH;
  const width = Math.max(150, Math.min(playW, Math.floor(byHeight)));
  frame.style.width = `${width}px`;
}

function leaveToHome() {
  // 中途离开不结算：局内奶黄直接清空，不写回存档。
  progress = ProgressStore.load();
  stopBabyPerformances();
  showHome();
  sound('select');
  setTimeout(() => {
    window.location.href = 'index.html';
  }, 300);
}

function nextChallengeLevel() {
  return Math.min(MAX_LEVEL, progress.highestCleared + 1);
}

function renderHome() {
  $('homeMilkCoin').textContent = progress.milkCoin;
  $('homeCleared').textContent = progress.highestCleared;
  $('homeUnlocked').textContent = progress.unlocked.length;
  $('homeRosterCount').textContent = progress.unlocked.length;
  const nextChip = $('homeNextChip');
  if (progress.highestCleared >= MAX_LEVEL) {
    nextChip.textContent = `已通关全部 ${MAX_LEVEL} 关`;
  } else {
    nextChip.innerHTML = `下一关 <b id="homeNextLevel">${nextChallengeLevel()}</b>`;
  }
  renderLevelTrack();
  renderLevelPreview();
  renderRoster();
  applyCardLocks();
}

function renderLevelTrack() {
  const chapter = Math.floor((previewLevel - 1) / 3);
  const start = chapter * 3 + 1;
  const end = start + 2;
  $('trackRange').textContent = `${GARDENS[chapter].name} · 第 ${start} – ${end} 关`;
  $('trackPrev').disabled = start <= 1;
  $('trackNext').disabled = end >= MAX_LEVEL;
  const nodes = [];
  for (let level = start; level <= end; level++) {
    const cleared = level <= progress.highestCleared;
    const current = level === progress.highestCleared + 1;
    const locked = level > progress.highestCleared + 1;
    const selected = level === previewLevel;
    const boss = level === MAX_LEVEL || CHAPTER_ENDS[level];
    const reward = cleared ? repeatReward(level) : firstClearReward(level);
    const status = cleared
      ? '<span class="node-status"><svg><use href="#i-check"></use></svg>已通关</span>'
      : current
        ? '<span class="node-status">待挑战</span>'
        : '<span class="node-status">未解锁</span>';
    const rewardMarkup = locked
      ? '<span class="node-lock"><svg><use href="#i-lock"></use></svg></span>'
      : `<span class="node-reward"><svg><use href="#i-coin"></use></svg>+${reward}</span>`;
    nodes.push(`
      <button class="level-node ${cleared ? 'cleared' : ''} ${current ? 'current' : ''} ${locked ? 'locked' : ''} ${selected ? 'selected' : ''}" data-level="${level}" aria-pressed="${selected}" aria-label="第 ${level} 关${locked ? '，未解锁' : cleared ? `，已通关${progress.stars.tower[level]}星` : '，待挑战'}">
        ${boss ? '<span class="node-boss">BOSS</span>' : ''}
        <span class="node-index">${cleared ? '★'.repeat(progress.stars.tower[level]) : levelWaveCount(level) + ' 波'}</span>
        <strong class="node-title">第 ${level} 关</strong>
        ${status}
        ${rewardMarkup}
      </button>`);
  }
  $('levelTrack').innerHTML = nodes.join('');
}

function renderLevelPreview() {
  const level = previewLevel;
  const locked = level > progress.highestCleared + 1;
  const firstClear = level > progress.highestCleared;
  const reward = firstClear ? firstClearReward(level) : repeatReward(level);
  const boss = level === 12;
  const guardian = ZOMBIES[CHAPTER_ENDS[level]];
  const scaling = levelScaling(level);
  const waves = levelWaves(level);
  const enemies = [...new Set(waves.flatMap(wave => wave.types))]
    .map(type => `<img src="${ZOMBIES[type].image}" title="${ZOMBIES[type].name}" alt="${ZOMBIES[type].name}">`)
    .join('');
  const garden = GARDENS[Math.floor((level - 1) / 3)];
  $('levelPreview').dataset.season = garden.season;
  $('levelPreview').innerHTML = `
    <div class="preview-main">
      <span class="preview-kicker">守护${garden.name}${boss ? ' · 最终决战' : ''}</span>
      <h3>第 ${level} 关<small>${levelWaveCount(level)} 波敌人 · 无自动救场 / 无阵亡</small></h3>
      <div class="preview-tags">
        <span>${waves.reduce((count, wave) => count + wave.types.length, 0)} 名敌人</span>
        <span>${difficultyLabel(level)}</span>
        <span>敌人血量 ×${scaling.hp.toFixed(2)}</span>
        ${boss ? '<span class="boss-tag">奶康出没</span>' : guardian ? `<span class="boss-tag">${guardian.name}</span>` : ''}
      </div>
      <p class="garden-rule"><img src="assets/guardians/${garden.season}.webp" alt="">${garden.hint}</p>
      <div class="preview-enemies">${enemies}</div>
      <button id="scoutButton" class="scout-button">查看每波阵容 ›</button>
    </div>
    <div class="preview-action">
      <span class="preview-reward-label">${firstClear ? '首通奖励' : '重复通关 · 30%'}</span>
      <strong class="preview-reward"><svg><use href="#i-coin"></use></svg>+${reward}</strong>
      <small>${locked ? `先守住第 ${level - 1} 关` : boss ? '最终关' : firstClear ? '通关后解锁下一关' : '再战可得奶币'}</small>
      <button id="homeStartButton" class="primary-button home-start-button" ${locked ? 'disabled' : ''}>${locked ? '尚未解锁' : firstClear ? '开始守护' : '重玩本关'}<svg><use href="#i-play"></use></svg></button>
    </div>`;
  $('scoutButton').addEventListener('click', () => showScout(level, waves, hideModal));
  if (!locked) $('homeStartButton').addEventListener('click', () => startLevel(level));
}

function renderRoster() {
  $('rosterGrid').innerHTML = UNIT_ORDER.map(key => {
    const type = TYPES[key];
    const unlocked = isUnlocked(key);
    const initial = STARTING_UNITS.includes(key);
    if (unlocked) {
      return `
        <article class="roster-card" title="${type.description}">
          <img src="assets/${key}.png" alt="${type.name}">
          <div class="roster-copy"><strong>${type.name}<em>${initial ? '初始' : '已解锁'}</em></strong><span>${type.role}</span></div>
        </article>`;
    }
    const requiredLevel = CHARACTER_UNLOCK_LEVELS[key];
    return `
      <article class="roster-card locked" title="${type.description}">
        <img src="assets/${key}.png" alt="${type.name}">
        <div class="roster-copy"><strong>${type.name}</strong><span>${type.role}</span></div>
        <span class="unlock-requirement">通关第 ${requiredLevel} 关解锁</span>
      </article>`;
  }).join('');
}

function selectLevel(level) {
  progress = ProgressStore.load();
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) return;
  if (level <= progress.highestCleared + 1 && progress.selectedLevel !== level) {
    if (!saveProgress(saved => { saved.selectedLevel = level; })) {
      toast('选关保存失败，请检查浏览器存储空间');
    }
    sound('select');
  }
  previewLevel = level;
  renderHome();
}

function shiftTrack(direction) {
  const start = Math.floor((previewLevel - 1) / 3 + direction) * 3 + 1;
  if (start < 1 || start > MAX_LEVEL) return;
  previewLevel = Math.max(start, Math.min(start + 2, progress.selectedLevel));
  renderLevelTrack();
  renderLevelPreview();
}

function showScout(level, waves, close) {
  const rows = waves.map(({ start, types }, index) => {
    const counts = new Map();
    for (const type of types) counts.set(type, (counts.get(type) || 0) + 1);
    const group = [...counts].map(([type, count]) => {
      const enemy = ZOMBIES[type];
      return `<span class="enemy-chip"><img src="${enemy.image}" alt="">${enemy.name} ×${count}</span>`;
    }).join('');
    const time = `${Math.floor(start / 60)}:${String(start % 60).padStart(2, '0')}`;
    return `<li class="scout-wave"><strong>第 ${index + 1} 波<small>${time}</small></strong><div>${group}</div></li>`;
  });
  showModal(`
    <h2>第 ${level} 关 · 来敌预报</h2>
    <p>时间按局内计时，列出每波预定出场的敌人，不含召唤援军。</p>
    ${CHAPTER_ENDS[level] ? `<p>末波 · ${ZOMBIES[CHAPTER_ENDS[level]].name}　${ZOMBIES[CHAPTER_ENDS[level]].counter}。</p>` : ''}
    <ol>${rows.join('')}</ol>
    <button id="scoutClose" class="primary-button">返回</button>`, 'scout', { onEscape: close });
  $('scoutClose').addEventListener('click', close);
}

function showResetConfirm() {
  showModal(`
    <span class="modal-kicker">重置进度</span>
    <h2>清空两种玩法的进度？</h2>
    <p>奶币、强化等级、两个模式的通关星级、徽章、选关记录和无尽最佳都会清空。已解锁角色只保留初始四人。可先到首页「玩法说明」下载存档备份。</p>
    <div class="result-actions">
      <button class="secondary-button" id="resetCancel">取消</button>
      <button class="danger-button" id="resetConfirm">清空全部进度</button>
    </div>`, 'compact', { onEscape: hideModal });
  $('resetCancel').addEventListener('click', hideModal);
  $('resetConfirm').addEventListener('click', () => {
    const fresh = ProgressStore.defaultProgress();
    if (!ProgressStore.save(fresh)) {
      hideModal();
      toast('重置失败，原进度已保留');
      return;
    }
    progress = fresh;
    previewLevel = 1;
    hideModal();
    resetGame(false);
    toast('进度已重置，重新开始吧');
    sound('start');
  });
}

function spawnZombie(type, row = Math.floor(Math.random() * ROWS), summoned = false) {
  const config = ZOMBIES[type];
  const hp = Math.round(config.hp * game.scaling.hp);
  if (type === 'boss') row = Math.min(row, ROWS - 2);
  game.zombies.push({
    id: nextId++, type, row,
    x: 1050 + randomBetween(0, 25),
    y: type === 'boss' ? (row + 1) * ROW_H : yForRow(row),
    hp, maxHp: hp,
    speed: config.speed * game.scaling.speed,
    bite: Math.round(config.bite * game.scaling.bite),
    biteTimer: .4, attackTimer: .8, eating: false,
    poisonUntil: 0, poisonTick: 0, burnUntil: 0, burnTick: 0, slowUntil: 0,
    jumped: false, skillCount: 0, nextSkill: game.time + 5, enraged: false,
    healTimer: 0.5, healedUntil: 0,
    shield: 0, maxShield: 0, shieldTimer: 1.5, shieldFlashUntil: 0, throwingUntil: 0, auraTimer: .5,
    phase2: false,
    hasteUntil: 0, hasteMul: 1,
    knockbackGraceUntil: 0,
    dying: false, deathAt: 0, fallTilt: 0
  });
  game.spawned++;
  if (summoned) game.total++;
  if (config.skill) {
    announce(config.name + '来袭！');
    sound('wave');
  }
  if (type === 'boss') {
    announce('奶康来了！降维打击！');
    sound('wave');
    playNaikangEntranceAudio();
  }
}

function spawnCustard(x, y, falling = false, value = 25) {
  game.custards.push({
    id: nextId++, x, y: falling ? 15 : y,
    targetY: falling ? y : y - 16,
    life: 12, falling, collected: false, value
  });
}

function collectCustard(id) {
  if (game.state !== 'running') return;
  const drop = game.custards.find(item => item.id === id);
  if (!drop) return;
  game.custards = game.custards.filter(item => item.id !== id);
  game.custard += drop.value;
  game.collected += drop.value;
  $('resourcePill').classList.remove('bump');
  void $('resourcePill').offsetWidth;
  $('resourcePill').classList.add('bump');
  sound('collect');
  render();
}

function update(dt) {
  game.time += dt;
  game.naturalTimer -= dt;
  if (game.naturalTimer <= 0) {
    spawnCustard(randomBetween(180, 970), randomBetween(70, 500), true);
    game.naturalTimer = PACING.naturalDropInterval;
  }
  Object.keys(game.cooldowns).forEach(key => {
    game.cooldowns[key] = Math.max(0, game.cooldowns[key] - dt);
  });
  updateWaves();
  updateCustards(dt);
  updatePlants(dt);
  updateProjectiles(dt);
  updateEnemyProjectiles(dt);
  updateZombies(dt);
  if (!game.queue.length && !game.zombies.length && game.state === 'running') finishGame(true);
}

function updateWaves() {
  let currentWave = 0;
  game.waves.forEach((wave, index) => { if (game.time >= wave.start) currentWave = index; });
  if (currentWave !== game.wave) {
    game.wave = currentWave;
    if (game.garden.season === 'winter') {
      for (let row = 0; row < ROWS; row++) lightLantern(row);
    }
    announce(currentWave === game.waves.length - 1 ? '最后一波！' : `第 ${currentWave + 1} / ${game.waves.length} 波`);
    if (currentWave > 0) sound('wave');
  }
  while (game.queue.length && game.queue[0].time <= game.time) {
    const { type, row } = game.queue.shift();
    spawnZombie(type, row);
  }
}

function updateCustards(dt) {
  for (const drop of game.custards) {
    drop.life -= dt;
    if (drop.falling && drop.y < drop.targetY) drop.y = Math.min(drop.targetY, drop.y + PACING.fallSpeed * dt);
  }
  game.custards = game.custards.filter(drop => drop.life > 0);
}

function attackRate(plant, base) {
  if (plant.type === 'rooster') return base;
  const boosted = game.plants.some(other => other.type === 'rooster' && other.row === plant.row);
  const wind = game.garden.season === 'autumn' && plant.col === game.windCol;
  const warm = game.garden.season === 'winter' && isGardenPlot(game.levelIndex, plant.row, plant.col);
  return base / (boosted ? 1.25 : 1) / (wind || warm ? game.garden.rate : 1);
}

function updateRowHealing(dt) {
  game.healTimer -= dt;
  if (game.healTimer > 0) return;
  game.healTimer += HEAL_PULSE_INTERVAL;
  const pulse = applyModeAUpgrades().babyHealPerPulse;
  if (pulse <= 0) return;
  game.plants.forEach(plant => {
    const healed = Math.min(plant.maxHp - plant.hp, pulse);
    if (healed <= 0) return;
    plant.hp += healed;
    spawnEffect(`+${healed}`, plant.x, plant.y - 25, 'combat-text heal');
  });
}

function updatePlants(dt) {
  const plantsSnapshot = [...game.plants];
  const damageMul = applyModeAUpgrades().babyDamageMul;
  for (const plant of plantsSnapshot) {
    const type = TYPES[plant.type];
    if (plant.frozenUntil > game.time) continue;
    const fertile = game.garden.season === 'spring' && type.produce && isGardenPlot(game.levelIndex, plant.row, plant.col);
    plant.timer = Math.max(0, plant.timer - dt * (fertile ? game.garden.rate : 1));
    if (plant.type === 'rooster') continue;
    const targets = game.zombies
      .filter(zombie => !zombie.dying && zombieOccupiesRow(zombie, plant.row) && zombie.x >= plant.x - 15 && zombie.x - plant.x <= (type.range ?? Infinity))
      .sort((a, b) => a.x - b.x);
    if (plant.type === 'egg' || plant.type === 'pig') {
      if (plant.timer <= 0) {
        spawnCustard(plant.x, plant.y, false, type.produce);
        plant.timer += type.rate;
        animateEntity('plants', plant.id, 'attacking', 300);
        sound('produce');
      }
      continue;
    }
    if (plant.type === 'rabbit') {
      if (plant.timer <= 0) {
        const friends = game.plants.filter(friend => Math.abs(friend.row - plant.row) <= 1 && Math.abs(friend.col - plant.col) <= 1 && friend.hp < friend.maxHp);
        friends.forEach(friend => {
          friend.hp = Math.min(friend.maxHp, friend.hp + 24);
          spawnEffect('+24', friend.x, friend.y - 25, 'combat-text heal');
        });
        if (friends.length) {
          animateEntity('plants', plant.id, 'attacking', 300);
          sound('heal');
        }
        plant.timer += type.rate;
      }
      continue;
    }
    if (plant.type === 'dog') {
      if (plant.timer <= 0 && (targets.length || game.zombies.some(z => !z.dying && zombieOccupiesRow(z, plant.row)))) {
        if (targets.length && targets[0].x - plant.x <= type.range) {
          damageZombie(targets[0], type.damage * damageMul);
          spawnEffect('嗷呜', plant.x + 45, plant.y - 30, 'combat-text');
        } else {
          game.zombies.filter(z => !z.dying && zombieOccupiesRow(z, plant.row)).forEach(z => z.slowUntil = game.time + 4);
          spawnEffect('汪汪！减速', plant.x + 60, plant.y - 25, 'combat-text');
        }
        plant.timer += attackRate(plant, type.rate);
        animateEntity('plants', plant.id, 'attacking', 300);
        sound('bark');
      }
      continue;
    }
    // After the last reinforcements, ranged allies on lit plots can turn and assist.
    let guided = false;
    if (plant.timer <= 0 && type.projectile && !targets.length && game.levelIndex === MAX_LEVEL
        && isGardenPlot(game.levelIndex, plant.row, plant.col)) {
      const boss = game.zombies.find(z => z.isolated && !z.dying);
      if (boss && Math.hypot(boss.x - plant.x, boss.y - plant.y) <= type.range) {
        targets.push(boss);
        guided = true;
      }
    }
    if (!targets.length || plant.timer > 0) continue;
    const target = targets[0];
    if (type.projectile) {
      const count = plant.type === 'monkey' ? Math.min(2, targets.length) : 1;
      for (let i = 0; i < count; i++) {
        game.projectiles.push({
          id: nextId++, kind: type.projectile, row: plant.row, guided,
          x: plant.x + 28, y: plant.y - 18 + i * 12,
          speed: type.projectile === 'fire' ? 280 : 350,
          damage: type.damage * damageMul, targetId: targets[i].id,
          splashDamage: plant.type === 'dragon' ? type.damage * .5 * damageMul : 0,
          poison: plant.type === 'snake', splash: plant.type === 'dragon'
        });
      }
      sound(plant.type === 'snake' ? 'snake' : plant.type === 'monkey' ? 'monkey' : type.projectile === 'fire' ? 'fire' : 'throw');
    } else if (plant.type === 'tiger') {
      damageZombie(target, type.damage * damageMul);
      spawnEffect('', target.x, target.y, 'slash-effect');
      sound('tiger');
      sound('hit');
    } else if (plant.type === 'ox' || plant.type === 'goat' || plant.type === 'horse') {
      damageZombie(target, type.damage * damageMul);
      const canKnock = plant.type !== 'ox' && !target.eating && game.time >= target.knockbackGraceUntil;
      if (canKnock) {
        target.x += plant.type === 'goat' ? 65 : 48;
        target.knockbackGraceUntil = game.time + 4;
        if (plant.type === 'horse') {
          spawnEffect('', (plant.x + target.x) / 2, plant.y, 'charge-effect', Math.max(80, target.x - plant.x));
        }
        spawnEffect(plant.type === 'horse' ? '冲锋！' : '嘿！', target.x, target.y - 35, 'combat-text');
      } else {
        spawnEffect(plant.type === 'horse' ? '突刺！' : '顶！', target.x, target.y - 35, 'combat-text');
      }
      sound(plant.type === 'goat' ? 'goat' : plant.type === 'horse' ? 'horse' : 'ox');
      sound('hit');
    }
    plant.timer += attackRate(plant, type.rate);
    animateEntity('plants', plant.id, 'attacking', 280);
  }
  updateRowHealing(dt);
}

function updateProjectiles(dt) {
  const active = new Set();
  for (const projectile of game.projectiles) {
    let target = game.zombies.find(zombie => zombie.id === projectile.targetId && !zombie.dying);
    let impact;
    if (projectile.guided) {
      if (!target) continue;
      impact = advanceGuided(projectile, target, dt);
    } else {
      projectile.x += projectile.speed * dt;
      if (!target) {
        target = game.zombies.find(zombie => !zombie.dying && zombieOccupiesRow(zombie, projectile.row) && Math.abs(zombie.x - projectile.x) < 24);
      }
      impact = target && projectile.x >= target.x - 15;
    }
    if (impact) {
      damageZombie(target, projectile.damage);
      if (projectile.poison) {
        target.poisonUntil = game.time + 4;
        target.poisonTick = game.time + .5;
        spawnEffect('', target.x, target.y - 15, 'poison-burst');
      }
      if (projectile.splash) {
        if (!target.dying) {
          target.burnUntil = game.time + DRAGON_BURN.seconds;
          target.burnTick = game.time + DRAGON_BURN.interval;
        }
        game.zombies.filter(zombie => !zombie.dying && zombie.id !== target.id && Math.abs(zombie.x - target.x) < 115 && zombieLaneRows(target).some(row => zombieOccupiesRow(zombie, row)))
          .forEach(zombie => damageZombie(zombie, projectile.splashDamage || 24));
      }
      sound('impact');
    } else if (projectile.x < BOARD_W + 40) {
      active.add(projectile.id);
    }
  }
  game.projectiles = game.projectiles.filter(projectile => active.has(projectile.id));
}

function spawnEnemyProjectile(zombie, target, kind = 'orange') {
  const bossShot = kind === 'boss-rock';
  const eliteShot = kind === 'elite-shot';
  const baseDamage = bossShot ? 80 : eliteShot ? ZOMBIES.jumper.damage : ZOMBIES.spitter.damage;
  game.enemyProjectiles.push({
    id: nextId++, kind, targetId: target.id,
    x: zombie.x - 25, y: zombie.y - 30,
    speed: bossShot ? 230 : eliteShot ? 330 : 300,
    damage: Math.round(zombieDamage(zombie, baseDamage) * game.scaling.bite)
  });
  spawnEffect(bossShot ? '降维打击！' : eliteShot ? '远程射击！' : '橘子！', zombie.x, zombie.y - 65, 'combat-text damage');
  sound(bossShot ? 'fire' : 'throw');
}

function advanceGuided(projectile, target, dt) {
  const dx = target.x - projectile.x;
  const dy = target.y - 20 - projectile.y;
  const distance = Math.hypot(dx, dy);
  const step = projectile.speed * dt;
  if (distance <= step + 22) return true;
  projectile.x += dx / distance * step;
  projectile.y += dy / distance * step;
  return false;
}

function updateEnemyProjectiles(dt) {
  const active = new Set();
  for (const projectile of game.enemyProjectiles) {
    const target = game.plants.find(plant => plant.id === projectile.targetId);
    if (!target) continue;
    if (advanceGuided(projectile, target, dt)) {
      damagePlant(target, projectile.damage);
      spawnEffect(`-${projectile.damage}`, target.x, target.y - 35, 'combat-text damage');
      sound('impact');
    } else {
      active.add(projectile.id);
    }
  }
  game.enemyProjectiles = game.enemyProjectiles.filter(projectile => active.has(projectile.id));
}

function damagePlant(plant, amount) {
  if (!game.plants.includes(plant)) return;
  // Shield absorbs damage first
  if (plant.shield && plant.shield > 0) {
    if (plant.shield >= amount) {
      plant.shield -= amount;
      return;
    }
    amount -= plant.shield;
    plant.shield = 0;
  }
  plant.hp -= amount;
  animateEntity('plants', plant.id, 'hurt', 180);
  if (plant.hp <= 0) {
    game.lostPlants++;
    removePlant(plant);
  }
}

function clearGuardianCast(zombie) {
  const { row, col } = zombie.cast;
  boardCell(row, col).classList.remove('warn-plot');
  $('guardMark').hidden = true;
  zombie.cast = null;
}

function beginGuardianCast(zombie) {
  const { row, col } = TowerLogic.guardianTarget(zombie, game.plants, game.windCol);
  zombie.cast = { row, col, at: game.time + 3.5 };
  boardCell(row, col).classList.add('warn-plot');
  const mark = $('guardMark');
  mark.hidden = false;
  mark.style.left = pctX(xForCol(col));
  mark.style.top = pctY(yForRow(row));
  sound('wave');
}

function updateGuardian(zombie) {
  const cfg = ZOMBIES[zombie.type];
  if (!zombie.cast) {
    if (game.time >= zombie.nextSkill) beginGuardianCast(zombie);
    return;
  }
  const { row, col, at } = zombie.cast;
  if (game.time < at) return;
  clearGuardianCast(zombie);
  zombie.castingUntil = game.time + .8;
  zombie.nextSkill = game.time + (zombie.hp <= zombie.maxHp / 2 ? 6 : 9);
  if (zombie.type === 'bear') {
    const target = plantAt(row, col);
    if (target) damagePlant(target, zombieDamage(zombie, cfg.damage));
    spawnEffect('', xForCol(col), yForRow(row), 'berry-impact');
  } else if (zombie.type === 'frog') {
    for (const ally of game.zombies) {
      if (ally.dying || ally.row !== row) continue;
      ally.hasteUntil = Math.max(ally.hasteUntil, game.time + 6);
      ally.hasteMul = cfg.haste;
    }
  } else {
    for (const ally of game.zombies) {
      if (ally.dying || Math.abs(ally.row - row) > 1) continue;
      ally.shield = Math.max(ally.shield, cfg.shield);
      ally.maxShield = Math.max(ally.maxShield, ally.shield);
    }
  }
  spawnEffect(cfg.skill, zombie.x, zombie.y - 40, 'combat-text haste');
  sound('throw');
}

function updateBossSkill(zombie) {
  const spent = (zombie.squads || 0) >= ZOMBIES.boss.maxSquads;
  if (game.levelIndex === MAX_LEVEL && spent && !zombie.isolated && !game.queue.length
      && game.zombies.every(z => z === zombie || z.dying)) {
    zombie.isolated = true;
    announce('援军已清 · 灯格射手合围！');
  }
  if (!zombie.enraged && zombie.hp <= zombie.maxHp * .4) {
    zombie.enraged = true;
    announce('奶康暴怒！');
    spawnEffect('暴怒！', zombie.x, zombie.y - 80, 'combat-text damage');
  }
  if (zombie.cast) {
    if (game.time < zombie.cast.at) return;
    const row = zombie.cast.row;
    clearGuardianCast(zombie);
    for (const plant of game.plants) {
      if (plant.row === row) plant.frozenUntil = game.time + ZOMBIES.boss.frostSeconds;
    }
    spawnEffect('寒潮', xForCol(3), yForRow(row), 'combat-text shield');
    zombie.nextSkill = game.time + 4;
    return;
  }
  if (game.time < zombie.nextSkill) return;
  const rally = zombie.skillCount % 3 === 0 || !game.plants.length;
  if (game.levelIndex === MAX_LEVEL && (zombie.skillCount % 3 === 2 || (rally && spent))) {
    beginGuardianCast(zombie);
    zombie.frostCount = (zombie.frostCount || 0) + 1;
    zombie.skillCount++;
    return;
  }
  if (rally) {
    zombie.squads = (zombie.squads || 0) + 1;
    const summonType = zombie.skillCount % 2 === 0 ? 'runner' : 'basic';
    spawnZombie(summonType, (zombie.row + 1) % ROWS, true);
    spawnZombie(summonType, (zombie.row + ROWS - 1) % ROWS, true);
    spawnEffect('召唤援军！', zombie.x, zombie.y - 80, 'combat-text damage');
    sound('wave');
  } else {
    const ordered = [...game.plants].sort((a, b) => b.x - a.x).slice(0, 2);
    const targets = ordered.length > 1 ? ordered : [ordered[0], ordered[0]];
    targets.forEach(target => spawnEnemyProjectile(zombie, target, 'boss-rock'));
  }
  zombie.skillCount++;
  zombie.nextSkill = game.time + (zombie.enraged ? 3.6 : 5.5);
}

function moveZombie(zombie, distance) {
  const nextX = zombie.x - distance;
  const blocker = game.plants
    .filter(plant => zombieOccupiesRow(zombie, plant.row) && zombie.x > plant.x + 22 && nextX < plant.x + 23)
    .sort((a, b) => b.x - a.x)[0];
  zombie.x = blocker ? blocker.x + 23 : nextX;
}

function nearbyZombies(source, radius) {
  return game.zombies.filter(other => other !== source && !other.dying && other.hp > 0
    && Math.hypot(other.x - source.x, other.y - source.y) <= radius);
}

function isZombieBuffed(zombie) {
  return nearbyZombies(zombie, ZOMBIES.cone.aura.radius).some(other => other.type === 'cone');
}

function zombieDamage(zombie, baseDamage) {
  const mul = isZombieBuffed(zombie) ? ZOMBIES.cone.aura.attackMul : 1;
  return Math.round(baseDamage * mul);
}

function updateZombieSupport(dt) {
  const living = game.zombies.filter(zombie => !zombie.dying && zombie.hp > 0);
  for (const zombie of living) {
    if (zombie.type !== 'basic') continue;
    zombie.healTimer -= dt;
    if (zombie.healTimer > 0) continue;
    const heal = ZOMBIES.basic.heal;
    while (zombie.healTimer <= 0) {
      zombie.healTimer += heal.interval;
      nearbyZombies(zombie, heal.radius).forEach(ally => {
        if (ally.hp >= ally.maxHp) return;
        const amount = Math.min(ally.maxHp - ally.hp, heal.amount);
        ally.hp += amount;
        ally.healedUntil = game.time + .5;
        // 多只奶豆的数值照常叠加，同一目标每秒只弹一条 +N 飘字降噪。
        if (game.time >= (ally.healFloatUntil || 0)) {
          ally.healFloatUntil = game.time + 1;
          spawnEffect(`+${amount}`, ally.x, ally.y - 45, 'combat-text heal');
        }
      });
    }
  }
  for (const zombie of living) {
    if (zombie.type !== 'bucket') continue;
    zombie.shieldTimer -= dt;
    if (zombie.shieldTimer > 0) continue;
    const aura = ZOMBIES.bucket.shieldAura;
    while (zombie.shieldTimer <= 0) {
      zombie.shieldTimer += aura.interval;
      nearbyZombies(zombie, aura.radius).forEach(ally => {
        ally.maxShield = Math.max(ally.maxShield || 0, aura.amount);
        const current = ally.shield || 0;
        if (current >= aura.amount) return;
        const gained = aura.amount - current;
        ally.shield = aura.amount;
        ally.shieldFlashUntil = game.time + .6;
        spawnEffect(`+${gained}盾`, ally.x, ally.y - 45, 'combat-text shield');
      });
    }
  }
  for (const zombie of living) {
    if (zombie.type !== 'brute') continue;
    zombie.auraTimer -= dt;
    if (zombie.auraTimer > 0) continue;
    const aura = ZOMBIES.brute.aura;
    while (zombie.auraTimer <= 0) {
      zombie.auraTimer += aura.interval;
      const targets = game.plants.filter(plant => Math.hypot(plant.x - zombie.x, plant.y - zombie.y) <= aura.radius);
      if (!targets.length) continue;
      spawnEffect('降智光环！', zombie.x, zombie.y - 60, 'combat-text aura');
      targets.forEach(plant => {
        if (game.plants.includes(plant)) damagePlant(plant, zombieDamage(zombie, aura.damage));
      });
    }
  }
}

function updateZombies(dt) {
  const ticks = TowerLogic.tickDamage(applyModeAUpgrades().babyDotMul);
  updateZombieSupport(dt);
  for (const zombie of [...game.zombies]) {
    if (zombie.dying) continue;
    if (zombie.poisonUntil > game.time && game.time >= zombie.poisonTick) {
      zombie.poisonTick += .5;
      damageZombie(zombie, ticks.poison);
      if (zombie.dying) continue;
    }
    if (zombie.burnUntil > game.time && game.time >= zombie.burnTick) {
      zombie.burnTick += DRAGON_BURN.interval;
      damageZombie(zombie, ticks.burn);
      if (zombie.dying) continue;
    }
    if (zombie.type === 'boss') updateBossSkill(zombie);
    if (ZOMBIES[zombie.type].skill) updateGuardian(zombie);
    const blockers = game.plants
      .filter(plant => zombieOccupiesRow(zombie, plant.row) && zombie.x - plant.x < 48 && zombie.x - plant.x > -22)
      .sort((a, b) => b.x - a.x);
    const blocker = blockers[0];
    if (zombie.type === 'jumper' && !zombie.phase2 && zombie.hp <= zombie.maxHp * ZOMBIES.jumper.phase2At) {
      zombie.phase2 = true;
      zombie.speed *= ZOMBIES.jumper.phase2SpeedMul;
      spawnEffect('狂暴近战！', zombie.x, zombie.y - 55, 'combat-text haste');
      sound('throw');
    }
    let rangedTarget = null;
    if (zombie.type === 'spitter' && !blocker) {
      rangedTarget = game.plants
        .filter(plant => zombieOccupiesRow(zombie, plant.row) && plant.x < zombie.x && zombie.x - plant.x <= ZOMBIES.spitter.range)
        .sort((a, b) => b.x - a.x)[0] || null;
    } else if (zombie.type === 'jumper' && !zombie.phase2) {
      rangedTarget = game.plants
        .filter(plant => zombieOccupiesRow(zombie, plant.row) && plant.x < zombie.x && zombie.x - plant.x <= ZOMBIES.jumper.range)
        .sort((a, b) => b.x - a.x)[0] || null;
    }
    zombie.eating = Boolean(blocker) && !rangedTarget;
    if (rangedTarget) {
      zombie.attackTimer -= dt;
      if (zombie.attackTimer <= 0) {
        const kind = zombie.type === 'jumper' ? 'elite-shot' : 'orange';
        spawnEnemyProjectile(zombie, rangedTarget, kind);
        zombie.attackTimer += zombie.type === 'jumper' ? ZOMBIES.jumper.rate : ZOMBIES.spitter.rate;
        if (zombie.type === 'spitter') zombie.throwingUntil = game.time + .55;
      }
    } else if (blocker) {
      zombie.biteTimer -= dt;
      if (zombie.biteTimer <= 0) {
        damagePlant(blocker, zombieDamage(zombie, zombie.bite));
        zombie.biteTimer += .85;
        if (zombie.type === 'brute') {
          game.plants.filter(plant => plant.id !== blocker.id && plant.row === blocker.row && Math.abs(plant.x - blocker.x) <= 100)
            .forEach(plant => damagePlant(plant, zombieDamage(zombie, 25)));
          spawnEffect('重击！', blocker.x, blocker.y - 40, 'combat-text damage');
        }
        sound('bite');
        if (!game.plants.includes(blocker)) zombie.eating = false;
      }
    } else {
      const slowed = zombie.slowUntil > game.time;
      const enraged = zombie.type === 'boss' && zombie.enraged ? 1.45 : 1;
      const hasted = zombie.hasteUntil > game.time ? (zombie.hasteMul || 1) : 1;
      moveZombie(zombie, zombie.speed * (slowed ? .55 : 1) * enraged * hasted * dt);
    }
    const babyRow = zombieLaneRows(zombie).find(row => game.babies[row] && game.babies[row].usesLeft > 0 && game.time >= game.babies[row].cooldownUntil);
    if (zombie.x < 122 && babyRow !== undefined) triggerBaby(babyRow, true);
    if (!zombie.dying && zombie.x < 20 && game.state === 'running') finishGame(false, zombie);
  }
  game.zombies = game.zombies.filter(zombie => !zombie.dying || performance.now() < zombie.deathAt);
}

function triggerDeathSkill(zombie) {
  if (zombie.type !== 'runner') return;
  const haste = ZOMBIES.runner.deathHaste;
  game.zombies
    .filter(other => other !== zombie && !other.dying && other.hp > 0 && zombieOccupiesRow(other, zombie.row))
    .forEach(other => {
      other.hasteUntil = Math.max(other.hasteUntil || 0, game.time + haste.seconds);
      other.hasteMul = Math.max(other.hasteMul || 1, haste.mul);
      spawnEffect('加速！', other.x, other.y - 45, 'combat-text haste');
    });
}

function damageZombie(zombie, amount) {
  if (!game.zombies.includes(zombie) || zombie.dying) return;
  let remaining = amount;
  if (zombie.shield > 0) {
    const absorbed = Math.min(zombie.shield, remaining);
    zombie.shield -= absorbed;
    remaining -= absorbed;
    animateEntity('zombies', zombie.id, 'hit', 130);
    spawnEffect(`-${Math.round(absorbed)}盾`, zombie.x, zombie.y - 45, 'combat-text shield');
    if (zombie.shield <= 0) {
      zombie.shield = 0;
      spawnEffect('破盾！', zombie.x, zombie.y - 65, 'combat-text shield');
    }
    if (remaining <= 0) return;
  }
  zombie.hp -= remaining;
  animateEntity('zombies', zombie.id, 'hit', 130);
  if (zombie.hp <= 0) {
    zombie.hp = 0;
    if (zombie.cast) clearGuardianCast(zombie);
    zombie.dying = true;
    zombie.eating = false;
    zombie.deathAt = performance.now() + (DEATH_DURATION[zombie.type] || 850);
    zombie.fallTilt = (Math.random() < .5 ? -1 : 1) * (68 + Math.random() * 18);
    game.kills++;
    triggerDeathSkill(zombie);
    spawnEffect('', zombie.x, zombie.y + 20, 'dirt-burst');
  }
}

function removePlant(plant) {
  game.plants = game.plants.filter(item => item.id !== plant.id);
  spawnEffect('', plant.x, plant.y + 25, 'dirt-burst');
}

function playBabyVideo(video) {
  if (game.state !== 'running') return Promise.resolve(false);
  let attempt;
  try {
    attempt = video.play();
  } catch {
    attempt = Promise.reject(new Error('play failed'));
  }
  return Promise.resolve(attempt).then(() => true, () => {
    video.muted = true;
    let retry;
    try {
      retry = video.play();
    } catch {
      return false;
    }
    return Promise.resolve(retry).then(() => {
      if (game.sound) toast('浏览器阻止了原声，本次以静音播放');
      return true;
    }, () => false);
  });
}

function keyBabyBackdrop(context, width, height) {
  const frame = context.getImageData(0, 0, width, height);
  const pixels = frame.data;
  const count = width * height;
  const background = new Uint8Array(count);
  const visited = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0;
  let tail = 0;
  // Enclosed belly and teeth stay opaque; only edge-connected or bottom backdrop is dropped.
  const isBackdrop = index => {
    const offset = index * 4;
    return Math.max(255 - pixels[offset], 255 - pixels[offset + 1], 255 - pixels[offset + 2]) <= 70;
  };
  const enqueue = index => {
    if (!visited[index] && isBackdrop(index)) {
      visited[index] = 1;
      queue[tail++] = index;
    }
  };
  for (let startIndex = 0; startIndex < count; startIndex++) {
    if (visited[startIndex] || !isBackdrop(startIndex)) continue;
    const start = tail;
    let minY = height;
    let touchesEdge = false;
    visited[startIndex] = 1;
    queue[tail++] = startIndex;
    while (head < tail) {
      const index = queue[head++];
      const x = index % width;
      const y = (index / width) | 0;
      if (y < minY) minY = y;
      if (x === 0 || x === width - 1 || y === 0 || y === height - 1) touchesEdge = true;
      if (x > 0) enqueue(index - 1);
      if (x < width - 1) enqueue(index + 1);
      if (y > 0) enqueue(index - width);
      if (y < height - 1) enqueue(index + width);
    }
    if (touchesEdge || minY > height * .7) {
      for (let i = start; i < tail; i++) background[queue[i]] = 1;
    }
  }
  for (let index = 0; index < count; index++) {
    const offset = index * 4;
    if (background[index]) {
      pixels[offset + 3] = 0;
      continue;
    }
    const x = index % width;
    const y = (index / width) | 0;
    const touchesBackdrop =
      (x > 0 && background[index - 1]) ||
      (x < width - 1 && background[index + 1]) ||
      (y > 0 && background[index - width]) ||
      (y < height - 1 && background[index + width]);
    if (!touchesBackdrop) continue;
    const distance = 255 - Math.min(pixels[offset], pixels[offset + 1], pixels[offset + 2]);
    pixels[offset + 3] = Math.round(255 * Math.min(1, Math.max(.2, (distance - 5) / 40)));
  }
  context.putImageData(frame, 0, 0);
}

function drawBabyFrame(video, canvas, context) {
  if (video.readyState < 2 || !video.videoWidth) return;
  const { x, y, width, height } = BABY_VIDEO_CROP;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(video, x, y, width, height, 0, 0, canvas.width, canvas.height);
  keyBabyBackdrop(context, canvas.width, canvas.height);
}

function watchBabyPerformance(video, canvas) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  let lastTime = -1;
  const renderFrame = () => {
    // 视频已结束或被兜底清理后立即停止续排，避免残留 rAF 循环。
    if (!activeBabyVideos.has(video)) {
      activeBabyRenderers.delete(video);
      return;
    }
    if (video.readyState >= 2 && video.currentTime !== lastTime) {
      lastTime = video.currentTime;
      drawBabyFrame(video, canvas, context);
    }
    const frameId = requestAnimationFrame(renderFrame);
    activeBabyRenderers.set(video, frameId);
  };
  const frameId = requestAnimationFrame(renderFrame);
  activeBabyRenderers.set(video, frameId);
}

function cancelBabyRender(video) {
  const frameId = activeBabyRenderers.get(video);
  if (frameId) cancelAnimationFrame(frameId);
  activeBabyRenderers.delete(video);
}

function startBabyPerformance(row) {
  const container = document.createElement('div');
  container.className = 'baby-performance';
  container.style.left = pctX(62);
  container.style.top = pctY(yForRow(row));
  const canvas = document.createElement('canvas');
  canvas.width = BABY_CANVAS_WIDTH;
  canvas.height = BABY_CANVAS_HEIGHT;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `第 ${row + 1} 行奶娃捧腹大笑`);
  const video = document.createElement('video');
  video.src = 'assets/baby-laugh.mp4';
  video.playsInline = true;
  video.preload = 'auto';
  video.muted = !game.sound;
  container.append(canvas, video);
  $('babyPerformanceLayer').appendChild(container);
  activeBabyVideos.add(video);

  // 单一收尾入口：正常结束、加载/解码错误、自动播放被拒、播放卡死超时都走这里，
  // 保证容器、rAF 循环、兜底定时器与活动记录一起释放。
  let finished = false;
  let fallbackTimer = null;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (fallbackTimer !== null) clearTimeout(fallbackTimer);
    fallbackTimer = null;
    activeBabyCleanups.delete(video);
    cancelBabyRender(video);
    activeBabyVideos.delete(video);
    try { video.pause(); } catch {}
    container.remove();
  };
  const scheduleFallback = ms => {
    if (finished) return;
    if (fallbackTimer !== null) clearTimeout(fallbackTimer);
    fallbackTimer = setTimeout(finish, ms);
  };
  activeBabyCleanups.set(video, finish);
  video.addEventListener('ended', finish, { once: true });
  video.addEventListener('error', finish, { once: true });
  // 原片约 3.9s：元数据到达后按实际时长 + 余量收紧兜底；metadata 一直不来时由 8s 兜底回收。
  video.addEventListener('loadedmetadata', () => {
    const durationMs = Number.isFinite(video.duration) ? video.duration * 1000 : 0;
    if (durationMs > 0) scheduleFallback(Math.min(8000, Math.max(2500, durationMs + 1500)));
  }, { once: true });
  scheduleFallback(8000);
  watchBabyPerformance(video, canvas);
  playBabyVideo(video).then(played => {
    if (!played && game.state === 'running') finish();
  });
}

function pauseBabyPerformances() {
  activeBabyVideos.forEach(video => video.pause());
}

function resumeBabyPerformances() {
  activeBabyVideos.forEach(video => {
    playBabyVideo(video).then(played => {
      if (played || game.state !== 'running') return;
      const finish = activeBabyCleanups.get(video);
      if (finish) finish();
    });
  });
}

function stopBabyPerformances() {
  [...activeBabyCleanups.values()].forEach(finish => finish());
  activeBabyVideos.forEach(video => {
    try { video.pause(); } catch {}
    cancelBabyRender(video);
  });
  activeBabyVideos.clear();
  activeBabyRenderers.clear();
  activeBabyCleanups.clear();
  $('babyPerformanceLayer').innerHTML = '';
}

function triggerBaby(row, automatic) {
  if (game.state !== 'running') return;
  const baby = game.babies[row];
  if (!baby || baby.usesLeft <= 0) return;

  const upgradeEffects = applyModeAUpgrades();

  // Check cooldown
  if (game.time < baby.cooldownUntil) {
    if (!automatic) toast(`奶娃还在休息，${(baby.cooldownUntil - game.time).toFixed(1)}秒后可用`);
    return;
  }

  const targets = game.zombies.filter(zombie => !zombie.dying && zombieOccupiesRow(zombie, row));
  if (!targets.length) {
    if (!automatic) toast('这一行暂时没有敌人，奶娃先保留体力');
    return;
  }

  baby.usesLeft--;
  if (automatic) game.autoLaughs++;

  // Update baby button state
  baby.element.title = `奶娃 (${baby.usesLeft}/${baby.maxUses} 次)`;
  if (baby.usesLeft > 0) {
    // Cooldown state is synced by render() from game.time; no polling timer.
    baby.cooldownUntil = game.time + 10 * upgradeEffects.babyCooldownMul;
    baby.element.disabled = true;
    baby.element.classList.add('cooling');
  } else {
    baby.element.classList.add('performing');
    baby.element.disabled = true;
  }

  startBabyPerformance(row);

  const survivors = [];
  targets.forEach(zombie => {
    const baseDamage = LAUGH_DAMAGE[zombie.type];
    if (baseDamage) {
      // 唐包 / 奶康：随关卡血量缩放且不吃攻击强化，对唐包恒占 59%（650/1100）、奶康 33%（1400/4200）最大生命。
      const damage = Math.floor(baseDamage * game.scaling.hp);
      damageZombie(zombie, damage);
      if (!zombie.dying) {
        survivors.push(zombie);
        spawnEffect(`-${damage}`, zombie.x, zombie.y - 40, 'combat-text damage');
      }
    } else {
      const damage = Math.floor((zombie.hp + 9999) * upgradeEffects.babyDamageMul);
      damageZombie(zombie, damage);
    }
  });

  // Apply shield to same-row plants
  const shieldCap = upgradeEffects.babyShieldPerUse;
  if (shieldCap > 0) {
    game.plants.filter(p => p.row === row).forEach(plant => {
      const before = plant.shield || 0;
      const gained = Math.max(0, shieldCap - before);
      plant.shield = Math.max(before, shieldCap);
      if (gained > 0) spawnEffect(`+${gained}盾`, plant.x, plant.y - 45, 'combat-text heal');
    });
  }

  const prefix = automatic ? `第 ${row + 1} 行奶娃自动大笑` : `第 ${row + 1} 行奶娃捧腹大笑`;
  if (survivors.length) {
    const names = [...new Set(survivors.map(zombie => ZOMBIES[zombie.type].name))].join('、');
    $('statusText').textContent = `${prefix}，${names}被笑声震伤但仍在前进`;
  } else {
    $('statusText').textContent = `${prefix}，敌人全被笑倒了`;
  }
  render();
}

function finishGame(won, breach) {
  if (game.state !== 'running') return;
  game.state = won ? 'won' : 'lost';
  $('toast').classList.remove('show');
  game.selected = null;
  cancelCardDrag();
  stopBabyPerformances();
  updatePauseButton();
  sound(won ? 'win' : 'lose');
  settleGame(won, breach);
}

function settleGame(won, breach) {
  const level = game.levelIndex;
  const stars = TowerLogic.victoryStars(game);
  const unlockedBefore = [...progress.unlocked];
  let settlement = { firstClear: false, reward: 0 };
  if (won && !saveProgress(saved => {
    settlement = GameEconomy.settleTowerLevel(saved, level, won);
    saved.stars.tower[level] = Math.max(stars, saved.stars.tower[level] || 0);
  })) {
    showModal(`
      <h2>守护成功，保存失败</h2>
      <p>本关进度和奶币尚未保存。请检查浏览器存储空间后重试。</p>
      <div class="result-actions">
        <button class="primary-button" id="retrySave">重新保存</button>
        <button class="ghost-button" id="discardResult">放弃奖励并返回</button>
      </div>`, 'compact');
    const retry = $('retrySave');
    retry.addEventListener('click', () => {
      retry.disabled = true;
      settleGame(true);
    });
    $('discardResult').addEventListener('click', leaveToHome);
    return;
  }
  const firstClear = settlement.firstClear;
  const reward = settlement.reward;
  if (firstClear) checkCharacterUnlocks(unlockedBefore);
  renderHome();
  lastResult = {
    won, level, stars, reward, firstClear, milkCoin: progress.milkCoin,
    breach: breach && `${ZOMBIES[breach.type].name}突破了第 ${zombieLaneRows(breach).map(row => row + 1).join('、')} 行。${game.garden.hint}。`,
    kills: game.kills, collected: game.collected, placed: game.placed
  };
  showResult(lastResult);
}

function showResult(result) {
  if (!result) { showHome(); return; }
  const { won, level, reward, firstClear } = result;
  const isFinal = won && level === MAX_LEVEL;
  const title = isFinal ? '全部关卡通关！' : won ? `第 ${level} 关守住啦！` : '敌人闯进奶家了';
  const copy = isFinal
    ? `你守住了全部 ${MAX_LEVEL} 关，包括奶康镇守的最终决战。随时可以重复挑战任意关卡赚奶币。`
    : won
      ? firstClear
        ? `首次通关第 ${level} 关，获得奶币奖励，第 ${level + 1} 关正式解锁。`
        : `再次守住第 ${level} 关，重复通关获得 30% 奶币奖励。`
      : result.breach || `第 ${level} 关防守失败，本局未获得奶币，剩余奶黄不保留。调整阵容再来一次。`;
  const rewardBox = reward > 0
    ? `<div class="result-reward">
        <svg><use href="#i-coin"></use></svg>
        <div><strong>+${reward}</strong><span>${firstClear ? '首通奶币奖励' : '重复通关奖励 · 30% 奶币'}</span></div>
        <small>奶币余额 ${result.milkCoin}</small>
      </div>`
    : `<div class="result-reward muted"><span>本局未获得奶币 · 奶币余额 ${result.milkCoin}</span></div>`;
  const actions = won
    ? `<div class="result-actions">
        ${isFinal ? '' : '<button class="primary-button" id="nextLevelButton">下一关<svg><use href="#i-play"></use></svg></button>'}
        <button class="${isFinal ? 'primary' : 'secondary'}-button" id="resultRetry">重玩本关</button>
        <button class="ghost-button" id="resultHome">返回主页</button>
      </div>`
    : `<div class="result-actions">
        <button class="primary-button" id="resultRetry">再试一次<svg><use href="#i-restart"></use></svg></button>
        <button class="ghost-button" id="resultHome">返回主页</button>
      </div>`;
  showModal(`
    <i class="reaction ${won ? 'victory' : 'defeat'}" aria-hidden="true"></i>
    <span class="modal-kicker">${won ? '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars) : '本局结束'}</span>
    <h2>${title}</h2>
    <p>${copy}</p>
    ${won ? `<div class="star-goals">${game.autoLaughs ? '○' : '★'} 无自动救场　${game.lostPlants ? '○' : '★'} 无角色阵亡</div>` : ''}
    <div class="result-stats">
      <div><strong>${result.kills}</strong><span>击退敌人</span></div>
      <div><strong>${result.collected}</strong><span>收集奶黄</span></div>
      <div><strong>${result.placed}</strong><span>放置角色</span></div>
    </div>
    ${rewardBox}
    ${actions}`, 'compact');
  $('nextLevelButton')?.addEventListener('click', () => startLevel(level + 1));
  $('resultRetry').addEventListener('click', restartLevel);
  $('resultHome').addEventListener('click', leaveToHome);
}

function syncCollection(kind, items, create, updateElement) {
  const map = entityDom[kind];
  const alive = new Set(items.map(item => item.id));
  for (const [id, element] of map) {
    if (!alive.has(id)) {
      element.remove();
      map.delete(id);
    }
  }
  for (const item of items) {
    let element = map.get(item.id);
    if (!element) {
      element = create(item);
      map.set(item.id, element);
      layers[kind].appendChild(element);
    }
    updateElement(element, item);
  }
}

function setEntityPosition(element, entity) {
  element.style.left = pctX(entity.x);
  element.style.top = pctY(entity.y);
}

function updateHealth(element, entity) {
  const ratio = Math.max(0, entity.hp / entity.maxHp);
  const track = element.querySelector('.health-track');
  track.classList.toggle('damaged', ratio < .999);
  element.querySelector('.health-fill').style.width = `${ratio * 100}%`;
}

function setHudText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

const arrivalTips = {
  basic: '治疗同伴', cone: '鼓舞加攻', bucket: '群体护盾', runner: '倒地加速',
  brute: '近身光环', spitter: '远程投掷', jumper: '半血突进', boss: '双行首领'
};

function renderGardenGuide() {
  const guide = $('gardenGuide');
  const active = game.levelIndex === 1 && !progress.highestCleared && game.placed < 4 &&
    game.plants.every(plant => plant.type === 'egg');
  if (guide.hidden !== !active) guide.hidden = !active;
  if (!active) return;
  const saving = !game.plants.length;
  const key = saving ? 'egg' : 'snake';
  const cost = TYPES[key].cost;
  const ready = game.custard >= cost;
  if (game.selected === key) {
    setHudText(guide, saving ? '点左侧空格种奶蛋，持续产奶黄。' : '对准来敌那一行，点空格放奶蛇。');
  } else if (ready) {
    setHudText(guide, saving ? '选奶蛋，再点左侧的空格。' : '选奶蛇，守住来敌那一行。');
  } else {
    setHudText(guide, saving ? `点金色水滴收集奶黄，攒到 ${cost} 放奶蛋。` : `再收集 ${cost - game.custard} 奶黄，放奶蛇迎敌。`);
  }
}

function renderArrival() {
  const next = game.queue[0];
  const flag = $('arrivalFlag');
  const portrait = $('arrivalPortrait');
  if (!next) {
    flag.hidden = true;
    portrait.hidden = true;
    setHudText($('arrivalName'), '出兵完毕');
    setHudText($('arrivalText'), '清理最后的敌人');
    return;
  }
  const enemy = ZOMBIES[next.type];
  const seconds = Math.ceil(next.time - game.time);
  const boss = next.type === 'boss';
  const lane = boss ? `${next.row + 1}、${next.row + 2}` : next.row + 1;
  if (portrait.dataset.type !== next.type) {
    portrait.dataset.type = next.type;
    portrait.src = enemy.image;
    setHudText($('arrivalName'), `${enemy.name} · ${enemy.skill || arrivalTips[next.type]}`);
  }
  if (portrait.hidden) portrait.hidden = false;
  setHudText($('arrivalText'), `第 ${lane} 行 · ${seconds} 秒后`);
  const visible = seconds <= 5;
  if (flag.hidden !== !visible) flag.hidden = !visible;
  if (visible) {
    flag.style.top = pctY(next.row * ROW_H);
    flag.style.height = boss ? '40%' : '20%';
    setHudText(flag, String(seconds));
  }
}

function syncBabyButtons() {
  game.babies.forEach(baby => {
    if (!baby || !baby.element) return;
    const cooling = baby.usesLeft > 0 && game.time < baby.cooldownUntil;
    baby.element.classList.toggle('cooling', cooling);
    baby.element.disabled = baby.usesLeft <= 0 || cooling;
  });
}

function renderGardenStatus() {
  const garden = game.garden;
  const left = Math.ceil(game.gardenReadyAt - game.time);
  const tips = {
    spring: '莓垄 · 生产加快 50%',
    summer: '点荷花推退一行',
    autumn: `第${game.windCol + 1}列 · 点格引风`,
    winter: '灯格 · 每波同行补盾'
  };
  setHudText($('gardenStatus'), tips[garden.season] + (left > 0 ? ' · ' + left + 's' : ''));
  $('board').classList.toggle('plot-cooling', left > 0);
}

function render() {
  renderGardenStatus();
  renderGardenGuide();
  renderArrival();
  syncBabyButtons();
  const shieldCap = Math.max(1, applyModeAUpgrades().babyShieldPerUse, game.garden.shield || 0);
  syncCollection('plants', game.plants, plant => {
    const element = document.createElement('div');
    element.className = `entity plant ${plant.type}`;
    element.innerHTML = `<img src="assets/${plant.type}.png" alt="${TYPES[plant.type].name}"><div class="health-track"><div class="health-fill"></div></div><div class="shield-track" style="display:none"><div class="shield-fill"></div></div>`;
    setEntityPosition(element, plant);
    return element;
  }, (element, plant) => {
    updateHealth(element, plant);
    element.classList.toggle('frozen', plant.frozenUntil > game.time);
    const shieldTrack = element.querySelector('.shield-track');
    if (plant.shield && plant.shield > 0) {
      shieldTrack.style.display = '';
      shieldTrack.querySelector('.shield-fill').style.width = `${Math.min(100, plant.shield / shieldCap * 100)}%`;
      shieldTrack.title = `护盾 ${Math.min(Math.ceil(plant.shield), shieldCap)} / ${shieldCap}`;
    } else {
      shieldTrack.style.display = 'none';
      shieldTrack.title = '';
    }
  });

  syncCollection('zombies', game.zombies, zombie => {
    const element = document.createElement('div');
    element.className = `entity zombie ${zombie.type}${ZOMBIES[zombie.type].skill ? ' guardian' : ''}`;
    element.innerHTML = `<img src="${ZOMBIES[zombie.type].image}" alt="${ZOMBIES[zombie.type].name}"><div class="zombie-shield"><div></div></div><div class="health-track"><div class="health-fill"></div></div>`;
    setEntityPosition(element, zombie);
    return element;
  }, (element, zombie) => {
    setEntityPosition(element, zombie);
    if (ZOMBIES[zombie.type].skill) {
      const frame = zombie.cast ? '-ready' : zombie.castingUntil > game.time ? '-cast' : '';
      if (element.dataset.frame !== frame) {
        element.dataset.frame = frame;
        element.querySelector('img').src = 'assets/guardians/' + zombie.type + frame + '.webp';
      }
      element.style.top = pctY(Math.max(80, Math.min(BOARD_H - 80, zombie.y)));
    }
    if (zombie.type === 'brute') element.style.top = pctY(Math.max(85, Math.min(BOARD_H - 85, zombie.y)));
    element.classList.toggle('eating', zombie.eating);
    element.classList.toggle('poisoned', zombie.poisonUntil > game.time);
    element.classList.toggle('hasted', zombie.hasteUntil > game.time);
    element.classList.toggle('healed', zombie.healedUntil > game.time);
    element.classList.toggle('buffed', !zombie.dying && zombie.hp > 0 && isZombieBuffed(zombie));
    element.classList.toggle('shielded', zombie.shield > 0 && !zombie.dying);
    element.classList.toggle('throwing', zombie.throwingUntil > game.time);
    element.classList.toggle('phase2', Boolean(zombie.phase2));
    const shieldBar = element.querySelector('.zombie-shield');
    if (shieldBar) {
      const hasShield = zombie.shield > 0 && !zombie.dying;
      shieldBar.style.display = hasShield ? 'block' : 'none';
      const fill = shieldBar.querySelector('div');
      if (fill) fill.style.width = `${Math.min(100, zombie.shield / Math.max(1, zombie.maxShield) * 100)}%`;
    }
    element.classList.toggle('enraged', zombie.enraged);
    element.classList.toggle('dying', zombie.dying);
    element.style.setProperty('--death-duration', `${DEATH_DURATION[zombie.type] || 850}ms`);
    element.style.setProperty('--fall-tilt', `${zombie.fallTilt || 78}deg`);
    updateHealth(element, zombie);
  });

  syncCollection('projectiles', game.projectiles, projectile => {
    const element = document.createElement('div');
    element.className = `projectile ${projectile.kind}${projectile.guided ? ' guided' : ''}`;
    return element;
  }, setEntityPosition);

  syncCollection('enemyProjectiles', game.enemyProjectiles, projectile => {
    const element = document.createElement('div');
    element.className = `enemy-projectile ${projectile.kind}`;
    return element;
  }, setEntityPosition);

  syncCollection('custards', game.custards, drop => {
    const element = document.createElement('button');
    element.className = 'custard-drop';
    element.title = `收集 ${drop.value} 奶黄`;
    element.innerHTML = `<svg><use href="#i-custard"></use></svg><span>${drop.value}</span>`;
    element.addEventListener('click', event => {
      event.stopPropagation();
      collectCustard(drop.id);
    });
    return element;
  }, setEntityPosition);

  setHudText($('custardCount'), String(game.custard));
  setHudText($('waveLabel'), `第 ${Math.max(0, game.wave) + 1} / ${game.waves.length} 波`);
  $('levelProgress').style.width = `${game.kills / game.total * 100}%`;
  setHudText($('progressText'), `${game.kills} / ${game.total}`);
  const boss = game.zombies.find(z => !z.dying && (z.type === 'boss' || ZOMBIES[z.type].skill));
  $('bossHud').classList.toggle('visible', Boolean(boss));
  if (boss) {
    $('bossHealthFill').style.width = `${Math.max(0, boss.hp / boss.maxHp * 100)}%`;
    const cfg = ZOMBIES[boss.type];
    setHudText($('towerBossName'), cfg.name);
    const cast = boss.cast;
    const tip = cast ? `${cfg.counter} · ${Math.ceil(cast.at - game.time)}秒` : boss.isolated ? '灯格射手跨行合围' : cfg.skill;
    if (cast) $('guardMark').style.setProperty('--left', Math.max(0, (cast.at - game.time) / 3.5));
    setHudText($('bossPhase'), tip || (boss.enraged ? '暴怒：加速移动 · 技能更频繁' : '降维打击 · 召唤援军'));
  }
  updateCards();
}

function updateCards() {
  for (const [key, card] of cardDom) {
    const cooling = game.cooldowns[key] > .05;
    card.classList.toggle('selected', game.selected === key);
    card.classList.toggle('cooling', cooling);
    card.classList.toggle('unaffordable', game.custard < TYPES[key].cost);
    const ratio = cooling ? game.cooldowns[key] / TYPES[key].cooldown : 0;
    card.querySelector('.cooldown-mask').style.height = `${ratio * 100}%`;
    setHudText(card.querySelector('.cooldown-text'), cooling ? String(Math.ceil(game.cooldowns[key])) : '');
  }
}

function animateEntity(kind, id, className, duration) {
  const element = entityDom[kind].get(id);
  if (!element) return;
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
  setTimeout(() => element.classList.remove(className), duration);
}

function spawnEffect(text, x, y, className, width) {
  const effect = document.createElement('div');
  effect.className = className;
  effect.style.left = pctX(x);
  effect.style.top = pctY(y);
  if (width) effect.style.width = pctX(width);
  effect.textContent = text;
  $('effectLayer').appendChild(effect);
  setTimeout(() => effect.remove(), 1000);
}

function announce(text) {
  game.lastAnnouncement = text;
  const banner = $('waveBanner');
  banner.textContent = text;
  banner.classList.remove('show');
  void banner.offsetWidth;
  banner.classList.add('show');
}

function toast(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').classList.add('show');
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2200);
}

function shakeCard(key) {
  const card = cardDom.get(key);
  card.classList.remove('shake');
  void card.offsetWidth;
  card.classList.add('shake');
}

function showModal(content, className = '', options = {}) {
  $('toast').classList.remove('show');
  $('modal').innerHTML = `<div class="modal-card ${className}">${content}</div>`;
  DialogA11y.open($('modal'), options);
}

function hideModal() { DialogA11y.close($('modal')); }

function showPauseModal() {
  showModal(`
    <i class="reaction rest" aria-hidden="true"></i><h2>游戏已暂停</h2>
    <p>${game.garden.label} · ${game.garden.hint}。${game.garden.cooldown ? '先取消选牌再点格子，冷却 ' + game.garden.cooldown + ' 秒。' : ''}</p>
    <div class="result-actions"><button class="primary-button" id="resumeButton">继续游戏<svg><use href="#i-play"></use></svg></button><button class="ghost-button" id="pauseScout">每波阵容</button><button class="secondary-button" id="pauseRestart">重新开局</button><button class="ghost-button" id="pauseHome">返回主页</button></div>
    <button class="music-toggle" id="musicToggle" type="button"></button>
    <small>按空格或 Esc 也可以继续</small>`, 'compact', { onEscape: resumeGame });
  SeasonMusic.bind($('musicToggle'));
  $('resumeButton').addEventListener('click', resumeGame);
  $('pauseScout').addEventListener('click', () => showScout(game.levelIndex, game.waves, showPauseModal));
  $('pauseRestart').addEventListener('click', restartLevel);
  $('pauseHome').addEventListener('click', leaveToHome);
}

function togglePause() {
  if (game.state === 'running') {
    cancelCardDrag();
    game.state = 'paused';
    pauseBabyPerformances();
    updatePauseButton();
    showPauseModal();
  } else if (game.state === 'paused') {
    resumeGame();
  }
}

function requestHome() {
  if (game.state !== 'running') {
    leaveToHome();
    return;
  }
  cancelCardDrag();
  game.state = 'paused';
  pauseBabyPerformances();
  updatePauseButton();
  showModal(`
    <span class="modal-kicker">返回主页</span><h2>离开当前关卡？</h2><p>离开后本局剩余奶黄会清空，且不发放通关奶币奖励。</p>
    <div class="result-actions"><button class="secondary-button" id="leaveCancel">继续守护</button><button class="danger-button" id="leaveConfirm">返回主页</button></div>`, 'compact', { onEscape: resumeGame });
  $('leaveCancel').addEventListener('click', resumeGame);
  $('leaveConfirm').addEventListener('click', leaveToHome);
}

function resumeGame() {
  game.state = 'running';
  hideModal();
  updatePauseButton();
  resumeBabyPerformances();
  lastFrame = performance.now();
}

function updatePauseButton() {
  const paused = game.state === 'paused';
  $('pauseButton').innerHTML = `<svg><use href="#i-${paused ? 'play' : 'pause'}"></use></svg><span>${paused ? '继续' : '暂停'}</span>`;
}

function showHelp() {
  const previous = game.state;
  if (previous === 'running') {
    cancelCardDrag();
    game.state = 'paused';
    pauseBabyPerformances();
    updatePauseButton();
  }
  const closeHelp = () => {
    if (previous === 'running') {
      resumeGame();
    } else if (previous === 'paused') {
      showPauseModal();
    } else if (previous === 'won' || previous === 'lost') {
      showResult(lastResult);
    } else {
      showHome();
    }
    updatePauseButton();
    lastFrame = performance.now();
  };
  showModal(`
    <span class="modal-kicker">玩法说明</span><h2>守护奶家小院</h2>
    <div class="help-list">
      <div><strong>关卡与奶币</strong><br>每关有多波敌人（5-8 波，随关卡递增）。首次通关获得全额奶币奖励并解锁下一关；重复挑战已通关关卡获得 30% 奶币奖励；失败不扣奶币，也不会获得奶币。</div>
      <div><strong>奶黄与奶币</strong><br>每局开局奶黄从 0 开始，靠收集发光的奶黄以及奶蛋、奶猪产出；局内奶黄只在当局使用，不会带到下一关或带出。奶币只能通过通关关卡获得，只能在主页「强化奶娃」中消耗，与局内奶黄互不通用。</div>
      <div><strong>奶家人解锁</strong><br>初始可用奶蛋、奶蛇、奶牛、奶猴。其他奶家人通过通关对应关卡自动解锁（通关第 2 关解锁奶鼠，第 3 关解锁奶兔，依此类推）。</div>
      <div><strong>收集与放置</strong><br>点击发光的奶黄收集资源。拖动左侧卡牌到空草地即可种植；也可以点击卡牌后点击草地放置。小铲子可移除角色。手机横屏下左侧是两列「奶家人」卡牌栏、右侧是棋盘，点选卡牌再点击空草地即可种植，不需要拖拽。</div>
      <div><strong>本章地形</strong><br>${game.garden.hint} 第 3、6、9、12 关的末波有首领，红圈亮起后在 3.5 秒内点中，能打断蓄力、减速并反击。末关清完三批援军后，灯格上的远程角色可跨行攻击奶康。</div>
      <div><strong>奶娃的最后防线</strong><br>每行奶娃都可点击触发捧腹大笑：普通敌人会被直接笑倒；唐包与奶康按最大生命比例受伤（唐包 59%、奶康 33%），莓罐熊、荷笠蛙和枫扇狐约损失 44%；敌人突破时也会自动触发。升级后每 2 级增加 1 次使用次数（满级 5 次/行）、缩短冷却，并让同行植物在笑声中补满护盾。</div>
      <div><strong>强化效果</strong><br>在主页「强化奶娃」消耗奶币，效果在两种模式都生效：提升全队攻击力与持续伤害（模式A 为蛇毒与灼烧）、增加奶娃大笑次数、缩短奶娃冷却（模式B 同时缩短重击、音波、冲刺；鼠/兔/鸡三线共享 7 级上限）、同行回血每 5 秒触发、同行护盾由奶娃大笑补至上限；模式B 的护盾独立吸收伤害，杀敌可回血。</div>
      <div><strong>奶康</strong><br>第 12 关的最后一波会出现奶康。它占据上下两行，两行的奶家人都能攻击它；它也必须吃掉挡路的角色才会继续前进。</div>
      <div><strong>敌方技能</strong><br>豆脚：被击倒时让同行敌人加速 4 秒。奶豆：每秒治疗附近敌人 10 点。肥嘟嘟：附近敌人攻击 +25%。牛来：每 4 秒为附近敌人补满 60 护盾。噜噜：投掷橘子远程攻击。唐包：降智光环每 0.5 秒扣除附近植物生命。咕咕嘎嘎：一阶段远程射击，半血后狂暴近战。奶康：降维打击双发远程子弹并召唤援军。</div>
      <div><strong>快捷键</strong><br>空格暂停或继续，数字 1 / 2 切换速度，Esc 或鼠标右键取消选择。</div>
    </div>
    <button class="primary-button" id="helpClose">知道了</button>`, 'compact', { onEscape: closeHelp });
  $('helpClose').addEventListener('click', closeHelp);
}

function initAudio() {
  if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state === 'suspended') audioContext.resume();
}

let naikangEntranceAudio;
function playNaikangEntranceAudio() {
  if (!game.sound) return;
  if (!naikangEntranceAudio) {
    naikangEntranceAudio = new Audio('assets/naikang-entrance.mp3');
    naikangEntranceAudio.preload = 'auto';
  }
  naikangEntranceAudio.muted = false;
  naikangEntranceAudio.currentTime = 0;
  naikangEntranceAudio.play().catch(() => {});
}

function tone(frequency, duration, type = 'sine', volume = .025, delay = 0) {
  if (!game.sound || !audioContext) return;
  const start = audioContext.currentTime + delay;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
  oscillator.connect(gain).connect(audioContext.destination);
  oscillator.start(start);
  oscillator.stop(start + duration);
}

function getNoiseBuffer() {
  if (noiseBuffer || !audioContext) return noiseBuffer;
  const length = Math.floor(audioContext.sampleRate * .4);
  noiseBuffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

function noiseBurst({ duration = .07, volume = .03, frequency = 1400, q = .8, delay = 0, type = 'bandpass' } = {}) {
  if (!game.sound || !audioContext) return;
  const start = audioContext.currentTime + delay;
  const source = audioContext.createBufferSource();
  source.buffer = getNoiseBuffer();
  const filter = audioContext.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(frequency, start);
  filter.Q.value = q;
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
  source.connect(filter).connect(gain).connect(audioContext.destination);
  source.start(start);
  source.stop(start + duration + .02);
}

function pop(volume = .03, pitch = 400, delay = 0, duration = .07) {
  noiseBurst({ duration: duration * .8, volume, frequency: pitch * 3.2, q: .7, delay });
  tone(pitch, duration * .8, 'triangle', volume * .8, delay);
  tone(pitch * .55, duration, 'sine', volume, delay + .012);
}

function sound(name) {
  if (!game.sound) return;
  const sounds = {
    select: () => tone(440, .06, 'sine', .015),
    deny: () => tone(150, .14, 'square', .015),
    plant: () => { tone(220, .09, 'sine'); tone(330, .12, 'sine', .025, .07); },
    collect: () => { tone(660, .1, 'sine'); tone(880, .15, 'sine', .025, .07); },
    produce: () => tone(520, .12, 'sine', .012),
    throw: () => { pop(.032, 340, 0, .065); pop(.018, 470, .05, .045); },
    fire: () => { noiseBurst({ duration: .18, volume: .026, frequency: 820, q: .5, type: 'lowpass' }); tone(145, .18, 'sawtooth', .018); tone(82, .2, 'sine', .015, .035); },
    snake: () => { pop(.032, 300, 0, .08); noiseBurst({ duration: .11, volume: .022, frequency: 2300, q: 1.1, delay: .015, type: 'highpass' }); tone(210, .1, 'triangle', .014, .03); },
    monkey: () => { pop(.028, 520, 0, .055); pop(.024, 700, .055, .05); },
    tiger: () => { pop(.025, 180, 0, .09); tone(190, .07, 'sawtooth', .013); tone(110, .1, 'triangle', .012, .045); },
    ox: () => { noiseBurst({ duration: .09, volume: .022, frequency: 300, q: .7, type: 'lowpass' }); tone(112, .17, 'sawtooth', .015); tone(82, .2, 'triangle', .013, .08); },
    goat: () => { pop(.026, 380, 0, .07); tone(500, .06, 'square', .011); tone(410, .09, 'square', .012, .065); },
    horse: () => { noiseBurst({ duration: .1, volume: .022, frequency: 900, q: .6 }); tone(250, .08, 'sawtooth', .014); tone(370, .12, 'triangle', .012, .06); },
    impact: () => { noiseBurst({ duration: .035, volume: .012, frequency: 900, q: .8 }); tone(110, .045, 'square', .009); },
    hit: () => { noiseBurst({ duration: .045, volume: .016, frequency: 650, q: .8 }); tone(95, .09, 'triangle', .018); },
    bite: () => { noiseBurst({ duration: .035, volume: .01, frequency: 420, q: .7 }); tone(85, .06, 'sawtooth', .007); },
    heal: () => { tone(520, .15, 'sine', .015); tone(690, .18, 'sine', .015, .08); },
    bark: () => { pop(.02, 240, 0, .06); tone(180, .08, 'square', .013); tone(140, .1, 'square', .013, .1); },
    shovel: () => tone(190, .12, 'triangle'),
    wave: () => { tone(220, .18, 'triangle'); tone(330, .2, 'triangle', .025, .13); },
    start: () => { tone(330, .12); tone(440, .12, 'sine', .025, .1); tone(660, .2, 'sine', .025, .2); },
    win: () => [523, 659, 784, 1047].forEach((freq, i) => tone(freq, .3, 'sine', .025, i * .13)),
    lose: () => [300, 240, 180].forEach((freq, i) => tone(freq, .3, 'triangle', .025, i * .18))
  };
  sounds[name]?.();
}

function frame(now) {
  const dt = Math.min((now - lastFrame) / 1000, .05);
  lastFrame = now;
  if (game.state === 'running') {
    update(dt * game.speed);
    render();
  }
  SeasonMusic.sync(audioContext, game.sound && game.state === 'running' && !activeBabyVideos.size,
    Math.floor((game.levelIndex - 1) / 3), $('bossHud').classList.contains('visible'));
  requestAnimationFrame(frame);
}

$('shovelButton').addEventListener('click', () => {
  if (game.state !== 'running') return;
  game.selected = game.selected === 'shovel' ? null : 'shovel';
  $('shovelButton').classList.toggle('selected', game.selected === 'shovel');
  $('statusText').textContent = game.selected ? '点击一个已放置的奶家人将其移除' : '已取消选择';
  updateCards();
});
$('pauseButton').addEventListener('click', togglePause);
$('restartButton').addEventListener('click', restartLevel);
$('homeButton').addEventListener('click', requestHome);
$('helpButton').addEventListener('click', showHelp);
$('resetProgressButton').addEventListener('click', showResetConfirm);
$('trackPrev').addEventListener('click', () => shiftTrack(-1));
$('trackNext').addEventListener('click', () => shiftTrack(1));
$('levelTrack').addEventListener('click', event => {
  const node = event.target.closest('[data-level]');
  if (node) selectLevel(Number(node.dataset.level));
});
$('speedButton').addEventListener('click', () => {
  game.speed = game.speed === 1 ? 2 : 1;
  $('speedButton').textContent = `${game.speed}×`;
  toast(`游戏速度已切换为 ${game.speed} 倍`);
});
$('soundButton').addEventListener('click', () => {
  game.sound = !game.sound;
  SeasonMusic.saveSound(game.sound);
  if (game.sound) initAudio();
  activeBabyVideos.forEach(video => { video.muted = !game.sound; });
  if (naikangEntranceAudio) naikangEntranceAudio.muted = !game.sound;
  updateSoundButton();
});
function updateSoundButton() {
  $('soundButton').innerHTML = `<svg><use href="#i-${game.sound ? 'sound' : 'muted'}"></use></svg>`;
  $('soundButton').title = game.sound ? '关闭声音' : '打开声音';
  $('soundButton').setAttribute('aria-label', $('soundButton').title);
}
updateSoundButton();
$('board').addEventListener('contextmenu', event => {
  event.preventDefault();
  cancelCardDrag();
  game.selected = null;
  $('shovelButton').classList.remove('selected');
  updateCards();
});
document.addEventListener('keydown', event => {
  const modalOpen = $('modal').classList.contains('visible');
  const interactive = event.target && typeof event.target.closest === 'function'
    && event.target.closest('button, a, input, select, textarea');
  if (modalOpen) {
    // 焦点在弹窗按钮/链接上时，空格应激活按钮而不是切换暂停。
    if (event.code === 'Space' && !event.repeat && !interactive) {
      event.preventDefault();
      togglePause();
    }
    return;
  }
  if (event.code === 'Space' && !event.repeat) {
    event.preventDefault();
    togglePause();
  }
  if (event.key === '1' || event.key === '2') {
    game.speed = Number(event.key);
    $('speedButton').textContent = `${game.speed}×`;
  }
  if (event.key === 'Escape') {
    cancelCardDrag();
    game.selected = null;
    $('shovelButton').classList.remove('selected');
    updateCards();
  }
});

initGrid();
initCards();
resetGame(false);
requestAnimationFrame(frame);
fitTowerBoard();
if (typeof window.addEventListener === 'function') {
  window.addEventListener('resize', () => {
    fitTowerBoard();
    setTimeout(fitTowerBoard, 120);
  });
  window.addEventListener('orientationchange', () => {
    if (Orientation && typeof Orientation.sync === 'function') Orientation.sync();
    fitTowerBoard();
    setTimeout(fitTowerBoard, 160);
    setTimeout(fitTowerBoard, 360);
  });
  window.addEventListener('load', fitTowerBoard);
}
if (typeof document.addEventListener === 'function') {
  document.addEventListener('DOMContentLoaded', fitTowerBoard);
}
setTimeout(fitTowerBoard, 60);
setTimeout(fitTowerBoard, 320);

window.__nailongTower = {
  get progress() { return progress; },
  set progress(value) { progress = value; },
  game,
  ZOMBIES,
  spawnZombie,
  render,
  update,
  resetGame,
  startLevel,
  finishGame,
  placeUnit,
  useCell,
  damageZombie,
  updatePlants,
  updateProjectiles,
  updateEnemyProjectiles,
  updateZombies,
  spawnCustard,
  collectCustard,
  checkCharacterUnlocks,
  levelWaveCount,
  levelWaveConfig,
  levelWaves,
  levelScaling,
  enemyTypesForLevel,
  firstClearReward,
  repeatReward,
  difficultyLabel,
  getUpgradeMultiplier,
  applyModeAUpgrades,
  isUnlocked,
  cellFromPoint,
  isCompactViewport,
  syncOrientation: () => {
    let result = false;
    if (Orientation && typeof Orientation.sync === 'function') result = Orientation.sync();
    fitTowerBoard();
    return result;
  },
  fitTowerBoard,
  saveProgress,
  showHelp
};
