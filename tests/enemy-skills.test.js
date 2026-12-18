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

const TOWER_FILES = ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js'];
const ACTION_FILES = ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'];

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
  api.state.intermission = 9999;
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

test('Mode A naidou heals damaged nearby allies once per second without overheal', () => {
  const { api, game } = bootTower();
  const healer = addZombie(api, 'basic', 0, 500);
  const ally = addZombie(api, 'cone', 0, 620);
  const far = addZombie(api, 'cone', 0, 980);
  ally.hp = ally.maxHp - 35;
  far.hp = far.maxHp - 35;
  const allyStart = ally.hp;

  api.updateZombies(0.4);
  assert.equal(ally.hp, allyStart, '首次治疗前不应提前回血');
  api.updateZombies(0.2);
  assert.equal(ally.hp, allyStart + 10, '到点应为附近友军回复 10 点');
  assert.ok(ally.healedUntil > game.time, '被治疗者应有可见状态');
  assert.equal(far.hp, far.maxHp - 35, '治疗光环范围外的敌人不受影响');
  assert.equal(healer.hp, healer.maxHp, '奶豆自身不因光环回血');

  api.updateZombies(1);
  assert.equal(ally.hp, allyStart + 20);
  api.updateZombies(3);
  assert.equal(ally.hp, ally.maxHp, '治疗不能超过生命上限');

  ally.hp = ally.maxHp - 5;
  healer.hp = 0;
  healer.dying = 0.4;
  api.updateZombies(1.1);
  assert.equal(ally.hp, ally.maxHp - 5, '已倒地的奶豆不能继续治疗');

  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/styles.css'), 'utf8');
  assert.match(css, /\.zombie\.healed > img/, '需有被治疗光效样式');
  assert.match(css, /\.zombie\.basic::before/, '需有奶豆治疗光环范围提示');
});

test('Mode B naidou heals nearby damaged enemies (6 点/1.5 秒, 半径 180), not itself or dead allies', () => {
  const { api, state } = bootAction();
  const healer = api.spawnEnemy('basic', 900, { speed: 0, range: -100 });
  const ally = api.spawnEnemy('cone', 1070, { speed: 0, range: -100 });
  const far = api.spawnEnemy('cone', 1090, { speed: 0, range: -100 });
  ally.hp = ally.maxHp - 25;
  far.hp = far.maxHp - 25;
  const start = ally.hp;
  const farStart = far.hp;

  api.update(0.4);
  assert.equal(ally.hp, start, '首次治疗前不应回血');
  api.update(0.2);
  assert.equal(ally.hp, start + 6, '到点回复 6 点');
  assert.equal(far.hp, farStart, '治疗光环半径 180px 之外的目标不受影响');
  assert.ok(ally.healedUntil > state.time);
  assert.equal(healer.hp, healer.maxHp);
  assert.equal(healer.buffed || false, false, '不该凭空获得攻击增益');

  api.update(1.3);
  assert.equal(ally.hp, start + 6, '1.5 秒治疗锁定期内不再回血');
  api.update(0.2);
  assert.equal(ally.hp, start + 12, '锁定结束后再回复 6 点');
  for (let i = 0; i < 100; i += 1) api.update(0.1);
  assert.equal(ally.hp, ally.maxHp, '治疗不能溢出上限');

  ally.hp = ally.maxHp - 5;
  healer.hp = 0;
  healer.dying = 0.4;
  for (let i = 0; i < 20; i += 1) api.update(0.1);
  assert.equal(ally.hp, ally.maxHp - 5, '已倒地的奶豆不能继续治疗');
  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/action.css'), 'utf8');
  assert.match(css, /\.enemy\.healed img/);
  assert.match(css, /\.enemy\.basic::before/);
  assert.match(css, /\.enemy\.basic::before \{[^}]*width: 500%; height: 290%;/, '奶豆光环虚线圈应与 180px 半径匹配');
});

test('Mode A feidudu aura boosts nearby enemy bites and expires when feidudu falls', () => {
  const base = bootTower();
  const plantA = base.api.placeUnit('ox', 0, 2);
  assert.equal(plantA, true);
  const oxA = base.game.plants.at(-1);
  const biteA = addZombie(base.api, 'basic', 0, oxA.x + 40);
  biteA.biteTimer = 0;
  const hpA = oxA.hp;
  base.api.updateZombies(0.05);
  const plainBite = hpA - oxA.hp;
  assert.equal(plainBite, 24, '无肥嘟嘟时奶豆咬 24');

  const boosted = bootTower();
  assert.equal(boosted.api.placeUnit('ox', 0, 2), true);
  const oxB = boosted.game.plants.at(-1);
  const biteB = addZombie(boosted.api, 'basic', 0, oxB.x + 40);
  const cone = addZombie(boosted.api, 'cone', 0, oxB.x + 180);
  biteB.biteTimer = 0;
  const hpB = oxB.hp;
  boosted.api.updateZombies(0.05);
  assert.equal(hpB - oxB.hp, 30, '肥嘟嘟光环内奶豆咬 24×1.25=30');

  biteB.biteTimer = 0;
  boosted.api.damageZombie(cone, 99999);
  const hpAfterKill = oxB.hp;
  biteB.biteTimer = 0;
  boosted.api.updateZombies(0.05);
  assert.equal(hpAfterKill - oxB.hp, 24, '肥嘟嘟被击倒后加成应立即失效');

  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/styles.css'), 'utf8');
  assert.match(css, /\.zombie\.buffed > img/);
  assert.match(css, /\.zombie\.cone::before/);
});

test('Mode B feidudu aura boosts nearby enemy melee and expires when feidudu falls', () => {
  const plain = bootAction();
  plain.state.player.x = 700;
  const basicA = plain.api.spawnEnemy('basic', 760);
  plain.state.player.invulnUntil = 0;
  plain.state.player.hp = 100;
  basicA.state = 'windup';
  basicA.windup = 0.01;
  basicA.cooldown = 0;
  plain.api.update(0.02);
  assert.equal(plain.state.player.hp, 92, '无肥嘟嘟时受到 8 点');

  const buffed = bootAction();
  buffed.state.player.x = 700;
  const basicB = buffed.api.spawnEnemy('basic', 760);
  const cone = buffed.api.spawnEnemy('cone', 900);
  buffed.state.player.invulnUntil = 0;
  buffed.state.player.hp = 100;
  basicB.state = 'windup';
  basicB.windup = 0.01;
  basicB.cooldown = 0;
  buffed.api.update(0.02);
  assert.equal(buffed.state.player.hp, 90, '光环内受到 round(8×1.25)=10 点');

  cone.hp = 0;
  cone.dying = 0.4;
  buffed.state.player.invulnUntil = 0;
  buffed.state.player.hp = 100;
  basicB.state = 'windup';
  basicB.windup = 0.01;
  basicB.cooldown = 0;
  buffed.api.update(0.02);
  assert.equal(buffed.state.player.hp, 92, '肥嘟嘟倒下后加成立即失效');

  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/action.css'), 'utf8');
  assert.match(css, /\.enemy\.buffed img/);
  assert.match(css, /\.enemy\.cone::before/);
});

test('Mode A niulai grants a capped shield on an interval that absorbs damage first', () => {
  const { api, game } = bootTower();
  const bucket = addZombie(api, 'bucket', 0, 520);
  const ally = addZombie(api, 'basic', 0, 640);
  ally.hp = ally.maxHp;

  api.updateZombies(1.0);
  assert.equal(ally.shield || 0, 0, '首次护盾前不应生效');
  api.updateZombies(0.6);
  assert.equal(ally.shield, 60, '到点获得 60 护盾');
  assert.equal(ally.maxShield, 60);
  assert.ok(ally.shieldFlashUntil > game.time);

  api.updateZombies(4);
  assert.equal(ally.shield, 60, '重复施放不能叠加超过上限');
  assert.equal(bucket.shield || 0, 0, '牛来不给自己套盾');

  const hpBefore = ally.hp;
  api.damageZombie(ally, 45);
  assert.equal(ally.shield, 15, '护盾先吸收 45 点');
  assert.equal(ally.hp, hpBefore, '破盾前生命不变');
  api.damageZombie(ally, 30);
  assert.equal(ally.shield, 0, '护盾应被击破');
  assert.equal(ally.hp, hpBefore - 15, '溢出 15 点才扣生命');

  api.updateZombies(4);
  assert.equal(ally.shield, 60, '破盾后的下一次脉冲重新补满');

  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/styles.css'), 'utf8');
  assert.match(css, /\.zombie\.shielded > img/);
  assert.match(css, /\.zombie\.bucket::before/);
  assert.match(css, /\.zombie-shield/);
});

test('Mode B niulai shields nearby enemies (40 护盾/6 秒, 半径 180), does not stack, and shields absorb player damage', () => {
  const { env, api, state } = bootAction();
  const data = env.global.ACTION_DATA;
  assert.deepEqual(JSON.parse(JSON.stringify(data.enemies.basic.heal)), { radius: 180, amount: 6, interval: 1.5 });
  assert.deepEqual(JSON.parse(JSON.stringify(data.enemies.bucket.shieldAura)), { radius: 180, amount: 40, interval: 6, breakDelay: 2 });
  assert.equal(data.enemies.elite.ranged.damageMul, 0.55);
  assert.equal(data.enemies.elite.ranged.interval, 2);

  const bucket = api.spawnEnemy('bucket', 900, { speed: 0, range: -100 });
  const ally = api.spawnEnemy('basic', 1070, { speed: 0, range: -100 });
  const far = api.spawnEnemy('basic', 1090, { speed: 0, range: -100 });
  const hpStart = ally.hp;

  api.update(1.0);
  assert.equal(ally.shield || 0, 0, '首次护盾前不应生效');
  api.update(0.6);
  assert.equal(ally.shield, 40, '到点获得 40 护盾');
  assert.equal(ally.maxShield, 40);
  assert.equal(far.shield || 0, 0, '护盾光环半径 180px 之外的目标不受影响');
  assert.equal(bucket.shield || 0, 0, '牛来不给自己套盾');

  for (let i = 0; i < 70; i += 1) api.update(0.1);
  assert.equal(ally.shield, 40, '重复施放不能叠加超过 40 上限');

  api.damageEnemy(ally, 25, 0, 1);
  assert.equal(ally.shield, 15);
  assert.equal(ally.hp, hpStart, '护盾吸收期间生命不变');
  api.damageEnemy(ally, 20, 0, 1);
  assert.equal(ally.shield, 0);
  assert.equal(ally.hp, hpStart - 5, '溢出 5 点才扣生命');

  api.damageEnemy(ally, 50, 0, 1);
  assert.equal(ally.hp, hpStart - 55, '无护盾时直接扣生命');

  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/action.css'), 'utf8');
  assert.match(css, /\.enemy\.shielded img/);
  assert.match(css, /\.enemy\.bucket::before/);
  assert.match(css, /\.enemy\.bucket::before \{[^}]*width: 500%; height: 290%;/, '牛来光环虚线圈应与 180px 半径匹配');
  assert.match(css, /\.enemy\.cone::before \{[^}]*width: 611%; height: 355%;/, '肥嘟嘟 220px 攻击光环虚线圈应与实际半径匹配');
  assert.match(css, /\.enemy\.brute::before \{[^}]*width: 307%; height: 178%;/, '唐包 160px 光环虚线圈应与实际半径匹配');
  assert.match(css, /\.enemy-shield/);
});

test('Mode B 多只牛来不接力补盾；破盾后 2 秒保护期内不可重新套盾', () => {
  const { api, state } = bootAction();
  const bucketA = api.spawnEnemy('bucket', 900, { speed: 0, range: -100 });
  const bucketB = api.spawnEnemy('bucket', 940, { speed: 0, range: -100 });
  const ally = api.spawnEnemy('basic', 1000, { speed: 0, range: -100 });
  ally.hp = ally.maxHp;
  bucketA.shieldTimer = 0.05;
  bucketB.shieldTimer = 0.15;

  api.update(0.1);
  assert.equal(ally.shield, 40, '第一只牛来先套盾');
  api.damageEnemy(ally, 15, 0, 1);
  assert.equal(ally.shield, 25);
  api.update(0.1);
  assert.equal(ally.shield, 25, '第二只牛来在 6 秒目标锁定内不能补盾');

  // 锁已过期且目标持盾时被击破：写入至少 2 秒破盾保护
  ally.shield = 40;
  ally.shieldLockUntil = 0;
  const tBreak = state.time;
  api.damageEnemy(ally, 40, 0, 1);
  assert.equal(ally.shield, 0);
  assert.ok(ally.shieldLockUntil >= tBreak + 2 - 1e-9, '破盾应写入至少 2 秒保护期');
  bucketA.shieldTimer = 5;
  bucketB.shieldTimer = 0.1;
  api.update(0.3);
  assert.equal(ally.shield, 0, '破盾后 2 秒内任何牛来都不能重新套盾');
  bucketB.shieldTimer = 0.05;
  api.update(1.6);
  assert.equal(ally.shield, 0, '保护期内后续脉冲仍不生效');
  bucketB.shieldTimer = 0.05;
  api.update(0.2);
  assert.equal(ally.shield, 40, '保护期结束后可重新获得 40 护盾');
});

test('Mode A lulu throws an orange projectile that damages the plant', () => {
  const { api, game } = bootTower();
  assert.equal(api.placeUnit('ox', 0, 4), true);
  const plant = game.plants.at(-1);
  const hpStart = plant.hp;
  const lulu = addZombie(api, 'spitter', 0, plant.x + 200);
  lulu.attackTimer = 0;

  api.updateZombies(0.05);
  assert.equal(game.enemyProjectiles.length, 1, '噜噜应投出一颗弹体');
  const shot = game.enemyProjectiles[0];
  assert.equal(shot.kind, 'orange', '弹体应为橘子而不是酸液');
  assert.ok(lulu.throwingUntil > game.time, '投掷后橘子应短暂离手');
  assert.equal(shot.damage, 35);

  api.updateEnemyProjectiles(2);
  assert.equal(plant.hp, hpStart - 35, '橘子命中应扣除植物生命');

  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/styles.css'), 'utf8');
  assert.match(css, /\.enemy-projectile\.orange/);
  assert.ok(!css.includes('.enemy-projectile.acid'), '不应保留酸液弹样式');
  assert.match(css, /\.zombie\.spitter::after/);
  assert.match(css, /\.zombie\.spitter\.throwing::after/);
});

test('Mode B lulu is wired into levels/endless and its orange hits a standing player', () => {
  const DATA = require('../src/js/action-data.js');
  const Logic = require('../src/js/action-logic.js');
  assert.equal(DATA.enemies.spitter.name, '噜噜');
  assert.equal(DATA.enemies.spitter.image, 'assets/enemies/lulu.png');
  const level3 = Logic.levelConfig(3);
  const types3 = level3.screens.flatMap(screen => (screen.batches || []).flat());
  assert.ok(types3.includes('spitter'), '第 3 关起应编入噜噜');
  const level2 = Logic.levelConfig(2);
  const types2 = level2.screens.flatMap(screen => (screen.batches || []).flat());
  assert.equal(types2.includes('spitter'), false, '第 1–2 关不应提前出现噜噜');

  const { api, state } = bootAction();
  state.player.x = 400;
  state.player.hp = 100;
  state.player.invulnUntil = 0;
  const lulu = api.spawnEnemy('spitter', 600);
  lulu.cooldown = 0;
  lulu.state = 'idle';
  api.update(0.05);
  assert.equal(lulu.state, 'windup', '噜噜应原地起手');
  api.update(lulu.cfg.ranged.windup + 0.02);
  const shot = state.enemyShots.at(-1);
  assert.ok(shot, '噜噜应发射敌方弹体');
  assert.equal(shot.kind, 'orange');
  assert.equal(shot.damage, DATA.enemies.spitter.damage);
  assert.ok(lulu.throwUntil > state.time);

  for (let i = 0; i < 80 && state.player.hp === 100; i++) api.update(0.05);
  assert.equal(state.player.hp, 90, '站立的奶娃应被橘子命中一次扣 10');

  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/action.css'), 'utf8');
  assert.match(css, /\.enemy-shot\.orange/);
  assert.match(css, /\.enemy\.spitter::after/);
});

test('Mode A gugugaga shoots from range in phase 1 and switches to faster melee at half health', () => {
  const { api, game } = bootTower();
  assert.equal(api.placeUnit('ox', 0, 2), true);
  const plant = game.plants.at(-1);
  const hpStart = plant.hp;
  const gg = addZombie(api, 'jumper', 0, plant.x + 230);
  gg.attackTimer = 0;

  api.updateZombies(0.05);
  assert.equal(game.enemyProjectiles.length, 1, '一阶段应发射远程弹体');
  const shot = game.enemyProjectiles[0];
  assert.equal(shot.kind, 'elite-shot');
  assert.equal(shot.damage, 22);
  api.updateEnemyProjectiles(2);
  assert.equal(plant.hp, hpStart - 22, '远程弹体应命中植物');

  const baseSpeed = gg.speed;
  gg.hp = gg.maxHp * 0.5;
  api.updateZombies(0.01);
  assert.equal(gg.phase2, true, '半血应转入二阶段');
  assert.ok(Math.abs(gg.speed - baseSpeed * 1.55) < 1e-9, '二阶段应提速 1.55 倍');

  gg.x = plant.x + 40;
  gg.attackTimer = 0;
  gg.biteTimer = 0;
  const beforeShots = game.enemyProjectiles.length;
  const beforeBite = plant.hp;
  api.updateZombies(0.05);
  assert.equal(game.enemyProjectiles.length, beforeShots, '二阶段不再发射远程弹体');
  assert.equal(beforeBite - plant.hp, 26, '二阶段改为近战啃咬 26');

  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/styles.css'), 'utf8');
  assert.match(css, /\.zombie\.jumper\.phase2 > img/);
  assert.match(css, /\.enemy-projectile\.elite-shot/);
});

test('Mode B elite fires a ranged shot in phase 1 then accelerates into melee at half health', () => {
  const phase1 = bootAction();
  phase1.state.player.x = 400;
  phase1.state.player.hp = 100;
  phase1.state.player.invulnUntil = 0;
  const gg1 = phase1.api.spawnEnemy('elite', 650);
  gg1.cooldown = 0;
  phase1.api.update(0.05);
  assert.equal(gg1.state, 'windup');
  phase1.api.update(0.47);
  const shot = phase1.state.enemyShots.at(-1);
  assert.ok(shot, '一阶段应发射弹体');
  assert.equal(shot.kind, 'elite-shot');
  assert.equal(shot.damage, 10, '一阶段伤害 18×0.55≈9.9→10');
  assert.equal(gg1.cooldown, 2, '远程射击间隔延长为 2 秒');
  for (let i = 0; i < 40 && phase1.state.player.hp === 100; i++) phase1.api.update(0.05);
  assert.equal(phase1.state.player.hp, 90, '弹体命中扣 10');

  const phase2 = bootAction();
  phase2.state.player.x = 100;
  phase2.state.player.hp = 100;
  const gg2 = phase2.api.spawnEnemy('elite', 500);
  gg2.hp = gg2.maxHp * 0.49;
  phase2.api.update(0.1);
  assert.equal(gg2.phase2, true, '半血应切换到二阶段');
  assert.ok(Math.abs((500 - gg2.x) - gg2.cfg.speed * 1.55 * 0.1) < 1e-6,
    '二阶段应加速追击');
  assert.equal(phase2.state.enemyShots.length, 0, '转阶段帧不应再发射弹体');

  phase2.state.player.x = gg2.x - 60;
  phase2.state.player.invulnUntil = 0;
  phase2.state.player.hp = 100;
  gg2.state = 'windup';
  gg2.windup = 0.01;
  gg2.cooldown = 0;
  const shotsBefore = phase2.state.enemyShots.length;
  phase2.api.update(0.02);
  assert.equal(phase2.state.player.hp, 82, '二阶段近战伤害 18');
  assert.equal(phase2.state.enemyShots.length, shotsBefore, '二阶段不再发射弹体');
  assert.ok(Math.abs(gg2.cooldown - gg2.cfg.interval * 0.75) < 1e-9, '二阶段近战间隔缩短为 0.75');

  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/action.css'), 'utf8');
  assert.match(css, /\.enemy\.elite\.phase2 img/);
  assert.match(css, /\.enemy-shot\.elite-shot/);
});

test('Mode A tangbao aura drains nearby plants and stops when tangbao falls', () => {
  const { api, game } = bootTower();
  assert.equal(api.placeUnit('ox', 0, 2), true);
  const ox = game.plants.at(-1);
  assert.equal(api.placeUnit('egg', 0, 8), true);
  const farOx = game.plants.at(-1);
  const brute = addZombie(api, 'brute', 0, 500);
  brute.auraTimer = 0;
  const hpStart = ox.hp;
  const farStart = farOx.hp;

  api.updateZombies(0.05);
  assert.equal(hpStart - ox.hp, 5, '降智光环每跳扣 5 点');
  assert.equal(farOx.hp, farStart, '范围外的植物不受影响');
  api.updateZombies(0.5);
  assert.equal(hpStart - ox.hp, 10, '持续每 0.5 秒扣血');

  const hpBeforeKill = ox.hp;
  api.damageZombie(brute, 99999);
  api.updateZombies(2);
  assert.equal(ox.hp, hpBeforeKill, '唐包被击倒后光环立即停止');

  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/styles.css'), 'utf8');
  assert.match(css, /\.zombie\.brute::before/);
  assert.match(css, /\.combat-text\.aura/);
});

test('Mode B tangbao aura drains the player on an interval, ignores i-frames, and stops on death', () => {
  const DATA = require('../src/js/action-data.js');
  const Logic = require('../src/js/action-logic.js');
  assert.equal(DATA.enemies.brute.name, '唐包');
  assert.equal(DATA.enemies.brute.image, 'assets/enemies/tangbao.png');
  const level6 = Logic.levelConfig(6);
  const types6 = level6.screens.flatMap(screen => (screen.batches || []).flat());
  assert.ok(types6.includes('brute'), '第 6 关起应编入唐包');
  const level5 = Logic.levelConfig(5);
  const types5 = level5.screens.flatMap(screen => (screen.batches || []).flat());
  assert.equal(types5.includes('brute'), false, '第 1–5 关不应提前出现唐包');

  const { api, state } = bootAction();
  state.player.x = 400;
  state.player.hp = 100;
  state.player.invulnUntil = state.time + 100;
  const brute = api.spawnEnemy('brute', 500);
  brute.auraTimer = 0;
  api.update(0.05);
  assert.equal(state.player.hp, 96, '光环每跳扣 4 点且无视受击无敌帧');
  api.update(0.5);
  assert.equal(state.player.hp, 92, '每 0.5 秒持续扣血');

  state.player.shield = 10;
  state.player.maxShield = 10;
  state.player.auraLockUntil = 0;
  brute.auraTimer = 0;
  api.update(0.05);
  assert.equal(state.player.shield, 6, '光环伤害先扣护盾');
  assert.equal(state.player.hp, 92);

  brute.hp = 0;
  brute.dying = 0.4;
  api.update(1);
  assert.equal(state.player.hp, 92, '唐包被击倒后光环立即停止');

  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/action.css'), 'utf8');
  assert.match(css, /\.enemy\.brute::before/);
  assert.match(css, /\.combat-text\.aura/);
});

test('Mode B multiple tangbao auras share one 0.5s tick and take only the highest damage', () => {
  const { api, state } = bootAction();
  state.player.x = 400;
  state.player.hp = 100;
  state.player.shield = 0;
  state.player.maxShield = 0;
  state.player.invulnUntil = state.time + 100;
  const bruteA = api.spawnEnemy('brute', 480, { speed: 0, range: -100 });
  const bruteB = api.spawnEnemy('brute', 520, { speed: 0, range: -100 });
  bruteA.auraTimer = 0;
  bruteB.auraTimer = 0;

  api.update(0.05);
  assert.equal(state.player.hp, 96, '两只唐包同帧只结算一次 4 点，而不是 8 点');
  const lock = state.player.auraLockUntil;
  assert.ok(lock > state.time, '共享锁已写入 0.5 秒');

  state.player.auraLockUntil = 0;
  const cone = api.spawnEnemy('cone', 500, { speed: 0, range: -100 });
  api.update(0.05);
  assert.equal(state.player.hp, 91, '肥嘟嘟光环加成后只结算最高的一只（round(4×1.25)=5）');
  cone.hp = 0;
  cone.dying = 0.4;
  state.player.auraLockUntil = 0;
  api.update(0.05);
  assert.equal(state.player.hp, 87, '加成失效后恢复每跳 4 点');
});

test('Mode A naikang announces the line and fires two-dimensional volleys between summons', () => {
  const { env, api, game } = bootTower();
  assert.equal(api.placeUnit('ox', 0, 2), true);
  const plantA = game.plants.at(-1);
  assert.equal(api.placeUnit('egg', 0, 3), true);
  const plantB = game.plants.at(-1);
  const boss = addZombie(api, 'boss', 0, 880);
  assert.match(game.lastAnnouncement || '', /降维打击/, '奶康登场应播报降维打击');
  assert.equal(boss.row, 0);
  assert.equal(boss.maxHp, 4200);

  boss.skillCount = 1;
  boss.nextSkill = 0;
  const t0 = game.time;
  api.updateZombies(0.05);
  assert.equal(game.enemyProjectiles.length, 2, '远程回合应双发降维子弹');
  const targets = new Set(game.enemyProjectiles.map(shot => shot.targetId));
  assert.equal(targets.size, 2, '两发子弹应分别锁定不同植物');
  assert.ok(plantA.id || plantB.id);
  assert.equal(game.enemyProjectiles.every(shot => shot.kind === 'boss-rock'), true);
  assert.ok(boss.nextSkill > t0, '下次技能计时应推进');
  const effects = env.nodes.get('effectLayer')?.children.map(node => node.textContent).join('|') || '';
  assert.ok(effects.includes('降维打击'), '应出现降维打击表现提示');

  game.enemyProjectiles = [];
  boss.skillCount = 2;
  boss.nextSkill = 0;
  api.updateZombies(0.05);
  assert.equal(game.enemyProjectiles.length, 2, '连续远程回合应继续双发');

  game.enemyProjectiles = [];
  const before = game.zombies.length;
  boss.skillCount = 3;
  boss.nextSkill = 0;
  api.updateZombies(0.05);
  assert.ok(game.zombies.length >= before + 2, '召唤回合应召唤援军');
  assert.equal(game.enemyProjectiles.length, 0, '召唤回合不发射子弹');

  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/styles.css'), 'utf8');
  assert.match(css, /\.enemy-projectile\.boss-rock/);
});

test('Mode B naikang announces the line and fires periodic dodgeable boss bullets', () => {
  const { api, state } = bootAction();
  state.player.x = 400;
  state.player.y = 560;
  state.player.hp = 100;
  state.player.invulnUntil = 0;
  const boss = api.spawnBoss();
  assert.match(state.lastAnnouncement || '', /降维打击/, '奶康登场应播报降维打击');
  boss.x = 600;
  boss.cooldown = 999;
  boss.shootTimer = 0;
  boss.action = null;
  boss.stunUntil = 0;
  api.update(0.05);
  assert.equal(boss.action, 'shoot', '射速计时到点应进入射击动作');
  api.update(0.5);
  const shot = state.enemyShots.at(-1);
  assert.ok(shot, 'Boss 应发射降维子弹');
  assert.equal(shot.kind, 'boss-shot');
  assert.equal(shot.damage, 12);
  assert.match(shot.el.className, /boss-shot/);

  for (let i = 0; i < 30 && state.player.hp === 100; i++) api.update(0.05);
  assert.equal(state.player.hp, 88, '站立奶娃被 Boss 子弹命中扣 12');

  const shotsBefore = boss.shotsFired;
  for (let i = 0; i < 90 && (boss.shotsFired || 0) <= shotsBefore; i++) {
    boss.cooldown = 999;
    api.update(0.05);
  }
  assert.ok(boss.shotsFired > shotsBefore, 'Boss 应按周期持续射击');

  // 起跳可以躲开已射出的水平弹体
  const dodge = bootAction();
  dodge.state.player.x = 400;
  dodge.state.player.hp = 100;
  dodge.state.player.invulnUntil = 0;
  const boss2 = dodge.api.spawnBoss();
  boss2.x = 600;
  boss2.cooldown = 999;
  boss2.shootTimer = 0;
  boss2.action = null;
  boss2.stunUntil = 0;
  dodge.api.update(0.05);
  dodge.api.update(0.5);
  assert.equal(dodge.state.enemyShots.length, 1, '应先射出一发子弹');
  for (let i = 0; i < 40 && dodge.state.enemyShots.length > 0; i++) {
    dodge.state.player.y = 560 - 150;
    dodge.state.player.vy = 0;
    dodge.state.player.onGround = false;
    dodge.api.update(0.05);
  }
  assert.equal(dodge.state.enemyShots.length, 0, '子弹应飞出离场');
  assert.equal(dodge.state.player.hp, 100, '奶娃起跳后不应被水平子弹命中');
  assert.ok(boss2.shotsFired > 0);

  const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/css/action.css'), 'utf8');
  assert.match(css, /\.enemy-shot\.boss-shot/);
});

test('tower legend, help modal and home help document all enemy skills', () => {
  const { env } = bootTower();
  env.global.showHelp();
  const modal = env.nodes.get('modal').innerHTML;
  for (const keyword of ['敌方技能', '奶豆', '肥嘟嘟', '牛来', '豆脚', '噜噜', '橘子', '唐包', '咕咕嘎嘎', '奶康', '降维打击']) {
    assert.ok(modal.includes(keyword), `塔防帮助缺少「${keyword}」`);
  }
  const html = fs.readFileSync(path.resolve(__dirname, '..', 'src/game.html'), 'utf8');
  for (const keyword of ['每秒治疗附近友军', '附近敌人攻击 +25%', '每 4 秒为附近友军', '同行敌人加速', '投掷橘子', '降智光环', '半血后狂暴近战', '降维打击']) {
    assert.ok(html.includes(keyword), `塔防图例提示缺少「${keyword}」`);
  }
  const index = fs.readFileSync(path.resolve(__dirname, '..', 'src/index.html'), 'utf8');
  for (const keyword of ['敌方技能', '降智光环', '降维子弹', '咕咕嘎嘎']) {
    assert.ok(index.includes(keyword), `首页帮助缺少「${keyword}」`);
  }
});

test('action help documents enemy skills and updated stage rules', () => {
  const { env, api } = bootAction();
  api.showHelp();
  const overlay = env.nodes.get('overlay').innerHTML;
  for (const keyword of ['敌方机制', '豆脚', '奶豆', '肥嘟嘟', '牛来', '噜噜', '唐包', '咕咕嘎嘎', '奶康', '降维子弹', '起跳躲避']) {
    assert.ok(overlay.includes(keyword), `横版帮助缺少「${keyword}」`);
  }
  assert.ok(!overlay.includes('三段清怪'), '横版帮助不应再写死旧的三段清怪');
});
