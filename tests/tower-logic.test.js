'use strict';
/**
 * H-4 塔防纯逻辑抽取：直接加载生产模块 src/js/tower-logic.js（不需要 DOM 桩），
 * 覆盖关卡波次/缩放/难度、强化倍率、出兵队列与棋盘几何。
 *
 * Run:  node --test tests/tower-logic.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const logic = require('../src/js/tower-logic.js');

const SRC = path.resolve(__dirname, '..', 'src');

test('H-4 tower-logic 可直接在 Node 中加载且不依赖 DOM', () => {
  for (const name of [
    'levelWaveCount', 'levelWaveConfig', 'levelScaling', 'levelWaves', 'enemyTypesForLevel',
    'difficultyLabel', 'getUpgradeMultiplier', 'modeAUpgrades', 'buildQueue',
    'xForCol', 'yForRow', 'pctX', 'pctY', 'zombieOccupiesRow', 'zombieLaneRows'
  ]) {
    assert.equal(typeof logic[name], 'function', `缺少纯函数 ${name}`);
  }
  assert.equal(typeof logic.BOARD, 'object');
  assert.equal(globalThis.document, undefined, '测试环境不应有 DOM');
});

test('H-4 关卡波次每 3 关 +1：5,5,5,6,6,6,7,7,7,8,8,8', () => {
  const expected = { 1: 5, 2: 5, 3: 5, 4: 6, 5: 6, 6: 6, 7: 7, 8: 7, 9: 7, 10: 8, 11: 8, 12: 8 };
  for (const [level, count] of Object.entries(expected)) {
    assert.equal(logic.levelWaveCount(Number(level)), count, `第 ${level} 关波数`);
  }
  assert.equal(logic.levelWaveCount(200), 8, '越界关卡沿用最终关波数');
});

test('H-4 关卡缩放、兵种池、难度标签与 Boss 位置', () => {
  const base = logic.levelScaling(1);
  assert.deepEqual([base.hp, base.speed, base.bite], [1, 1, 1]);
  assert.ok(Math.abs(logic.levelScaling(2).hp - 1.12) < 1e-9);
  assert.ok(Math.abs(logic.levelScaling(12).hp - 3.47855) < 1e-3);
  assert.equal(logic.levelScaling(15).speed, 1.35);
  assert.equal(logic.levelScaling(30).bite, 1.8);

  assert.deepEqual(logic.enemyTypesForLevel(1), ['basic', 'cone']);
  assert.ok(!logic.enemyTypesForLevel(5).includes('brute'), '第 5 关不应出现唐包');
  assert.deepEqual(logic.enemyTypesForLevel(6), ['basic', 'cone', 'runner', 'bucket', 'jumper', 'spitter', 'brute', 'frog']);
  assert.ok(logic.enemyTypesForLevel(12).includes('boss'));
  assert.ok(!logic.enemyTypesForLevel(11).includes('boss'));

  assert.equal(logic.difficultyLabel(1), '入门');
  assert.equal(logic.difficultyLabel(6), '进阶');
  assert.equal(logic.difficultyLabel(9), '中级');
  assert.equal(logic.difficultyLabel(11), '高级');
  assert.equal(logic.difficultyLabel(12), 'BOSS 关');

  for (let level = 1; level <= 11; level += 1) {
    assert.ok(!logic.levelWaves(level).some(wave => wave.types.includes('boss')), `第 ${level} 关不应有 Boss`);
  }
  const finalWaves = logic.levelWaves(12);
  assert.equal(finalWaves.length, 8);
  assert.ok(finalWaves.at(-1).types.includes('boss'), '第 12 关末波必须出现奶康');
  assert.ok(!finalWaves.slice(0, -1).some(wave => wave.types.includes('boss')));
  // 固定种子：同关同波次可复现，且每波最多 1 只唐包
  assert.deepEqual(logic.levelWaves(7), logic.levelWaves(7));
  for (let level = 1; level <= 12; level += 1) {
    for (const wave of logic.levelWaves(level)) {
      assert.ok(wave.types.filter(type => type === 'brute').length <= 1,
        `第 ${level} 关出现多只唐包`);
    }
  }
});

test('H-4 levelWaveConfig 出场时间/间隔与波数一致', () => {
  const config = logic.levelWaveConfig(1);
  assert.deepEqual([...config.starts], [16, 52, 88, 124, 160]);
  assert.equal(config.intervals[0], 10, '第 1 关首波出兵间隔放宽到 10 秒');
  assert.ok(config.intervals.every(v => v >= 4));
  for (let level = 1; level <= 12; level += 1) {
    const cfg = logic.levelWaveConfig(level);
    assert.equal(cfg.starts.length, logic.levelWaveCount(level));
    assert.equal(cfg.intervals.length, logic.levelWaveCount(level));
  }
});

test('H-4 modeAUpgrades 纯函数按 13 角色等级汇总倍率并封顶冷却', () => {
  const plain = logic.modeAUpgrades({});
  assert.equal(plain.babyUses, 1);
  assert.equal(plain.babyDamageMul, 1);
  assert.equal(plain.babyDotMul, 1);
  assert.equal(plain.babyHealPerPulse, 0);
  assert.equal(plain.babyShieldPerUse, 0);
  assert.equal(plain.babyCooldownMul, 1);

  const raised = logic.modeAUpgrades({ egg: 2, ox: 1, tiger: 2, monkey: 1, snake: 1, dragon: 1, horse: 1, goat: 2, dog: 1, pig: 2, rat: 2, rabbit: 1 });
  assert.equal(raised.babyUses, 2, '奶蛋 2 级：1 + ceil(2/2) = 2');
  assert.ok(Math.abs(raised.babyDamageMul - 1.6) < 1e-9, '攻击力：1 + 4 × 15%');
  assert.ok(Math.abs(raised.babyDotMul - 1.4) < 1e-9, '持续伤害：1 + 2 × 20%');
  assert.equal(raised.babyHealPerPulse, 30, '回血：3 × 10');
  assert.equal(raised.babyShieldPerUse, 60, '护盾：3 × 20');
  assert.ok(Math.abs(raised.babyCooldownMul - 0.7) < 1e-9, '冷却：1 - 3 × 10%');

  // 每 2 级 +1 次大笑：0→1、1→2、2→2、3→3、5→4、7→5（满级 5 次/行）
  for (const [egg, uses] of [[0, 1], [1, 2], [2, 2], [3, 3], [4, 3], [5, 4], [6, 4], [7, 5]]) {
    assert.equal(logic.modeAUpgrades({ egg }).babyUses, uses, `奶蛋 ${egg} 级大笑次数`);
  }

  const capped = logic.modeAUpgrades({ rat: 7, rabbit: 7, rooster: 7 });
  assert.ok(Math.abs(capped.babyCooldownMul - 0.3) < 1e-9, '冷却缩减封顶 70%');
});

test('H-4 buildQueue 展开每波出兵并按时间稳定排序', () => {
  const queue = logic.buildQueue([
    { start: 10, interval: 2, types: ['basic', 'cone'] },
    { start: 5, interval: 3, types: ['runner', 'bucket', 'brute'] }
  ]);
  assert.deepEqual(queue.map(item => [item.time, item.type, item.wave]), [
    [5, 'runner', 1], [8, 'bucket', 1], [10, 'basic', 0], [11, 'brute', 1], [12, 'cone', 0]
  ]);
});

test('H-4 棋盘几何与 Boss 双行占位 helper 与旧坐标一致', () => {
  assert.deepEqual(logic.BOARD, { width: 1080, height: 550, gridLeft: 120, colWidth: 100, rowHeight: 110, rows: 5, cols: 9 });
  assert.equal(logic.xForCol(0), 170);
  assert.equal(logic.xForCol(8), 970);
  assert.equal(logic.yForRow(0), 55);
  assert.equal(logic.yForRow(4), 495);
  assert.equal(logic.pctX(540), '50%');
  assert.equal(logic.pctY(275), '50%');

  const normal = { type: 'basic', row: 2 };
  assert.equal(logic.zombieOccupiesRow(normal, 2), true);
  assert.equal(logic.zombieOccupiesRow(normal, 3), false);
  assert.deepEqual(logic.zombieLaneRows(normal), [2]);
  const boss = { type: 'boss', row: 3 };
  assert.equal(logic.zombieOccupiesRow(boss, 3), true);
  assert.equal(logic.zombieOccupiesRow(boss, 4), true);
  assert.equal(logic.zombieOccupiesRow(boss, 2), false);
  assert.deepEqual(logic.zombieLaneRows(boss), [3, 4]);
  const edgeBoss = { type: 'boss', row: 4 };
  assert.deepEqual(logic.zombieLaneRows(edgeBoss), [4, 5]);
});

test('H-4 game.html 先加载 tower-logic.js，game.js 不再重复实现这些纯函数', () => {
  const html = fs.readFileSync(path.join(SRC, 'game.html'), 'utf8');
  assert.ok(html.includes('<script src="js/tower-logic.js"></script>'));
  assert.ok(html.indexOf('js/tower-logic.js') < html.indexOf('js/game.js'), 'tower-logic.js 必须在 game.js 之前加载');
  const game = fs.readFileSync(path.join(SRC, 'js', 'game.js'), 'utf8');
  for (const fn of ['function levelWaveCount(', 'function levelWaveConfig(', 'function levelWaves(', 'function levelScaling(', 'function difficultyLabel(', 'function applyModeAUpgrades(', 'function buildQueue(']) {
    assert.ok(!game.includes(fn), `game.js 仍保留重复实现 ${fn}`);
  }
  assert.ok(game.includes('TowerLogic'), 'game.js 应引用 TowerLogic');
});
