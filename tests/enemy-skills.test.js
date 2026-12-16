'use strict';
/**
 * E 批次敌方技能结算测试：启动真实生产脚本，驱动实际更新循环并断言
 * 位置、生命、护盾、弹体与状态字段，而不是复制实现。
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ProgressStore = require('../src/js/progress.js');
const { boot, createStorage } = require('./helpers/browser-env');

const TOWER_FILES = ['progress.js', 'economy.js', 'game.js'];
const ACTION_FILES = ['progress.js', 'economy.js', 'action-data.js', 'action-logic.js', 'action.js'];

function seedSave(overrides = {}) {
  return createStorage({
    [ProgressStore.SAVE_KEY]: JSON.stringify({
      milkCoin: 500,
      highestCleared: 10,
      selectedLevel: 1,
      actionHighestCleared: 0,
      actionSelectedLevel: 1,
      endlessBest: { wave: 0, kills: 0, date: null },
      upgrades: {},
      ...overrides
    })
  });
}

function bootTower(overrides = {}) {
  const save = seedSave(overrides);
  const env = boot({ files: TOWER_FILES, save });
  const api = env.global.__nailongTower;
  api.game.sound = false;
  api.startLevel(1);
  api.spawnCustard(300, 150, false, 500);
  api.collectCustard(api.game.custards.at(-1).id);
  return { env, api, game: api.game, save };
}

function addZombie(api, type, row, x) {
  api.spawnZombie(type, row);
  const zombie = api.game.zombies.at(-1);
  zombie.x = x;
  return zombie;
}

function bootAction(upgrades = {}, search = '?mode=endless') {
  const env = boot({
    files: ACTION_FILES,
    search,
    save: seedSave({ upgrades })
  });
  const api = env.global.window.__nailong;
  api.state.sound = false;
  api.state.spawnQueue = [];
  api.state.enemies = [];
  return { env, api, state: api.state, data: env.global.ACTION_DATA };
}

test('Mode A runner death hastens same-row enemies for a timed window', () => {
  const { api, game } = bootTower();
  const runner = addZombie(api, 'runner', 0, 620);
  const mate = addZombie(api, 'basic', 0, 700);
  const other = addZombie(api, 'basic', 1, 700);

  api.damageZombie(runner, 99999);
  assert.equal(runner.dying, true, '豆脚应被击倒');
  assert.ok(mate.hasteUntil > game.time, '同行存活敌人应获得加速窗口');
  assert.equal(mate.hasteMul, 1.6);
  assert.equal(other.hasteUntil || 0, 0, '其他行敌人不应被加速');

  const mateStart = mate.x;
  const otherStart = other.x;
  api.updateZombies(1);
  const mateMoved = mateStart - mate.x;
  const otherMoved = otherStart - other.x;
  assert.ok(mateMoved > otherMoved * 1.4,
    `同行敌人移速应明显更快：${mateMoved} vs ${otherMoved}`);

  game.time = mate.hasteUntil + 0.01;
  const before = mate.x;
  api.updateZombies(1);
  const afterMoved = before - mate.x;
  assert.ok(Math.abs(afterMoved - otherMoved) < 1e-6, '加速窗口到期后恢复常规速度');
});

test('Mode B runner slows the player only when defeated by a melee hit', () => {
  const melee = bootAction();
  const runner = melee.api.spawnEnemy('runner', melee.state.player.x + 70);
  runner.hp = 5;
  melee.api.damageEnemy(runner, 99, 0, 1);
  assert.ok(runner.hp <= 0);
  assert.ok(melee.state.player.slowUntil > melee.state.time, '近战击杀豆脚应减速奶娃');
  assert.equal(melee.state.player.slowMul, 0.55);

  const ranged = bootAction();
  const runner2 = ranged.api.spawnEnemy('runner', ranged.state.player.x + 70);
  runner2.hp = 5;
  ranged.api.damageEnemy(runner2, 99, 0, 1, false, 'ranged');
  assert.ok(runner2.hp <= 0);
  assert.equal(ranged.state.player.slowUntil || 0, 0, '远程击杀不触发减速');

  const dot = bootAction();
  const runner3 = dot.api.spawnEnemy('runner', dot.state.player.x + 70);
  runner3.hp = 1;
  dot.api.damageEnemy(runner3, 99, 0, 1, true);
  assert.ok(runner3.hp <= 0);
  assert.equal(dot.state.player.slowUntil || 0, 0, '持续伤害击杀不触发减速');
});

test('Mode B sound wave defeating a runner is ranged, not melee', () => {
  const { api, state } = bootAction();
  const runner = api.spawnEnemy('runner', state.player.x + 90);
  runner.hp = 1;
  api.tryFire();
  api.update(0.25);
  assert.ok(runner.hp <= 0, '音波应击杀面前的豆脚');
  assert.equal(state.player.slowUntil || 0, 0, '音波击杀不应触发近战亡语减速');
});
