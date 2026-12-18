/* economy.js — 奶币规则、关卡通关奖励与强化价格（无 DOM 纯逻辑）。

   奶币只通过模式A / 模式B 通关关卡结算获得，并在强化页消费；
   模式A 局内「奶黄」由 game.js 独立管理，与本模块的奶币不互通、不兑换。 */

(function (root) {
  'use strict';

  const ProgressStore = root.ProgressStore ||
    (typeof module === 'object' && module.exports ? require('./progress.js') : null);

  // 模式A 每局开局奶黄：固定 0，不读取任何存档余额。
  const START_CUSTARD = 0;

  const FIRST_CLEAR_BASE = 50;
  const FIRST_CLEAR_LINEAR = 20;
  const FIRST_CLEAR_QUADRATIC = 5;
  const REPEAT_RATIO = 0.3;
  const REPEAT_MIN = 10;

  // 首次强化 50 奶币：首关首通奖励也是 50，新玩家通关第一关即可立刻买到成长。
  // 价格阶梯压平：单线满级 3,150，两模式全首通 8,900 可覆盖约 26% 的全强化成本。
  const UPGRADE_COSTS = [50, 100, 200, 350, 550, 800, 1100];

  // 鼠 / 兔 / 鸡三线共用同一条冷却强化阶梯（合计最多 7 级），同效同价、封顶后不可再买。
  const COOLDOWN_KEYS = ['rat', 'rabbit', 'rooster'];

  function clampLevel(level) {
    const num = Math.floor(Number(level));
    if (!Number.isFinite(num)) return 1;
    return Math.max(1, Math.min(ProgressStore.MAX_LEVEL, num));
  }

  // 首通奖励随关卡二次成长，匹配逐关血量与敌人规模的跳升；第 1 关仍是 50。
  function firstClearReward(level) {
    const step = clampLevel(level) - 1;
    return FIRST_CLEAR_BASE + FIRST_CLEAR_LINEAR * step + FIRST_CLEAR_QUADRATIC * step * step;
  }

  function repeatReward(level) {
    return Math.max(REPEAT_MIN, Math.floor(firstClearReward(level) * REPEAT_RATIO));
  }

  function upgradeCost(level) {
    const current = Math.max(0, Math.floor(Number(level) || 0));
    if (current >= ProgressStore.MAX_UPGRADE_LEVEL) return null;
    return UPGRADE_COSTS[current] ?? null;
  }

  function grantMilkCoin(progress, amount) {
    const current = Math.max(0, Math.floor(Number(progress.milkCoin) || 0));
    progress.milkCoin = current + Math.max(0, Math.floor(Number(amount) || 0));
  }

  // 模式A 通关结算：首通只发一次，重复发三成；局内奶黄不参与。
  function settleTowerLevel(progress, level, won) {
    const lvl = clampLevel(level);
    const highest = Math.max(0, Math.min(ProgressStore.MAX_LEVEL,
      Math.floor(Number(progress.highestCleared) || 0)));
    let firstClear = false;
    let reward = 0;
    if (won) {
      firstClear = lvl === highest + 1;
      reward = firstClear ? firstClearReward(lvl) : repeatReward(lvl);
      grantMilkCoin(progress, reward);
      if (firstClear) {
        progress.highestCleared = lvl;
        progress.selectedLevel = Math.min(ProgressStore.MAX_LEVEL, lvl + 1);
      }
    }
    return { firstClear, reward };
  }

  function isCooldownUpgrade(key) {
    return COOLDOWN_KEYS.includes(key);
  }

  // 冷却三线共享等级：合计等级决定下一级价格与 70% 封顶。
  function cooldownUpgradeTotal(progress) {
    if (!progress || typeof progress !== 'object') return 0;
    const upgrades = progress.upgrades || {};
    return COOLDOWN_KEYS.reduce((sum, key) => {
      const value = Math.floor(Number(upgrades[key]) || 0);
      return sum + Math.max(0, value);
    }, 0);
  }

  // 模式B 闯关结算：按关卡集合判定首通（跳关通关不会把低关标成已通关），
  // 首通加入集合并推进最高记录，重复通关只发三成。
  function settleActionLevel(progress, level) {
    const lvl = clampLevel(level);
    const cleared = new Set(
      Array.isArray(progress.actionCleared)
        ? progress.actionCleared
            .map(value => Math.floor(Number(value)))
            .filter(value => Number.isFinite(value) && value >= 1 && value <= ProgressStore.MAX_LEVEL)
        : []
    );
    const highest = Math.max(0, Math.min(ProgressStore.MAX_LEVEL,
      Math.floor(Number(progress.actionHighestCleared) || 0)));
    const firstClear = !cleared.has(lvl);
    const reward = firstClear ? firstClearReward(lvl) : repeatReward(lvl);
    grantMilkCoin(progress, reward);
    if (firstClear) cleared.add(lvl);
    progress.actionCleared = [...cleared].sort((a, b) => a - b);
    progress.actionHighestCleared = Math.max(highest, lvl);
    return { firstClear, reward };
  }

  // 强化购买：校验角色、等级、冷却共享上限与奶币余额，只改升级等级和 milkCoin。
  function buyUpgrade(progress, key) {
    if (!progress || typeof progress !== 'object') return { ok: false, reason: 'invalid' };
    if (!ProgressStore.ALL_UNITS.includes(key)) return { ok: false, reason: 'unknown' };
    if (!ProgressStore.isCharacterUnlocked(key, progress)) return { ok: false, reason: 'locked' };
    const level = Math.max(0, Math.floor(Number(progress.upgrades && progress.upgrades[key]) || 0));
    const shared = isCooldownUpgrade(key);
    const total = shared ? cooldownUpgradeTotal(progress) : level;
    if (shared ? total >= ProgressStore.MAX_UPGRADE_LEVEL : level >= ProgressStore.MAX_UPGRADE_LEVEL) {
      return { ok: false, reason: shared ? 'capped' : 'maxed' };
    }
    const cost = upgradeCost(total);
    if (cost === null) return { ok: false, reason: shared ? 'capped' : 'maxed' };
    const wallet = Math.max(0, Math.floor(Number(progress.milkCoin) || 0));
    if (wallet < cost) return { ok: false, reason: 'poor', cost };
    progress.milkCoin = wallet - cost;
    if (!progress.upgrades) progress.upgrades = {};
    progress.upgrades[key] = level + 1;
    return { ok: true, cost, level: level + 1, sharedLevel: shared ? total + 1 : undefined };
  }

  const api = {
    START_CUSTARD,
    FIRST_CLEAR_BASE,
    FIRST_CLEAR_LINEAR,
    FIRST_CLEAR_QUADRATIC,
    REPEAT_RATIO,
    REPEAT_MIN,
    UPGRADE_COSTS,
    COOLDOWN_KEYS,
    firstClearReward,
    repeatReward,
    upgradeCost,
    isCooldownUpgrade,
    cooldownUpgradeTotal,
    settleTowerLevel,
    settleActionLevel,
    buyUpgrade
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GameEconomy = api;
})(typeof window !== 'undefined' ? window : globalThis);
