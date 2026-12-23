'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, createStorage } = require('./helpers/browser-env');
const Store = require('../src/js/progress');
const ActionLogic = require('../src/js/action-logic');
const TowerLogic = require('../src/js/tower-logic');
const DATA = require('../src/js/action-data');

const SRC = path.resolve(__dirname, '..', 'src');
const TOWER_FILES = ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js'];
const ACTION_FILES = ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'];

function save(overrides = {}) {
  return createStorage({ [Store.SAVE_KEY]: JSON.stringify({ ...Store.defaultProgress(), ...overrides }) });
}

function bootAction(search = '?mode=endless', overrides = {}, files = ACTION_FILES) {
  const env = boot({ files, search, save: save(overrides) });
  const api = env.global.__nailong;
  const state = api.state;
  state.sound = false;
  state.spawnQueue = [];
  state.enemies = [];
  state.intermission = 9999;
  return { env, api, state, p: state.player };
}

function bootTower(overrides = {}) {
  const env = boot({ files: TOWER_FILES, save: save(overrides) });
  const api = env.global.__nailongTower;
  api.game.sound = false;
  return { env, api, game: api.game };
}

test('P0-1 远程敌人子弹从自身胸口发出，玩家起跳瞬间不会在半空刷出贴脸弹', () => {
  const { api, state, p } = bootAction();
  p.x = 300;
  p.y = DATA.arena.groundY - 120;
  p.vy = -100;
  p.onGround = false;
  const elite = api.spawnEnemy('elite', 430);
  elite.cfg = { ...elite.cfg, speed: 0 };
  elite.state = 'windup';
  elite.windup = 0.01;
  api.update(0.02);
  assert.equal(state.enemyShots.length, 1);
  const shot = state.enemyShots[0];
  const expected = elite.y - 118 * elite.cfg.scale * 0.55;
  assert.ok(Math.abs(shot.y - expected) < 0.001, `子弹应从敌人胸口发出：${shot.y} vs ${expected}`);
  assert.notEqual(shot.y, p.y - 64, '不能再取玩家当前高度');
  assert.ok(p.y < shot.y - 12, '玩家跳到子弹上方时应能躲开');
});

test('P0-1 奶康降维子弹固定从贴地基准高度发出，与玩家是否跳跃无关', () => {
  for (const jumping of [false, true]) {
    const { api, state, p } = bootAction();
    const boss = api.spawnBoss();
    api.state.enemies = [boss];
    state.boss = boss;
    state.intermission = 9999;
    boss.x = 600;
    p.x = boss.x - 80;
    if (jumping) { p.y = DATA.arena.groundY - 130; p.vy = -780; p.onGround = false; }
    boss.cooldown = 99;
    boss.shootTimer = 0;
    api.update(0.01);
    assert.equal(boss.action, 'shoot');
    for (let i = 0; i < 40 && !state.enemyShots.length; i++) api.update(1 / 60);
    assert.equal(state.enemyShots.length, 1);
    const shot = state.enemyShots[0];
    const baseline = DATA.arena.groundY - 128 * 0.55;
    assert.ok(Math.abs(shot.y - baseline) < 0.001, `降维子弹高度应固定为 ${baseline}，实际 ${shot.y}`);
    const playerBody = { x: p.x - 27, y: p.y - 128, w: 54, h: 128 };
    const shotBox = { x: shot.x - 16, y: shot.y - 12, w: 32, h: 24 };
    assert.equal(ActionLogic.rectsOverlap(playerBody, shotBox), !jumping, '站立命中、起跳躲开');
  }
});

test('P0-2 僵尸倒地移除使用模拟时间，暂停不流逝且恢复后继续计时', () => {
  const { api, game } = bootTower();
  api.startLevel(1);
  game.queue = [];
  game.waves = [];
  game.zombies = [];
  api.spawnZombie('basic', 0);
  const z = game.zombies.at(-1);
  z.x = 900;
  api.damageZombie(z, 99999);
  assert.equal(z.dying, true);
  assert.ok(Math.abs(z.deathAt - (game.time + 0.85)) < 1e-9, 'deathAt 应基于 game.time');
  api.update(0.5);
  assert.ok(game.zombies.includes(z), '0.5 秒时倒地动画未结束');
  game.time += 0.4;
  api.update(0);
  assert.equal(game.zombies.includes(z), false, '模拟时间累计超过 0.85 秒后移除');
});

test('P0-3 持续伤害按小数余数累计：1 级蛇/龙强化下一跳即体现，不吞伤害', () => {
  const base = TowerLogic.tickDamage(1);
  const boosted = TowerLogic.tickDamage(1.2);
  assert.equal(base.poison, 4);
  assert.equal(base.burn, 2);
  assert.ok(Math.abs(boosted.poison - 4.8) < 1e-9);
  assert.ok(Math.abs(boosted.burn - 2.4) < 1e-9);

  let rem = 0;
  const hits = [];
  for (let i = 0; i < 4; i++) {
    const tick = TowerLogic.applyTick(rem, boosted.poison);
    rem = tick.remainder;
    hits.push(tick.damage);
  }
  assert.deepEqual(hits, [4, 5, 5, 5], '4.8 每跳按累计余数结算 4/5/5/5，4 跳共 19 > 基础 16');

  const { api, game } = bootTower({ upgrades: { snake: 1 }, highestCleared: 12 });
  api.startLevel(1);
  game.queue = [];
  game.waves = [];
  game.zombies = [];
  api.spawnZombie('basic', 0);
  const z = game.zombies.at(-1);
  z.x = 900;
  z.hp = z.maxHp = 10000;
  z.poisonUntil = game.time + 10;
  z.poisonTick = game.time + 0.5;
  z.burnUntil = game.time + 10;
  z.burnTick = game.time + 0.5;
  game.time += 0.5;
  api.updateZombies(0.01);
  assert.equal(10000 - z.hp, 4 + 2, '第一跳仍为整数 4+2');
  game.time += 0.5;
  api.updateZombies(0.01);
  assert.equal(10000 - z.hp, 9 + 4, '两跳合计毒 4+5、灼烧 2+2，1 级强化立即可感');
});

test('P0-4 咕咕嘎嘎一阶段贴到前排时改为啃咬，不再贴脸远程', () => {
  const { api, game } = bootTower({ highestCleared: 12 });
  api.startLevel(6);
  game.queue = [];
  game.waves = [];
  game.zombies = [];
  game.enemyProjectiles = [];
  game.cooldowns.ox = 0;
  game.custard = 500;
  api.spawnCustard(300, 150, false, 500);
  api.collectCustard(game.custards.at(-1).id);
  assert.equal(api.placeUnit('ox', 0, 4), true);
  const ox = game.plants.at(-1);
  api.spawnZombie('jumper', 0);
  const jumper = game.zombies.at(-1);
  jumper.x = ox.x + 30;
  jumper.attackTimer = 0;
  api.updateZombies(0.01);
  assert.equal(jumper.eating, true, '被前排挡住时应啃咬');
  assert.equal(game.enemyProjectiles.length, 0, '不应发射远程弹');
});

test('P0-5 普通敌人蓄力预警全程显示并随时间渐强，首领仍只在末 0.3 秒亮起', () => {
  const { api, state, p } = bootAction();
  p.x = 300;
  const enemy = api.spawnEnemy('brute', p.x + 40);
  enemy.cfg = { ...enemy.cfg, speed: 0 };
  enemy.cooldown = 0;
  api.update(0.01);
  assert.equal(enemy.state, 'windup');
  assert.equal(enemy.el.classList.contains('windup'), true, '起手即应显示蓄力预警');
  const early = parseFloat(enemy.el.style.getPropertyValue('--windup'));
  api.update(0.25);
  const later = parseFloat(enemy.el.style.getPropertyValue('--windup'));
  assert.ok(later > early, `蓄力比例应递增：${early} -> ${later}`);
  assert.equal(enemy.el.classList.contains('windup'), true);

  state.enemies = [];
  const boss = api.spawnBoss();
  boss.cooldown = 0;
  boss.shootTimer = 99;
  boss.action = 'slam';
  boss.windup = 0.8;
  boss.actionTimer = 0.2;
  boss.actionResolved = false;
  boss.state = 'windup';
  api.update(0.01);
  assert.equal(boss.el.classList.contains('windup'), false, '首领前摇过半时不提前亮起');
  boss.actionTimer = 0.6;
  api.update(0.01);
  assert.equal(boss.el.classList.contains('windup'), true, '首领末 0.3 秒亮起');
});

test('P0-4 静态首帧文本与初始生命一致', () => {
  const gameHtml = fs.readFileSync(path.join(SRC, 'game.html'), 'utf8');
  const actionHtml = fs.readFileSync(path.join(SRC, 'action.html'), 'utf8');
  assert.ok(gameHtml.includes('<span id="progressText">0 / 0</span>'));
  assert.ok(!gameHtml.includes('0 / 35'));
  assert.ok(actionHtml.includes('<span id="hpText">120 / 120</span>'));
  assert.ok(!actionHtml.includes('100 / 100'));
  assert.ok(fs.readFileSync(path.join(SRC, 'css', 'action.css'), 'utf8').includes('.enemy.windup .enemy-figure::after'));
});
