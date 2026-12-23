/* upgrade.js — Upgrade system logic (spends 奶币 only) */

const MAX_UPGRADE_LEVEL = ProgressStore.MAX_UPGRADE_LEVEL;
const UPGRADE_COSTS = GameEconomy.UPGRADE_COSTS;

const CHARACTER_UPGRADES = {
  egg:     { name: '奶蛋', modeA: '奶娃大笑次数', modeB: '自动回复' },
  rat:     { name: '奶鼠', modeA: '奶娃冷却',     modeB: '技能冷却' },
  snake:   { name: '奶蛇', modeA: '蛇毒伤害 / 灼烧伤害',     modeB: '音波与持续伤害' },
  dragon:  { name: '奶龙', modeA: '蛇毒伤害 / 灼烧伤害',     modeB: '音波与持续伤害' },
  rabbit:  { name: '奶兔', modeA: '奶娃冷却',     modeB: '技能冷却' },
  tiger:   { name: '奶虎', modeA: '全队攻击力',   modeB: '所有直接攻击伤害' },
  ox:      { name: '奶牛', modeA: '全队攻击力',   modeB: '所有直接攻击伤害' },
  monkey:  { name: '奶猴', modeA: '全队攻击力',   modeB: '所有直接攻击伤害' },
  goat:    { name: '奶羊', modeA: '同行回血',     modeB: '杀敌回血' },
  rooster: { name: '奶鸡', modeA: '奶娃冷却',     modeB: '技能冷却' },
  pig:     { name: '奶猪', modeA: '同行护盾',     modeB: '独立护盾' },
  horse:   { name: '奶马', modeA: '同行回血',     modeB: '杀敌回血' },
  dog:     { name: '奶狗', modeA: '同行护盾',     modeB: '独立护盾' }
};

const CHARACTER_UNLOCK_LEVELS = ProgressStore.CHARACTER_UNLOCK_LEVELS;

// Both columns use the same functions as combat, including rounding at each tick.
function effectsFor(key, levels) {
  const tower = TowerLogic.modeAUpgrades(levels);
  const action = ActionLogic.modeBUpgrades(levels);
  const boost = multiplier => Math.round((multiplier - 1) * 100);
  if (GameEconomy.isCooldownUpgrade(key)) {
    return [Math.round((1 - tower.babyCooldownMul) * 100), Math.round((1 - action.skillCooldownMul) * 100), '%', '%'];
  }
  switch (key) {
    case 'egg': return [tower.babyUses, action.autoHealPerSec, ' 次', ' HP/秒'];
    case 'horse': case 'goat': return [tower.babyHealPerPulse, action.healOnKill, ' HP/5秒', ' HP'];
    case 'dog': case 'pig': return [tower.babyShieldPerUse, action.shieldHp, ' HP', ' HP'];
    case 'dragon': case 'snake': {
      const ticks = TowerLogic.tickDamage(tower.babyDotMul);
      const fmt = n => Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
      return [`${fmt(ticks.poison)}/${fmt(ticks.burn)}`, boost(action.dotDamageMul), '', '%'];
    }
    case 'ox': case 'tiger': case 'monkey':
      return [boost(tower.babyDamageMul), boost(action.attackDamageMul), '%', '%'];
  }
}

function effectRows(key, levels, blocked) {
  const info = CHARACTER_UPGRADES[key];
  const current = effectsFor(key, levels);
  const next = blocked ? null : effectsFor(key, { ...levels, [key]: levels[key] + 1 });
  return ['庭院', '横版'].map((mode, i) => {
    const label = i === 0 ? info.modeA : info.modeB;
    const change = next ? `${current[i]} → ${next[i]}` : current[i];
    const unit = current[i + 2];
    const prefix = unit !== '%' ? '' : GameEconomy.isCooldownUpgrade(key) ? '缩短' : '加成';
    return `<div class="effect-row"><span class="effect-mode">${mode}</span>
      <span>${label}${prefix}<strong>${change}${unit}</strong></span></div>`;
  }).join('');
}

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

  const sharedCooldown = GameEconomy.cooldownUpgradeTotal(progress);
  const cooldownReduction = Math.round(Math.min(0.7, sharedCooldown * 0.1) * 100);

  const order = key => isUnlocked(key, progress) ? 0 : CHARACTER_UNLOCK_LEVELS[key];
  const roster = Object.keys(CHARACTER_UPGRADES).sort((a, b) => order(a) - order(b));
  for (const key of roster) {
    const info = CHARACTER_UPGRADES[key];
    const level = (progress.upgrades && progress.upgrades[key]) || 0;
    const unlocked = isUnlocked(key, progress);
    const isCooldown = GameEconomy.isCooldownUpgrade(key);
    const isMaxed = level >= MAX_UPGRADE_LEVEL;
    // 鼠 / 兔 / 鸡三线共享 7 级冷却阶梯：合计封顶后三张卡都不可再买。
    const isCapped = isCooldown && sharedCooldown >= MAX_UPGRADE_LEVEL;
    const cost = isMaxed || isCapped
      ? null
      : (isCooldown ? GameEconomy.upgradeCost(sharedCooldown) : UPGRADE_COSTS[level]);
    const canAfford = cost !== null && progress.milkCoin >= cost;
    const blocked = isMaxed || isCapped;

    const card = document.createElement('div');
    card.className = 'upgrade-card';
    card.dataset.upgradeCard = key;
    if (justUpgradedKey === key) card.classList.add('just-upgraded');
    if (!unlocked) card.classList.add('locked');
    if (blocked) card.classList.add('maxed');

    const slots = Array.from({ length: MAX_UPGRADE_LEVEL }, (_, i) =>
      `<i class="${i < level ? 'filled' : ''}"></i>`).join('');

    card.innerHTML = `
      <div class="card-header">
        <img src="assets/${key}.png" alt="${info.name}" class="char-icon">
        <div>
          <span class="char-name">${info.name}</span>
          <div class="card-level">
            <span class="level-label">Lv.${level}</span>
            <span class="level-bar" aria-hidden="true">${slots}</span>
          </div>
        </div>
      </div>
      <div class="card-effects">
        ${effectRows(key, progress.upgrades, blocked)}
        ${isCooldown ? `<div class="effect-shared">冷却缩减合计 ${cooldownReduction}%（三线共享 ${Math.min(sharedCooldown, MAX_UPGRADE_LEVEL)}/${MAX_UPGRADE_LEVEL} 级）</div>` : ''}
      </div>
      ${!unlocked ? `<div class="card-locked">守住庭院第 ${CHARACTER_UNLOCK_LEVELS[key]} 关解锁</div>` : ''}
      ${unlocked && !blocked ? `<div class="card-action">
        <span class="upgrade-cost">强化：${cost} 奶币${canAfford ? '' : `<small>还差 ${cost - progress.milkCoin}</small>`}</span>
        <button class="upgrade-button" data-upgrade="${key}" ${canAfford ? '' : 'disabled'}>
          ${canAfford ? '强化' : '奶币不足'}
        </button>
      </div>` : ''}
      ${unlocked && blocked ? `<div class="card-maxed">${isMaxed ? '已满级' : '冷却缩减已达上限'}</div>` : ''}
    `;

    grid.appendChild(card);
  }

  // Attach click handlers
  grid.querySelectorAll('.upgrade-button:not([disabled])').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.upgrade;
      const result = upgradeCharacter(key);
      if (result.ok) {
        const next = grid.querySelector(`[data-upgrade="${key}"]:not([disabled])`);
        next?.focus({ preventScroll: true });
      }
    });
  });
}

let upgradeAudioContext;
let upgradeNoticeTimer;
let justUpgradedKey = null;

function playUpgradeSound() {
  if (!SeasonMusic.soundEnabled()) return;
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
  const error = document.getElementById('saveError');
  error.textContent = '';
  const status = document.getElementById('purchaseStatus');
  status.textContent = '';
  const updated = ProgressStore.update(saved => {
    result = GameEconomy.buyUpgrade(saved, key);
  });
  if (!result.ok) {
    renderUpgradeCards();
    error.textContent = '没有购买，角色状态或余额已更新。';
    return result;
  }
  if (!updated) {
    error.textContent = '保存失败，未扣除奶币。请检查浏览器存储空间后重试。';
    return { ok: false, reason: 'storage' };
  }

  justUpgradedKey = key;
  renderUpgradeCards();
  justUpgradedKey = null;
  status.textContent = `${CHARACTER_UPGRADES[key].name}升至 ${result.level} 级，花费 ${result.cost} 奶币`;
  clearTimeout(upgradeNoticeTimer);
  upgradeNoticeTimer = setTimeout(() => { status.textContent = ''; }, 2600);
  playUpgradeSound();
  return result;
}

// Event listeners
document.getElementById('backButton').addEventListener('click', () => {
  window.location.href = 'index.html';
});

// Initialize
renderUpgradeCards();
