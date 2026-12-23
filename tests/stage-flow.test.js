'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, createStorage } = require('./helpers/browser-env');
const store = require('../src/js/progress');
const action = ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'];
const tower = ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js'];

function blocked() {
  const save = createStorage();
  store.update(p => { p.milkCoin = 100; }, save);
  const write = save.setItem;
  save.setItem = () => { throw Error('quota'); };
  return { save, restore() { save.setItem = write; } };
}

test('failed purchase returns failure and keeps balance and level', () => {
  const { save } = blocked();
  const { global, nodes } = boot({ files: ['progress.js', 'economy.js', 'upgrade.js'], save });
  assert.equal(global.upgradeCharacter('egg').ok, false);
  assert.match(nodes.get('saveError').textContent, /保存失败/);
  assert.equal(store.load(save).milkCoin, 100);
  assert.equal(store.load(save).upgrades.egg, 0);
});

for (const files of [tower, action]) {
  test(files.at(-1) + ' failed win can retry against latest wallet once', () => {
    const { save, restore } = blocked();
    const { global, nodes } = boot({ files, save });
    if (files === tower) {
      global.__nailongTower.game.sound = false;
      global.__nailongTower.startLevel(1);
      global.__nailongTower.finishGame(true);
    } else global.__nailong.winLevel();
    const panel = nodes.get(files === tower ? 'modal' : 'overlay');
    assert.match(panel.innerHTML, /保存失败/);
    assert.doesNotMatch(panel.innerHTML, /下一关|\+50/);
    restore();
    store.update(p => { p.milkCoin = 77; }, save);
    nodes.get('retrySave').click();
    nodes.get('retrySave').click();
    assert.equal(store.load(save).milkCoin, 127);
    assert.match(panel.innerHTML, /下一关/);
  });
}

test('level win links to unlocked next level only, including skipped and final levels', () => {
  for (const [level, wave, next] of [[1, 0, true], [3, 6, false], [3, 9, true], [12, 33, false]]) {
    const save = createStorage();
    store.update(p => { p.endlessBest.wave = wave; }, save);
    const { global, nodes } = boot({ files: action, save, search: '?mode=level&level=' + level });
    global.__nailong.winLevel();
    const html = nodes.get('overlay').innerHTML;
    assert.equal(html.includes('下一关'), next);
    if (next) assert.ok(html.includes('action.html?mode=level&level=' + (level + 1)));
  }
});

test('tower blur pauses once and requires explicit resume', () => {
  const events = {};
  const { global, nodes } = boot({ files: tower, globals: { addEventListener(k, fn) { events[k] = fn; } } });
  const api = global.__nailongTower;
  api.game.sound = false;
  api.startLevel(1);
  events.blur();
  events.blur();
  assert.equal(api.game.state, 'paused');
  nodes.get('resumeButton').click();
  assert.equal(api.game.state, 'running');
});

test('tower terrain follows three-level seasons without changing the board grid', () => {
  const env = boot({ files: tower });
  const api = env.global.__nailongTower;
  api.game.sound = false;
  for (const [level, season] of [[3, 'spring'], [4, 'summer'], [9, 'autumn'], [12, 'winter']]) {
    api.resetGame(true, level);
    assert.equal(env.nodes.get('board').dataset.season, season);
    assert.equal(env.nodes.get('grid').children.length, 45);
  }
});

test('shop presents owned characters before locked and confirms the purchased level', () => {
  const save = createStorage();
  store.update(p => { p.milkCoin = 50; }, save);
  const { global, nodes } = boot({ files: ['progress.js', 'economy.js', 'upgrade.js'], save });
  const cards = nodes.get('upgradeGrid').children;
  assert.ok(cards.slice(0, 4).every(card => card.innerHTML.includes('data-upgrade')));
  global.upgradeCharacter('egg');
  assert.match(nodes.get('purchaseStatus').textContent, /奶蛋.*1 级.*50 奶币/);
  assert.match(nodes.get('upgradeGrid').children.at(-13).innerHTML, /还差 100/);
});

test('tower chapter browsing previews locked waves without saving selection or granting entry', () => {
  const { global, nodes, save } = boot({ files: tower });
  const api = global.__nailongTower;
  api.game.sound = false;
  for (let page = 1; page <= 3; page++) nodes.get('trackNext').click();
  assert.match(nodes.get('trackRange').textContent, /冬日梅园/);
  global.selectLevel(12);
  assert.match(nodes.get('levelPreview').innerHTML, /disabled/);
  assert.equal(store.load(save).selectedLevel, 1);
  nodes.get('scoutButton').click();
  const panel = nodes.get('modal').innerHTML;
  assert.match(panel, /奶康/);
  assert.equal((panel.match(/class="scout-wave"/g) || []).length, 8);
  assert.equal(api.game.state, 'ready');
});

test('scouting the actual tower encounter from pause never resumes the match', () => {
  const { global, nodes } = boot({ files: tower });
  const api = global.__nailongTower;
  api.game.sound = false;
  api.startLevel(1);
  nodes.get('pauseButton').click();
  nodes.get('pauseScout').click();
  assert.match(nodes.get('modal').innerHTML, /0:16/);
  nodes.get('scoutClose').click();
  assert.equal(api.game.state, 'paused');
  assert.match(nodes.get('modal').innerHTML, /继续游戏/);
});

test('通关星级只记本关单局最佳，跳关、低星重玩与失败不污染记录', () => {
  const save = createStorage();
  store.update(p => { p.endlessBest.wave = 9; }, save);
  for (const [max, hp, best] of [[7,59,1],[8,59,2],[7,60,2],[8,60,3],[0,20,3]]) {
    const { global } = boot({ files: action, save, search: '?mode=level&level=4' });
    const api = global.__nailong;
    api.state.combo.max = max;
    api.state.player.hp = api.state.stats.maxHp * hp / 100;
    api.winLevel();
    assert.deepEqual(store.load(save).stars.action, { 4: best });
  }
  for (const [lostPlants,autoLaughs,won,best] of [[0,0,false,0],[1,1,true,1],[0,1,true,2],[1,0,true,2],[0,0,true,3],[1,1,true,3]]) {
    const { global } = boot({ files: tower, save });
    const api = global.__nailongTower;
    api.game.sound = false;
    api.startLevel(1);
    Object.assign(api.game, { lostPlants, autoLaughs });
    api.finishGame(won);
    assert.deepEqual(store.load(save).stars, { tower: best ? { 1: best } : {}, action: { 4: 3 } });
  }
});

test('奶康冲锋预告只画到场边，落地预告锁定目标，出招后清除', () => {
  const logic = require('../src/js/action-logic');
  const bounds = { min: 60, max: 1220 };
  const boss = { hp: 10, x: 100, facing: -1, action: 'charge', actionTimer: 0.25, windup: 0.5 };
  assert.deepEqual(logic.bossWarning(boss, bounds), { action: 'charge', ratio: .5, left: 60, width: 40 });
  boss.facing = 1;
  assert.equal(logic.bossWarning(boss, bounds).width, 350);
  Object.assign(boss, { action: 'slam', targetX: 850 });
  assert.equal(logic.bossWarning(boss, bounds).left, 790);
  boss.actionTimer = .5;
  assert.equal(logic.bossWarning(boss, bounds), null);
  Object.assign(boss, { action: 'shoot', actionTimer: 0, hp: 0 });
  assert.equal(logic.bossWarning(boss, bounds), null);
});

test('庭院实时预报与出兵共用行号，奶康占两行，清场后不残留上局预告', () => {
  const { global, nodes } = boot({ files: tower });
  const api = global.__nailongTower;
  api.game.sound = false;
  api.startLevel(1);
  const first = api.game.queue[0];
  assert.ok(first.row >= 0 && first.row < 5);
  assert.match(nodes.get('arrivalText').textContent, new RegExp('第 ' + (first.row + 1) + ' 行'));
  api.game.time = first.time - .01;
  api.update(.02);
  assert.equal(api.game.zombies[0].row, first.row);
  api.game.queue = [];
  api.render();
  assert.equal(nodes.get('arrivalFlag').hidden, true);
  assert.match(nodes.get('arrivalText').textContent, /最后/);
  const logic = require('../src/js/tower-logic');
  assert.equal(logic.buildQueue([{ start: 1, interval: 1, types: ['boss'] }], () => .99)[0].row, 3);
});

test('庭院首局引导跟随实际收集和种植，不强制阵容或发放资源', () => {
  const { global, nodes } = boot({ files: tower });
  const api = global.__nailongTower;
  api.game.sound = false;
  api.startLevel(1);
  const guide = nodes.get('gardenGuide');
  assert.match(guide.textContent, /收集/);
  assert.equal(api.game.custard, 0);
  for (let i = 0; i < 3; i++) {
    api.spawnCustard(500, 100);
    api.collectCustard(api.game.custards[0].id);
  }
  assert.match(guide.textContent, /选奶蛋/);
  api.placeUnit('egg', 0, 0);
  assert.match(guide.textContent, /奶蛇/);
  api.game.custard = 150;
  api.placeUnit('monkey', 1, 1);
  assert.equal(guide.hidden, true);
});

test('总静音跨模式保留，独立于音乐和游戏进度', () => {
  const save = createStorage();
  const garden = boot({ files: tower, save });
  garden.nodes.get('soundButton').click();
  const runner = boot({ files: action, save });
  assert.equal(runner.global.__nailong.state.sound, false);
  runner.nodes.get('soundButton').click();
  assert.equal(boot({ files: tower, save }).global.__nailongTower.game.sound, true);
});

test('无尽每五波换季，第 21 波轮回春天，重开恢复第一季', () => {
  const { global, nodes } = boot({ files: action, search: '?mode=endless' });
  const api = global.__nailong;
  api.state.sound = false;
  for (const [wave, season] of [[5,'spring'], [6,'summer'], [11,'autumn'], [16,'winter'], [21,'spring'], [8,'summer']]) {
    api.state.wave = wave - 1;
    api.state.intermission = .001;
    api.state.enemies = [];
    api.update(.02);
    assert.equal(nodes.get('weather').dataset.season, season);
  }
  api.resetActionGame();
  assert.equal(nodes.get('weather').dataset.season, 'spring');
});

test('贴边时远程敌人先入场再蓄力，击退到左侧也会重新入场', () => {
  for (const search of ['?mode=endless', '?mode=level&level=1']) {
    const { global } = boot({ files: action, search });
    const api = global.__nailong;
    const s = api.state;
    s.sound = false;
    s.spawnQueue = [];
    s.intermission = 99;
    const start = s.mode === 'endless' ? 0 : 1280;
    if (start) { api.startScreen(1); s.spawnQueue = []; }
    s.player.x = start + 1200;
    const elite = api.spawnEnemy('elite', start + 1390);
    for (let i = 0; i < 60; i++) api.update(1/60);
    assert.ok(elite.x < start + 1390);
    assert.equal(s.enemyShots.length, 0);
    for (let i = 0; i < 300; i++) api.update(1/60);
    assert.ok(elite.x < start + 1280);
    assert.equal(elite.state === 'windup' || elite.state === 'idle', true);
    s.player.x = start + 80;
    const spitter = api.spawnEnemy('spitter', start - 70);
    api.update(.03);
    assert.ok(spitter.x > start - 70);
  }
});

test('商店展示实际前后值，覆盖隔级生效、同类叠加、持续伤害取整及总静音', () => {
  const save = createStorage();
  store.update(p => {
    p.highestCleared = 10;
    p.milkCoin = 500;
    Object.assign(p.upgrades, { egg: 1, ox: 2, tiger: 1, rabbit: 3 });
  }, save);
  let sounds = 0;
  const { global, nodes } = boot({
    files: ['progress.js', 'economy.js', 'upgrade.js'], save,
    globals: { AudioContext: class { constructor() { sounds++; } } }
  });
  const card = key => nodes.get('upgradeGrid').children.find(c => c.innerHTML.includes('data-upgrade="' + key + '"')).innerHTML;
  assert.match(card('egg'), /2 → 2 次/);
  assert.match(card('egg'), /1 → 2 HP/);
  assert.match(card('ox'), /45 → 60%/);
  assert.match(card('snake'), /4\/2 → 4\.8\/2\.4/);
  assert.match(card('rat'), /30 → 40%/);
  global.SeasonMusic.saveSound(false);
  global.upgradeCharacter('egg');
  assert.equal(sounds, 0);
  assert.equal(store.load(save).milkCoin, 400);
});
