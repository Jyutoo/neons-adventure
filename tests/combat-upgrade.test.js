'use strict';
/**
 * 结算级强化测试：启动真实塔防 / 横版页面，实际打出攻击后断言敌人掉血、
 * 冷却或护盾变化，而不是只比较配置字段。
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const ProgressStore = require('../src/js/progress.js');
const { boot, createStorage } = require('./helpers/browser-env');

const ACTION_FILES = ['progress.js', 'economy.js', 'action-data.js', 'action-logic.js', 'action.js'];
const TOWER_FILES = ['progress.js', 'economy.js', 'game.js'];

function closeTo(actual, expected, tolerance, message) {
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `${message}: expected ~${expected}, got ${actual}`);
}

function seedSave(overrides = {}) {
  return createStorage({
    [ProgressStore.SAVE_KEY]: JSON.stringify({
      milkCoin: 0, highestCleared: 0, selectedLevel: 1,
      actionHighestCleared: 0, actionSelectedLevel: 1,
      endlessBest: { wave: 0, kills: 0, date: null },
      ...overrides
    })
  });
}

function bootAction(upgrades = {}) {
  const env = boot({
    files: ACTION_FILES, search: '?mode=endless', save: seedSave({ upgrades })
  });
  const api = env.global.window.__nailong;
  api.state.sound = false;
  api.state.spawnQueue = [];
  api.state.enemies = [];
  return { env, api, state: api.state, data: env.global.ACTION_DATA };
}

function targetInFront(api, state, offset = 50) {
  const enemy = api.spawnEnemy('basic', state.player.x + offset);
  enemy.hp = 10000;
  enemy.maxHp = 10000;
  return enemy;
}

test('Mode B attack upgrades multiply heavy, dive and wave direct damage', () => {
  const maxed = { ox: 7, tiger: 7, monkey: 7 };

  const base = bootAction();
  const baseHeavyEnemy = targetInFront(base.api, base.state);
  base.state.player.action = 'heavy';
  base.state.player.actionTimer = 0;
  base.state.player.hitResolved = false;
  base.api.update(0.2);
  const baseHeavy = 10000 - baseHeavyEnemy.hp;

  const strong = bootAction(maxed);
  assert.equal(strong.api.applyModeBUpgrades().attackDamageMul.toFixed(2), '4.15');
  const strongHeavyEnemy = targetInFront(strong.api, strong.state);
  strong.state.player.action = 'heavy';
  strong.state.player.actionTimer = 0;
  strong.state.player.hitResolved = false;
  strong.api.update(0.2);
  const strongHeavy = 10000 - strongHeavyEnemy.hp;
  closeTo(strongHeavy, baseHeavy * 4.15, 0.05, 'K 重击应吃攻击力倍率');
  assert.equal(baseHeavy, 32, '基准重击伤害');

  const diveBase = bootAction();
  const diveBaseEnemy = targetInFront(diveBase.api, diveBase.state);
  diveBase.state.player.action = 'dive';
  diveBase.state.player.actionTimer = 0;
  diveBase.state.player.hitResolved = false;
  diveBase.state.player.y = diveBase.data.arena.groundY;
  diveBase.state.player.vy = 0;
  diveBase.state.player.onGround = true;
  diveBase.api.update(0.02);
  const baseDive = 10000 - diveBaseEnemy.hp;

  const diveStrong = bootAction(maxed);
  const diveStrongEnemy = targetInFront(diveStrong.api, diveStrong.state);
  diveStrong.state.player.action = 'dive';
  diveStrong.state.player.actionTimer = 0;
  diveStrong.state.player.hitResolved = false;
  diveStrong.state.player.y = diveStrong.data.arena.groundY;
  diveStrong.state.player.vy = 0;
  diveStrong.state.player.onGround = true;
  diveStrong.api.update(0.02);
  const strongDive = 10000 - diveStrongEnemy.hp;
  closeTo(strongDive, baseDive * 4.15, 0.05, '跳劈应吃攻击力倍率');
  assert.equal(baseDive, 30, '基准跳劈伤害');

  const fireBase = bootAction();
  const fireBaseEnemy = targetInFront(fireBase.api, fireBase.state, 80);
  fireBase.state.player.action = 'fire';
  fireBase.state.player.actionTimer = 0;
  fireBase.state.player.hitResolved = false;
  fireBase.api.update(0.25);
  const baseFire = 10000 - fireBaseEnemy.hp;

  const fireStrong = bootAction(maxed);
  const fireStrongEnemy = targetInFront(fireStrong.api, fireStrong.state, 80);
  fireStrong.state.player.action = 'fire';
  fireStrong.state.player.actionTimer = 0;
  fireStrong.state.player.hitResolved = false;
  fireStrong.api.update(0.25);
  const strongFire = 10000 - fireStrongEnemy.hp;
  closeTo(strongFire, baseFire * 4.15, 0.05, '音波直伤应吃攻击力倍率');
  assert.equal(baseFire, 45, '基准音波伤害');
});

test('Mode B cooldown upgrades shorten heavy cooldown too', () => {
  const base = bootAction();
  base.api.tryHeavy();
  closeTo(base.state.player.heavyReadyAt - base.state.time, 0.9, 1e-9, '基准重击冷却');

  const fast = bootAction({ rat: 7, rabbit: 7, rooster: 7 });
  fast.api.tryHeavy();
  closeTo(fast.state.player.heavyReadyAt - fast.state.time, 0.9 * 0.3, 1e-9,
    '技能冷却应缩短重击与音波、冲刺一样吃到 0.3 倍');
});
