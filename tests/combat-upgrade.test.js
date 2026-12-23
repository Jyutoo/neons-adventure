'use strict';
/**
 * 结算级强化测试：启动真实塔防 / 横版页面，实际打出攻击后断言敌人掉血、
 * 冷却或护盾变化，而不是只比较配置字段。
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ProgressStore = require('../src/js/progress.js');
const { boot, createStorage } = require('./helpers/browser-env');

const ACTION_FILES = ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'];
const TOWER_FILES = ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js'];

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


function bootTower(upgrades = {}, extra = {}) {
  const env = boot({
    files: TOWER_FILES,
    save: seedSave({ highestCleared: 10, selectedLevel: 1, upgrades, ...extra })
  });
  const api = env.global.__nailongTower;
  api.game.sound = false;
  api.startLevel(1);
  api.spawnCustard(300, 150, false, 500);
  api.collectCustard(api.game.custards.at(-1).id);
  return { env, api, game: api.game };
}

function addEnemy(api, row, x, hp = 10000) {
  api.spawnZombie('basic', row);
  const zombie = api.game.zombies.at(-1);
  zombie.x = x;
  zombie.hp = hp;
  zombie.maxHp = hp;
  return zombie;
}

test('Mode A attack upgrades multiply plant direct damage (tiger)', () => {
  const base = bootTower();
  assert.equal(base.api.placeUnit('tiger', 0, 2), true);
  const basePlant = base.game.plants.at(-1);
  const baseZombie = addEnemy(base.api, 0, basePlant.x + 50);
  base.api.updatePlants(0.5);
  const baseDamage = 10000 - baseZombie.hp;
  assert.equal(baseDamage, 62, '基准奶虎伤害');

  const strong = bootTower({ ox: 7, tiger: 7, monkey: 7 });
  assert.equal(strong.api.applyModeAUpgrades().babyDamageMul.toFixed(2), '4.15');
  assert.equal(strong.api.placeUnit('tiger', 0, 2), true);
  const strongPlant = strong.game.plants.at(-1);
  const strongZombie = addEnemy(strong.api, 0, strongPlant.x + 50);
  strong.api.updatePlants(0.5);
  closeTo(10000 - strongZombie.hp, 62 * 4.15, 0.05, '模式A 植物直接攻击应吃攻击力倍率');
});

test('Mode A dragon fire applies burn that scales with DoT upgrades', () => {
  const weak = bootTower();
  assert.equal(weak.api.placeUnit('dragon', 0, 1), true);
  const weakPlant = weak.game.plants.at(-1);
  const weakZombie = addEnemy(weak.api, 0, weakPlant.x + 160);
  weak.api.updatePlants(0.5);
  assert.equal(weak.game.projectiles.length, 1, '奶龙应发射火球');
  weak.api.updateProjectiles(0.5);
  const weakDirect = 10000 - weakZombie.hp;
  assert.equal(weakDirect, 48, '基准火球直伤');
  assert.ok(weakZombie.burnUntil > weak.game.time, '火球命中应附加灼烧');
  weak.game.time += 0.5;
  weak.api.updateZombies(0.01);
  assert.equal(10000 - weakZombie.hp - weakDirect, 2, '基础灼烧每 0.5 秒 2 点');

  const strong = bootTower({ snake: 7, dragon: 7 });
  assert.equal(strong.api.applyModeAUpgrades().babyDotMul.toFixed(2), '3.80');
  assert.equal(strong.api.placeUnit('dragon', 0, 1), true);
  const strongPlant = strong.game.plants.at(-1);
  const strongZombie = addEnemy(strong.api, 0, strongPlant.x + 160);
  strong.api.updatePlants(0.5);
  strong.api.updateProjectiles(0.5);
  const strongDirect = 10000 - strongZombie.hp;
  assert.equal(strongDirect, 48, '毒伤升级不应改动火球直伤');
  assert.ok(strongZombie.burnUntil > strong.game.time, '奶龙仍需附加灼烧');
  strong.game.time += 0.5;
  strong.api.updateZombies(0.01);
  closeTo(10000 - strongZombie.hp - strongDirect, 7, 0.01,
    '奶龙灼烧应吃 +持续伤害 倍率（floor(2 * 3.8) = 7）');
});


test('Mode A heals plants periodically instead of waiting for a laugh trigger', () => {
  const { api, game } = bootTower({ goat: 1, horse: 1 });
  const effects = api.applyModeAUpgrades();
  assert.equal(effects.babyHealPerPulse, 20, '每级 +10HP，两角色各 1 级 = 20');
  assert.equal(api.placeUnit('tiger', 0, 2), true);
  const plant = game.plants.at(-1);
  plant.hp = plant.maxHp - 100;

  assert.equal(game.healTimer, 5, '开局首次周期治疗在 5 秒后');
  api.updatePlants(4.9);
  assert.equal(plant.hp, plant.maxHp - 100, '周期未到不应回血');

  api.updatePlants(0.2);
  assert.equal(plant.hp, plant.maxHp - 80, '5 秒到点应回复 20 点');

  api.updatePlants(4);
  assert.equal(plant.hp, plant.maxHp - 80, '下一周期前不应连续回血');
  api.updatePlants(1.1);
  assert.equal(plant.hp, plant.maxHp - 60, '再过 5 秒再次回复 20 点');

  const plain = bootTower();
  assert.equal(plain.api.applyModeAUpgrades().babyHealPerPulse, 0);
  assert.equal(plain.api.placeUnit('tiger', 0, 2), true);
  const plainPlant = plain.game.plants.at(-1);
  plainPlant.hp = plainPlant.maxHp - 50;
  plain.api.updatePlants(5.1);
  assert.equal(plainPlant.hp, plainPlant.maxHp - 50, '无回血强化时不应回血');
});


test('Mode A shield from dog/pig is capped instead of stacking past its listed value', () => {
  const { api, game } = bootTower({ dog: 1, pig: 1, egg: 1 });
  assert.equal(api.applyModeAUpgrades().babyShieldPerUse, 40, '奶狗 1 + 奶猪 1 = 40 护盾上限');
  assert.equal(api.placeUnit('egg', 0, 1), true);
  const plant = game.plants.at(-1);
  assert.equal(plant.shield || 0, 0);

  api.spawnZombie('basic', 0);
  const baby = game.babies[0];
  baby.element.click();
  assert.equal(plant.shield, 40, '奶娃大笑给同行植物套上 40 护盾');

  game.time += 11;
  api.spawnZombie('basic', 0);
  api.render();
  baby.element.click();
  assert.equal(plant.shield, 40, '再次大笑不能无限叠加超过 40 上限（旧实现会到 80）');
});


test('Mode B shield is an independent absorbing bar instead of bonus max HP', () => {
  const { api, state } = bootAction({ dog: 7, pig: 7 });
  const player = state.player;
  assert.equal(state.stats.maxHp, 120, '盾牌升级不再改动最大生命');
  assert.equal(player.maxHpBase, 120);
  assert.equal(player.hp, 120);
  assert.equal(player.maxShield, 420, '奶狗 7 + 奶猪 7 = 420 护盾');
  assert.equal(player.shield, 420);

  api.hurtPlayer(100);
  assert.equal(player.hp, 120, '护盾完全吸收时生命不变');
  assert.equal(player.shield, 320, '护盾独立扣减');

  state.time = player.invulnUntil + 1;
  api.hurtPlayer(350);
  assert.equal(player.shield, 0, '护盾被击破');
  closeTo(player.hp, 90, 1e-9, '溢出 30 点伤害才扣到生命');
});


test('upgrade cards and tower help describe the real wired effects', () => {
  const env = boot({
    files: ['progress.js', 'economy.js', 'upgrade.js'],
    save: seedSave({})
  });
  const cards = env.document.getElementById('upgradeGrid').children.map(card => card.innerHTML).join('\n');
  for (const phrase of ['全队攻击力', '蛇毒伤害', '灼烧伤害', '同行回血', '0 → 10 HP/5秒', '同行护盾', '独立护盾', '技能冷却']) {
    assert.ok(cards.includes(phrase), `强化卡片文案缺少「${phrase}」`);
  }
  const desc = env.document.getElementById('milkCoinBalance');
  assert.ok(desc, '强化页余额元素仍存在');

  const tower = boot({ files: TOWER_FILES, save: seedSave({ highestCleared: 1, selectedLevel: 1 }) });
  const api = tower.global.__nailongTower;
  api.game.sound = false;
  tower.global.showHelp();
  const help = tower.document.getElementById('modal').innerHTML;
  for (const phrase of ['普通敌人会被直接笑倒', '唐包与奶康', '59%', '33%', '5 秒', '护盾']) {
    assert.ok(help.includes(phrase), `塔防帮助缺少「${phrase}」`);
  }
});


test('Mode A snake shot applies poison ticks and uses venom-colored visuals', () => {
  const { api, game } = bootTower();
  assert.equal(api.placeUnit('snake', 0, 1), true);
  const plant = game.plants.at(-1);
  const zombie = addEnemy(api, 0, plant.x + 160);
  api.updatePlants(0.5);
  assert.equal(game.projectiles.length, 1);
  assert.equal(game.projectiles[0].poison, true);
  api.updateProjectiles(0.5);
  assert.equal(10000 - zombie.hp, 16, '毒液直伤 16');
  assert.equal(zombie.poisonUntil, game.time + 4, '命中应挂 4 秒中毒状态');
  game.time += 0.5;
  api.updateZombies(0.01);
  assert.equal(10000 - zombie.hp, 20, '中毒每 0.5 秒跳 4 点伤害');

  const root = path.resolve(__dirname, '..');
  const css = fs.readFileSync(path.join(root, 'src/css/styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'src/js/game.js'), 'utf8');
  const globRule = css.match(/\.projectile\.glob\s*\{[^}]*\}/)?.[0] || '';
  assert.match(globRule, /#8a3fc0|#4c1d6e/i, '毒液弹体应使用紫色系而非黄绿色');
  assert.doesNotMatch(globRule, /#c4ee72|#609d3e/i, '不能再沿用旧绿色光球');
  assert.match(css, /\.zombie\.poisoned/, '中毒敌人应有专属状态样式');
  assert.match(css, /\.poison-burst/, '命中应有毒爆特效样式');
  assert.match(js, /classList\.toggle\('poisoned', zombie\.poisonUntil > game\.time\)/);
});


test('Mode A monkey throws one seed per target for up to two targets in its row', () => {
  const { api, game } = bootTower();
  assert.equal(api.placeUnit('monkey', 0, 1), true);
  const plant = game.plants.at(-1);

  const first = addEnemy(api, 0, plant.x + 150);
  const second = addEnemy(api, 0, plant.x + 210);
  api.updatePlants(0.5);
  assert.equal(game.projectiles.length, 2, '同行有 2 个敌人时各投 1 颗果核');
  assert.notEqual(game.projectiles[0].targetId, game.projectiles[1].targetId,
    '两颗果核应分别锁定不同目标，而不是同一目标两发');
  assert.equal(game.projectiles[0].kind, 'seed');
  api.updateProjectiles(0.5);
  assert.equal(10000 - first.hp, 24);
  assert.equal(10000 - second.hp, 24);

  const single = bootTower();
  assert.equal(single.api.placeUnit('monkey', 0, 1), true);
  const onlyPlant = single.game.plants.at(-1);
  addEnemy(single.api, 0, onlyPlant.x + 150);
  single.api.updatePlants(0.5);
  assert.equal(single.game.projectiles.length, 1, '同行只有 1 个目标时只投 1 颗');

  const root = path.resolve(__dirname, '..');
  const css = fs.readFileSync(path.join(root, 'src/css/styles.css'), 'utf8');
  const seedRule = css.match(/\.projectile\.seed\s*\{[^}]*\}/)?.[0] || '';
  assert.match(seedRule, /#8a5a2b|#6f451f/i, '果核应为棕色系');
  assert.doesNotMatch(seedRule, /#fff0a5/, '不应再是奶黄色发光球');
  const towerData = fs.readFileSync(path.join(root, 'src/js/tower-data.js'), 'utf8');
  assert.match(towerData, /本行有 2 个目标时同时各投 1 颗/);
});


test('Mode B L skill is a sonic wave with a resonance status instead of fire breath', () => {
  const { api, state } = bootAction();
  const enemy = api.spawnEnemy('basic', state.player.x + 80);
  enemy.hp = 10000;
  enemy.maxHp = 10000;
  state.player.action = 'fire';
  state.player.actionTimer = 0;
  state.player.hitResolved = false;
  api.update(0.25);

  assert.equal(10000 - enemy.hp, 45, '音波直接命中伤害');
  assert.ok(enemy.resonanceUntil > state.time, '命中应附加震荡状态');
  assert.equal(enemy.burnUntil, undefined, '不应再使用灼烧字段');
  const beforeTick = enemy.hp;
  state.hitstop = 0;
  state.time += 1;
  api.update(0.01);
  assert.equal(beforeTick - enemy.hp, 3, '震荡每秒持续伤害 3 点');

  const root = path.resolve(__dirname, '..');
  const css = fs.readFileSync(path.join(root, 'src/css/action.css'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'src/js/action.js'), 'utf8');
  const data = fs.readFileSync(path.join(root, 'src/js/action-data.js'), 'utf8');
  assert.match(css, /\.sound-wave/, '应有音波视觉样式');
  assert.match(css, /\.enemy\.resonating/, '震荡状态应有可见样式');
  assert.doesNotMatch(css, /\.fire-breath/, '不应再保留火焰喷吐样式');
  assert.match(js, /resolveSoundWave/);
  assert.doesNotMatch(js, /fire-breath/);
  assert.match(data, /resonanceDps/);
});
