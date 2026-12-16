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
  const FIRST_CLEAR_STEP = 15;
  const REPEAT_RATIO = 0.3;
  const REPEAT_MIN = 10;

  // 首次强化 50 奶币：首关首通奖励也是 50，新玩家通关第一关即可立刻买到成长。
  const UPGRADE_COSTS = [50, 200, 400, 800, 1600, 3200, 6400];

  function clampLevel(level) {
    const num = Math.floor(Number(level));
    if (!Number.isFinite(num)) return 1;
    return Math.max(1, Math.min(ProgressStore.MAX_LEVEL, num));
  }

  function firstClearReward(level) {
    return FIRST_CLEAR_BASE + (clampLevel(level) - 1) * FIRST_CLEAR_STEP;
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

  // 模式B 闯关结算：打破历史最高关卡视为首通，低关重复只发三成。
  function settleActionLevel(progress, level) {
    const lvl = clampLevel(level);
    const cleared = Math.max(0, Math.min(ProgressStore.MAX_LEVEL,
      Math.floor(Number(progress.actionHighestCleared) || 0)));
    const firstClear = lvl > cleared;
    const reward = firstClear ? firstClearReward(lvl) : repeatReward(lvl);
    grantMilkCoin(progress, reward);
    progress.actionHighestCleared = Math.max(cleared, lvl);
    return { firstClear, reward };
  }

  // 强化购买：校验角色、等级与奶币余额，只改升级等级和 milkCoin。
  function buyUpgrade(progress, key) {
    if (!progress || typeof progress !== 'object') return { ok: false, reason: 'invalid' };
    if (!ProgressStore.ALL_UNITS.includes(key)) return { ok: false, reason: 'unknown' };
    if (!ProgressStore.isCharacterUnlocked(key, progress)) return { ok: false, reason: 'locked' };
    const level = Math.max(0, Math.floor(Number(progress.upgrades && progress.upgrades[key]) || 0));
    const cost = upgradeCost(level);
    if (cost === null) return { ok: false, reason: 'maxed' };
    const wallet = Math.max(0, Math.floor(Number(progress.milkCoin) || 0));
    if (wallet < cost) return { ok: false, reason: 'poor', cost };
    progress.milkCoin = wallet - cost;
    if (!progress.upgrades) progress.upgrades = {};
    progress.upgrades[key] = level + 1;
    return { ok: true, cost, level: level + 1 };
  }

  const api = {
    START_CUSTARD,
    FIRST_CLEAR_BASE,
    FIRST_CLEAR_STEP,
    REPEAT_RATIO,
    REPEAT_MIN,
    UPGRADE_COSTS,
    firstClearReward,
    repeatReward,
    upgradeCost,
    settleTowerLevel,
    settleActionLevel,
    buyUpgrade
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GameEconomy = api;
})(typeof window !== 'undefined' ? window : globalThis);
