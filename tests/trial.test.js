'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Store = require('../src/js/progress');
const Logic = require('../src/js/action-logic');
const { boot, createStorage } = require('./helpers/browser-env');

function trial(search, data = {}, menu = false) {
  const save = createStorage();
  const before = Store.update(p => {
    Object.assign(p, { actionCleared: [3, 6, 9, 12], milkCoin: 175, ...data });
  }, save);
  const env = boot({ save, search,
    files: menu
      ? ['progress.js', 'economy.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-levels.js']
      : ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js']
  });
  const api = env.global.__nailong;
  const s = api?.state;
  if (s) s.sound = false;
  const tick = count => {
    for (let i = 0; i < count && s.status === 'playing'; i++) api.update(.05);
  };
  function clear() {
    tick(30);
    assert.ok(s.boss);
    api.damageEnemy(s.boss, 99999, 0, 1);
    tick(22);
  }
  return { env, nodes: env.nodes, save, before, api, s, tick, clear };
}

test('擂台用四个章末关，单场沿用解锁范围，连战要求四个章末全过，直达链接也检验', () => {
  const menu = trial('', { actionCleared: [1, 2] }, true);
  const panel = menu.nodes.get('trialPanel').innerHTML;
  assert.ok(panel.includes('mode=duel&level=3'));
  assert.ok(!panel.includes('mode=duel&level=6'));
  assert.ok(!panel.includes('mode=rush'));
  for (const url of ['?mode=duel&level=6', '?mode=duel&level=4', '?mode=rush']) {
    const { env, api } = trial(url, { actionCleared: [1, 2] });
    assert.equal(env.global.location.href, 'action-levels.html');
    assert.equal(api, undefined);
  }
  const skipped = trial('?mode=rush', { actionCleared: [3, 6, 12], endlessBest: { wave: 33 } });
  assert.equal(skipped.api, undefined);
  assert.ok(trial('', {}, true).nodes.get('trialPanel').innerHTML.includes('mode=rush'));
});

test('单场练习跳过杂兵、固定能力，只用一个场景，不给经验、星或奶币', () => {
  const { s, api, clear, save, before, nodes } = trial('?mode=duel&level=9', {
    actionCleared: [], endlessBest: { wave: 24 }, upgrades: { ox: 7, tiger: 7, egg: 7 } });
  const other = trial('?mode=duel&level=9', { endlessBest: { wave: 24 } });
  assert.equal(s.worldWidth, 1280);
  assert.equal(s.levelPhase, 'boss');
  assert.equal(s.stats.attackDamageMul, other.s.stats.attackDamageMul);
  assert.equal(s.player.autoHealPerSec, 0);
  assert.ok(!s.feature);
  api.gainXp(500);
  assert.equal(s.status, 'playing');
  assert.equal(s.xp, 0);
  clear();
  assert.equal(s.status, 'won');
  assert.equal(s.boss.cfg.name, '枫扇狐');
  assert.match(nodes.get('overlay').innerHTML, /练习/);
  assert.deepEqual(Store.load(save), before);
});

test('连战逐场换季，二选一增伤或回血，清掉残敌和弹体，计时只写最佳成绩', () => {
  const { api, s, clear, nodes, save, before } = trial('?mode=rush');
  const power = s.stats.attackDamageMul;
  s.player.hp = 80;
  for (const [i, season] of ['spring', 'summer', 'autumn', 'winter'].entries()) {
    assert.equal(s.levelFlow.chapter.season, season);
    assert.equal(nodes.get('weather').dataset.season, season);
    assert.equal(s.levelParam, (i + 1) * 3);
    assert.equal(s.enemies.length, 0);
    assert.equal(s.shockwaves.length, 0);
    assert.equal(s.enemyShots.length, 0);
    api.spawnEnemy('basic', 1030);
    clear();
    assert.equal(s.splits.length, i + 1);
    if (i === 3) break;
    assert.equal(s.status, 'break');
    assert.deepEqual(Store.load(save), before);
    nodes.get(i === 1 ? 'trialRest' : 'trialPower').click();
    assert.equal(s.status, 'playing');
    assert.ok(s.stats.attackDamageMul > power);
    assert.equal(s.player.hp, i === 0 ? 80 : 140);
  }
  assert.equal(s.status, 'won');
  const after = Store.load(save);
  assert.ok(after.rushBestMs > 0 && after.rushBestMs === Math.round(s.time * 1000));
  assert.deepEqual(after, { ...before, rushBestMs: after.rushBestMs });
  assert.equal(s.splits.reduce((a, b) => a + b, 0), after.rushBestMs);
  api.resetActionGame();
  assert.equal(s.splits.length, 0);
  assert.equal(s.stats.attackDamageMul, power);
  assert.equal(s.levelParam, 3);
  assert.equal(s.time, 0);
  assert.equal(s.player.hp, s.stats.maxHp);
  api.hurtPlayer(9999);
  assert.equal(s.status, 'lost');
  assert.deepEqual(Store.load(save), after);
});

test('较慢的连战不覆盖纪录，计时带分秒和百分秒', () => {
  assert.equal(Logic.trialTime(61780), '1:01.78');
  const { s, clear, save, nodes } = trial('?mode=rush', { rushBestMs: 5020 });
  for (let i = 0; i < 4; i++) {
    clear();
    if (i < 3) nodes.get('trialRest').click();
  }
  assert.equal(s.status, 'won');
  assert.equal(Store.load(save).rushBestMs, 5020);
});

test('连战纪录写入失败可以重试且不丢失最新余额', () => {
  const { s, clear, save, nodes } = trial('?mode=rush');
  for (let i = 0; i < 3; i++) { clear(); nodes.get('trialRest').click(); }
  const original = save.setItem;
  save.setItem = () => { throw Error('no space'); };
  clear();
  assert.match(nodes.get('overlay').innerHTML, /重新保存/);
  save.setItem = original;
  Store.update(p => { p.milkCoin = 341; }, save);
  nodes.get('retrySave').click();
  const after = Store.load(save);
  assert.equal(after.milkCoin, 341);
  assert.equal(after.rushBestMs, Math.round(s.time * 1000));
});
