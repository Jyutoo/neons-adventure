'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./helpers/browser-env');

function run(...picks) {
  const events = {};
  const env = boot({
    files: ['progress.js', 'economy.js', 'dialog.js', 'orientation.js',
      'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'],
    search: '?mode=endless',
    globals: { addEventListener(key, fn) { events[key] = fn; } }
  });
  const api = env.global.__nailong;
  const s = api.state;
  s.sound = false;
  function key(code) { events.keydown({ code, preventDefault() {} }); }
  for (const pick of picks) {
    s.status = 'upgrading';
    s.pendingLevelUps = 1;
    s.upgradeChoices = [pick];
    key('Digit1');
  }
  return { env, api, s, p: s.player, key };
}

test('one reroll per run gives three fresh choices and never spends a pick', () => {
  const { api, s, key } = run();
  api.gainXp(30);
  const original = [...s.upgradeChoices];
  key('KeyR');
  assert.equal(s.upgradeChoices.length, 3);
  assert.ok(s.upgradeChoices.every(id => !original.includes(id)));
  assert.equal(s.pendingLevelUps, 1);
  const rolled = [...s.upgradeChoices];
  key('KeyR');
  assert.deepEqual([...s.upgradeChoices], rolled);
  key('Digit1');
  assert.equal(s.status, 'playing');
  api.resetActionGame();
  assert.equal(s.rerolls, 1);
});

test('echo fires backwards without double hits or hitting airborne targets', () => {
  const { api, p } = run('deepbreath', 'breath');
  p.x = 580;
  const front = api.spawnEnemy('bucket', 690);
  const back = api.spawnEnemy('bucket', 430);
  const middle = api.spawnEnemy('bucket', 580);
  const high = api.spawnEnemy('bucket', 455);
  high.y = 150;
  const hp = back.hp;
  api.tryFire();
  api.update(.21);
  assert.ok(back.hp < hp && back.hp > front.hp);
  assert.equal(middle.hp, front.hp);
  assert.equal(high.hp, hp);
});

test('overheal from kills converts to limited shield once, regular healing stays unchanged', () => {
  const { api, p, s } = run('vamp', 'milk', 'vamp');
  assert.equal(p.maxShield, 30);
  p.hp = s.stats.maxHp - 1;
  s.level = 60;
  api.damageEnemy(api.spawnEnemy('basic', 400), 500, 0, 1);
  assert.equal(p.shield, 3);
  p.shield = 29;
  api.damageEnemy(api.spawnEnemy('basic', 400), 500, 0, 1);
  assert.equal(p.shield, 30);
  api.resetActionGame();
  assert.equal(s.player.maxShield, 0);
  assert.equal(s.synergies.size, 0);
});

test('third punch refreshes heavy only on contact', () => {
  for (const hit of [false, true]) {
    const { api, p, s } = run('combomaster', 'power');
    p.heavyReadyAt = 8;
    p.action = 'attack';
    p.comboIndex = 2;
    p.actionTotal = .36;
    if (hit) api.spawnEnemy('bucket', p.x + 58);
    api.update(.13);
    assert.equal(p.heavyReadyAt <= s.time, hit);
  }
});

test('dive refreshes dash on hit and dash cuts sonic cooldown only on actual use', () => {
  const { api, p, s } = run('doublejump', 'airdive', 'agility', 'dashmaster');
  p.dashReadyAt = 9;
  p.action = 'dive';
  api.spawnEnemy('bucket', p.x + 60);
  api.update(.02);
  assert.ok(p.dashReadyAt <= s.time);
  p.fireReadyAt = 4;
  api.tryDash();
  api.tryDash();
  assert.equal(p.fireReadyAt, 3);
});
