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
