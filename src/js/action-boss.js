/* action-boss.js — 模式B 首领通用规则（纯函数，无 DOM/状态依赖）。
   新技能、招式顺序或伤害公式调整集中在这里，action.js 负责状态推进与渲染。 */
(function (root) {
  'use strict';

  // 连续两次同招后强制换招；其他情况等概率选择冲锋/重砸。
  function pickNextAction(lastAction, repeatCount, random = Math.random) {
    const options = ['charge', 'slam'];
    let action = options[Math.floor(random() * options.length)];
    if (action === lastAction && repeatCount >= 2) {
      action = options.find(option => option !== action);
    }
    return { action, repeatCount: action === lastAction ? repeatCount + 1 : 1 };
  }

  // 冬季积寒增伤：stacks 为命中前已有层数，step 为当前关卡首层倍率。
  function chillDamage(baseDamage, step, stacks = 0) {
    if (!stacks || !step) return baseDamage;
    return Math.round(baseDamage * (1 + step * stacks));
  }

  // 躲开红区时对冰甲的削减量（只削冰甲，不绕过护盾结算）。
  function wardChip(ward, ratio) {
    return Math.ceil(Math.max(0, Number(ward) || 0) * Math.max(0, Number(ratio) || 0));
  }

  const api = { pickNextAction, chillDamage, wardChip };
  root.ActionBoss = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
