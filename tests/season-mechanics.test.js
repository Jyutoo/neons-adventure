'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, createStorage } = require('./helpers/browser-env');
const Store = require('../src/js/progress');
const DATA = require('../src/js/action-data');
const Logic = require('../src/js/action-logic');
const GameAudio = require('../src/js/audio.js');

const SRC = path.resolve(__dirname, '..', 'src');
const TOWER_FILES = ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'audio.js', 'game.js'];
const ACTION_FILES = ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'audio.js', 'action.js'];

function save(overrides = {}) {
  return createStorage({ [Store.SAVE_KEY]: JSON.stringify({ ...Store.defaultProgress(), ...overrides }) });
}

function bootTower(overrides = {}) {
  const env = boot({ files: TOWER_FILES, save: save(overrides) });
  const api = env.global.__nailongTower;
  api.game.sound = false;
  return { env, api, game: api.game };
}

function bootAction(search = '?mode=endless', overrides = {}) {
  const env = boot({ files: ACTION_FILES, search, save: save(overrides) });
  const api = env.global.__nailong;
  const state = api.state;
  state.sound = false;
  state.spawnQueue = [];
  state.enemies = [];
  state.intermission = 9999;
  return { env, api, state, p: state.player };
}

function bootWithKeys(...picks) {
  const events = {};
  const env = boot({
    files: ACTION_FILES,
    search: '?mode=endless',
    save: save(),
    globals: { addEventListener(key, fn) { if (key === 'keydown') events.keydown = fn; } }
  });
  const api = env.global.__nailong;
  const s = api.state;
  s.sound = false;
  s.spawnQueue = [];
  s.enemies = [];
  s.intermission = 9999;
  function key(code) { events.keydown({ code, preventDefault() {}, stopPropagation() {} }); }
  for (const pick of picks) {
    s.status = 'upgrading';
    s.pendingLevelUps = 1;
    s.upgradeChoices = [pick];
    key('Digit1');
  }
  return { env, api, s, p: s.player, key };
}

function fakeAudio() {
  const counts = { oscillators: 0, sources: 0, noise: 0 };
  function param() {
    return {
      setValueAtTime() {},
      exponentialRampToValueAtTime(v) { assert.ok(v > 0); }
    };
  }
  const ctx = {
    currentTime: 1, state: 'running', sampleRate: 8000, destination: {},
    createGain() { return { gain: param(), connect(dest) { return dest; } }; },
    createOscillator() {
      counts.oscillators++;
      return { frequency: param(), connect(dest) { return dest; }, start() {}, stop() {} };
    },
    createBuffer(channels, length) {
      return { getChannelData() { return new Float32Array(length); } };
    },
    createBufferSource() {
      counts.sources++; counts.noise++;
      return { buffer: null, connect(dest) { return dest; }, start() {}, stop() {} };
    },
    createBiquadFilter() {
      return { frequency: param(), Q: { value: 0 }, connect(dest) { return dest; } };
    }
  };
  return { ctx, counts };
}

function placeTower(api, game, key, row, col) {
  game.cooldowns[key] = 0;
  assert.equal(api.placeUnit(key, row, col), true);
  return game.plants.at(-1);
}

test('P1 音效模块：两模式共用 audio.js，页面加载顺序正确，打击音包含噪声与音高层', () => {
  const html = fs.readFileSync(path.join(SRC, 'action.html'), 'utf8');
  const gameHtml = fs.readFileSync(path.join(SRC, 'game.html'), 'utf8');
  assert.ok(html.indexOf('js/audio.js') > 0 && html.indexOf('js/audio.js') < html.indexOf('js/action.js'));
  assert.ok(gameHtml.indexOf('js/audio.js') > 0 && gameHtml.indexOf('js/audio.js') < gameHtml.indexOf('js/game.js'));
  const actionSrc = fs.readFileSync(path.join(SRC, 'js/action.js'), 'utf8');
  const gameSrc = fs.readFileSync(path.join(SRC, 'js/game.js'), 'utf8');
  assert.ok(actionSrc.includes('window.GameAudio') && gameSrc.includes('window.GameAudio'));
  assert.ok(!actionSrc.includes('createOscillator()') && !gameSrc.includes('createOscillator()'), '两模式不应再各自维护合成器');
  for (const name of ['swing', 'hit', 'hit-heavy', 'heavy', 'fire', 'dash', 'shield', 'ice', 'landing', 'jump', 'boss', 'tiger', 'bark', 'win']) {
    assert.equal(GameAudio.has(name), true, `缺少音效 ${name}`);
  }
  const { ctx, counts } = fakeAudio();
  assert.equal(GameAudio.play('hit', ctx), true);
  assert.ok(counts.oscillators >= 2 && counts.sources >= 1, '普通命中应叠加噪声与两层音高');
  const before = counts.oscillators + counts.sources;
  assert.equal(GameAudio.play('fire', ctx), true);
  assert.ok(counts.oscillators + counts.sources > before + 2, '音效应有分层');
});

test('P1 冲刺取消后摇：命中后可按冲刺取消，未命中/前摇中不能取消', () => {
  const { api, p, state } = bootAction();
  p.x = 300;
  const enemy = api.spawnEnemy('bucket', p.x + 60);
  enemy.cfg = { ...enemy.cfg, speed: 0 };
  enemy.hp = enemy.maxHp = 1000;
  api.tryHeavy();
  api.update(0.05);
  p.dashReadyAt = 0;
  api.tryDash();
  assert.equal(p.action, 'heavy', '重击前摇未命中时不能取消');
  api.update(DATA.player.heavy.windup);
  assert.equal(p.hitResolved, true);
  assert.ok(enemy.hp < 1000);
  p.dashReadyAt = 0;
  api.tryDash();
  assert.equal(p.action, 'dash', '命中后可用冲刺取消后摇');

  const second = bootAction();
  second.p.x = 300;
  const target = second.api.spawnEnemy('bucket', 460);
  target.cfg = { ...target.cfg, speed: 0 };
  second.api.tryAttack();
  second.api.update(DATA.player.combo[0].windup);
  assert.equal(second.p.hitResolved, true);
  assert.equal(target.hp, target.maxHp, '挥拳未命中');
  second.p.dashReadyAt = 0;
  second.api.tryDash();
  assert.equal(second.p.action, 'dash', '有 hitResolved 标记时可取消攻击后摇（含空挥）');
});

test('P1 空中攻击：上升段按 J 为短前冲轻拳，下落段按 J 才触发跳劈', () => {
  const rising = bootAction();
  const rp = rising.p;
  rp.x = 300;
  rp.onGround = false;
  rp.y = DATA.arena.groundY - 160;
  rp.vy = -320;
  rp.jumps = 1;
  rising.api.tryAttack();
  assert.equal(rp.action, 'attack');
  assert.equal(rp.airAttack, true);
  assert.notEqual(rp.action, 'dive');
  rising.api.update(0.03);
  assert.ok(rp.vy < 0, '上升段轻拳不强制下坠');
  assert.ok(rp.x > 300, '轻拳带短前冲');
  assert.ok(rp.x < 330, '前冲距离有限');

  const falling = bootAction();
  const fp = falling.p;
  fp.onGround = false;
  fp.y = DATA.arena.groundY - 160;
  fp.vy = 180;
  fp.jumps = 1;
  falling.api.tryAttack();
  assert.equal(fp.action, 'dive');
  assert.ok(fp.vy >= 420, '下落段仍为下坠跳劈');
});

test('P1 连击阶梯：10 连击起直接伤害 +10%，25 连击起 +20%，DoT 不吃连击', () => {
  for (const [count, mul] of [[0, 1], [10, 1.1], [25, 1.2]]) {
    const { api, p, state } = bootAction();
    p.x = 300;
    const enemy = api.spawnEnemy('bucket', p.x + 60);
    enemy.cfg = { ...enemy.cfg, speed: 0 };
    enemy.hp = enemy.maxHp = 1000;
    state.combo.count = count;
    api.tryAttack();
    api.update(DATA.player.combo[0].windup);
    const expected = DATA.player.combo[0].damage * mul;
    assert.ok(Math.abs((1000 - enemy.hp) - expected) < 1e-6, `连击 ${count} 应造成 ${expected}`);
  }
  const dot = bootAction();
  const d = dot.api.spawnEnemy('bucket', 700);
  d.hp = d.maxHp = 1000;
  dot.state.combo.count = 25;
  dot.api.damageEnemy(d, 10, 0, 1, true);
  assert.equal(1000 - d.hp, 10, '持续伤害不乘连击倍率');
});

test('P2 新增强化卡：护盾、暴击、破盾、首领克星、共振易伤均真实生效', () => {
  const ids = DATA.upgrades.map(u => u.id);
  for (const id of ['bubble', 'crit', 'pierce', 'bossbane', 'resonance']) assert.ok(ids.includes(id), `缺少 ${id}`);
  assert.equal(DATA.upgrades.find(u => u.id === 'power').apply.attackDamageMul, 1.15, '重拳回调为 +15%');
  assert.deepEqual(DATA.synergies.map(s => s.id).filter(id => ['bulwark', 'executioner', 'echoing'].includes(id)).sort(),
    ['bulwark', 'echoing', 'executioner']);

  const bubble = bootWithKeys('bubble');
  assert.equal(bubble.p.maxShield, 35);
  assert.equal(bubble.p.shield, 35);
  bubble.api.state.status = 'upgrading';
  bubble.api.state.pendingLevelUps = 1;
  bubble.api.state.upgradeChoices = ['bubble'];
  bubble.key('Digit1');
  assert.equal(bubble.p.maxShield, 70, '护体奶泡可叠加');

  const crit = bootWithKeys('crit');
  assert.equal(crit.s.stats.critChance, 0.2);
  crit.p.x = 300;
  const enemy = crit.api.spawnEnemy('bucket', 360);
  enemy.cfg = { ...enemy.cfg, speed: 0 };
  enemy.hp = enemy.maxHp = 1000;
  crit.s.stats.critChance = 1;
  crit.api.tryAttack();
  crit.api.update(DATA.player.combo[0].windup);
  assert.ok(Math.abs((1000 - enemy.hp) - DATA.player.combo[0].damage * 1.6) < 1e-6, '暴击造成 160% 伤害');

  const pierce = bootWithKeys('pierce');
  pierce.p.x = 300;
  const shielded = pierce.api.spawnEnemy('bucket', 360);
  shielded.cfg = { ...shielded.cfg, speed: 0 };
  shielded.hp = shielded.maxHp = 1000;
  shielded.shield = shielded.maxShield = 100;
  pierce.api.tryAttack();
  pierce.api.update(DATA.player.combo[0].windup);
  assert.ok(Math.abs(shielded.shield - (100 - DATA.player.combo[0].damage * 1.6)) < 1e-6, '破盾专精 +60%');

  const bane = bootWithKeys('bossbane');
  bane.p.x = 300;
  const elite = bane.api.spawnEnemy('elite', 360);
  elite.cfg = { ...elite.cfg, speed: 0 };
  elite.hp = elite.maxHp = 1000;
  bane.api.tryAttack();
  bane.api.update(DATA.player.combo[0].windup);
  assert.ok(Math.abs((1000 - elite.hp) - DATA.player.combo[0].damage * 1.25) < 1e-6, '首领克星 +25%');

  const resonance = bootWithKeys('resonance');
  resonance.p.x = 300;
  const marked = resonance.api.spawnEnemy('bucket', 360);
  marked.cfg = { ...marked.cfg, speed: 0 };
  marked.hp = marked.maxHp = 1000;
  marked.resonanceUntil = resonance.s.time + 2;
  marked.resonanceTick = resonance.s.time + 1;
  resonance.api.tryAttack();
  resonance.api.update(DATA.player.combo[0].windup);
  assert.ok(Math.abs((1000 - marked.hp) - DATA.player.combo[0].damage * 1.15) < 1e-6, '共振易伤 +15%');
});

test('P2 新搭配：奶泡壁垒、破阵合击、余音绕梁触发并生效', () => {
  const bulwark = bootWithKeys('bubble', 'milk');
  assert.equal(bulwark.p.maxShield, 35 + 40, '奶泡壁垒额外 +40 上限');

  const exec = bootWithKeys('pierce', 'bossbane');
  assert.ok(exec.s.synergies.has('executioner'));
  assert.ok(Math.abs(exec.s.stats.shieldBreakMul - 1.6 * 1.2) < 1e-9);
  assert.ok(Math.abs(exec.s.stats.bossDamageMul - 1.25 * 1.2) < 1e-9);

  const echoing = bootWithKeys('resonance', 'breath');
  echoing.p.x = 300;
  const enemy = echoing.api.spawnEnemy('bucket', 430);
  enemy.cfg = { ...enemy.cfg, speed: 0 };
  enemy.hp = enemy.maxHp = 2000;
  echoing.api.tryFire();
  echoing.api.update(DATA.player.fire.windup + 0.01);
  assert.ok(echoing.s.synergies.has('echoing'));
  assert.ok(Math.abs((enemy.resonanceUntil - echoing.s.time) - (DATA.player.fire.resonanceSeconds + 1.5)) < 0.05,
    '共振持续时间 +1.5 秒');
});

test('P2 升级弹窗不硬断动作：收招后弹出，最长延迟 0.6 秒；顶部标签显示短名', () => {
  const first = bootAction();
  first.state.level = 1;
  first.state.xp = 0;
  first.state.player.action = 'attack';
  first.state.player.comboIndex = 0;
  first.state.player.actionTotal = 0.5;
  first.state.player.actionTimer = 0;
  first.state.player.hitResolved = true;
  first.api.gainXp(Logic.xpToNext(1));
  assert.equal(first.state.status, 'playing', '升级不立即打断挥拳');
  assert.equal(first.state.pendingLevelUps, 1);
  assert.ok(first.state.upgradeDeadline > first.state.time);
  first.api.update(0.2);
  assert.equal(first.state.status, 'playing');
  first.api.update(0.31);
  assert.equal(first.state.status, 'upgrading', '动作结束后弹出升级');
  assert.equal(first.state.pendingLevelUps, 1);

  const second = bootAction();
  second.p.onGround = false;
  second.p.y = DATA.arena.groundY - 300;
  second.p.vy = -200;
  second.p.action = 'dive';
  second.api.gainXp(Logic.xpToNext(1));
  assert.equal(second.state.status, 'playing');
  second.api.update(0.61);
  assert.equal(second.state.status, 'upgrading', '动作超过 0.6 秒时按上限弹出');

  const chips = bootWithKeys('power', 'bubble');
  assert.match(chips.env.nodes.get('upgradeChips').innerHTML, /class="chip-name">重拳/);
  assert.match(chips.env.nodes.get('upgradeChips').innerHTML, /class="chip-name">护盾/);
});

test('P1 庭院弱势单位：奶狗撕咬减速 3 秒，羊/马可击退啃咬中的非 Boss，奶鸡 90 奶黄', () => {
  const { api, game } = bootTower({ highestCleared: 12 });
  api.startLevel(1);
  game.queue = [];
  game.waves = [];
  game.zombies = [];
  game.custard = 5000;
  const dog = placeTower(api, game, 'dog', 0, 2);
  api.spawnZombie('basic', 0);
  const z = game.zombies.at(-1);
  z.x = dog.x + 60;
  z.hp = z.maxHp = 1000;
  dog.timer = 0;
  api.updatePlants(0.01);
  assert.equal(1000 - z.hp, 30, '撕裂 30 伤害');
  assert.ok(z.slowUntil >= game.time + 2.99, '撕咬附加 3 秒减速');

  const second = bootTower({ highestCleared: 12 });
  second.api.startLevel(1);
  second.game.queue = [];
  second.game.waves = [];
  second.game.zombies = [];
  second.game.custard = 5000;
  const ox = placeTower(second.api, second.game, 'ox', 0, 4);
  const goat = placeTower(second.api, second.game, 'goat', 0, 3);
  second.api.spawnZombie('basic', 0);
  const eater = second.game.zombies.at(-1);
  eater.x = ox.x + 30;
  eater.hp = eater.maxHp = 1000;
  second.api.updateZombies(0.01);
  assert.equal(eater.eating, true, '敌人正在啃咬奶牛');
  const before = eater.x;
  goat.timer = 0;
  second.api.updatePlants(0.01);
  assert.ok(eater.x > before, '奶羊应击退啃咬中的敌人');
  assert.equal(eater.eating, false, '击退后打断啃咬');
  assert.ok(eater.knockbackGraceUntil >= second.game.time + 3.99, '仍保留 4 秒击退抗性');

  const third = bootTower({ highestCleared: 12 });
  third.api.startLevel(1);
  third.game.queue = [];
  third.game.waves = [];
  third.game.zombies = [];
  third.game.custard = 90;
  assert.equal(third.api.placeUnit('rooster', 0, 0), true, '奶鸡 90 奶黄即可放置');
  assert.equal(third.game.custard, 0);
});

test('P1 塔防奶豆软限：同目标 1 秒内前两只全额、第 3 只起 50% 衰减', () => {
  const { api, game } = bootTower({ highestCleared: 12 });
  api.startLevel(1);
  game.queue = [];
  game.waves = [];
  game.zombies = [];
  game.time = 0;
  for (const x of [500, 540, 580, 620]) {
    api.spawnZombie('basic', 0);
    const healer = game.zombies.at(-1);
    healer.x = x;
  }
  api.spawnZombie('cone', 0);
  const ally = game.zombies.at(-1);
  ally.x = 560;
  ally.hp = ally.maxHp - 100;
  const start = ally.hp;
  api.update(0.4);
  assert.equal(ally.hp, start);
  api.update(0.2);
  const gained = ally.hp - start;
  assert.equal(gained, 10 + 10 + 5 + 5, '两只全额 10+10，两只半额 5+5');
});

test('P1 小铲子移除返还 50% 奶黄，不影响其他植物', () => {
  const { api, game } = bootTower({ highestCleared: 12 });
  api.startLevel(1);
  game.queue = [];
  game.waves = [];
  game.zombies = [];
  game.custard = 60;
  assert.equal(api.placeUnit('egg', 0, 0), true);
  assert.equal(game.custard, 0);
  game.selected = 'shovel';
  api.useCell(0, 0);
  assert.equal(game.plants.length, 0);
  assert.equal(game.custard, 30, '60 奶黄的奶蛋返还 30');
});

test('新增 5 张强化卡使用独立贴纸图集 skills-extra.webp，图标互不重复且 dashmaster 无串格', () => {
  const css = fs.readFileSync(path.join(SRC, 'css', 'action.css'), 'utf8');
  const sprite = path.join(SRC, 'assets', 'ui', 'skills-extra.webp');
  assert.ok(fs.existsSync(sprite), '缺少独立构筑图标图集 skills-extra.webp');
  const buf = fs.readFileSync(sprite);
  assert.equal(buf.subarray(0, 4).toString('latin1'), 'RIFF');
  assert.equal(buf.subarray(8, 12).toString('latin1'), 'WEBP');
  assert.ok(buf.length < 200 * 1024, `图标图集体积 ${buf.length} 应保持轻量`);

  const expected = {
    bubble: ['0', '0'],
    crit: ['50', '0'],
    pierce: ['100', '0'],
    bossbane: ['0', '100'],
    resonance: ['50', '100']
  };
  const positions = [];
  for (const [id, [col, row]] of Object.entries(expected)) {
    const rule = css.match(new RegExp(`\\.perk\\.${id} \\{ background: url\\("\\.\\./assets/ui/skills-extra\\.webp"\\) ([0-9.]+)% ([0-9.]+)% / 300% 200% no-repeat; \\}`));
    assert.ok(rule, `缺少 .perk.${id} 的 skills-extra.webp 规则`);
    assert.deepEqual([rule[1], rule[2]], [col, row], `${id} 应指向专属格子`);
    positions.push(`${rule[1]},${rule[2]}`);
  }
  assert.equal(new Set(positions).size, 5, '5 张新强化卡图标不得互相复用同一格');

  const dash = css.match(/\.perk\.dashmaster \{ background-position: ([0-9.]+)% ([0-9.]+)%; \}/);
  assert.ok(dash, '缺少 dashmaster 背景坐标');
  assert.deepEqual([dash[1], dash[2]], ['33.33', '100'], 'dashmaster 应精确落在 skills.webp 4×3 网格上');
});

test('补丁：持续伤害刷新保留小数余数与原 tick 节奏，双蛇/双龙高频刷新不吞增伤', () => {
  function runDot(kind, upgrades, hit, mul) {
    const { api, game } = bootTower({ upgrades, highestCleared: 12 });
    api.startLevel(1);
    game.queue = [];
    game.waves = [];
    game.zombies = [];
    api.spawnZombie('basic', 0);
    const z = game.zombies.at(-1);
    z.x = 500;
    z.speed = 0;
    z.hp = z.maxHp = 10000;
    let projectileId = 1;
    const applyHit = (t) => {
      game.time = t;
      const base = { id: 9000 + projectileId++, row: 0, x: z.x - 16, y: z.y - 18, damage: 0, targetId: z.id };
      if (kind === 'poison') game.projectiles.push({ ...base, kind: 'glob', speed: 350, poison: true });
      else game.projectiles.push({ ...base, kind: 'fire', speed: 280, splash: true, splashDamage: 0 });
      api.updateProjectiles(0.01);
    };
    const tickAt = (t) => {
      game.time = t;
      const before = z.hp;
      api.updateZombies(0.001);
      return before - z.hp;
    };
    return { api, game, z, applyHit, tickAt, mul };
  }

  // 毒：4.8 每跳 → 4/5/5/5；中途 0.7、1.1 秒刷新两次
  const poison = runDot('poison', { snake: 1 }, null, 1.2);
  poison.applyHit(0);
  assert.equal(poison.z.poisonUntil, 4);
  assert.equal(poison.z.poisonTick, 0.5);
  assert.equal(poison.tickAt(0.5), 4, '第 1 跳 4');
  assert.ok(Math.abs(poison.z.poisonRem - 0.8) < 1e-9);
  poison.applyHit(0.7);
  assert.equal(poison.z.poisonTick, 1, '持续期内刷新保留下一跳时刻');
  assert.equal(poison.z.poisonUntil, 4.7, '只延长结束时间');
  assert.ok(Math.abs(poison.z.poisonRem - 0.8) < 1e-9, '刷新不能清零余数');
  assert.equal(poison.tickAt(0.9), 0, '刷新不应把下一跳推迟或提前到 0.9');
  assert.equal(poison.tickAt(1), 5, '第 2 跳 4.8+0.8 → 5');
  poison.applyHit(1.1);
  assert.equal(poison.z.poisonTick, 1.5);
  assert.equal(poison.tickAt(1.5), 5, '第 3 跳 5');
  assert.equal(poison.tickAt(2), 5, '第 4 跳 5');
  assert.equal(10000 - poison.z.hp, Math.floor(4.8 * 4 + 1e-9), '4 跳累计 19，与精确期望一致');
  assert.equal(10000 - poison.z.hp > 4 * 4, true, '1 级强化增伤未被高频刷新吞掉');

  // 灼烧：2.4 每跳 → 2/2/3/2；中途 0.7、1.1 秒刷新两次
  const burn = runDot('burn', { dragon: 1 }, null, 1.2);
  burn.applyHit(0);
  assert.equal(burn.z.burnUntil, 3);
  assert.equal(burn.z.burnTick, 0.5);
  assert.equal(burn.tickAt(0.5), 2, '第 1 跳 2');
  assert.ok(Math.abs(burn.z.burnRem - 0.4) < 1e-9);
  burn.applyHit(0.7);
  assert.equal(burn.z.burnTick, 1, '灼烧刷新保留下一跳时刻');
  assert.equal(burn.z.burnUntil, 3.7, '只延长灼烧结束时间');
  assert.ok(Math.abs(burn.z.burnRem - 0.4) < 1e-9, '灼烧刷新不能清零余数');
  assert.equal(burn.tickAt(0.9), 0);
  assert.equal(burn.tickAt(1), 2);
  burn.applyHit(1.1);
  assert.equal(burn.z.burnTick, 1.5);
  assert.equal(burn.tickAt(1.5), 3, '第 3 跳 2.4×2+0.4 → 3');
  assert.equal(burn.tickAt(2), 2, '第 4 跳 2');
  assert.equal(10000 - burn.z.hp, Math.floor(2.4 * 4 + 1e-9), '4 跳累计 9，与精确期望一致');
});

test('补丁：横版帮助弹窗与 README 的积寒首层倍率同步为 15% / 35% / 25%', () => {
  const { api, env } = bootAction();
  api.showHelp();
  const html = env.nodes.get('overlay').innerHTML;
  assert.ok(html.includes('15% / 35% / 25%'), '帮助弹窗应显示第 10～12 关 15% / 35% / 25%');
  assert.ok(!html.includes('15% / 35% / 60%'), '帮助弹窗不应残留旧 60%');
  const readme = fs.readFileSync(path.resolve(__dirname, '..', 'README.md'), 'utf8');
  assert.ok(readme.includes('15%、35%、25%'), 'README 应同步积寒倍率');
  assert.ok(!readme.includes('15%、35%、60%'), 'README 不应残留旧 60%');
  assert.ok(readme.includes('本行无敌人时灯格射手可跨行支援'), 'README 敌人表应同步终关合围条件');
  const menuJs = fs.readFileSync(path.join(SRC, 'js', 'menu.js'), 'utf8');
  assert.ok(menuJs.includes('本行无敌人时，灯格上的射手能跨行支援'), '敌人手册应同步终关合围条件');
  assert.ok(!menuJs.includes('清完三批援军后，灯格上的射手能跨行合围'), '敌人手册不应残留旧的清完援军条件');
});
