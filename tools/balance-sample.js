'use strict';
// Compare the same simple inputs across revisions, never estimate player win rates.
// node tools/balance-sample.js 1 3 6 7 9 12   (one JSON object per run)
const { boot, createStorage } = require('../tests/helpers/browser-env');
const Store = require('../src/js/progress');
const Economy = require('../src/js/economy');
const seeds = [1234, 151, 42, 4271, 83, 51, 611, 72];

function build(level) {
  const save = createStorage();
  const p = Store.defaultProgress();
  for (let i = 1; i < level; i++) {
    Economy.settleTowerLevel(p, i, true);
    Economy.settleActionLevel(p, i);
  }
  const budget = p.milkCoin;
  const early = { egg: 1, ox: 1 };
  const mid = { egg: 3, ox: 3, tiger: 2, monkey: 2, snake: 2, dog: 2, goat: 2 };
  const late = { egg: 4, ox: 4, tiger: 4, monkey: 4, snake: 4, dragon: 3, dog: 3, pig: 3, goat: 3, horse: 3, rat: 4 };
  const target = level >= 10 ? late : level >= 5 ? mid : early;
  for (let rank = 1; rank <= 4; rank++) {
    for (const [key, goal] of Object.entries(target)) {
      if (rank > goal || !Store.isCharacterUnlocked(key, p)) continue;
      const result = Economy.buyUpgrade(p, key);
      if (!result.ok && result.reason !== 'poor') throw Error(result.reason);
    }
  }
  Store.save(Store.normalize(p), save);
  return { save, budget, cost: budget - p.milkCoin };
}

function move(api, events) {
  const s = api.state;
  if (s.status === 'upgrading') {
    const priority = ['milk', 'power', 'vamp', 'combomaster', 'breath', 'deepbreath', 'ironhead'];
    const pick = priority.find(id => s.upgradeChoices.includes(id));
    const slot = Math.max(0, s.upgradeChoices.indexOf(pick)) + 1;
    events.keydown({ code: 'Digit' + slot, preventDefault() {} });
    return;
  }
  const p = s.player;
  const enemy = s.enemies.filter(e => e.hp > 0)
    .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
  const dx = enemy ? enemy.x - p.x : s.levelPhase === 'advance' ? 300 : 0;
  api.releaseTouch(1);
  if (Math.abs(dx) > 66 || dx * p.facing < 0) api.pressTouch(dx > 0 ? 'ArrowRight' : 'ArrowLeft', 1);
  if (!enemy) return;
  function tap(key) {
    api.pressTouch(key, 2);
    api.releaseTouch(2);
  }
  if (Math.abs(dx) < 225) tap('KeyL');
  if (Math.abs(dx) < 99) tap('KeyK');
  if (Math.abs(dx) < 90) tap('KeyJ');
  if (s.shockwaves.some(w => Math.abs(w.x - p.x) < 110) ||
      s.enemyShots.some(w => Math.abs(w.x - p.x) < 100)) tap('Jump');
}

function plant(api) {
  const g = api.game;
  for (const drop of g.custards.slice()) api.collectCustard(drop.id);
  const occupied = (row, col) => g.plants.some(p => p.row === row && p.col === col);
  function place(type, row, col) {
    if (!g.cooldowns[type]) api.placeUnit(type, row, col);
  }
  const rows = [0, 1, 2, 3, 4].map(row => ({
    row,
    x: Math.min(...g.zombies.filter(z => z.row === row && !z.dying).map(z => z.x),
      g.queue[0]?.row === row ? 1250 : 2000)
  })).sort((a, b) => a.x - b.x);
  const urgent = rows.find(r => r.x < 1100 && !occupied(r.row, 2));
  if (urgent) return place('snake', urgent.row, 2);
  const egg = rows.find(r => !occupied(r.row, 0));
  if (egg) return place('egg', egg.row, 0);
  for (const col of [2, 3, 4, 1, 5, 6]) {
    const row = rows.find(r => !occupied(r.row, col));
    if (row) return place(col < 4 ? 'snake' : col === 6 ? 'ox' : 'monkey', row.row, col);
  }
}

function play(mode, level, seed) {
  const { save, cost } = build(level);
  const initial = Store.load(save).milkCoin;
  const tower = mode === 'tower';
  const events = {};
  const math = Object.create(Math);
  let random = seed;
  math.random = () => (random = (Math.imul(1664525, random) + 1013904223) >>> 0) / 4294967296;
  let now = 0;
  const { global } = boot({
    files: tower
      ? ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js']
      : ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'],
    save, search: '?mode=level&level=' + level,
    globals: { Math: math, performance: { now: () => now }, addEventListener(k, f) { events[k] = f; } }
  });
  const api = tower ? global.__nailongTower : global.__nailong;
  const s = tower ? api.game : api.state;
  s.sound = false;
  if (tower) api.startLevel(level);
  let bossTime = 0;
  let bossSeen = false;
  for (let frame = 0; frame < 30 * (tower ? 700 : 360); frame++) {
    if (tower) {
      if (s.state !== 'running') break;
      if (frame % 15 === 0) plant(api);
    } else {
      if (s.status === 'upgrading') { move(api, events); continue; }
      if (s.status !== 'playing') break;
      if (frame % 3 === 0) move(api, events);
      if (s.boss?.hp > 0) { bossTime += 1 / 30; bossSeen = true; }
    }
    now += 1000 / 30;
    api.update(1 / 30);
  }
  const progress = Store.load(save);
  return {
    mode, level, seed, cost, status: tower ? s.state : s.status, seconds: Math.round(s.time),
    kills: s.kills, reward: progress.milkCoin - initial, stars: progress.stars[mode][level] || 0,
    ...(tower ? { lost: s.lostPlants, rescues: s.autoLaughs } :
      { hp: Math.round(s.player.hp), combo: s.combo.max, bossSeconds: bossSeen ? Math.round(bossTime * 10) / 10 : null })
  };
}

if (require.main === module) {
  const levels = process.argv.slice(2).map(Number);
  for (const level of levels.length ? levels : [1, 3, 6, 7, 9, 12]) {
    if (!Number.isInteger(level) || level < 1 || level > 12) throw Error('关卡范围 1–12');
    for (const seed of seeds) {
      for (const mode of ['tower', 'action']) console.log(JSON.stringify(play(mode, level, seed)));
    }
  }
}
module.exports = { build, play };
