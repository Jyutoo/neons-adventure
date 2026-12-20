'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, createStorage } = require('./helpers/browser-env');
const ProgressStore = require('../src/js/progress');

function bootLevels(progress = {}) {
  return boot({
    files: ['progress.js', 'economy.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-levels.js'],
    save: createStorage({ [ProgressStore.SAVE_KEY]: JSON.stringify(progress) })
  });
}

for (const [level, segments, boss] of [[1, 2, '奶康'], [3, 3, '莓罐熊'], [5, 3, '荷笠蛙'], [9, 4, '枫扇狐'], [12, 5, '奶康']]) {
  test(`level ${level} preview reports ${segments} combat segments and the boss`, () => {
    const page = bootLevels({ endlessBest: { wave: 36 } });
    page.global.selectLevel(level);
    const preview = page.nodes.get('levelPreview').innerHTML;
    assert.match(preview, new RegExp(`${segments} 段战斗`));
    assert.match(preview, new RegExp(boss));
  });
}

test('replaying a cleared level still shows its actual length', () => {
  const page = bootLevels({ actionHighestCleared: 5, endlessBest: { wave: 36 } });
  page.global.selectLevel(5);
  const preview = page.nodes.get('levelPreview').innerHTML;
  assert.match(preview, /已通关/);
  assert.match(preview, /3 段战斗/);
});

for (const [wave, cleared, message] of [
  [0, 0, /第 3 波.*第 2 关/],
  [2, 1, /通关第 2 关.*第 6 波.*第 3 关/],
  [3, 1, /通关第 2 关.*第 6 波.*第 3 关/],
  [33, 0, /全部.*解锁/]
]) {
  test(`unlock guidance lists both routes for wave ${wave} and cleared ${cleared}`, () => {
    const page = bootLevels({ endlessBest: { wave }, actionHighestCleared: cleared });
    assert.match(page.nodes.get('unlockHint')?.textContent || '', message);
  });
}

test('clicking a locked level explains its target without changing the selection', () => {
  const page = bootLevels({ endlessBest: { wave: 2 } });
  const before = page.nodes.get('levelPreview').innerHTML;
  page.nodes.get('levelTrack').children[1].click();
  assert.match(page.nodes.get('unlockHint')?.textContent || '', /第 2 关.*第 3 波/);
  assert.equal(page.nodes.get('levelPreview').innerHTML, before);
  assert.equal(page.global.location.href, 'index.html');
});

test('available level clicks still select the level and start the correct battle', () => {
  const page = bootLevels({ endlessBest: { wave: 3 } });
  page.nodes.get('levelTrack').children[1].click();
  assert.match(page.nodes.get('levelPreview').innerHTML, /第 2 关/);
  page.nodes.get('startButton').click();
  assert.equal(page.global.location.href, 'action.html?mode=level&level=2');
});

test('level select restores the last chosen level instead of always starting at level 1', () => {
  const save = createStorage({
    [ProgressStore.SAVE_KEY]: JSON.stringify({ endlessBest: { wave: 9 }, actionHighestCleared: 0 })
  });
  const files = ['progress.js', 'economy.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-levels.js'];
  const first = boot({ files, save });
  assert.match(first.nodes.get('levelPreview').innerHTML, /<h3>第 1 关<\/h3>/);

  first.global.selectLevel(3);
  assert.equal(ProgressStore.load(save).actionSelectedLevel, 3);

  const second = boot({ files, save });
  assert.match(second.nodes.get('levelPreview').innerHTML, /<h3>第 3 关<\/h3>/);
});

test('stored level selection is clamped to the levels unlocked by endless', () => {
  const page = bootLevels({ endlessBest: { wave: 2 }, actionSelectedLevel: 9 });
  assert.match(page.nodes.get('levelPreview').innerHTML, /<h3>第 1 关<\/h3>/);
});

test('level select opens the page that contains the stored selection', () => {
  const page = bootLevels({ endlessBest: { wave: 36 }, actionSelectedLevel: 8 });
  assert.match(page.nodes.get('levelPreview').innerHTML, /<h3>第 8 关<\/h3>/);
  assert.equal(page.nodes.get('trackRange').textContent, '第 6 – 10 关');
});

test('cleared state follows the real cleared set instead of the highest record', () => {
  const page = bootLevels({ endlessBest: { wave: 36 }, actionHighestCleared: 5, actionCleared: [5] });
  const cards = page.nodes.get('levelTrack').children;
  assert.equal(cards[4].classList.contains('cleared'), true, '第 5 关应显示已通关');
  assert.equal(cards[0].classList.contains('cleared'), false, '第 1 关没有真实通关过');
  assert.equal(page.nodes.get('actionCleared').textContent, 1);
});

test('unlock guidance points to the first gap after skipping levels', () => {
  const page = bootLevels({ endlessBest: { wave: 6 }, actionCleared: [1, 3] });
  assert.match(page.nodes.get('unlockHint').textContent, /第 2 关.*第 9 波.*第 4 关/);
  const locked = page.nodes.get('levelTrack').children[3];
  locked.click();
  assert.match(locked.getAttribute('aria-label'), /第 2 关/);
  assert.match(page.nodes.get('unlockHint').textContent, /第 2 关/);
});

test('four chapters share artwork between stage and preview across all twelve levels', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const logic = require('../src/js/action-logic');
  const names = ['草莓牧场', '水车茶坊', '红枫廊桥', '雪夜云宫'];
  for (let level = 1; level <= 12; level++) {
    const chapter = logic.levelConfig(level).chapter;
    assert.equal(chapter.name, names[Math.floor((level - 1) / 3)]);
    const file = path.join(__dirname, '../src', chapter.image);
    assert.ok(fs.statSync(file).size < 360 * 1024);
    const page = bootLevels({ endlessBest: { wave: 33 } });
    page.global.selectLevel(level);
    const preview = page.nodes.get('levelPreview');
    assert.ok(preview.innerHTML.includes(chapter.name));
    assert.ok(preview.style.getPropertyValue('--chapter-art').includes(chapter.image));
  }
});
