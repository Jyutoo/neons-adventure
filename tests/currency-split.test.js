'use strict';
/**
 * 奶黄 / 奶币拆分后的规则：
 * - 模式A 每局奶黄固定从 0 开始，仅当局有效，不结转、不进入存档；
 * - 奶币只能由模式A / 模式B 通关关卡奖励获得；
 * - 强化只消耗奶币；旧 v1/v2 存档余额迁移为奶币。
 *
 * 全部通过 boot 加载真实生产脚本，驱动真实结算与购买入口。
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const ProgressStore = require('../src/js/progress.js');
const GameEconomy = require('../src/js/economy.js');
const { boot, createStorage } = require('./helpers/browser-env');

const V1 = ProgressStore.V1_SAVE_KEY;
const V2 = ProgressStore.V2_SAVE_KEY;
const V3 = ProgressStore.SAVE_KEY;
const TOWER_FILES = ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js'];
const ACTION_FILES = ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'];
const SHOP_FILES = ['progress.js', 'economy.js', 'upgrade.js'];

const seedV3 = data => createStorage({ [V3]: JSON.stringify(data) });
const seedV2 = data => createStorage({ [V2]: JSON.stringify(data) });
const seedV1 = data => createStorage({ [V1]: JSON.stringify(data) });
const stored = save => JSON.parse(save.getItem(V3));

function bootTower(save = createStorage()) {
  const env = boot({ files: TOWER_FILES, save });
  const api = env.global.__nailongTower;
  api.game.sound = false;
  return { env, api, save };
}

function bootAction(save = createStorage(), search = '?mode=level&level=1') {
  const env = boot({ files: ACTION_FILES, search, save });
  const api = env.global.window.__nailong;
  api.state.sound = false;
  return { env, api, save };
}

function bootShop(save = createStorage()) {
  return boot({ files: SHOP_FILES, save });
}

function collect(api, value = 25) {
  api.spawnCustard(200, 100, false, value);
  api.collectCustard(api.game.custards.at(-1).id);
}

function shopCard(env, key) {
  return env.nodes.get('upgradeGrid').children
    .filter(card => card.innerHTML.includes(`assets/${key}.png`)).pop();
}

// ── 存档格式与迁移 ──────────────────────────────────────────────────────────

test('新玩家默认 0 奶币，存档不再有 custard 字段', () => {
  const dp = ProgressStore.defaultProgress();
  assert.equal(dp.milkCoin, 0);
  assert.equal(Object.prototype.hasOwnProperty.call(dp, 'custard'), false);

  const save = createStorage();
  const progress = ProgressStore.load(save);
  assert.equal(progress.milkCoin, 0);
  assert.equal(progress.highestCleared, 0);
  const raw = JSON.parse(save.getItem(V3));
  assert.equal(raw.milkCoin, 0);
  assert.equal(Object.prototype.hasOwnProperty.call(raw, 'custard'), false);
});

test('v2 旧余额全额迁移为奶币，保留强化与记录并删除旧键', () => {
  const save = seedV2({
    custard: 1234,
    highestCleared: 7,
    actionHighestCleared: 2,
    selectedLevel: 8,
    unlocked: ['egg', 'snake', 'ox', 'monkey', 'rat', 'tiger', 'dragon'],
    upgrades: { egg: 3, rat: 2 },
    endlessBest: { wave: 9, kills: 30, date: '2026-10-25' }
  });

  const progress = ProgressStore.load(save);
  assert.equal(progress.milkCoin, 1234);
  assert.equal(progress.highestCleared, 7);
  assert.equal(progress.actionHighestCleared, 2);
  assert.equal(progress.upgrades.egg, 3);
  assert.equal(progress.upgrades.rat, 2);
  assert.equal(progress.endlessBest.wave, 9);
  assert.equal(save.getItem(V2), null, 'v2 旧键应被移除');
  assert.equal(Object.prototype.hasOwnProperty.call(stored(save), 'custard'), false);
});

test('v1 的 coins 经旧版迁移链最终成为奶币', () => {
  const save = seedV1({
    coins: 300,
    totalEarned: 600,
    highestCleared: 5,
    selectedLevel: 6,
    unlocked: ['egg', 'snake', 'ox', 'monkey', 'dragon']
  });
  const progress = ProgressStore.load(save);
  assert.equal(progress.milkCoin, 300);
  assert.equal(progress.highestCleared, 5);
  assert.equal(progress.unlocked.includes('dragon'), true);
  assert.equal(save.getItem(V1), null);
  assert.equal(save.getItem(V2), null);
});

test('v3 存档只认 milkCoin，残留的 custard 字段被忽略', () => {
  const save = seedV3({ milkCoin: 42, custard: 9999, highestCleared: 2 });
  const progress = ProgressStore.load(save);
  assert.equal(progress.milkCoin, 42);
  assert.equal(Object.prototype.hasOwnProperty.call(progress, 'custard'), false);
  assert.equal(stored(save).milkCoin, 42);
});

test('v2 未携带的字段不会覆盖 v1 迁移出来的奶币和进度', () => {
  const save = createStorage({
    [V1]: JSON.stringify({ coins: 100, highestCleared: 4, unlocked: ['egg'] }),
    [V2]: JSON.stringify({ highestCleared: 6 })
  });
  const progress = ProgressStore.load(save);
  assert.equal(progress.milkCoin, 100, 'v2 没写 custard，不能把 v1 的 coins 冲掉');
  assert.equal(progress.highestCleared, 6);
});

// ── 模式A：局内奶黄从 0 开始，不跨关卡累计 ────────────────────────────────────

test('模式A 每局开局奶黄固定为 0，不受存档奶币影响', () => {
  const save = seedV3({ milkCoin: 100000 });
  const { api } = bootTower(save);

  api.startLevel(1);
  assert.equal(api.game.custard, 0, '第 1 关开局应为 0');
  collect(api, 90);
  assert.equal(api.game.custard, 90);
  assert.equal(api.placeUnit('egg', 0, 0), true);
  assert.equal(api.game.custard, 30);

  api.startLevel(1);
  assert.equal(api.game.custard, 0, '重新开局必须重置为 0');
  api.startLevel(2);
  api.startLevel(2);
  assert.equal(api.game.custard, 0);
  assert.equal(ProgressStore.load(save).milkCoin, 100000, '开局与种植都不改奶币');
});

test('模式A 最多只能靠局内收集获得奶黄，存档奶币不会变成开局资金', () => {
  const { api } = bootTower(seedV3({ milkCoin: 50000 }));
  api.startLevel(1);
  assert.equal(api.placeUnit('egg', 0, 0), false, '开局 0 奶黄时不能直接种奶蛋');
  assert.equal(api.game.plants.length, 0);
  assert.equal(api.game.custard, 0);
});

test('模式A 局内收集、消费与中途退出都不会改写存档奶币', () => {
  const save = seedV3({ milkCoin: 40, highestCleared: 0 });
  const { env, api } = bootTower(save);
  api.startLevel(1);
  collect(api, 200);
  assert.equal(api.placeUnit('egg', 0, 0), true);
  assert.equal(api.progress.milkCoin, 40);
  assert.equal(stored(save).milkCoin, 40, '局内操作过程中奶币一直不变');

  env.global.leaveToHome();
  const after = ProgressStore.load(save);
  assert.equal(after.milkCoin, 40, '中途退出不把局内奶黄折成奶币，也不发奖励');
  assert.equal(after.highestCleared, 0);
});

test('模式A 失败不扣也不发奶币，局内剩余奶黄不保留', () => {
  const save = seedV3({ milkCoin: 40 });
  const { api } = bootTower(save);
  api.startLevel(1);
  collect(api, 500);
  api.finishGame(false);
  const after = ProgressStore.load(save);
  assert.equal(api.game.state, 'lost');
  assert.equal(after.milkCoin, 40);
  assert.equal(after.highestCleared, 0);
});

test('模式A 通关只按奖励表发奶币，首通一次、重复三成，局内奶黄不结转', () => {
  const save = seedV3({ milkCoin: 0 });
  const { api } = bootTower(save);

  api.startLevel(1);
  collect(api, 500);
  api.finishGame(true);
  const first = GameEconomy.firstClearReward(1);
  assert.equal(ProgressStore.load(save).milkCoin, first, '首通只入账奖励，不含局内剩余');
  assert.equal(api.progress.highestCleared, 1);

  api.startLevel(1);
  collect(api, 500);
  api.finishGame(true);
  assert.equal(ProgressStore.load(save).milkCoin, first + GameEconomy.repeatReward(1),
    '重复通关只入账三成奖励');
  assert.equal(api.progress.highestCleared, 1);
});

// ── 模式B：通关关卡发奶币，无尽不发 ──────────────────────────────────────────

test('模式B 首次通关关卡发放奶币，重复通关只发三成', () => {
  const save = seedV3({ milkCoin: 0, endlessBest: { wave: 33 } });
  const first = bootAction(save, '?mode=level&level=3');
  first.api.winLevel();
  assert.equal(stored(save).actionHighestCleared, 3);
  assert.equal(stored(save).milkCoin, GameEconomy.firstClearReward(3));

  const replay = bootAction(save, '?mode=level&level=3');
  replay.api.winLevel();
  assert.equal(stored(save).milkCoin,
    GameEconomy.firstClearReward(3) + GameEconomy.repeatReward(3));
  assert.equal(stored(save).actionHighestCleared, 3);
});

test('模式B 低关通关也按记录判断首通/重复，不会覆盖更高记录', () => {
  const save = seedV3({ milkCoin: 0, actionHighestCleared: 5, endlessBest: { wave: 33 } });
  const { api } = bootAction(save, '?mode=level&level=2');
  api.winLevel();
  assert.equal(stored(save).actionHighestCleared, 5);
  assert.equal(stored(save).milkCoin, GameEconomy.repeatReward(2));
});

test('模式B 失败与无尽模式都不产出奶币', () => {
  const endlessSave = createStorage();
  const endless = bootAction(endlessSave, '?mode=endless');
  endless.api.state.wave = 9;
  endless.api.state.kills = 20;
  endless.api.finishEndless();
  assert.equal(ProgressStore.load(endlessSave).endlessBest.wave, 9, '无尽记录照常保存');
  assert.equal(ProgressStore.load(endlessSave).milkCoin, 0, '无尽模式不产出奶币');

  const levelSave = seedV3({ milkCoin: 0, endlessBest: { wave: 33 } });
  const level = bootAction(levelSave, '?mode=level&level=1');
  level.api.hurtPlayer(999999);
  for (let i = 0; i < 20 && level.api.state.status === 'playing'; i++) level.api.update(0.05);
  assert.equal(level.api.state.status, 'lost');
  assert.equal(ProgressStore.load(levelSave).milkCoin, 0, '闯关失败不产出奶币');
});

// ── 强化只消耗奶币 ──────────────────────────────────────────────────────────

test('强化页读取并只扣奶币，余额不足时拒绝且不产生负余额', () => {
  const save = seedV3({ milkCoin: 60 });
  const env = bootShop(save);
  const card = shopCard(env, 'egg');
  assert.match(card.innerHTML, /强化：50 奶币/);
  assert.equal(env.nodes.get('milkCoinBalance').textContent, 60);

  env.global.upgradeCharacter('egg');
  assert.equal(stored(save).milkCoin, 10);
  assert.equal(stored(save).upgrades.egg, 1);
  assert.equal(env.nodes.get('milkCoinBalance').textContent, 10);
  assert.match(shopCard(env, 'egg').innerHTML, /强化：100 奶币/);

  env.global.upgradeCharacter('egg');
  assert.equal(stored(save).milkCoin, 10, '余额不足时不扣款');
  assert.equal(stored(save).upgrades.egg, 1, '余额不足时不升级');
  assert.match(shopCard(env, 'egg').innerHTML, /奶币不足/);
});

test('新玩家 0 奶币时强化页全部按奶币不足处理', () => {
  const env = bootShop(createStorage());
  assert.equal(env.nodes.get('milkCoinBalance').textContent, 0);
  const affordable = env.nodes.get('upgradeGrid').children
    .filter(card => /data-upgrade=/.test(card.innerHTML) && !/disabled/.test(card.innerHTML));
  assert.equal(affordable.length, 0);
  assert.match(shopCard(env, 'egg').innerHTML, /奶币不足/);
});

test('强化购买校验角色解锁与满级，未解锁或已满级不扣奶币', () => {
  const save = seedV3({ milkCoin: 10000, highestCleared: 0 });
  const env = bootShop(save);
  env.global.upgradeCharacter('horse');
  assert.equal(stored(save).milkCoin, 10000, '未解锁角色不能购买');
  assert.equal(stored(save).upgrades.horse, 0);

  const rich = seedV3({
    milkCoin: 100000,
    highestCleared: 12,
    upgrades: { egg: ProgressStore.MAX_UPGRADE_LEVEL }
  });
  const envRich = bootShop(rich);
  envRich.global.upgradeCharacter('egg');
  assert.equal(stored(rich).milkCoin, 100000, '满级不扣奶币');
  assert.equal(stored(rich).upgrades.egg, ProgressStore.MAX_UPGRADE_LEVEL);
});

// ── 方案1 / 方案2：强化价格阶梯、冷却共享上限与模式B 真实通关集合 ─────────────

test('强化价格阶梯压平：单线满级 3,150，首级 50 仍对齐首关首通', () => {
  assert.deepEqual([...GameEconomy.UPGRADE_COSTS], [50, 100, 200, 350, 550, 800, 1100]);
  assert.equal(GameEconomy.UPGRADE_COSTS.reduce((sum, cost) => sum + cost, 0), 3150);

  const totalFirstClear = Array.from({ length: ProgressStore.MAX_LEVEL }, (_, i) =>
    GameEconomy.firstClearReward(i + 1)).reduce((sum, reward) => sum + reward, 0);
  assert.equal(totalFirstClear, 4450, '单模式 12 关首通合计 4,450');
  const wholeRoster = 10 * 3150 + 3150;
  assert.equal(wholeRoster, 34650, '全角色强化（冷却共享 7 级）合计 34,650');
  assert.ok(totalFirstClear * 2 / wholeRoster > 0.2 && totalFirstClear * 2 / wholeRoster < 0.3,
    '两模式全首通应覆盖全强化成本的 20%–30%');
  assert.ok(GameEconomy.UPGRADE_COSTS[6] / GameEconomy.firstClearReward(12) <= 1.3,
    '最高级强化价格应不高于第 12 关首通的 1.3 倍');
});

test('冷却强化三线共享 7 级阶梯：同价、封顶后拒绝且零扣费', () => {
  const progress = ProgressStore.defaultProgress();
  progress.highestCleared = ProgressStore.MAX_LEVEL;
  progress.unlocked = [...ProgressStore.ALL_UNITS];
  progress.milkCoin = 10000;
  const plan = [['rat', 50], ['rabbit', 100], ['rooster', 200], ['rat', 350],
    ['rabbit', 550], ['rooster', 800], ['rat', 1100]];
  let spent = 0;
  for (const [key, cost] of plan) {
    const result = GameEconomy.buyUpgrade(progress, key);
    assert.equal(result.ok, true, `${key} 应可购买`);
    assert.equal(result.cost, cost, `${key} 按合计等级收费`);
    spent += cost;
  }
  assert.equal(spent, 3150, '任意分配买满共享 7 级总价都是 3,150');
  assert.equal(GameEconomy.cooldownUpgradeTotal(progress), 7);
  assert.equal(progress.milkCoin, 10000 - 3150);

  const snapshot = JSON.parse(JSON.stringify(progress.upgrades));
  for (const key of ['rat', 'rabbit', 'rooster']) {
    const result = GameEconomy.buyUpgrade(progress, key);
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'capped');
  }
  assert.equal(progress.milkCoin, 10000 - 3150, '封顶后购买不扣奶币');
  assert.deepEqual(progress.upgrades, snapshot, '封顶后等级不再变化');
});

test('旧存档冷却合计超过 7 级时同样按封顶拒绝，且不误伤其他角色', () => {
  const progress = ProgressStore.defaultProgress();
  progress.highestCleared = ProgressStore.MAX_LEVEL;
  progress.unlocked = [...ProgressStore.ALL_UNITS];
  progress.upgrades.rat = 7;
  progress.upgrades.rabbit = 7;
  progress.upgrades.rooster = 7;
  progress.milkCoin = 5000;
  assert.equal(GameEconomy.buyUpgrade(progress, 'rat').reason, 'capped');
  assert.equal(progress.milkCoin, 5000);
  assert.equal(GameEconomy.buyUpgrade(progress, 'egg').ok, true, '冷却封顶不影响其他角色');
  assert.equal(progress.upgrades.egg, 1);
});

test('模式B 跳关通关按真实关卡判定首通，低关不会因为高关记录被吞成 30%', () => {
  const progress = ProgressStore.defaultProgress();
  const high = GameEconomy.settleActionLevel(progress, 8);
  assert.equal(high.firstClear, true);
  assert.equal(high.reward, GameEconomy.firstClearReward(8));
  assert.deepEqual(progress.actionCleared, [8]);
  assert.equal(progress.actionHighestCleared, 8);

  const low = GameEconomy.settleActionLevel(progress, 2);
  assert.equal(low.firstClear, true, '没打过的第 2 关应发全额首通');
  assert.equal(low.reward, GameEconomy.firstClearReward(2));
  assert.deepEqual(progress.actionCleared, [2, 8]);
  assert.equal(progress.actionHighestCleared, 8, '低关通关不覆盖最高记录');

  const repeat = GameEconomy.settleActionLevel(progress, 2);
  assert.equal(repeat.firstClear, false);
  assert.equal(repeat.reward, GameEconomy.repeatReward(2));
});

test('旧版模式B 存档只有 actionHighestCleared 时回填 1..最高关，不吞已发过的首通', () => {
  const save = seedV3({ milkCoin: 0, actionHighestCleared: 3, endlessBest: { wave: 33 } });
  const progress = ProgressStore.load(save);
  assert.deepEqual(progress.actionCleared, [1, 2, 3]);
  assert.equal(GameEconomy.settleActionLevel(progress, 2).firstClear, false,
    '旧档已视为通关的低关按重复奖励结算');
  assert.equal(ProgressStore.load(save).actionCleared.join(','), '1,2,3');
});
