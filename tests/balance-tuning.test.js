'use strict';
/**
 * 推荐包平衡调整护栏：
 *  - 模式A 开局经济与首波时间线、奶蛋产出周期；
 *  - 模式B 第一关轻量模板、出兵节奏、奶康减负、段间回血与基础生命；
 *  - 首次强化成本与首关奖励衔接；
 *  - 横版 combat-text 缺失样式修复与回血飘字降噪。
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ProgressStore = require('../src/js/progress.js');
const GameEconomy = require('../src/js/economy.js');
const TowerLogic = require('../src/js/tower-logic.js');
const ActionLogic = require('../src/js/action-logic.js');
const ACTION_DATA = require('../src/js/action-data.js');
const { boot, createStorage } = require('./helpers/browser-env');

const SRC = path.resolve(__dirname, '..', 'src');
const read = (...parts) => fs.readFileSync(path.join(SRC, ...parts), 'utf8');

const TOWER_FILES = ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js'];
const ACTION_FILES = ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'];

function seedSave(overrides = {}) {
  return createStorage({
    [ProgressStore.SAVE_KEY]: JSON.stringify({
      milkCoin: 0,
      highestCleared: 10,
      selectedLevel: 1,
      actionHighestCleared: 1,
      actionSelectedLevel: 1,
      endlessBest: { wave: 33, kills: 0, date: null },
      upgrades: {},
      ...overrides
    })
  });
}

function bootTower(overrides = {}) {
  const env = boot({ files: TOWER_FILES, save: seedSave(overrides) });
  const api = env.global.__nailongTower;
  api.game.sound = false;
  return { env, api, game: api.game };
}

function bootLevel(level, overrides = {}) {
  const env = boot({
    files: ACTION_FILES,
    search: `?mode=level&level=${level}`,
    save: seedSave(overrides)
  });
  const api = env.global.window.__nailong;
  api.state.sound = false;
  return { env, api, state: api.state };
}

function bootEndless(overrides = {}) {
  const env = boot({
    files: ACTION_FILES,
    search: '?mode=endless',
    save: seedSave(overrides)
  });
  const api = env.global.window.__nailong;
  api.state.sound = false;
  api.state.spawnQueue = [];
  api.state.enemies = [];
  api.state.intermission = 9999;
  return { env, api, state: api.state };
}

function advanceTower(api, seconds, { collect = false } = {}) {
  const step = 0.05;
  let collected = 0;
  for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += step) {
    api.update(step);
    if (collect) {
      for (const drop of [...api.game.custards]) {
        collected += drop.value;
        api.collectCustard(drop.id);
      }
    }
  }
  return collected;
}

// ── 模式 A ──────────────────────────────────────────────────────────────────

test('平衡 A-1：开局自然掉落 2/8/14 秒，14 秒凑够 60 奶黄，首波 16 秒才到场', () => {
  assert.equal(TowerLogic.PACING.naturalDropStart, 2);
  assert.equal(TowerLogic.PACING.naturalDropInterval, 6);
  assert.equal(TowerLogic.PACING.fallSpeed, 75);

  const { api, game } = bootTower();
  api.startLevel(1);
  assert.equal(game.naturalTimer, 2, '开局首次自然掉落应在 2 秒后');

  let collected = advanceTower(api, 13.8, { collect: true });
  assert.equal(collected, 50, '2 秒与 8 秒两次掉落共 50 奶黄');
  assert.equal(game.zombies.length, 0, '13.8 秒前不应有敌人登场');

  collected += advanceTower(api, 0.6, { collect: true });
  assert.equal(collected, 75, '14 秒第三次掉落后再 +25，可种下 60 奶蛋');
  assert.equal(game.zombies.length, 0, '首波 16 秒前仍无敌人');

  advanceTower(api, 2.2);
  assert.ok(game.zombies.length >= 1, '16 秒后首波敌人应已出场');
});

test('平衡 A-1：自然奶黄下落速度 75px/s，间隔 6 秒，寿命内可从容点到', () => {
  const { api, game } = bootTower();
  api.resetGame(false);
  game.naturalTimer = 0;
  api.update(0.02);
  assert.equal(game.custards.length, 1, '计时归零应生成自然掉落');
  assert.equal(game.custards[0].value, 25);
  assert.equal(game.naturalTimer, 6, '下一次自然掉落间隔为 6 秒');
  const y0 = game.custards[0].y;
  api.update(0.2);
  assert.ok(Math.abs(game.custards[0].y - (y0 + 15)) < 0.01, '0.2 秒应下落 15px（75px/s）');

  const src = read('js', 'game.js');
  assert.ok(src.includes('PACING.naturalDropStart'), '首次自然掉落应读取统一常量');
});

test('平衡 A-2：第 1 关首波 16 秒开始、首波出兵间隔 10 秒，后续关卡不变', () => {
  const first = TowerLogic.levelWaveConfig(1);
  assert.deepEqual([...first.starts], [16, 52, 88, 124, 160]);
  assert.equal(first.intervals[0], 10);

  const second = TowerLogic.levelWaveConfig(2);
  assert.equal(second.starts[0], 12, '第 2 关沿用 12 秒首波');
  assert.equal(second.intervals[0], 8, '第 2 关沿用 8 秒首波出兵间隔');

  const queue = TowerLogic.buildQueue(TowerLogic.levelWaves(1));
  assert.equal(queue[0].time, 16, '第一只敌人 16 秒出场');
  assert.equal(queue[1].time, 26, '首波第二只间隔 10 秒');
  assert.equal(queue[2].time, 36, '首波第三只间隔 10 秒');
  assert.ok(queue[2].time > 14, '种下奶蛋的时间早于第一只敌人');
});

test('平衡 A-3：奶蛋每 10 秒产出 20 奶黄，说明文案同步', () => {
  const { api, game } = bootTower();
  api.startLevel(1);
  game.custard = 500;
  game.zombies = [];
  game.queue = [{ time: 999, type: 'basic', wave: 0 }];
  assert.equal(api.placeUnit('egg', 0, 0), true);
  const egg = game.plants.at(-1);
  assert.equal(egg.timer, 4);

  api.updatePlants(3.9);
  assert.equal(game.custards.length, 0, '3.9 秒时还未产出');
  api.updatePlants(0.2);
  assert.equal(game.custards.length, 1, '4 秒到点产出第一份奶黄');
  assert.equal(game.custards[0].value, 20);
  assert.equal(egg.timer, 10, '产出后下一周期为 10 秒');

  const src = read('js', 'tower-data.js');
  assert.ok(src.includes("rate: 10, produce: 20, description: '每隔 10 秒生成 20 奶黄"));
  assert.ok(!src.includes('每隔 12 秒生成 20 奶黄'), '奶蛋说明不应再写 12 秒');
});

// ── 模式 B：第一关轻量模板与节奏 ──────────────────────────────────────────

test('平衡 B-1：第一关为 2 段战斗 + Boss，15 只杂兵、1 精英、末屏 1 牛来；第 2 关保留三屏', () => {
  const first = ActionLogic.levelConfig(1);
  const combat = first.screens.filter(screen => !screen.boss);
  assert.equal(combat.length, 2, '第一关关卡 2 段战斗屏');
  assert.equal(first.screens.at(-1).boss, true, '末尾仍为奶康 Boss 段');

  const types = combat.flatMap(screen => screen.batches.flat());
  assert.ok(types.length >= 12 && types.length <= 15, `第一关杂兵 ${types.length} 应在 12–15 只`);
  assert.equal(types.filter(type => type === 'elite').length, 1, '精英保留 1 只');
  assert.equal(types.filter(type => type === 'bucket').length, 1, '牛来全关只放 1 只');
  assert.ok(!combat[0].batches.flat().includes('bucket'), '第一屏不出现牛来');
  assert.ok(combat.at(-1).batches.flat().includes('bucket'), '牛来只在最后一屏');
  assert.ok(!types.includes('brute'), '第一关不引入唐包');
  assert.ok(!types.includes('spitter'), '第一关不引入噜噜');
  for (const type of types) {
    assert.ok(['basic', 'cone', 'runner', 'elite', 'bucket'].includes(type), `第一关不应出现 ${type}`);
  }

  const second = ActionLogic.levelConfig(2);
  const secondCombat = second.screens.filter(screen => !screen.boss);
  assert.equal(secondCombat.length, 3, '第 2 关恢复完整三屏');
  assert.ok(secondCombat.flatMap(screen => screen.batches.flat()).includes('bucket'), '第 2 关起保留牛来');
});

test('平衡 B-2：第一关批次延迟 2.0 秒、出兵间隔 0.9 秒，实际队列与 Boss 延迟一致', () => {
  assert.deepEqual(ActionLogic.levelConfig(1).pacing, { batchDelay: 2, spawnInterval: 0.9 });
  assert.deepEqual(ActionLogic.levelConfig(2).pacing, {
    batchDelay: ACTION_DATA.level.batchDelay,
    spawnInterval: ACTION_DATA.level.spawnInterval
  });

  const { api, state } = bootLevel(1);
  state.time = 0;
  api.startScreen(0);
  const times = Array.from(state.spawnQueue, entry => Number(entry.at.toFixed(3)));
  assert.deepEqual(times, [0.9, 1.8, 2.7, 2.9, 3.8, 4.7], '第一屏 6 只按新节奏入场');

  state.time = 0;
  api.startScreen(state.levelFlow.screens.length - 1);
  assert.equal(state.spawnQueue.length, 1);
  assert.equal(state.spawnQueue[0].boss, true);
  assert.equal(state.spawnQueue[0].at, 2, 'Boss 段也按 2 秒批次延迟登场');
});

// ── 模式 B：Boss 减负 ───────────────────────────────────────────────────────

test('平衡 B-3：第一关奶康 900 血，半血只召唤一次 2 只援军，降维子弹 10 伤害', () => {
  const first = ActionLogic.levelConfig(1);
  assert.equal(first.bossHp, 900);
  assert.deepEqual(first.bossMods, {
    summonThresholds: [0.5],
    summonAdds: ['basic', 'basic'],
    shootDamage: 10
  });

  const second = ActionLogic.levelConfig(2);
  assert.equal(second.bossHp, Math.round(ACTION_DATA.boss.hp * 1.10), '第 2 关沿用常规 Boss 成长');
  assert.deepEqual(second.bossMods, {
    summonThresholds: ACTION_DATA.boss.summon.thresholds,
    summonAdds: ACTION_DATA.boss.summon.adds,
    shootDamage: ACTION_DATA.boss.shoot.damage
  });

  const { api, state } = bootLevel(1);
  state.spawnQueue = [];
  state.enemies = [];
  state.player.x = 300;
  state.player.y = 560;
  state.player.hp = 120;
  const boss = api.spawnBoss();
  assert.equal(boss.hp, 900);
  assert.equal(boss.maxHp, 900);

  boss.x = 900;
  boss.cooldown = 0;
  boss.shootTimer = 999;
  boss.action = null;
  boss.hp = boss.maxHp * 0.55;
  api.update(0.05);
  assert.notEqual(boss.action, 'summon', '55% 血不应提前召唤');

  boss.action = null;
  boss.cooldown = 0;
  boss.hp = boss.maxHp * 0.5;
  api.update(0.05);
  assert.equal(boss.action, 'summon', '半血进入召唤');
  api.update(0.9);
  const adds = state.enemies.filter(enemy => enemy.type === 'basic' && enemy.hp > 0);
  assert.equal(adds.length, 2, '只召唤 2 只援军');

  boss.action = null;
  boss.cooldown = 0;
  boss.hp = boss.maxHp * 0.25;
  api.update(0.05);
  assert.notEqual(boss.action, 'summon', '第一关不再触发第二次召唤');

  const shootRun = bootLevel(1);
  shootRun.state.spawnQueue = [];
  shootRun.state.enemies = [];
  shootRun.state.player.x = 400;
  shootRun.state.player.y = 560;
  shootRun.state.player.hp = 120;
  const boss2 = shootRun.api.spawnBoss();
  boss2.x = 600;
  boss2.cooldown = 999;
  boss2.shootTimer = 0;
  boss2.action = null;
  shootRun.api.update(0.05);
  assert.equal(boss2.action, 'shoot');
  shootRun.api.update(0.5);
  const shot = shootRun.state.enemyShots.at(-1);
  assert.ok(shot, '应射出降维子弹');
  assert.equal(shot.kind, 'boss-shot');
  assert.equal(shot.damage, 10, '第一关降维子弹伤害降为 10');
});

// ── 模式 B：容错 ────────────────────────────────────────────────────────────

test('平衡 B-4：清完一屏回复 20% 最大生命且不重复，基础生命提升到 120', () => {
  assert.equal(ACTION_DATA.player.maxHp, 120);
  assert.equal(ACTION_DATA.player.baseStats.maxHp, 120);

  const { api, state } = bootLevel(1);
  assert.equal(state.stats.maxHp, 120);
  assert.equal(state.player.hp, 120);

  state.spawnQueue = [];
  state.enemies = [];
  state.player.hp = 30;
  api.updateLevelFlow();
  assert.equal(state.levelPhase, 'advance');
  assert.ok(Math.abs(state.player.hp - 54) < 1e-9, '清空一屏回复 24 点（20% × 120）');
  api.updateLevelFlow();
  assert.ok(Math.abs(state.player.hp - 54) < 1e-9, '进入推进阶段后不重复回血');

  const capped = bootLevel(1);
  capped.state.spawnQueue = [];
  capped.state.enemies = [];
  capped.state.player.hp = 110;
  capped.api.updateLevelFlow();
  assert.equal(capped.state.player.hp, 120, '段间回血不能超过最大生命');
});

// ── 经济衔接 ────────────────────────────────────────────────────────────────

test('平衡 B-5：首次强化成本 50 奶币，首关首通 50 奶币即可立即购买', () => {
  assert.equal(GameEconomy.UPGRADE_COSTS[0], 50);
  assert.equal(GameEconomy.upgradeCost(0), 50);
  assert.equal(GameEconomy.firstClearReward(1), 50);

  const progress = ProgressStore.defaultProgress();
  progress.milkCoin = 50;
  const bought = GameEconomy.buyUpgrade(progress, 'egg');
  assert.equal(bought.ok, true);
  assert.equal(bought.cost, 50);
  assert.equal(progress.milkCoin, 0);
  assert.equal(progress.upgrades.egg, 1);
  assert.equal(GameEconomy.upgradeCost(1), GameEconomy.UPGRADE_COSTS[1], '第二级起沿用原价阶梯');
});

// ── 横版飘字修复与降噪 ─────────────────────────────────────────────────────

test('平衡 C：横版补齐 combat-text 基础样式、回血配色与 floatText 动画，层级低于 HUD', () => {
  const css = read('css', 'action.css');
  const base = css.match(/\.combat-text \{([^}]*)\}/);
  assert.ok(base, 'action.css 缺少 .combat-text 基础规则');
  const body = base[1];
  for (const token of [
    'position: absolute',
    'transform: translate(-50%, -50%)',
    'animation: floatText',
    'white-space: nowrap',
    'pointer-events: none'
  ]) {
    assert.ok(body.includes(token), `.combat-text 缺少 ${token}`);
  }
  const z = Number((body.match(/z-index:\s*(\d+)/) || [])[1]);
  assert.ok(Number.isFinite(z) && z < 10, '飘字层级应低于 HUD（10）');
  assert.match(css, /\.combat-text\.heal \{[^}]*color: #c8ffab/);
  assert.match(css, /@keyframes floatText \{/);
});

test('平衡 C：两只奶豆对同一目标只生效一个治疗来源（6 点/1.5 秒），不叠加且只弹一条 +N 飘字', () => {
  const { env, api } = bootEndless();
  api.spawnEnemy('basic', 800);
  api.spawnEnemy('basic', 860);
  const ally = api.spawnEnemy('cone', 920);
  ally.hp = ally.maxHp - 25;
  const startHp = ally.hp;

  api.update(0.4);
  assert.equal(ally.hp, startHp, '首次治疗前不回血');
  api.update(0.2);
  assert.equal(ally.hp, startHp + 6, '两只奶豆同时到点只结算一次 6 点治疗，第二只被 1.5 秒锁定挡住');

  const layer = env.nodes.get('effectLayer');
  const floats = layer.children.filter(el => {
    const cls = String(el.className);
    return cls.includes('combat-text') && cls.includes('heal');
  });
  assert.equal(floats.length, 1, '同一目标同一时间只弹一条 +N 回血飘字');
  assert.equal(floats[0].textContent, '+6');
  assert.match(floats[0].style.left, /^\d+(\.\d+)?px$/, '飘字应带横坐标而不是堆在左侧');
  assert.ok(parseFloat(floats[0].style.left) > 400, '飘字横坐标应跟随受疗目标');

  // 1.5 秒锁定期间继续脉冲也不叠加
  api.update(1.2);
  assert.equal(ally.hp, startHp + 6, '锁定期间不应再次回血');
  // 超过 1.5 秒后只恢复一次 6 点治疗
  api.update(0.3);
  assert.equal(ally.hp, startHp + 12, '锁定结束后恢复一次 6 点治疗，仍不按奶豆数量叠加');
});

test('平衡 C：塔防同一目标一秒内也只弹一条 +N 治疗飘字', () => {
  const { env, api, game } = bootTower();
  api.startLevel(1);
  game.waves = [];
  game.queue = [{ time: 999, type: 'basic', wave: 0 }];
  game.zombies = [];
  game.time = 0;
  api.spawnZombie('basic', 0);
  const healerA = game.zombies.at(-1);
  healerA.x = 500;
  api.spawnZombie('basic', 0);
  const healerB = game.zombies.at(-1);
  healerB.x = 560;
  api.spawnZombie('cone', 0);
  const ally = game.zombies.at(-1);
  ally.x = 620;
  ally.hp = ally.maxHp - 25;
  const startHp = ally.hp;

  api.update(0.4);
  assert.equal(ally.hp, startHp, '首次治疗前不回血');
  api.update(0.2);
  assert.equal(ally.hp, startHp + 20, '两只奶豆各回 10 点');

  const floats = env.nodes.get('effectLayer').children.filter(el => {
    const cls = String(el.className);
    return cls.includes('combat-text') && cls.includes('heal');
  });
  assert.equal(floats.length, 1, '同一目标同一秒只显示一条治疗飘字');
  assert.equal(floats[0].textContent, '+10');
});

// ── 方案3：平滑两模式逐关难度阶梯 ───────────────────────────────────────────

test('平衡 D-1：塔防逐关总血量单调递增且单关增幅不超过 65%', () => {
  const { api } = bootTower();
  const totals = [];
  for (let level = 1; level <= 12; level += 1) {
    const hpMul = api.levelScaling(level).hp;
    const total = api.levelWaves(level).reduce((sum, wave) =>
      sum + wave.types.reduce((inner, type) => inner + api.ZOMBIES[type].hp * hpMul, 0), 0);
    totals.push(Math.round(total));
  }
  for (let i = 1; i < totals.length; i += 1) {
    const jump = totals[i] / totals[i - 1] - 1;
    assert.ok(jump > 0, `第 ${i + 1} 关总血量不应低于上一关`);
    assert.ok(jump <= 0.65, `第 ${i + 1} 关增幅 ${(jump * 100).toFixed(0)}% 超过 65%`);
  }
  assert.ok(totals[11] <= 70000, `第 12 关总血量 ${totals[11]} 应 <= 70,000`);
  assert.ok(totals[11] / totals[0] <= 14, '第 12 关/第 1 关总血量倍率应 <= 14 倍');
});

test('平衡 D-2：横版除教学转常规的第 2 关外，逐关总血量增幅不超过 40%', () => {
  let previous = 0;
  let lastTotal = 0;
  for (let level = 1; level <= 12; level += 1) {
    const cfg = ActionLogic.levelConfig(level);
    const types = cfg.screens.filter(screen => !screen.boss)
      .flatMap(screen => screen.batches.flat());
    const mobHp = types.reduce((sum, type) => sum + ACTION_DATA.enemies[type].hp * cfg.scaling.hpMul, 0);
    const total = Math.round(mobHp + cfg.bossHp);
    if (level >= 3) {
      const jump = total / previous - 1;
      assert.ok(jump > 0, `第 ${level} 关总血量不应负增长`);
      assert.ok(jump <= 0.40, `第 ${level} 关增幅 ${(jump * 100).toFixed(0)}% 超过 40%`);
    }
    previous = total;
    lastTotal = total;
  }
  assert.equal(lastTotal, 19233, '第 12 关总血量（含终章首领 ×1.2）约 19,233');
  assert.equal(ACTION_DATA.level.progression.extraScreenEvery, 5);
  assert.equal(ACTION_DATA.level.progression.extraEnemyEvery, 3);
  assert.equal(ACTION_DATA.level.progression.hpPerLevel, 0.08);
});

// ── 方案4：过强/过弱单位与强化口径 ──────────────────────────────────────────

test('平衡 E-1：奶猪 110 奶黄、10 秒产 30，回本快于原值', () => {
  const { api, game } = bootTower();
  api.startLevel(1);
  game.queue = [];
  api.spawnCustard(300, 150, false, 500);
  api.collectCustard(game.custards.at(-1).id);
  assert.equal(api.placeUnit('pig', 0, 0), true);
  const pig = game.plants.at(-1);
  assert.equal(game.custard, 500 - 110, '奶猪成本 110');
  assert.equal(pig.hp, 320);
  assert.equal(pig.maxHp, 320);

  api.updatePlants(3.9);
  assert.equal(game.custards.length, 0, '4 秒前未产出');
  api.updatePlants(0.2);
  assert.equal(game.custards.at(-1).value, 30, '首次产出 30 奶黄');
  assert.equal(pig.timer, 10, '后续每 10 秒产出一次');
});

test('平衡 E-2：奶虎 210 奶黄、62 伤害 / 0.95 秒，单次伤害仍为近战最高', () => {
  const { api, game } = bootTower();
  api.startLevel(1);
  game.queue = [];
  api.spawnCustard(300, 150, false, 500);
  api.collectCustard(game.custards.at(-1).id);
  assert.equal(api.placeUnit('tiger', 0, 2), true);
  const tiger = game.plants.at(-1);
  assert.equal(game.custard, 500 - 210, '奶虎成本 210');
  api.spawnZombie('basic', 0);
  const zombie = game.zombies.at(-1);
  zombie.x = tiger.x + 50;
  zombie.hp = 10000;
  zombie.maxHp = 10000;
  api.updatePlants(0.5);
  assert.equal(10000 - zombie.hp, 62, '单次伤害 62');
  tiger.timer = 0;
  api.updatePlants(0.96);
  assert.equal(10000 - zombie.hp, 124, '0.95 秒间隔内可打出第二击');
});

test('平衡 E-3：奶蛋打满 7 级每行 5 次、全场 25 次大笑', () => {
  const { api, game } = bootTower({ upgrades: { egg: 7 } });
  api.startLevel(1);
  assert.equal(game.babies.length, 5);
  assert.ok(game.babies.every(baby => baby.maxUses === 5));
  assert.equal(game.babies.reduce((sum, baby) => sum + baby.maxUses, 0), 25);
  const mid = bootTower({ upgrades: { egg: 3 } });
  mid.api.startLevel(1);
  assert.ok(mid.game.babies.every(baby => baby.maxUses === 3), '3 级 = 3 次/行');
});

function clickBabyOnce(level, row, spawnType, upgrades = {}) {
  const tower = bootTower({ highestCleared: 12, selectedLevel: level, upgrades });
  tower.api.startLevel(level);
  tower.game.queue = [];
  tower.game.waves = [];
  tower.game.zombies = [];
  tower.api.spawnZombie(spawnType, row);
  const zombie = tower.game.zombies.at(-1);
  const before = zombie.hp;
  tower.game.babies[row].element.click();
  return { before, after: zombie.hp, damage: before - zombie.hp, hpMul: tower.api.levelScaling(level).hp };
}

test('平衡 E-4：大笑对唐包/奶康随关卡缩放、不吃攻击强化，恒占 59% / 33% 最大生命', () => {
  const lowBrute = clickBabyOnce(1, 0, 'brute');
  assert.equal(lowBrute.before, 1100);
  assert.equal(lowBrute.damage, 650, '第 1 关唐包吃 650');

  const level12 = clickBabyOnce(12, 0, 'brute');
  assert.equal(level12.before, Math.round(1100 * level12.hpMul));
  assert.equal(level12.damage, Math.floor(650 * level12.hpMul));
  assert.ok(Math.abs(level12.damage / level12.before - 650 / 1100) < 0.03, '唐包恒定约 59% 最大生命');

  const boosted = clickBabyOnce(12, 0, 'brute', { ox: 7, tiger: 7, monkey: 7 });
  assert.equal(boosted.damage, level12.damage, '大笑对唐包的伤害不吃全队攻击强化');

  const boss = clickBabyOnce(12, 0, 'boss');
  assert.equal(boss.before, Math.round(4200 * boss.hpMul));
  assert.equal(boss.damage, Math.floor(1400 * boss.hpMul));
  assert.ok(Math.abs(boss.damage / boss.before - 1400 / 4200) < 0.03, '奶康恒定约 33% 最大生命');
});

// ── 方案5：无尽出怪权重与唐包上限 ────────────────────────────────────────────

test('平衡 F：无尽按权重出怪且每波唐包不超过 2 只', () => {
  const { env, api, state } = bootEndless();
  assert.equal(ACTION_DATA.endless.maxBrutePerWave, 2);
  assert.deepEqual({ ...ACTION_DATA.endless.spawnWeights }, { basic: 5, cone: 3, bucket: 2, runner: 3, spitter: 2, brute: 1 });

  vm.runInContext('Math.random = () => 0.9999;', env.global);
  state.wave = 19;
  state.bossCount = 0;
  state.enemies = [];
  state.intermission = 0.001;
  api.update(0.01);
  const brutes = state.enemies.filter(enemy => enemy.type === 'brute');
  const spitters = state.enemies.filter(enemy => enemy.type === 'spitter');
  assert.equal(state.wave, 20);
  assert.equal(brutes.length, 2, '每波唐包上限为 2 只');
  assert.equal(spitters.length, 10, '超限的唐包被替换为权重池中的非唐包类型');
  assert.ok(state.enemies.some(enemy => enemy.type === 'elite'), '第 20 波仍刷精英');
  assert.ok(state.enemies.some(enemy => enemy.type === 'boss'), '第 20 波仍刷奶康');
});
