'use strict';
/**
 * H 批次可访问性护栏：
 *  - H-1 弹窗语义、焦点圈定、焦点归还与焦点圈
 *  - H-2 prefers-reduced-motion
 *  - H-3 关键字号下限
 *
 * Run:  node --test tests/accessibility.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, createStorage } = require('./helpers/browser-env');

const SRC = path.resolve(__dirname, '..', 'src');
const read = (...parts) => fs.readFileSync(path.join(SRC, ...parts), 'utf8');
const readJs = name => require('../src/js/' + name);

// ── 极简焦点 DOM：只实现 DialogA11y 用到的接口 ─────────────────────────────

function createFocusDom() {
  const doc = { activeElement: null, body: null };
  function el(tag, { id = '', attrs = {}, visible = true } = {}) {
    const classes = new Set();
    const attributes = new Map(Object.entries(attrs));
    const node = {
      tagName: tag.toUpperCase(),
      id,
      ownerDocument: doc,
      hidden: false,
      visible,
      focusedCount: 0,
      listeners: new Map(),
      classList: {
        add(...names) { names.forEach(name => classes.add(name)); },
        remove(...names) { names.forEach(name => classes.delete(name)); },
        contains(name) { return classes.has(name); }
      },
      setAttribute(name, value) { attributes.set(name, String(value)); },
      getAttribute(name) { return attributes.has(name) ? attributes.get(name) : null; },
      hasAttribute(name) { return attributes.has(name); },
      removeAttribute(name) { attributes.delete(name); },
      addEventListener(type, listener) {
        if (!node.listeners.has(type)) node.listeners.set(type, []);
        node.listeners.get(type).push(listener);
      },
      removeEventListener(type, listener) {
        const list = node.listeners.get(type) || [];
        const index = list.indexOf(listener);
        if (index >= 0) list.splice(index, 1);
      },
      focus() { node.focusedCount += 1; doc.activeElement = node; },
      getClientRects() { return node.visible ? [{}] : []; },
      dispatchKey(key, extra = {}) {
        const event = {
          key,
          code: extra.code || key,
          shiftKey: Boolean(extra.shiftKey),
          defaultPrevented: false,
          stopped: false,
          preventDefault() { this.defaultPrevented = true; },
          stopPropagation() { this.stopped = true; },
          target: doc.activeElement
        };
        for (const listener of [...(node.listeners.get('keydown') || [])]) listener(event);
        return event;
      }
    };
    return node;
  }

  doc.body = el('body');
  doc.activeElement = doc.body;
  const opener = el('button', { id: 'opener' });
  const container = el('div', { id: 'modal' });
  container.setAttribute('tabindex', '-1');
  const card = el('div', { id: 'card' });
  const heading = el('h2', { id: '' });
  const first = el('button', { id: 'first' });
  const last = el('a', { id: 'last', attrs: { href: '#' } });
  const hiddenButton = el('button', { id: 'hidden', visible: false });
  const focusables = [first, last, hiddenButton];

  card.querySelector = selector => (selector === 'h2, h3' ? heading : null);
  card.focus = () => { card.focusedCount += 1; doc.activeElement = card; };
  card.focusedCount = 0;
  container.querySelector = selector => {
    if (selector === '.modal-card, .result-card, .upgrade-card') return card;
    if (selector === 'h2, h3') return heading;
    return null;
  };
  container.querySelectorAll = selector => (/tabindex|button|a\[href\]/.test(selector) ? focusables : []);
  container.contains = target => target === card || focusables.includes(target);
  container.appendChild = () => {};

  return { doc, opener, container, card, heading, first, last, hiddenButton };
}

test('H-1 弹窗打开：写入语义、聚焦面板，Tab/Shift+Tab 圈定在可见可聚焦元素内', () => {
  const { doc, container, card, heading, first, last, hiddenButton } = createFocusDom();
  const api = readJs('dialog.js');
  doc.activeElement = doc.body;
  api.open(container);

  assert.equal(container.getAttribute('role'), 'dialog');
  assert.equal(container.getAttribute('aria-modal'), 'true');
  assert.equal(container.getAttribute('aria-hidden'), 'false');
  assert.ok(container.classList.contains('visible'));
  assert.ok(heading.id, '标题应生成 id');
  assert.equal(container.getAttribute('aria-labelledby'), heading.id);
  assert.equal(card.getAttribute('tabindex'), '-1');
  assert.equal(doc.activeElement, card, '打开后焦点应移入弹窗面板');

  // 从面板出发按 Tab 落到首个按钮；从最后一个 Tab 回到第一个
  let event = container.dispatchKey('Tab');
  assert.equal(event.defaultPrevented, true);
  assert.equal(doc.activeElement, first);

  doc.activeElement = last;
  event = container.dispatchKey('Tab');
  assert.equal(event.defaultPrevented, true);
  assert.equal(doc.activeElement, first, '末尾 Tab 应回到开头');

  event = container.dispatchKey('Tab', { shiftKey: true });
  assert.equal(event.defaultPrevented, true);
  assert.equal(doc.activeElement, last, '开头 Shift+Tab 应回到末尾');

  // 中间元素不拦截，让浏览器按正常顺序移动；隐藏按钮不参与
  doc.activeElement = first;
  event = container.dispatchKey('Tab');
  assert.equal(event.defaultPrevented, false);
  assert.equal(hiddenButton.focusedCount, 0);
});

test('H-1 弹窗关闭：还原 aria-hidden、解除焦点圈并把焦点还给触发元素', () => {
  const { doc, opener, container, card, last } = createFocusDom();
  const api = readJs('dialog.js');
  doc.activeElement = opener;
  api.open(container);
  assert.equal(doc.activeElement, card);

  // 弹窗内换内容再次打开时，不应覆盖最初的触发元素
  api.open(container);
  doc.activeElement = last;
  api.close(container);

  assert.ok(!container.classList.contains('visible'));
  assert.equal(container.getAttribute('aria-hidden'), 'true');
  assert.equal(container.getAttribute('aria-modal'), null);
  assert.equal(doc.activeElement, opener, '关闭后应把焦点还给触发按钮');
  assert.equal((container.listeners.get('keydown') || []).length, 0, '关闭后应解除 keydown 焦点圈');

  // 关闭后按键不再被弹窗拦截
  doc.activeElement = opener;
  const event = container.dispatchKey('Tab');
  assert.equal(event.defaultPrevented, false);
});

test('H-1 Esc 仅在弹窗提供 onEscape 时回调，且阻止继续冒泡', () => {
  const { container, card } = createFocusDom();
  const api = readJs('dialog.js');
  let calls = 0;
  api.open(container, { onEscape: () => { calls += 1; } });
  let event = container.dispatchKey('Escape');
  assert.equal(calls, 1);
  assert.equal(event.defaultPrevented, true);
  assert.equal(event.stopped, true);

  api.close(container);
  api.open(container);
  event = container.dispatchKey('Escape');
  assert.equal(calls, 1, '未提供 onEscape 时不回调');
  assert.equal(event.defaultPrevented, false);
  assert.equal(card.focusedCount >= 2, true);
});

test('H-1 页面接入：三页加载 dialog.js、静态弹窗带 dialog 语义', () => {
  const index = read('index.html');
  const game = read('game.html');
  const action = read('action.html');
  for (const [name, html, script] of [
    ['index.html', index, 'js/menu.js'],
    ['game.html', game, 'js/game.js'],
    ['action.html', action, 'js/action.js']
  ]) {
    const dialogAt = html.indexOf('js/dialog.js');
    const pageAt = html.indexOf(script);
    assert.ok(dialogAt > 0, `${name} 未加载 dialog.js`);
    assert.ok(dialogAt < pageAt, `${name} 的 dialog.js 必须在 ${script} 之前`);
  }
  assert.match(index, /id="modeModal"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="modeModalTitle"/);
  assert.match(index, /id="helpModal"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="helpModalTitle"/);
  assert.ok(index.includes('<h2 id="modeModalTitle">选择玩法</h2>'));
  assert.ok(index.includes('<h2 id="helpModalTitle">两种玩法</h2>'));
  assert.match(game, /id="modal"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-hidden="true"/);
  assert.match(action, /id="overlay"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-hidden="true"/);
});

test('H-1 塔防真实弹窗接入 DialogA11y：打开写入语义、关闭还原 aria-hidden', () => {
  const env = boot({ files: ['progress.js', 'economy.js', 'tower-logic.js', 'dialog.js', 'orientation.js', 'game.js'] });
  const api = env.global.__nailongTower;
  api.game.sound = false;
  api.startLevel(1);
  api.game.state = 'paused';
  const modal = env.document.getElementById('modal');
  env.global.showHelp();
  assert.ok(modal.classList.contains('visible'));
  assert.equal(modal.getAttribute('role'), 'dialog');
  assert.equal(modal.getAttribute('aria-modal'), 'true');
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
  assert.equal(modal.getAttribute('aria-labelledby'), 'dialog-title');

  env.global.hideModal();
  assert.ok(!modal.classList.contains('visible'));
  assert.equal(modal.getAttribute('aria-hidden'), 'true');
  assert.equal(modal.getAttribute('aria-modal'), null);
});

test('H-1 焦点圈样式：卡片、格子与弹窗面板有明确的 focus-visible 规则', () => {
  const styles = read('css', 'styles.css');
  assert.match(styles, /\.unit-card:focus-visible,\s*\.cell:focus-visible/);
  assert.match(styles, /outline-offset:\s*-4px/);
  assert.match(styles, /\.modal-card:focus,\s*\.result-card:focus,\s*\.upgrade-card:focus\s*\{\s*outline:\s*none;/);
  const action = read('css', 'action.css');
  assert.match(action, /\.upgrade-option:focus-visible/);
});

test('H-2 五个样式表均完整降级动效：动画/过渡关闭并保留静态预警', () => {
  for (const file of ['styles.css', 'action.css', 'menu.css', 'upgrade.css', 'action-levels.css']) {
    const css = read('css', file);
    const start = css.search(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
    assert.ok(start >= 0, `${file} 缺少 prefers-reduced-motion 规则`);
    const block = css.slice(start).replace(/\s+/g, ' ');
    assert.ok(/animation: ?none ?!important/.test(block), `${file} 降级规则未关闭动画`);
    assert.ok(/transition: ?none ?!important/.test(block), `${file} 降级规则未关闭过渡`);
  }
  const action = read('css', 'action.css');
  const reduceBlock = action.slice(action.search(/@media \(prefers-reduced-motion: reduce\) \{\s*\n\s*\*,/));
  assert.match(reduceBlock, /\.enemy\.boss\.windup img \{[^}]*filter:/, '横版 Boss 蓄力预警在减动效下应有静态高亮');
  assert.match(reduceBlock, /\.enemy\.windup img \{[^}]*filter:/, '横版敌人蓄力预警在减动效下应有静态高亮');
  assert.match(read('css', 'menu.css'), /\.mode-card:hover[^{]*\{ transform: ?none/);
});

test('H-2 减动效下横版命中不触发顿帧与震屏，正常偏好保持原反馈', () => {
  const makeEnv = reduced => boot({
    files: ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'],
    search: '?mode=endless',
    globals: {
      matchMedia: query => ({
        matches: query.includes('prefers-reduced-motion') ? reduced : false,
        addEventListener() {}, removeEventListener() {}
      })
    }
  });
  const normal = makeEnv(false);
  const normalApi = normal.global.__nailong;
  normalApi.state.sound = false;
  normalApi.resetActionGame();
  normalApi.state.sound = false;
  const enemyA = normalApi.spawnEnemy('basic', 760);
  enemyA.hp = 500;
  normalApi.state.hitstop = 0;
  normalApi.state.shake = 0;
  normalApi.damageEnemy(enemyA, 12, 0, 1);
  assert.ok(normalApi.state.hitstop > 0, '正常模式命中应触发顿帧');
  assert.ok(normalApi.state.shake > 0, '正常模式命中应触发震屏');

  const reduced = makeEnv(true);
  const reducedApi = reduced.global.__nailong;
  reducedApi.state.sound = false;
  reducedApi.resetActionGame();
  reducedApi.state.sound = false;
  const enemyB = reducedApi.spawnEnemy('basic', 760);
  enemyB.hp = 500;
  reducedApi.state.hitstop = 0;
  reducedApi.state.shake = 0;
  reducedApi.damageEnemy(enemyB, 12, 0, 1);
  assert.equal(enemyB.hp, 488, '减动效只关闭镜头反馈，不改变伤害');
  assert.equal(reducedApi.state.hitstop, 0, '减动效下命中不应顿帧');
  assert.equal(reducedApi.state.shake, 0, '减动效下命中不应震屏');
});

test('H-3 字号下限：正文与说明抬到 12–13px，辅助标签不再低于 10px', () => {
  const styles = read('css', 'styles.css');
  const floorAt = styles.indexOf('H-3 可读字号下限');
  assert.ok(floorAt > 0, 'styles.css 缺少 H-3 字号下限覆盖段');
  const floor = styles.slice(floorAt);
  for (const [selector, size] of [
    ['.card-name', 13], ['.card-role', 11], ['.card-cost', 12],
    ['.unit-detail p', 12], ['.detail-stats', 11], ['.status-message', 13],
    ['.help-list div', 13], ['.modal-card > p', 14], ['.modal-card > small', 11],
    ['.result-stats span', 11], ['.result-reward span', 11],
    ['.wallet-stats', 12], ['.node-index', 11], ['.node-status', 11], ['.node-reward', 12],
    ['.node-boss', 10], ['.preview-kicker', 10], ['.preview-tags span', 11],
    ['.enemy-chip', 10], ['.home-tips', 11], ['.unlock-requirement', 11],
    ['.roster-copy span', 12], ['.home-footer', 11]
  ]) {
    const rx = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^{]*\\{[^}]*font-size:\\s*' + size + 'px');
    assert.match(floor, rx, `${selector} 字号应至少为 ${size}px`);
  }
  assert.match(floor, /@media \(max-width: 900px\) \{[\s\S]*?\.card-name \{ font-size: 11px;[\s\S]*?\.card-role \{ font-size: 10px;[\s\S]*?\.home-tips \{ font-size: 10px;/);
  assert.match(floor, /\.home-main, \.home-main > \* \{ min-width: 0; \}/, '窄屏选关主页网格必须允许收缩，不能被轨道内容撑宽');
  assert.match(floor, /\.roster-card \{ flex-wrap: wrap; \}/, '图鉴锁定卡的解锁条件应换行避免角色说明被截断');
  assert.match(floor, /\.unit-card\.locked \.card-lock \{[^}]*background: #edf1e6/);

  const action = read('css', 'action.css');
  assert.match(action, /\.hp-track span, \.xp-track span, \.shield-track span \{[^}]*font-size: 12px/);
  assert.match(action, /\.upgrade-chip \{[^}]*font-size: 12px/);

  const levels = read('css', 'action-levels.css');
  assert.match(levels, /\.level-number \{[^}]*font-size: 11px/);
  assert.match(levels, /\.boss-tag \{[^}]*font-size: 11px/);
  assert.match(levels, /\.preview-kicker \{[^}]*font-size: 12px/);

  const upgrade = read('css', 'upgrade.css');
  assert.match(upgrade, /\.effect-mode \{[\s\S]*?font-size: 11px;/);

  // 卡牌用四字简短职责，避免 106px / 92px 卡牌裁切长职责；详情与图鉴仍展示完整职责
  const gameJs = read('js', 'game.js');
  const towerDataJs = read('js', 'tower-data.js');
  assert.ok(gameJs.includes("${type.cardRole || type.role}"), '卡牌未使用简短职责');
  assert.ok(towerDataJs.includes("role: '毒液持续伤害', cardRole: '持续毒伤'"));
  assert.ok(towerDataJs.includes("role: '高耐久防线', cardRole: '肉盾防线'"));
  assert.ok(towerDataJs.includes("role: '双目标攻击', cardRole: '双发果核'"));
  const cardRoles = [...towerDataJs.matchAll(/cardRole: '([^']+)'/g)].map(m => m[1]);
  assert.equal(cardRoles.length, 3);
  for (const role of cardRoles) assert.ok([...role].length <= 4, `卡牌职责「${role}」超过四字`);

  const menu = read('css', 'menu.css');
  assert.match(menu, /\.mode-copy span \{[^}]*font-size: clamp\(11px,/);
  assert.match(read('index.html'), /alt="奶家人的奇妙冒险"/);
});

test('动作模式帮助弹窗按 Esc / P 返回暂停菜单，而不是直接恢复对局', () => {
  const ACTION_FILES = ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'];
  const keyListeners = [];
  const env = boot({
    files: ACTION_FILES,
    search: '?mode=endless',
    globals: {
      matchMedia: query => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      addEventListener(type, listener) { if (type === 'keydown') keyListeners.push(listener); },
      removeEventListener(type, listener) {
        if (type !== 'keydown') return;
        const index = keyListeners.indexOf(listener);
        if (index >= 0) keyListeners.splice(index, 1);
      }
    }
  });
  const api = env.global.__nailong;
  api.state.sound = false;
  api.resetActionGame();
  api.state.sound = false;
  api.state.spawnQueue = [];
  api.state.enemies = [];
  api.state.intermission = 9999;
  const overlay = env.document.getElementById('overlay');
  const press = code => {
    const event = {
      code,
      key: code === 'Escape' ? 'Escape' : code,
      repeat: false,
      target: null,
      preventDefault() {},
      stopPropagation() {}
    };
    [...keyListeners].forEach(listener => listener(event));
  };

  press('Escape');
  assert.equal(api.state.status, 'paused', 'Esc 应先进入暂停');
  assert.ok(overlay.innerHTML.includes('游戏已暂停'));

  api.showHelp();
  assert.equal(api.state.status, 'paused');
  assert.ok(overlay.innerHTML.includes('help-card'), '玩法说明应已打开');
  assert.ok(!overlay.innerHTML.includes('游戏已暂停'));

  press('Escape');
  assert.equal(api.state.status, 'paused', '帮助态按 Esc 不应直接恢复游戏');
  assert.ok(overlay.classList.contains('visible'));
  assert.ok(overlay.innerHTML.includes('游戏已暂停'), 'Esc 应回到暂停菜单');

  api.showHelp();
  press('KeyP');
  assert.equal(api.state.status, 'paused', '帮助态按 P 也应返回暂停菜单');
  assert.ok(overlay.innerHTML.includes('游戏已暂停'));

  press('Escape');
  assert.equal(api.state.status, 'playing', '暂停菜单上按 Esc 才恢复对局');
  assert.equal(overlay.classList.contains('visible'), false, '恢复后弹窗应关闭');
});
