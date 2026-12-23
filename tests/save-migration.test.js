'use strict';
/**
 * 存档迁移：v1 coins / v2 custard → v3 milkCoin（奶币）。
 *
 * 纯迁移语义走 `require('../src/js/progress.js')`，页面消费存档走 `boot()`
 * 加载未经修改的 progress.js + economy.js + game.js。
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const ProgressStore = require('../src/js/progress.js');
const { boot, createStorage } = require('./helpers/browser-env');

const V1 = ProgressStore.V1_SAVE_KEY;
const V2 = ProgressStore.V2_SAVE_KEY;
const V3 = ProgressStore.SAVE_KEY;

function bootTower(save) {
  const env = boot({ files: ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js'], save });
  const api = env.global.__nailongTower;
  api.game.sound = false;
  return { env, api };
}

function readStoredV3(storage) {
  const raw = storage.getItem(V3);
  assert.ok(raw !== null, 'v3 存档应当已经落盘');
  return JSON.parse(raw);
}

const FIELDS = ['milkCoin', 'highestCleared', 'actionHighestCleared',
  'actionCleared', 'endlessBest', 'selectedLevel', 'actionSelectedLevel', 'unlocked', 'upgrades', 'stars'];

// ── migrateV1：字段换算 ──────────────────────────────────────────────────────

test('v1 的 coins 按 1:1 迁移成奶币', () => {
  const v3 = ProgressStore.migrateV1({
    coins: 420, totalEarned: 1000, highestCleared: 5,
    unlocked: ['egg', 'snake', 'ox', 'monkey', 'rat']
  });
  assert.equal(v3.milkCoin, 420);
  assert.equal(Object.prototype.hasOwnProperty.call(v3, 'custard'), false);
});

test('v1 的最高通关关卡原样保留', () => {
  const v3 = ProgressStore.migrateV1({
    coins: 0, totalEarned: 0, highestCleared: 12, unlocked: ['egg']
  });
  assert.equal(v3.highestCleared, 12);
});

test('迁移保留 v1 已解锁角色并补齐四个初始角色', () => {
  const v3 = ProgressStore.migrateV1({
    coins: 100, totalEarned: 200, highestCleared: 3, unlocked: ['rat', 'tiger']
  });
  assert.ok(v3.unlocked.includes('rat'));
  assert.ok(v3.unlocked.includes('tiger'));
  for (const unit of ProgressStore.STARTING_UNITS) {
    assert.ok(v3.unlocked.includes(unit), `缺少初始角色: ${unit}`);
  }
});

test('迁移会过滤掉不存在的角色键', () => {
  const v3 = ProgressStore.migrateV1({
    coins: 0, totalEarned: 0, highestCleared: 0,
    unlocked: ['egg', 'invalidUnit', 'dragon']
  });
  assert.equal(v3.unlocked.includes('invalidUnit'), false);
  assert.ok(v3.unlocked.includes('egg'));
  assert.ok(v3.unlocked.includes('dragon'));
});

test('迁移为模式B 字段写入初始值', () => {
  const v3 = ProgressStore.migrateV1({
    coins: 0, totalEarned: 0, highestCleared: 0, unlocked: []
  });
  assert.equal(v3.actionHighestCleared, 0);
  assert.deepEqual(v3.actionCleared, []);
  assert.deepEqual(v3.endlessBest, { wave: 0, kills: 0, date: null });
});

test('迁移把全部角色的强化等级置 0', () => {
  const v3 = ProgressStore.migrateV1({
    coins: 50, totalEarned: 50, highestCleared: 1, unlocked: ['egg']
  });
  assert.equal(Object.keys(v3.upgrades).length, ProgressStore.ALL_UNITS.length);
  for (const key of ProgressStore.ALL_UNITS) {
    assert.equal(v3.upgrades[key], 0, `强化 ${key} 应为 0`);
  }
});

test('v1 缺少 coins 字段时奶币为 0，totalEarned 不会当作钱包', () => {
  const v3 = ProgressStore.migrateV1({ totalEarned: 100, highestCleared: 2, unlocked: ['egg'] });
  assert.equal(v3.milkCoin, 0);
});

test('null / undefined 输入迁移成安全的空档', () => {
  for (const input of [null, undefined]) {
    const v3 = ProgressStore.migrateV1(input);
    assert.equal(v3.milkCoin, 0);
    assert.equal(v3.highestCleared, 0);
    assert.deepEqual(v3.unlocked, ProgressStore.STARTING_UNITS);
  }
});

// ── migrateV2：custard → milkCoin ────────────────────────────────────────────

test('migrateV2 把 v2 的 custard 全额转成奶币并保留其他记录', () => {
  const v3 = ProgressStore.migrateV2({
    custard: 900, highestCleared: 6, actionHighestCleared: 3, selectedLevel: 7,
    endlessBest: { wave: 12, kills: 80, date: '2026-10-25' },
    unlocked: ['egg', 'rat'], upgrades: { egg: 4 }
  });
  assert.equal(v3.milkCoin, 900);
  assert.equal(v3.highestCleared, 6);
  assert.equal(v3.actionHighestCleared, 3);
  assert.equal(v3.selectedLevel, 7);
  assert.equal(v3.endlessBest.wave, 12);
  assert.equal(v3.upgrades.egg, 4);
  assert.equal(v3.upgrades.rat, 0);
  assert.deepEqual(v3.actionCleared, [1, 2, 3], '旧 v2 没有关卡集合，按 actionHighestCleared 补齐');
});

test('migrateV2 对负余额和非数字余额归 0', () => {
  assert.equal(ProgressStore.migrateV2({ custard: -50 }).milkCoin, 0);
  assert.equal(ProgressStore.migrateV2({ custard: 'oops' }).milkCoin, 0);
  assert.equal(ProgressStore.migrateV2(null).milkCoin, 0);
});

// ── load()：读取、落盘与旧键清理 ─────────────────────────────────────────────

test('load() 迁移 v1 后写入完整 v3 存档并删除 v1 键', () => {
  const storage = createStorage({
    [V1]: JSON.stringify({
      coins: 300, totalEarned: 600, highestCleared: 7,
      unlocked: ['egg', 'snake', 'ox', 'monkey', 'dragon']
    })
  });

  const result = ProgressStore.load(storage);

  assert.equal(result.milkCoin, 300);
  assert.equal(result.highestCleared, 7);
  assert.ok(result.unlocked.includes('dragon'));
  const stored = readStoredV3(storage);
  assert.equal(stored.milkCoin, 300);
  for (const field of FIELDS) {
    assert.ok(Object.prototype.hasOwnProperty.call(stored, field), `${field} 未落盘`);
  }
  assert.equal(Object.prototype.hasOwnProperty.call(stored, 'custard'), false);
  assert.equal(storage.getItem(V1), null);
});

test('load() 迁移只有 v2 的存档并把旧余额转成奶币，删除 v2 键', () => {
  const storage = createStorage({
    [V2]: JSON.stringify({ custard: 1200, highestCleared: 10, upgrades: { egg: 2 } })
  });
  const result = ProgressStore.load(storage);
  assert.equal(result.milkCoin, 1200);
  assert.equal(result.highestCleared, 10);
  assert.equal(result.upgrades.egg, 2);
  assert.equal(result.upgrades.rat, 0);
  assert.equal(storage.getItem(V2), null);
  assert.equal(readStoredV3(storage).milkCoin, 1200);
});

test('没有任何存档时回退到默认档（0 奶币）', () => {
  const result = ProgressStore.load(createStorage());
  const expected = ProgressStore.defaultProgress();
  assert.equal(result.milkCoin, expected.milkCoin);
  assert.equal(result.milkCoin, 0);
  assert.equal(result.highestCleared, expected.highestCleared);
  assert.deepEqual(result.unlocked, expected.unlocked);
  assert.deepEqual(result.endlessBest, expected.endlessBest);
});

test('v1 与 v2 同时存在时以 v2 携带的字段为准', () => {
  const storage = createStorage({
    [V1]: JSON.stringify({ coins: 100, totalEarned: 100, highestCleared: 1, unlocked: ['egg'] }),
    [V2]: JSON.stringify({ custard: 999, highestCleared: 4 })
  });

  const result = ProgressStore.load(storage);

  assert.equal(result.milkCoin, 999);
  assert.equal(result.highestCleared, 4);
  assert.equal(storage.getItem(V1), null);
  assert.equal(storage.getItem(V2), null);
});

test('v2 未携带 custard 时不会覆盖 v1 的 coins', () => {
  const storage = createStorage({
    [V1]: JSON.stringify({ coins: 100, highestCleared: 1 }),
    [V2]: JSON.stringify({ highestCleared: 4 })
  });
  const result = ProgressStore.load(storage);
  assert.equal(result.milkCoin, 100);
  assert.equal(result.highestCleared, 4);
});

test('load() 在 v3 已完整时只读不写，避免每次读取都落盘', () => {
  const complete = ProgressStore.normalize({ milkCoin: 42, highestCleared: 2, selectedLevel: 3 });
  const base = createStorage({ [V3]: JSON.stringify(complete) });
  let writes = 0;
  let removes = 0;
  const storage = {
    getItem: key => base.getItem(key),
    setItem(key, value) { writes += 1; base.setItem(key, value); },
    removeItem(key) { removes += 1; base.removeItem(key); }
  };

  const first = ProgressStore.load(storage);
  const second = ProgressStore.load(storage);

  assert.equal(first.milkCoin, 42);
  assert.equal(second.milkCoin, 42);
  assert.equal(writes, 0, '普通读取不应调用 setItem');
  assert.equal(removes, 0, '没有旧键时不应调用 removeItem');
});

test('迁移时 v3 落盘失败：保留 v1/v2 旧键，下次读取仍能完成迁移', () => {
  const data = {
    [V1]: JSON.stringify({ coins: 300, highestCleared: 2 }),
    [V2]: JSON.stringify({ custard: 600, highestCleared: 4 })
  };
  let failWrites = true;
  let removes = 0;
  const storage = {
    getItem: key => (Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null),
    setItem(key, value) {
      if (failWrites) throw new Error('QuotaExceededError');
      data[key] = String(value);
    },
    removeItem(key) { removes += 1; delete data[key]; }
  };

  const first = ProgressStore.load(storage);
  assert.equal(first.milkCoin, 600);
  assert.equal(first.highestCleared, 4);
  assert.ok(data[V1], '落盘失败时不得删除 v1');
  assert.ok(data[V2], '落盘失败时不得删除 v2');
  assert.equal(removes, 0, '落盘失败时不应调用 removeItem');

  failWrites = false;
  const retried = ProgressStore.load(storage);
  assert.equal(retried.milkCoin, 600);
  assert.equal(data[V1], undefined);
  assert.equal(data[V2], undefined);
  assert.equal(JSON.parse(data[V3]).milkCoin, 600);
});

test('defaultProgress() 给出正确的初始值', () => {
  const dp = ProgressStore.defaultProgress();
  assert.equal(dp.milkCoin, 0);
  assert.equal(dp.highestCleared, 0);
  assert.equal(dp.actionHighestCleared, 0);
  assert.deepEqual(dp.actionCleared, []);
  assert.deepEqual(dp.endlessBest, { wave: 0, kills: 0, date: null });
  assert.deepEqual(dp.unlocked, ProgressStore.STARTING_UNITS);
  assert.equal(Object.keys(dp.upgrades).length, 13);
});

// ── 真实页面如何消费迁移结果 ─────────────────────────────────────────────────

test('损坏的 v1 存档让塔防页面回退到 0 奶币', () => {
  const { api } = bootTower(createStorage({ [V1]: '{ "coins": 300, ' }));
  assert.equal(api.progress.milkCoin, 0);
  assert.equal(api.progress.highestCleared, 0);
});

test('迁移来的角色在塔防页面直接可用，未达标角色仍锁定', () => {
  const storage = createStorage({
    [V1]: JSON.stringify({
      coins: 200, totalEarned: 400, highestCleared: 1,
      unlocked: ['egg', 'snake', 'ox', 'monkey', 'dragon']
    })
  });
  const { api } = bootTower(storage);

  assert.equal(api.progress.unlocked.includes('dragon'), true);
  assert.equal(api.isUnlocked('dragon'), true, '拥有即解锁：旧存档里的奶龙不能被重新锁上');
  assert.equal(api.isUnlocked('rat'), false, '第 2 关门槛未到且未拥有');
  assert.equal(api.isUnlocked('horse'), false);
  assert.equal(api.isUnlocked('egg'), true);
});
