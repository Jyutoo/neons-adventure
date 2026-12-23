'use strict';
/**
 * Issue #2 (regression, P1): when the boss is the last living enemy of the
 * final screen, the level never settles.
 *
 * These tests boot production action.js in a DOM shim and drive the real
 * update() loop — no logic is copied here.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./helpers/browser-env');

const FILES = ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'];

function bootLevel() {
  const env = boot({ files: FILES, search: '?mode=level&level=1' });
  const api = env.global.window.__nailong;
  api.state.sound = false;
  return { env, api, state: api.state, overlay: env.nodes.get('overlay') };
}

function enterBossPhase(api) {
  api.startScreen(api.state.levelFlow.screens.length - 1);
  api.state.spawnQueue = [];
  api.state.player.x = api.state.levelFlow.worldWidth - 1000;
  // xpToNext(6) = 130, above the boss's 100 XP, so killing it cannot raise the
  // roguelike pick screen and mask the settlement assertion under test.
  api.state.level = 6;
  api.state.xp = 0;
  return api.spawnBoss();
}

test('boss killed while a minion still lives settles the level', () => {
  const { api, state, overlay } = bootLevel();
  const boss = enterBossPhase(api);
  api.spawnEnemy('basic', 4900);
  api.damageEnemy(boss, boss.hp + 1, 0, 1);
  for (let i = 0; i < 60 && state.status === 'playing'; i++) api.update(0.05);
  assert.equal(state.status, 'won');
  assert.match(overlay.innerHTML, /闯关成功/);
});

test('boss as the last living enemy settles the level', () => {
  const { api, state, overlay } = bootLevel();
  const boss = enterBossPhase(api);
  api.damageEnemy(boss, boss.hp + 1, 0, 1);
  for (let i = 0; i < 60 && state.status === 'playing'; i++) api.update(0.05);
  assert.equal(state.enemies.filter(enemy => enemy.hp > 0).length, 0);
  assert.equal(state.status, 'won', `phase was ${state.levelPhase}`);
  assert.match(overlay.innerHTML, /闯关成功/);
});

test('a cleared combat screen still advances to the next screen', () => {
  const { api, state } = bootLevel();
  api.startScreen(0);
  assert.equal(state.levelPhase, 'combat');
  state.spawnQueue = [];
  for (let i = 0; i < 5; i++) api.update(0.05);
  assert.equal(state.levelPhase, 'advance');
});

test('player death in the boss phase does not report a win', () => {
  const { api, state, overlay } = bootLevel();
  enterBossPhase(api);
  api.hurtPlayer(9999);
  for (let i = 0; i < 20; i++) api.update(0.05);
  assert.equal(state.status, 'lost');
  assert.doesNotMatch(overlay.innerHTML, /闯关成功/);
});

test('burn ticks do not stagger, build combo or trigger hitstop', () => {
  const { api, state } = bootLevel();
  state.spawnQueue = [];
  const enemy = api.spawnEnemy('basic', state.player.x + 300);
  state.combo.count = 0;
  state.combo.max = 0;
  state.hitstop = 0;
  state.shake = 0;

  api.damageEnemy(enemy, 3, 0, 1, true);

  assert.equal(enemy.hurt, 0, 'DoT 不应触发受击硬直');
  assert.equal(state.combo.count, 0, 'DoT 不应增加连击');
  assert.equal(state.combo.max, 0);
  assert.equal(state.hitstop, 0, 'DoT 不应触发顿帧');
  assert.equal(state.shake, 0);
});

test('boss keeps advancing its action timer while hurt', () => {
  const { api, state } = bootLevel();
  const boss = enterBossPhase(api);
  state.spawnQueue = [];
  boss.cooldown = 0;
  api.update(0.016);
  assert.ok(boss.action, 'Boss 应已开始技能');
  const before = boss.actionTimer;

  boss.hurt = 0.2;
  api.update(0.05);

  assert.ok(boss.actionTimer > before, '受击不应暂停 Boss 动作计时，否则冲锋/跳砸会被拖慢');
});

test('elite windup continues through hurt flash', () => {
  const { api, state } = bootLevel();
  state.spawnQueue = [];
  const elite = api.spawnEnemy('elite', state.player.x + 60);
  elite.state = 'windup';
  elite.windup = 0.5;
  elite.hurt = 0.2;

  api.update(0.1);

  assert.ok(elite.windup < 0.5, '精英蓄力不应被受击闪白冻结');
});

test('boss shows the windup warning class during the last 0.3s of a skill', () => {
  const { api, state } = bootLevel();
  const boss = enterBossPhase(api);
  state.spawnQueue = [];
  boss.action = 'slam';
  boss.windup = 0.8;
  boss.actionTimer = 0.6;
  boss.actionResolved = false;
  boss.state = 'windup';
  boss.hurt = 0;
  boss.cooldown = 99;

  api.update(0.05);

  assert.equal(boss.el.classList.contains('windup'), true,
    'Boss 剩余前摇不足 0.3s 时应出现蓄力预警类');
  assert.equal(boss.el.classList.contains('charging'), false);
});

test('闯关最后一击足够升级时直接结算，倒地演出期间余弹和光环不翻盘', () => {
  const { api, state, overlay } = bootLevel();
  const boss = enterBossPhase(api);
  state.xp = 65;
  state.player.hp = 1;
  api.spawnEnemy('brute', state.player.x);
  api.damageEnemy(boss, boss.hp + 1, 0, 1);
  assert.equal(state.status, 'playing');
  assert.equal(state.pendingLevelUps, 0);
  api.hurtPlayer(9999);
  for (let i = 0; i < 35 && state.status === 'playing'; i++) api.update(.025);
  assert.equal(state.status, 'won');
  assert.match(overlay.innerHTML, /闯关成功/);
});
