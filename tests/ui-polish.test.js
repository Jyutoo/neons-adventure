'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, createStorage } = require('./helpers/browser-env');
const ProgressStore = require('../src/js/progress');

const SRC = path.join(__dirname, '..', 'src');
const read = rel => fs.readFileSync(path.join(SRC, rel), 'utf8');

const ACTION_FILES = [
  'progress.js', 'economy.js', 'dialog.js', 'orientation.js',
  'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'
];

function bootAction() {
  return boot({
    files: ACTION_FILES,
    search: '?mode=endless',
    globals: {
      matchMedia: query => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      addEventListener() {},
      removeEventListener() {}
    }
  });
}

test('横版玩法说明自带可滚动结构与双关闭按钮，触屏点击关闭或遮罩只退回暂停菜单', () => {
  const env = bootAction();
  const api = env.global.__nailong;
  const overlay = env.nodes.get('overlay');

  api.showHelp();
  assert.match(overlay.innerHTML, /class="result-card help-card"/);
  assert.match(overlay.innerHTML, /class="help-scroll"/);
  assert.match(overlay.innerHTML, /id="helpCloseTop"/);
  assert.match(overlay.innerHTML, /id="helpClose"/);
  assert.notEqual(overlay.innerHTML.match(/id="helpCloseTop"/g).length, 0);

  // 顶部 × 按钮关闭后回到暂停菜单，而不是直接恢复战斗
  env.nodes.get('helpCloseTop').click();
  assert.ok(overlay.innerHTML.includes('游戏已暂停'));
  assert.equal(api.state.status, 'paused');

  // 底部“知道了”按钮同样退回暂停菜单
  api.showHelp();
  env.nodes.get('helpClose').click();
  assert.ok(overlay.innerHTML.includes('游戏已暂停'));

  // 点遮罩空白处退回暂停菜单；非帮助弹窗点遮罩不误关暂停菜单
  api.showHelp();
  overlay.dispatch('click', { target: overlay });
  assert.ok(overlay.innerHTML.includes('游戏已暂停'));
  assert.ok(overlay.classList.contains('visible'), '暂停弹窗仍保持打开');

  overlay.dispatch('click', { target: overlay });
  assert.ok(overlay.classList.contains('visible'), '非帮助态点遮罩不应直接关闭暂停菜单');
});

test('横版帮助卡片样式定义在横版样式表中，不依赖 menu.css', () => {
  const css = read('css/action.css');
  const rule = css.match(/\.result-card\.help-card \{([^}]*)\}/);
  assert.ok(rule, 'action.css 必须定义 .result-card.help-card');
  assert.match(rule[1], /max-height:/);
  assert.match(rule[1], /overflow: hidden/);
  const scrollRule = css.match(/\.help-scroll \{([^}]*)\}/);
  assert.ok(scrollRule && /overflow-y:\s*auto/.test(scrollRule[1]));
});

test('横版选关分页不重叠，末页只有第 11–12 关且上一页回到 6–10', () => {
  const progress = { endlessBest: { wave: 36 }, actionCleared: [1, 2, 3], actionHighestCleared: 3 };
  const { nodes } = boot({
    files: ['progress.js', 'economy.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-levels.js'],
    save: createStorage({ [ProgressStore.SAVE_KEY]: JSON.stringify(progress) })
  });
  const range = () => nodes.get('trackRange').textContent;
  assert.equal(range(), '第 1 – 5 关');
  nodes.get('trackNext').click();
  assert.equal(range(), '第 6 – 10 关');
  nodes.get('trackNext').click();
  assert.equal(range(), '第 11 – 12 关');
  nodes.get('trackNext').click();
  assert.equal(range(), '第 11 – 12 关', '末页再次下一页不应回跳覆盖第 8–10 关');
  nodes.get('trackPrev').click();
  assert.equal(range(), '第 6 – 10 关');
  nodes.get('trackPrev').click();
  assert.equal(range(), '第 1 – 5 关');
});

test('横版选关卡使用 SVG 锁与独立星级标签，不再用 emoji 锁或星星替换章节名', () => {
  const { global, nodes } = boot({
    files: ['progress.js', 'economy.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-levels.js'],
    save: createStorage({ [ProgressStore.SAVE_KEY]: JSON.stringify({ actionHighestCleared: 1, actionCleared: [1] }) })
  });
  global.selectLevel(1);
  const cards = nodes.get('levelTrack').children;
  assert.ok(cards.length >= 5);
  const label = (cards[0].innerHTML.match(/class="level-number">([^<]+)</) || [])[1] || '';
  assert.ok(label.trim().length >= 2 && !label.includes('★'), '已通关卡仍显示章节名而非星星');
  const lockedCard = cards.find(c => c.classList.contains('locked'));
  assert.ok(lockedCard, '存在锁定关卡卡');
  assert.ok(lockedCard.innerHTML.includes('level-lock-icon') && lockedCard.innerHTML.includes('<svg'), '锁定卡使用内联 SVG 锁');
  assert.ok(!read('css/action-levels.css').includes('\\1F512'), '不再使用 emoji 锁伪元素');
  assert.ok(read('action-levels.html').indexOf('id="levelPreview"') < read('action-levels.html').indexOf('class="level-track-wrap"'),
    '选关预览在开始按钮首屏可见的顺序内保持在上');
});

test('塔防 rAF 帧间隔做非负钳制，返回主菜单不闪现内嵌大厅', () => {
  const gameJs = read('js/game.js');
  assert.match(gameJs, /Math\.max\(0, Math\.min\(\(now - lastFrame\) \/ 1000, \.05\)\)/);
  const fn = gameJs.match(/function leaveToHome\(\) \{[\s\S]*?\n\}/);
  assert.ok(fn, '存在 leaveToHome');
  assert.ok(!fn[0].includes('showHome()'), 'leaveToHome 不应先调用 showHome 闪现内嵌大厅');
});

test('贴纸主题层的按钮覆盖不抬高选择器权重，奶币数字与斜杠零隔离', () => {
  const theme = read('css/theme.css');
  assert.ok(!theme.includes('.primary-button:not(.ghost)'), '使用 :where 避免 :not() 抬高主按钮权重');
  assert.match(theme, /\.milkcoin-balance strong\[data-milkcoin-balance\][^{]*\{[^}]*font-family:/);
  const towerCss = read('css/styles.css');
  assert.match(towerCss, /\.unit-card\.cooling \.cooldown-text \{ display: grid; \}/);
});

test("首页玩法选择卡悬停不清空背景图，背景图由独立伪元素层承载放大", () => {
  const menu = read("css/menu.css");
  const hoverRules = [...menu.matchAll(/\.mode-option:hover\s*\{([^}]+)\}/g)].map(m => m[1]);
  assert.ok(hoverRules.length >= 2, "存在 .mode-option:hover 规则");
  for (const body of hoverRules) {
    assert.ok(!/(?:^|;)\s*background\s*:/.test(body), ".mode-option:hover 不能使用 background 简写清空图片");
    assert.ok(!body.includes("background-color: #e8f1d9"), "风景卡悬停不覆盖为纯绿色块");
  }
  assert.match(menu, /\.mode-option::before\s*\{[^}]*url\("\.\.\/assets\/chapters\/meadow\.webp"\) center \/ cover no-repeat/);
  assert.match(menu, /\.mode-option:last-child::before\s*\{[^}]*moon\.webp/);
  assert.ok(menu.includes('.mode-option:hover::before { transform: scale(1.08); }'), '悬停时背景伪元素放大 1.08 倍');
});

test('快乐体子集覆盖全部界面 HTML/JS 汉字，避免同一标题内混用回退字体', () => {
  const { readWoff2Codepoints } = require('./helpers/woff2.js');
  const cmap = readWoff2Codepoints(path.join(SRC, 'assets', 'ui', 'zcool-kuaile.woff2'));
  const chars = new Set();
  for (const f of fs.readdirSync(SRC).filter(name => name.endsWith('.html'))) {
    for (const ch of fs.readFileSync(path.join(SRC, f), 'utf8')) chars.add(ch);
  }
  for (const f of fs.readdirSync(path.join(SRC, 'js')).filter(name => name.endsWith('.js'))) {
    for (const ch of fs.readFileSync(path.join(SRC, 'js', f), 'utf8')) chars.add(ch);
  }
  const missing = [...chars].filter(ch => {
    const cp = ch.codePointAt(0);
    return cp >= 0x4E00 && cp <= 0x9FFF && !cmap.has(cp);
  });
  assert.deepEqual(missing, [], `字体子集缺少界面汉字：${missing.join('')}（请运行 python tools/update-display-font.py 重新生成）`);
  for (const ch of '共振易伤') assert.ok(cmap.has(ch.codePointAt(0)), `「${ch}」须在快乐体子集中`);
});
