/* tower-logic.js — 模式A（庭院守护）无 DOM 纯逻辑。

   集中关卡波次生成、难度缩放、兵种池、强化倍率、出兵队列与棋盘几何；
   game.js 只负责 DOM 渲染与战斗编排。可直接在 Node 中 require 测试。 */

(function (root) {
  'use strict';

  const ProgressStore = root.ProgressStore
    || (typeof module === 'object' && module.exports ? require('./progress.js') : null);
  const MAX_LEVEL = ProgressStore ? ProgressStore.MAX_LEVEL : 12;

  const BOARD = Object.freeze({
    width: 1080,
    height: 550,
    gridLeft: 120,
    colWidth: 100,
    rowHeight: 110,
    rows: 5,
    cols: 9
  });
  const BOARD_W = BOARD.width;
  const BOARD_H = BOARD.height;
  const GRID_LEFT = BOARD.gridLeft;
  const COL_W = BOARD.colWidth;
  const ROW_H = BOARD.rowHeight;
  const ROWS = BOARD.rows;
  const COLS = BOARD.cols;

  const GARDENS = [
    { season: 'spring', name: '春日莓园', label: '莓垄丰收', hint: '莓垄上的奶蛋、奶猪产出加快 50%', rate: 1.5 },
    { season: 'summer', name: '夏日荷塘', label: '荷塘涌泉', hint: '点荷花推开同行敌人，减速 6 秒', cooldown: 18, push: 120, slow: 6 },
    { season: 'autumn', name: '秋日枫庭', label: '枫庭引风', hint: '点任意格引风，整列攻速提高 75%', cooldown: 9, rate: 1.75 },
    { season: 'winter', name: '冬日梅园', label: '雪夜暖灯', hint: '驻守灯格，每波为同行补 90 点护盾', shield: 90, rate: 1.15 }
  ];
  const CHAPTER_ENDS = { 3: 'bear', 6: 'frog', 9: 'fox' };

  function gardenColumn(level, row, windCol = 2) {
    const season = GARDENS[Math.floor((level - 1) / 3)].season;
    if (season === 'spring') return (row + level) % 2;
    if (season === 'summer') return 7;
    if (season === 'autumn') return windCol;
    return 2;
  }

  function isGardenPlot(level, row, col, windCol) {
    return col === gardenColumn(level, row, windCol) || (level >= 10 && col === 5);
  }

  function guardianTarget(enemy, plants, windCol) {
    const row = enemy.row;
    if (enemy.type === 'boss') {
      const turn = enemy.frostCount || 0;
      return { row: row + turn % 2, col: turn % 4 < 2 ? 2 : 5 };
    }
    if (enemy.type === 'frog') return { row, col: 7 };
    if (enemy.type === 'fox') {
      const col = (windCol + 2) % COLS;
      return { row, col };
    }
    const front = plants.filter(p => p.row === row).sort((a, b) => b.col - a.col)[0];
    return { row, col: front ? front.col : 2 };
  }

  // 模式A 开局经济节奏：首份掉落 2 秒、之后每 6 秒；下落 75px/s 避免还没落地就过期。
  const PACING = Object.freeze({
    naturalDropStart: 2,
    naturalDropInterval: 6,
    fallSpeed: 75
  });

  // 每 3 关增加 1 波：5,5,5,6,6,6,7,7,7,8,8,8（对 12 关封顶），避免第 7 / 12 关波数骤增。
  function levelWaveCount(level) {
    const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(level)) || 1));
    return 5 + Math.floor((lv - 1) / 3);
  }

  function levelWaveConfig(level) {
    const count = levelWaveCount(level);
    const firstLevel = Number(level) === 1;
    const starts = [];
    const intervals = [];
    for (let i = 0; i < count; i += 1) {
      starts.push((firstLevel ? 16 : 12) + i * 36);
      // 第 1 关首波多留 2 秒且首波出兵间隔放宽到 10 秒，让新号先种下奶蛋。
      intervals.push(firstLevel && i === 0 ? 10 : Math.max(4, 8 - i * 0.4));
    }
    return { starts, intervals };
  }

  function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6D2B79F5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function levelScaling(level) {
    return {
      hp: Math.pow(1.12, level - 1),
      speed: Math.min(1.35, 1 + (level - 1) * 0.025),
      bite: Math.min(1.8, 1 + Math.max(0, level - 3) * 0.035)
    };
  }

  function enemyPoolForLevel(level, waveIndex) {
    if (waveIndex === 0) return ['basic', 'basic', 'cone'];
    const pool = ['basic', 'basic', 'cone'];
    if (level >= 2) pool.push('runner');
    if (level >= 3) pool.push('bucket');
    if (level >= 4) pool.push('jumper');
    if (level >= 5) pool.push('spitter');
    if (level >= 6) pool.push('brute');
    return waveIndex < 2 ? pool.filter(type => type !== 'brute') : pool;
  }

  function levelWaves(level) {
    const random = seededRandom(level * 7919 + 13);
    const waveCount = levelWaveCount(level);
    const config = levelWaveConfig(level);
    const waves = [];

    for (let waveIndex = 0; waveIndex < waveCount; waveIndex += 1) {
      const pool = enemyPoolForLevel(level, waveIndex);
      const baseCount = 3 + Math.floor(waveIndex * 1.2);
      const types = [];
      for (let i = 0; i < baseCount; i += 1) {
        let type = pool[Math.floor(random() * pool.length)];
        // 每波唐包最多 1 只：同波重复抽到时替换为肥嘟嘟，避免单波生成 4–5 只唐包。
        if (type === 'brute' && types.includes('brute')) type = 'cone';
        types.push(type);
      }
      // Replace one existing slot, preserving timing, lane rolls and brute counts.
      if (CHAPTER_ENDS[level] && waveIndex === waveCount - 1) {
        types[types.lastIndexOf('basic')] = CHAPTER_ENDS[level];
      }
      // The two-row final boss only appears in the last wave of level 12.
      if (level === 12 && waveIndex === waveCount - 1) types.push('boss');
      waves.push({ start: config.starts[waveIndex], interval: config.intervals[waveIndex], types });
    }
    return waves;
  }

  function enemyTypesForLevel(level) {
    const types = ['basic', 'cone'];
    if (level >= 2) types.push('runner');
    if (level >= 3) types.push('bucket');
    if (level >= 4) types.push('jumper');
    if (level >= 5) types.push('spitter');
    if (level >= 6) types.push('brute');
    if (CHAPTER_ENDS[level]) types.push(CHAPTER_ENDS[level]);
    if (level === MAX_LEVEL) types.push('boss');
    return types;
  }

  function difficultyLabel(level) {
    if (level === MAX_LEVEL) return 'BOSS 关';
    if (level <= 3) return '入门';
    if (level <= 6) return '进阶';
    if (level <= 9) return '中级';
    if (level <= 11) return '高级';
    return '最终BOSS';
  }

  function getUpgradeMultiplier(totalLevels, percentPerLevel) {
    return 1 + (totalLevels * percentPerLevel / 100);
  }

  const DRAGON_BURN = { dps: 4, interval: .5, seconds: 3 };

  // 每次跳伤的精确期望值（不预先取整）。实战由 applyTick 按敌人累计小数余数，
  // 让 1 级强化的 +20% 在下一跳即可体现，避免多级强化前毫无收益。
  function tickDamage(multiplier) {
    return {
      poison: 4 * multiplier,
      burn: DRAGON_BURN.dps * DRAGON_BURN.interval * multiplier
    };
  }

  function applyTick(remainder, amount) {
    const total = Math.max(0, Number(remainder) || 0) + Math.max(0, Number(amount) || 0);
    const damage = Math.floor(total + 1e-9);
    return { damage, remainder: Math.max(0, total - damage) };
  }

  function modeAUpgrades(upgrades = {}) {
    const levels = upgrades || {};
    return {
      // 每 2 级 +1 次：0→1、1→2、3→3、5→4、7→5 次/行（满级 5 次/行、全 5 行 25 次）
      babyUses: 1 + Math.ceil((levels.egg || 0) / 2),
      babyDamageMul: getUpgradeMultiplier(
        (levels.ox || 0) + (levels.tiger || 0) + (levels.monkey || 0), 15
      ),
      babyDotMul: getUpgradeMultiplier(
        (levels.snake || 0) + (levels.dragon || 0), 20
      ),
      babyHealPerPulse: ((levels.horse || 0) + (levels.goat || 0)) * 10,
      babyShieldPerUse: ((levels.dog || 0) + (levels.pig || 0)) * 20,
      babyCooldownMul: 1 - Math.min(0.7,
        ((levels.rat || 0) + (levels.rabbit || 0) + (levels.rooster || 0)) * 0.1
      )
    };
  }

  function buildQueue(waves, random = Math.random) {
    return waves.flatMap((wave, waveIndex) => wave.types.map((type, index) => ({
      time: wave.start + index * wave.interval,
      type,
      // Roll once so the preview and the actual arrival always agree.
      row: Math.min(Math.floor(random() * ROWS), ROWS - (type === 'boss' ? 2 : 1)),
      wave: waveIndex
    }))).sort((a, b) => a.time - b.time);
  }

  function xForCol(col) { return GRID_LEFT + col * COL_W + COL_W / 2; }
  function yForRow(row) { return row * ROW_H + ROW_H / 2; }
  function pctX(x) { return `${x / BOARD_W * 100}%`; }
  function pctY(y) { return `${y / BOARD_H * 100}%`; }

  function zombieOccupiesRow(zombie, row) {
    return zombie.row === row || (zombie.type === 'boss' && zombie.row + 1 === row);
  }

  function zombieLaneRows(zombie) {
    return zombie.type === 'boss' ? [zombie.row, zombie.row + 1] : [zombie.row];
  }

  function victoryStars({ autoLaughs, lostPlants }) {
    return 1 + Number(!autoLaughs) + Number(!lostPlants);
  }

  const api = {
    GARDENS, CHAPTER_ENDS, gardenColumn, isGardenPlot, guardianTarget,
    victoryStars, tickDamage, applyTick, DRAGON_BURN,
    MAX_LEVEL,
    BOARD,
    BOARD_W, BOARD_H, GRID_LEFT, COL_W, ROW_H, ROWS, COLS,
    PACING,
    levelWaveCount,
    levelWaveConfig,
    seededRandom,
    levelScaling,
    enemyPoolForLevel,
    levelWaves,
    enemyTypesForLevel,
    difficultyLabel,
    getUpgradeMultiplier,
    modeAUpgrades,
    buildQueue,
    xForCol,
    yForRow,
    pctX,
    pctY,
    zombieOccupiesRow,
    zombieLaneRows
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TowerLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
