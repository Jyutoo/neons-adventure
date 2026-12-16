/* upgrade.js — Upgrade system logic (spends 奶币 only) */

const MAX_UPGRADE_LEVEL = ProgressStore.MAX_UPGRADE_LEVEL;
const UPGRADE_COSTS = GameEconomy.UPGRADE_COSTS;

const CHARACTER_UPGRADES = {
  egg:     { name: '奶蛋', modeA: '奶娃大笑次数', modeB: '自动回复',   perLevel: { modeA: '+1次',     modeB: '+1HP/秒' } },
  rat:     { name: '奶鼠', modeA: '奶娃冷却',     modeB: '技能冷却',   perLevel: { modeA: '-10%',     modeB: '-10%' } },
  snake:   { name: '奶蛇', modeA: '蛇毒伤害',     modeB: '持续伤害',   perLevel: { modeA: '+20%',     modeB: '+20%' } },
  dragon:  { name: '奶龙', modeA: '灼烧伤害',     modeB: '持续伤害',   perLevel: { modeA: '+20%',     modeB: '+20%' } },
  rabbit:  { name: '奶兔', modeA: '奶娃冷却',     modeB: '技能冷却',   perLevel: { modeA: '-10%',     modeB: '-10%' } },
  tiger:   { name: '奶虎', modeA: '全队攻击力',   modeB: '攻击力',     perLevel: { modeA: '+15%',     modeB: '+15%' } },
  ox:      { name: '奶牛', modeA: '全队攻击力',   modeB: '攻击力',     perLevel: { modeA: '+15%',     modeB: '+15%' } },
  monkey:  { name: '奶猴', modeA: '全队攻击力',   modeB: '攻击力',     perLevel: { modeA: '+15%',     modeB: '+15%' } },
  goat:    { name: '奶羊', modeA: '同行回血',     modeB: '杀敌回血',   perLevel: { modeA: '+10HP/5秒', modeB: '+2HP' } },
  rooster: { name: '奶鸡', modeA: '奶娃冷却',     modeB: '技能冷却',   perLevel: { modeA: '-10%',     modeB: '-10%' } },
  pig:     { name: '奶猪', modeA: '同行护盾',     modeB: '独立护盾',   perLevel: { modeA: '+20HP',     modeB: '+30HP' } },
  horse:   { name: '奶马', modeA: '同行回血',     modeB: '杀敌回血',   perLevel: { modeA: '+10HP/5秒', modeB: '+2HP' } },
  dog:     { name: '奶狗', modeA: '同行护盾',     modeB: '独立护盾',   perLevel: { modeA: '+20HP',     modeB: '+30HP' } }
};

const CHARACTER_UNLOCK_LEVELS = ProgressStore.CHARACTER_UNLOCK_LEVELS;

const STARTING_UNITS = ProgressStore.STARTING_UNITS;

function loadProgress() {
  return ProgressStore.load();
}

function isUnlocked(key, progress) {
  return ProgressStore.isCharacterUnlocked(key, progress);
}

function renderUpgradeCards() {
  const progress = loadProgress();

  const grid = document.getElementById('upgradeGrid');
  const milkCoinEl = document.getElementById('milkCoinBalance');

  milkCoinEl.textContent = progress.milkCoin || 0;
  grid.innerHTML = '';

  for (const [key, info] of Object.entries(CHARACTER_UPGRADES)) {
    const level = (progress.upgrades && progress.upgrades[key]) || 0;
    const unlocked = isUnlocked(key, progress);
    const cost = level < MAX_UPGRADE_LEVEL ? UPGRADE_COSTS[level] : null;
    const canAfford = cost !== null && progress.milkCoin >= cost;
    const isMaxed = level >= MAX_UPGRADE_LEVEL;

    const card = document.createElement('div');
    card.className = 'upgrade-card';
    if (!unlocked) card.classList.add('locked');
    if (isMaxed) card.classList.add('maxed');

    // Build level bar
    const filledDots = '\u25CF'.repeat(level);
    const emptyDots = '\u25CB'.repeat(MAX_UPGRADE_LEVEL - level);

    card.innerHTML = `
      <div class="card-header">
        <img src="assets/${key}.png" alt="${info.name}" class="char-icon">
        <span class="char-name">${info.name}</span>
      </div>
      <div class="card-level">
        <span class="level-label">Lv.${level}</span>
        <span class="level-bar">${filledDots}<span class="empty">${emptyDots}</span></span>
      </div>
      <div class="card-effects">
        <div class="effect-row"><span class="effect-mode">模式A</span><span>${info.modeA} ${info.perLevel.modeA}/级</span></div>
        <div class="effect-row"><span class="effect-mode">模式B</span><span>${info.modeB} ${info.perLevel.modeB}/级</span></div>
      </div>
      ${!unlocked ? `<div class="card-locked">通关第 ${CHARACTER_UNLOCK_LEVELS[key]} 关解锁</div>` : ''}
      ${unlocked && !isMaxed ? `<div class="card-action">
        <span class="upgrade-cost">强化：${cost} 奶币</span>
        <button class="upgrade-button" data-upgrade="${key}" ${canAfford ? '' : 'disabled'}>
          ${canAfford ? '强化' : '奶币不足'}
        </button>
      </div>` : ''}
      ${isMaxed ? '<div class="card-maxed">已满级</div>' : ''}
    `;

    grid.appendChild(card);
  }

  // Attach click handlers
  grid.querySelectorAll('.upgrade-button:not([disabled])').forEach(btn => {
    btn.addEventListener('click', () => upgradeCharacter(btn.dataset.upgrade));
  });
}

let upgradeAudioContext;

function playUpgradeSound() {
  try {
    if (!upgradeAudioContext) {
      upgradeAudioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    const ctx = upgradeAudioContext;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523, ctx.currentTime);
    osc.frequency.setValueAtTime(659, ctx.currentTime + 0.1);
    osc.frequency.setValueAtTime(784, ctx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.3);
  } catch {}
}

function upgradeCharacter(key) {
  let result = { ok: false, reason: 'unknown' };
  ProgressStore.update(saved => {
    result = GameEconomy.buyUpgrade(saved, key);
  });
  if (!result.ok) return result;

  renderUpgradeCards();
  playUpgradeSound();
  return result;
}

// Event listeners
document.getElementById('backButton').addEventListener('click', () => {
  window.location.href = 'index.html';
});

// Initialize
renderUpgradeCards();
