'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, createStorage } = require('./helpers/browser-env');
const Store = require('../src/js/progress');
const Logic = require('../src/js/tower-logic');

function tower(level) {
  const save = createStorage({ [Store.SAVE_KEY]: JSON.stringify({ highestCleared: 12 }) });
  const env = boot({ save, files: ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js'] });
  const api = env.global.__nailongTower;
  api.game.sound = false;
  api.startLevel(level);
  const g = api.game;
  g.custard = 5000;
  const cell = (row, col) => env.nodes.get('grid').children[row * 9 + col];
  const spawn = (type, row, x = 780) => {
    api.spawnZombie(type, row);
    const z = g.zombies.at(-1);
    z.x = x;
    return z;
  };
  const place = (type, row, col) => {
    g.cooldowns[type] = 0;
    assert.equal(api.placeUnit(type, row, col), true);
    return g.plants.at(-1);
  };
  return { env, api, g, cell, spawn, place };
}

test('三位守园首领只替换章末末波的一只奶豆，队列、预报与实际到场一致', () => {
  for (let level = 1; level <= 12; level++) {
    const key = { 3: 'bear', 6: 'frog', 9: 'fox' }[level];
    const waves = Logic.levelWaves(level);
    const extra = Logic.buildQueue(waves).filter(e => ['bear', 'frog', 'fox'].includes(e.type));
    assert.equal(extra.length, key ? 1 : 0);
    if (!key) continue;
    assert.equal(extra[0].type, key);
    assert.equal(extra[0].wave, waves.length - 1);
    assert.ok(Logic.enemyTypesForLevel(level).includes(key));
    const { api, g, env } = tower(level);
    g.queue = [extra[0]];
    g.time = extra[0].time - .2;
    api.render();
    assert.ok(env.nodes.get('arrivalName').textContent.includes(api.ZOMBIES[key].name));
    api.update(.25);
    api.render();
    assert.equal(g.zombies[0].type, key);
    assert.equal(g.zombies[0].row, extra[0].row);
    assert.equal(env.nodes.get('towerBossName').textContent, api.ZOMBIES[key].name);
  }
});

test('莓垄加速奶蛋与奶猪，普通格、掉落量和其他角色保留原值', () => {
  const { api, place, g, cell } = tower(2);
  const col = Logic.gardenColumn(2, 0);
  assert.ok(cell(0, col).classList.contains('season-plot'));
  const egg = place('egg', 0, col);
  const other = place('egg', 0, col + 1);
  const pig = place('pig', 1, Logic.gardenColumn(2, 1));
  api.updatePlants(3);
  assert.deepEqual(Array.from(g.custards, d => d.value), [20, 30]);
  assert.equal(egg.timer, pig.timer);
  assert.equal(other.timer, 1);
});

test('点击一行夏荷推开并减速同行，空行不消耗，种植优先，冷却跟随游戏时间', () => {
  const { g, cell, spawn, api } = tower(5);
  const a = spawn('runner', 2);
  const b = spawn('basic', 1);
  cell(3, 7).click();
  assert.equal(g.gardenReadyAt, 0);
  g.selected = 'egg';
  cell(2, 7).click();
  assert.equal(g.plants.length, 1);
  assert.equal(a.x, 780);
  cell(2, 7).click();
  assert.ok(a.x > 780 && a.slowUntil > g.time && b.x === 780);
  cell(1, 7).click();
  assert.equal(b.x, 780);
  g.time = g.gardenReadyAt;
  cell(1, 7).click();
  assert.ok(b.x > 780);
  api.resetGame(true, 5);
  assert.equal(g.gardenReadyAt, 0);
});

test('秋风初始强化第三列，可点其他列改向，暂停不能触发', () => {
  const { g, api, spawn, cell, place } = tower(8);
  spawn('basic', 1);
  const first = place('snake', 1, 2);
  const second = place('snake', 1, 4);
  api.updatePlants(.36);
  assert.ok(first.timer < second.timer);
  g.state = 'paused';
  cell(1, 4).click();
  assert.equal(g.windCol, 2);
  g.state = 'running';
  cell(1, 4).click();
  assert.equal(g.windCol, 4);
  assert.ok(cell(4, 4).classList.contains('season-plot'));
  first.timer = second.timer = 0;
  api.updatePlants(.01);
  assert.ok(first.timer > second.timer);
});

test('冬灯同一波只护一次，换波补盾且不覆盖更强的大笑盾', () => {
  const { g, place, api } = tower(10);
  api.update(.05);
  const front = place('ox', 1, 6);
  const other = place('ox', 0, 6);
  place('snake', 1, 2);
  assert.ok(front.shield > 0 && !other.shield);
  const full = front.shield;
  front.shield = 1;
  const second = place('monkey', 1, 5);
  assert.equal(front.shield, 1);
  second.shield = 230;
  g.time = g.waves[1].start;
  api.update(.05);
  assert.equal(front.shield, full);
  assert.equal(second.shield, 230);
});

test('莓罐熊预告锁定最前的格子，接住可反弹，放任则伤害守军', () => {
  for (const block of [false, true]) {
    const { api, g, cell, place, spawn } = tower(3);
    const bear = spawn('bear', 3);
    const ox = place('ox', 3, 4);
    bear.nextSkill = 0;
    api.updateZombies(.01);
    assert.deepEqual([bear.cast.row, bear.cast.col], [3, 4]);
    assert.ok(cell(3, 4).classList.contains('warn-plot'));
    if (block) cell(3, 4).click();
    g.time += 4;
    api.updateZombies(.01);
    assert.equal(ox.hp === ox.maxHp, block);
    assert.equal(bear.hp < bear.maxHp, block);
    assert.ok(!bear.cast && !cell(3, 4).classList.contains('warn-plot'));
  }
});

test('荷笠蛙蓄力时能借涌泉打断，未打断则同行敌人加速', () => {
  for (const block of [true, false]) {
    const { api, g, cell, spawn } = tower(6);
    const frog = spawn('frog', 3);
    const pal = spawn('runner', 3);
    g.gardenReadyAt = 25;
    frog.nextSkill = 0;
    api.updateZombies(.01);
    if (block) cell(3, 7).click();
    g.time += 4;
    api.updateZombies(.01);
    assert.equal(pal.hasteUntil > g.time, !block);
    assert.equal(pal.slowUntil > g.time, block);
  }
});

test('枫扇狐蓄力时可引风截击，否则会给友军套盾，倒下后清掉读条', () => {
  const { api, g, cell, spawn } = tower(9);
  const fox = spawn('fox', 2);
  const pal = spawn('runner', 1);
  fox.nextSkill = 0;
  api.updateZombies(.05);
  const { row, col } = fox.cast;
  assert.notEqual(col, g.windCol);
  cell(row, col).click();
  assert.equal(g.windCol, col);
  assert.ok(!fox.cast && !pal.shield);
  g.time = fox.nextSkill + .01;
  api.updateZombies(.05);
  g.time += 4;
  api.updateZombies(.05);
  assert.ok(pal.shield > 0);
  g.time = fox.nextSkill + .01;
  api.updateZombies(.05);
  const target = cell(fox.cast.row, fox.cast.col);
  api.damageZombie(fox, 10000);
  assert.ok(!target.classList.contains('warn-plot'));
});

test('三位守园首领不会被一次大笑清空，普通敌人仍会倒下', () => {
  for (const [level, type] of [[3, 'bear'], [6, 'frog'], [9, 'fox']]) {
    const { g, spawn } = tower(level);
    const boss = spawn(type, 2);
    const ally = spawn('basic', 2);
    g.babies[2].element.click();
    assert.ok(boss.hp > 0 && boss.hp < boss.maxHp);
    assert.ok(ally.dying);
  }
});

test('决战援军至多三队，后续召唤位改为寒潮，点灯反制会削弱奶康并给两行补盾', () => {
  const { g, api, spawn, cell, place } = tower(12);
  const boss = spawn('boss', 2, 925);
  const front = place('ox', 2, 5);
  const ally = place('ox', 3, 5);
  front.shield = ally.shield = 0;
  const before = g.total;
  for (const skillCount of [0, 3, 6, 9]) {
    boss.skillCount = skillCount;
    boss.nextSkill = 0;
    api.updateZombies(.01);
  }
  assert.equal(g.total - before, 6);
  assert.ok(boss.cast && [2,3].includes(boss.cast.row) && [2,5].includes(boss.cast.col));
  cell(boss.cast.row, boss.cast.col).click();
  assert.ok(boss.hp < boss.maxHp && !boss.cast);
  assert.ok(front.shield && ally.shield);
  assert.equal(g.total - before, 6);
});

test('错过终章寒潮只短暂冻结预告行，跳到下一波不会重复出招', () => {
  const { g, api, spawn, place } = tower(12);
  const boss = spawn('boss', 1, 959);
  boss.skillCount = 2;
  boss.nextSkill = 0;
  api.updateZombies(.01);
  const row = boss.cast.row;
  const frozen = place('snake', row, 2);
  const normal = place('snake', row === 1 ? 2 : 1, 2);
  g.time = boss.cast.at + .1;
  api.updateZombies(.01);
  assert.ok(!boss.cast && boss.nextSkill > g.time);
  const before = frozen.timer;
  api.updatePlants(.1);
  assert.equal(frozen.timer, before);
  assert.ok(normal.timer < before);
  g.time += 5;
  api.updatePlants(.1);
  assert.ok(frozen.timer < before);
});

test('首领红圈优先于点选种植和铲除，反击保留手牌且不花奶黄', () => {
  for (const selected of ['shovel', 'snake']) {
    const { api, g, cell, place, spawn } = tower(3);
    const ox = place('ox', 3, 4);
    const bear = spawn('bear', 3);
    bear.nextSkill = 0;
    api.updateZombies(.01);
    const before = g.custard;
    g.selected = selected;
    g.state = 'paused';
    cell(3, 4).click();
    assert.ok(bear.cast && bear.hp === bear.maxHp);
    g.state = 'running';
    cell(3, 4).click();
    assert.ok(!bear.cast && bear.hp < bear.maxHp);
    assert.equal(g.selected, selected);
    assert.equal(g.custard, before);
    assert.deepEqual(Array.from(g.plants), [ox]);
  }
});

test('失守复盘指出突破者、行号和本章操作，不带入下一次守护', () => {
  const { api, g, env, spawn } = tower(6);
  const z = spawn('frog', 2, 10);
  g.babies.forEach(baby => { baby.usesLeft = 0; });
  api.updateZombies(.05);
  assert.equal(g.state, 'lost');
  const html = env.nodes.get('modal').innerHTML;
  assert.ok(html.includes('第 3 行') && html.includes(api.ZOMBIES[z.type].name));
  assert.ok(html.includes('荷花'));
  api.startLevel(6);
  assert.equal(g.state, 'running');
});

test('灯格射手在本行无敌人时即可斜射支援奶康，仍受距离、同行敌人与冰冻限制', () => {
  const { g, api, env, place, spawn } = tower(12);
  g.queue = [];
  const boss = spawn('boss', 0, 870);
  const pal = spawn('basic', 4);
  const lit = place('snake', 4, 2);
  place('monkey', 3, 1);
  place('dragon', 3, 2);
  place('tiger', 2, 5);
  for (const plant of g.plants) plant.timer = 0;
  api.updateZombies(.01);
  api.updatePlants(.01);
  assert.equal(g.projectiles.length, 1);
  assert.equal(g.projectiles[0].guided, false, '本行仍有敌人时优先打同行敌人而非跨行');
  assert.equal(g.projectiles[0].targetId, pal.id);
  g.projectiles = [];

  pal.dying = true;
  lit.frozenUntil = g.time + 1;
  api.updateZombies(.01);
  api.updatePlants(.01);
  assert.equal(g.projectiles.length, 0, '冰冻时不能开火');

  boss.squads = 3;
  api.updateZombies(.01);
  g.time += 2;
  lit.timer = 0;
  api.updatePlants(.01);
  api.render();
  assert.match(env.nodes.get('bossPhase').textContent, /灯格/);
  assert.equal(g.projectiles.length, 1);
  const shot = g.projectiles[0];
  assert.equal(shot.guided, true, '本行无敌人时转为跨行支援奶康');
  assert.equal(shot.targetId, boss.id);
  const y = shot.y;
  api.updateProjectiles(.2);
  assert.ok(shot.y < y);
  const hp = boss.hp;
  for (let i = 0; i < 30; i++) api.updateProjectiles(.1);
  assert.ok(boss.hp < hp && boss.poisonUntil > g.time);
  assert.equal(g.projectiles.length, 0);
});
