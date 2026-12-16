'use strict';
/**
 * 塔防与商店的并发存档行为（货币拆分后）：
 * - 模式A 局内奶黄不写入存档，退出/失败/通关只按规则结算奶币；
 * - 商店购买只改 milkCoin 与 upgrades，不被塔防开局/退出/结算覆盖；
 * - 首通奖励只发一次，重复通关发三成。
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, createStorage } = require('./helpers/browser-env');
const ProgressStore = require('../src/js/progress');
const GameEconomy = require('../src/js/economy');

const TOWER_FILES = ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js'];
const SHOP_FILES = ['progress.js', 'economy.js', 'upgrade.js'];
const ACTION_FILES = ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'];
const FIRST_COST = GameEconomy.upgradeCost(0);

function tower(save = createStorage()) {
  const page = boot({ files: TOWER_FILES, save });
  page.global.__nailongTower.game.sound = false;
  return { page, api: page.global.__nailongTower, save };
}

function shop(save) {
  return boot({ files: SHOP_FILES, save });
}

function seed(data) {
  return createStorage({ [ProgressStore.SAVE_KEY]: JSON.stringify(data) });
}

function collect(api, value = 25) {
  api.spawnCustard(200, 100, false, value);
  api.collectCustard(api.game.custards.at(-1).id);
}

for (const path of ['pause', 'topbar']) {
  for (const operation of ['spend', 'collect']) {
    test(`${path} exit never banks in-run custard into milkCoin twice`, () => {
      const { page, api, save } = tower(seed({ milkCoin: 500 }));
      api.startLevel(1);
      assert.equal(api.game.custard, 0);
      if (operation === 'spend') {
        collect(api, 100);
        assert.equal(api.placeUnit('egg', 0, 0), true);
      } else collect(api, 25);
      page.nodes.get(path === 'pause' ? 'pauseButton' : 'homeButton').click();
      assert.equal(api.game.state, 'paused');
      page.nodes.get(path === 'pause' ? 'pauseHome' : 'leaveConfirm').click();
      assert.equal(ProgressStore.load(save).milkCoin, 500);
      page.global.leaveToHome();
      assert.equal(ProgressStore.load(save).milkCoin, 500);
    });
  }
}

test('a stale selection page starts with 0 custard and the latest upgrades', () => {
  const { api, save } = tower(seed({ milkCoin: 500 }));
  shop(save).global.upgradeCharacter('egg');
  api.startLevel(1);
  const current = ProgressStore.load(save);
  assert.equal(current.milkCoin, 500 - FIRST_COST);
  assert.equal(current.upgrades.egg, 1);
  assert.equal(api.game.custard, 0, '局内奶黄永远是 0 起步，不读奶币');
  assert.equal(api.game.babies[0].usesLeft, 2);
});

test('a stale selection does not undo a real action-mode result', () => {
  const save = seed({ milkCoin: 100 });
  const { api } = tower(save);
  const action = boot({ files: ACTION_FILES, save, search: '?mode=level&level=1' });
  action.global.__nailong.state.sound = false;
  action.global.__nailong.winLevel();
  const expected = 100 + GameEconomy.firstClearReward(1);
  assert.equal(ProgressStore.load(save).milkCoin, expected);
  api.startLevel(1);
  assert.equal(ProgressStore.load(save).actionHighestCleared, 1);
  assert.equal(ProgressStore.load(save).milkCoin, expected);
  assert.equal(api.game.custard, 0);
});

for (const result of ['exit', 'win', 'lose']) {
  test(`${result} never undoes a concurrent shop purchase`, () => {
    const { page, api, save } = tower(seed({ milkCoin: 500 }));
    api.startLevel(1);
    collect(api, 300);
    shop(save).global.upgradeCharacter('egg');
    assert.equal(ProgressStore.load(save).milkCoin, 500 - FIRST_COST);
    if (result === 'exit') {
      page.nodes.get('pauseButton').click();
      page.nodes.get('pauseHome').click();
      assert.equal(ProgressStore.load(save).milkCoin, 500 - FIRST_COST);
    } else {
      api.finishGame(result === 'win');
      const expected = result === 'win'
        ? 500 - FIRST_COST + GameEconomy.firstClearReward(1)
        : 500 - FIRST_COST;
      assert.equal(ProgressStore.load(save).milkCoin, expected);
    }
    assert.equal(ProgressStore.load(save).upgrades.egg, 1);
  });
}

for (const won of [true, false]) {
  test(`returning from a ${won ? 'won' : 'lost'} result preserves a later purchase and cannot settle twice`, () => {
    const { page, api, save } = tower(seed({ milkCoin: 500 }));
    api.startLevel(1);
    api.finishGame(won);
    shop(save).global.upgradeCharacter('egg');
    const expected = ProgressStore.load(save).milkCoin;
    assert.equal(expected, won ? 500 + GameEconomy.firstClearReward(1) - FIRST_COST : 500 - FIRST_COST);
    page.nodes.get('resultHome').click();
    api.finishGame(won);
    assert.equal(ProgressStore.load(save).milkCoin, expected);
    assert.equal(ProgressStore.load(save).upgrades.egg, 1);
  });
}

test('two tower results award the first-clear bonus only to the first completion', () => {
  const first = tower(seed({ milkCoin: 0 }));
  const second = tower(first.save);
  first.api.startLevel(1);
  second.api.startLevel(1);
  first.api.finishGame(true);
  second.api.finishGame(true);
  assert.equal(ProgressStore.load(first.save).milkCoin,
    GameEconomy.firstClearReward(1) + GameEconomy.repeatReward(1));
  assert.match(second.page.nodes.get('modal').innerHTML, /重复通关奖励/);
});

test('settlement cannot undo action progress or a newer tower record', () => {
  const { api, save } = tower(seed({ milkCoin: 100 }));
  api.startLevel(1);
  ProgressStore.update(saved => {
    saved.highestCleared = 5;
    saved.selectedLevel = 6;
    saved.actionHighestCleared = 3;
    saved.endlessBest.wave = 9;
  }, save);
  api.finishGame(true);
  const current = ProgressStore.load(save);
  assert.equal(current.highestCleared, 5);
  assert.equal(current.selectedLevel, 6);
  assert.equal(current.actionHighestCleared, 3);
  assert.equal(current.endlessBest.wave, 9);
  assert.equal(current.milkCoin, 100 + GameEconomy.repeatReward(1),
    '低关通关按重复奖励结算，不覆盖更高记录');
});

test('a later shop purchase during a run is kept on exit', () => {
  const { page, api, save } = tower(seed({ milkCoin: 500 }));
  api.startLevel(1);
  collect(api, 25);
  shop(save).global.upgradeCharacter('egg');
  page.nodes.get('pauseButton').click();
  page.nodes.get('pauseHome').click();
  assert.equal(ProgressStore.load(save).milkCoin, 500 - FIRST_COST);
  assert.equal(ProgressStore.load(save).upgrades.egg, 1);
});

test('selecting a newly available tower level keeps other tabs records', () => {
  const { page, save } = tower(seed({ milkCoin: 500 }));
  shop(save).global.upgradeCharacter('egg');
  ProgressStore.update(saved => {
    saved.highestCleared = 2;
    saved.actionHighestCleared = 1;
  }, save);
  page.global.selectLevel(2);
  const current = ProgressStore.load(save);
  assert.equal(current.selectedLevel, 2);
  assert.equal(current.milkCoin, 500 - FIRST_COST);
  assert.equal(current.upgrades.egg, 1);
  assert.equal(current.actionHighestCleared, 1);
});

test('starting a level never tops up milkCoin or resets upgrades/records', () => {
  const { api, save } = tower(seed({
    milkCoin: 0,
    upgrades: { egg: 1 },
    actionHighestCleared: 2
  }));
  api.startLevel(1);
  const current = ProgressStore.load(save);
  assert.equal(current.milkCoin, 0);
  assert.equal(api.game.custard, 0);
  assert.equal(current.upgrades.egg, 1);
  assert.equal(current.actionHighestCleared, 2);
});

test('a tower loss with no win leaves milkCoin and records untouched', () => {
  const { api, save } = tower(seed({ milkCoin: 40 }));
  api.startLevel(1);
  collect(api, 300);
  api.finishGame(false);
  const current = ProgressStore.load(save);
  assert.equal(current.milkCoin, 40);
  assert.equal(current.highestCleared, 0);
});

test('explicit reset still replaces the complete save', () => {
  const { page, save } = tower(seed({ milkCoin: 500 }));
  shop(save).global.upgradeCharacter('egg');
  ProgressStore.update(saved => { saved.actionHighestCleared = 2; }, save);
  page.global.showResetConfirm();
  page.nodes.get('resetConfirm').click();
  assert.deepEqual(ProgressStore.load(save), ProgressStore.defaultProgress());
});
