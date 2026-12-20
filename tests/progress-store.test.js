'use strict';
/**
 * Issue #2 items 1, 2, 5, 6 — the shared save store.
 * These import production progress.js; nothing is re-implemented here.
 *
 * 货币拆分后：存档只保存奶币 `milkCoin`（默认 0），旧 v1 `coins` / v2 `custard`
 * 在读取时迁移为奶币并删除旧键；模式A 局内奶黄不进入存档。
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const ProgressStore = require('../src/js/progress.js');
const { createStorage } = require('./helpers/browser-env');

const V1 = ProgressStore.V1_SAVE_KEY;
const V2 = ProgressStore.V2_SAVE_KEY;
const V3 = ProgressStore.SAVE_KEY;

const FIELDS = ['milkCoin', 'highestCleared', 'actionHighestCleared',
  'actionCleared', 'endlessBest', 'selectedLevel', 'actionSelectedLevel', 'unlocked', 'upgrades', 'stars', 'rushBestMs'];

test('a brand new player starts with 0 milkCoin and no legacy currency field', () => {
  const save = createStorage();
  const progress = ProgressStore.load(save);
  assert.equal(progress.milkCoin, 0);
  assert.equal(Object.prototype.hasOwnProperty.call(progress, 'custard'), false);
  assert.deepEqual(Object.keys(JSON.parse(save.getItem(V3))).sort(), [...FIELDS].sort());
});

test('v1 save survives an endless record written before the tower page loads', () => {
  const old = {
    coins: 350, totalEarned: 800, highestCleared: 5, selectedLevel: 6,
    unlocked: ['egg', 'snake', 'ox', 'monkey', 'rat', 'dragon']
  };
  const save = createStorage({ [V1]: JSON.stringify(old) });
  // Endless finishes first and owns only its own field.
  ProgressStore.update(progress => {
    progress.endlessBest = { wave: 3, kills: 12, date: '2026-10-25' };
  }, save);

  const progress = ProgressStore.load(save);
  assert.equal(progress.milkCoin, 350);
  assert.equal(progress.highestCleared, 5);
  assert.deepEqual([...progress.unlocked].sort(),
    [...new Set([...old.unlocked, 'egg', 'snake', 'ox', 'monkey', 'rabbit', 'dog', 'tiger'])].sort(),
    'owned units kept and level-gate unlocks completed');
  assert.deepEqual(progress.endlessBest, { wave: 3, kills: 12, date: '2026-10-25' });
});

test('a v2 record keeps the v1 balance when it does not carry its own custard', () => {
  const save = createStorage({
    [V1]: JSON.stringify({ coins: 900, highestCleared: 4, unlocked: ['egg', 'snake', 'ox', 'monkey', 'pig'] }),
    [V2]: JSON.stringify({ endlessBest: { wave: 7, kills: 40, date: '2026-10-25' } })
  });
  const progress = ProgressStore.load(save);
  assert.equal(progress.milkCoin, 900);
  assert.equal(progress.highestCleared, 4);
  assert.equal(progress.unlocked.includes('pig'), true);
  assert.equal(progress.endlessBest.wave, 7);
  assert.equal(save.getItem(V1), null);
  assert.equal(save.getItem(V2), null);
});

test('loading persists a complete save and retires the legacy keys', () => {
  const save = createStorage({ [V1]: JSON.stringify({ coins: 120, highestCleared: 2 }) });
  ProgressStore.load(save);
  assert.equal(save.getItem(V1), null);
  const stored = JSON.parse(save.getItem(V3));
  for (const field of FIELDS) {
    assert.ok(Object.prototype.hasOwnProperty.call(stored, field), `${field} missing`);
  }
  assert.equal(stored.milkCoin, 120);
});

test('characters kept by migration stay upgradeable', () => {
  const save = createStorage({
    [V1]: JSON.stringify({ coins: 500, highestCleared: 5, unlocked: ['egg', 'snake', 'ox', 'monkey', 'dragon'] })
  });
  const progress = ProgressStore.load(save);
  assert.equal(ProgressStore.isCharacterUnlocked('dragon', progress), true);
  // A character nobody owns still needs its own level gate.
  assert.equal(ProgressStore.isCharacterUnlocked('horse', progress), false);
  assert.equal(ProgressStore.isCharacterUnlocked('rat', {
    highestCleared: 2, unlocked: ['egg', 'snake', 'ox', 'monkey']
  }), true);
});

test('progress cannot point past the twelve level track', () => {
  const progress = ProgressStore.normalize({
    highestCleared: 40, actionHighestCleared: 40, selectedLevel: 13
  });
  assert.equal(progress.highestCleared, 12);
  assert.equal(progress.actionHighestCleared, 12);
  assert.equal(progress.selectedLevel, 12);
});

test('winning the final level does not select a thirteenth', () => {
  const save = createStorage({ [V3]: JSON.stringify({ milkCoin: 0, highestCleared: 11, selectedLevel: 12 }) });
  const progress = ProgressStore.update(p => {
    p.highestCleared = 12;
    p.selectedLevel = Math.min(ProgressStore.MAX_LEVEL, 12 + 1);
  }, save);
  assert.equal(progress.selectedLevel, 12);
});

test('junk values are coerced and a leftover custard field is ignored', () => {
  const progress = ProgressStore.normalize({
    milkCoin: 'NaN', custard: 9999, highestCleared: -5, unlocked: ['egg', 'wizard', 'egg'],
    upgrades: { egg: 99, rat: -3, snake: 'four' }, endlessBest: 'oops'
  });
  assert.equal(progress.milkCoin, 0);
  assert.equal(progress.highestCleared, 0);
  assert.deepEqual(progress.unlocked, ['egg', 'snake', 'ox', 'monkey']);
  assert.equal(progress.upgrades.egg, ProgressStore.MAX_UPGRADE_LEVEL);
  assert.equal(progress.upgrades.rat, 0);
  assert.equal(progress.upgrades.snake, 0);
  assert.equal(Object.prototype.hasOwnProperty.call(progress, 'custard'), false);
  assert.deepEqual(progress.endlessBest, { wave: 0, kills: 0, date: null });
});

test('mode B levels unlock three endless waves apart', () => {
  assert.equal(ProgressStore.actionLevelsUnlocked(0), 1);
  assert.equal(ProgressStore.actionLevelsUnlocked(5), 2);
  assert.equal(ProgressStore.actionLevelsUnlocked(6), 3);
  assert.equal(ProgressStore.actionLevelsUnlocked(33), 12);
  assert.equal(ProgressStore.actionLevelsUnlocked(999), 12);
});

test('mode B levels also unlock by clearing them in order (dual route)', () => {
  assert.equal(ProgressStore.actionLevelsUnlocked(0, []), 1);
  assert.equal(ProgressStore.actionLevelsUnlocked(0, [1]), 2, '通关第 1 关解锁第 2 关');
  assert.equal(ProgressStore.actionLevelsUnlocked(0, [1, 2]), 3);
  assert.equal(ProgressStore.actionLevelsUnlocked(0, [2, 3]), 1, '未通关第 1 关时跳关记录不推进连续解锁');
  assert.equal(ProgressStore.actionLevelsUnlocked(3, [1, 2]), 3, '双轨取更远的一档');
  assert.equal(ProgressStore.actionLevelsUnlocked(0, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), 12);
  assert.equal(ProgressStore.actionLevelsUnlocked(0, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), 12);
});

test('actionCleared 规范化：只保留 1–12 的去重升序整数，旧档从 actionHighestCleared 补齐', () => {
  assert.deepEqual(ProgressStore.normalizeActionCleared([3, 1, 3, 0, 13, '2', 'x']), [1, 2, 3]);
  assert.deepEqual(ProgressStore.normalizeActionCleared('nope', 5), []);
  assert.deepEqual(ProgressStore.normalizeActionCleared(undefined, 4), [1, 2, 3, 4]);
  assert.deepEqual(ProgressStore.normalizeActionCleared(undefined, 99), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

  const legacy = ProgressStore.normalize({ actionHighestCleared: 3 });
  assert.deepEqual(legacy.actionCleared, [1, 2, 3]);
  const modern = ProgressStore.normalize({ actionHighestCleared: 8, actionCleared: [8, 2] });
  assert.deepEqual(modern.actionCleared, [2, 8], '已有集合字段时不再按最高关回填');
  assert.deepEqual(ProgressStore.defaultProgress().actionCleared, []);
});

test('actionSelectedLevel 被双轨解锁上限约束，跳关记录不会放开未解锁关卡', () => {
  const cleared = ProgressStore.normalize({ actionCleared: [1, 2], actionSelectedLevel: 12, endlessBest: { wave: 0 } });
  assert.equal(cleared.actionSelectedLevel, 3, '通关 1、2 后只能选到第 3 关');
  const gapped = ProgressStore.normalize({ actionCleared: [5, 6], actionSelectedLevel: 9, endlessBest: { wave: 0 } });
  assert.equal(gapped.actionSelectedLevel, 1, '只通了 5、6 关不能选到第 9 关');
});

test('stale unlocked list is completed from highestCleared when loading', () => {
  const save = createStorage();
  const progress = ProgressStore.update(p => {
    p.highestCleared = 10;
    p.unlocked = ['egg', 'snake', 'ox', 'monkey'];
  }, save);
  assert.equal(progress.unlocked.length, ProgressStore.ALL_UNITS.length);
  assert.equal(progress.unlocked.includes('dragon'), true);
  assert.equal(JSON.parse(save.getItem(V3)).unlocked.length, ProgressStore.ALL_UNITS.length);
});

test('旧档每个实通关卡保底一星，越界星数截断，未过关无星', () => {
  assert.deepEqual(ProgressStore.migrateV1({ highestCleared: 2 }).stars, { tower: { 1: 1, 2: 1 }, action: {} });
  const p = ProgressStore.normalize({ highestCleared: 2, actionHighestCleared: 7, actionCleared: [1,7],
    stars: { tower: { 1: 7, 3: 3 }, action: { 1: -3, 2: 3, 7: 2 } } });
  assert.deepEqual(p.stars, { tower: { 1: 3, 2: 1 }, action: { 1: 1, 7: 2 } });
});

test('备份保留跳关、星级和强化，导入预览不写入，确认时检查当前进度', () => {
  const from = createStorage();
  const source = ProgressStore.update(p => {
    p.milkCoin = 147;
    p.highestCleared = 3;
    p.upgrades.egg = 2;
    p.actionCleared = [3];
    p.actionHighestCleared = 3;
    p.stars.action[3] = 3;
    p.endlessBest = { wave: 12, kills: 204, date: '2026-12-19' };
  }, from);
  const text = ProgressStore.exportBackup(from);
  const target = createStorage();
  const before = ProgressStore.load(target);
  assert.deepEqual(ProgressStore.parseBackup(text), source);
  assert.deepEqual(ProgressStore.load(target), before);
  const newer = ProgressStore.update(p => { p.milkCoin = 50; }, target);
  assert.equal(ProgressStore.restoreBackup(text, before, target), 'changed');
  assert.deepEqual(ProgressStore.load(target), newer);
  assert.equal(ProgressStore.restoreBackup(text, newer, target), 'ok');
  assert.deepEqual(ProgressStore.load(target), source);
});

test('损坏、未知版本、越界与无法落盘的备份都不覆盖原进度', () => {
  const target = createStorage();
  const before = ProgressStore.update(p => { p.milkCoin = 80; }, target);
  const file = ProgressStore.exportBackup(target);
  for (const bad of ['{','{}','null',file.replace('"version":1','"version":10'),
      file.replace('"milkCoin":80','"milkCoin":-8'),file.replace('"date":null','"date":{}')]) {
    assert.equal(ProgressStore.parseBackup(bad), null);
    assert.equal(ProgressStore.restoreBackup(bad, before, target), 'invalid');
    assert.deepEqual(ProgressStore.load(target), before);
  }
  target.setItem = () => { throw Error('quota'); };
  assert.equal(ProgressStore.restoreBackup(ProgressStore.exportBackup(createStorage()), before, target), 'storage');
  assert.deepEqual(ProgressStore.load(target), before);
});

test('擂台纪录沿用 v3 存档，上一版无纪录的完整备份仍可导入', () => {
  const old = ProgressStore.defaultProgress();
  delete old.rushBestMs;
  old.milkCoin = 240;
  const save = createStorage({ [V3]: JSON.stringify(old) });
  const before = ProgressStore.load(save);
  assert.equal(before.rushBestMs, 0);
  assert.equal(JSON.parse(save.getItem(V3)).rushBestMs, 0);
  const file = { game: V3, version: 1, progress: old };
  assert.deepEqual(ProgressStore.parseBackup(JSON.stringify(file)), before);
  delete old.stars;
  assert.equal(ProgressStore.parseBackup(JSON.stringify(file)), null);
  const next = ProgressStore.update(p => { p.rushBestMs = 72501; }, save);
  assert.equal(ProgressStore.parseBackup(ProgressStore.exportBackup(save)).rushBestMs, 72501);
  assert.equal(next.milkCoin, 240);
  for (const bad of [-1, 1e90, null, 'bad']) assert.equal(ProgressStore.normalize({ rushBestMs: bad }).rushBestMs, 0);
});
