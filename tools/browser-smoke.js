#!/usr/bin/env node
'use strict';
/**
 * 浏览器冒烟脚本（无第三方依赖）。
 *
 * 自带静态服务器（只服务 src/，随机本地端口）并使用无头 Chrome / Edge 通过 CDP
 * 逐页加载、执行关键交互，检查失败请求、控制台错误与页面异常。
 * 需要 Node.js 22+（内置 fetch 与 WebSocket）以及本机已安装的 Chrome / Edge；
 * 可用环境变量 CHROME_PATH 指定浏览器可执行文件。
 *
 * 用法： node tools/browser-smoke.js
 * 退出码： 0 = 全部通过；1 = 存在失败项或启动失败。
 */

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', 'src');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json; charset=utf-8'
};
const IGNORE_CONSOLE = /AudioContext|autoplay/i;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function findBrowser() {
  const fromEnv = process.env.CHROME_PATH;
  if (fromEnv) {
    if (!fs.existsSync(fromEnv)) throw new Error(`CHROME_PATH 指向的浏览器不存在：${fromEnv}`);
    return fromEnv;
  }
  const candidates = [];
  if (process.platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env.LOCALAPPDATA || '';
    candidates.push(
      path.join(pf, 'Google/Chrome/Application/chrome.exe'),
      path.join(pf86, 'Google/Chrome/Application/chrome.exe'),
      local && path.join(local, 'Google/Chrome/Application/chrome.exe'),
      path.join(pf, 'Microsoft/Edge/Application/msedge.exe'),
      path.join(pf86, 'Microsoft/Edge/Application/msedge.exe')
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'
    );
  } else {
    candidates.push(
      '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium',
      '/usr/bin/chromium-browser', '/snap/bin/chromium', '/usr/bin/microsoft-edge'
    );
  }
  const found = candidates.find(candidate => candidate && fs.existsSync(candidate));
  if (!found) {
    throw new Error('找不到 Chrome / Edge，请通过环境变量 CHROME_PATH 指定浏览器可执行文件');
  }
  return found;
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const url = new URL(req.url, 'http://127.0.0.1');
        let pathname = decodeURIComponent(url.pathname);
        if (pathname.endsWith('/')) pathname += 'index.html';
        const file = path.resolve(ROOT, '.' + pathname);
        if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
          res.writeHead(403);
          res.end('forbidden');
          return;
        }
        fs.readFile(file, (err, data) => {
          if (err) {
            res.writeHead(404);
            res.end('not found');
            return;
          }
          res.writeHead(200, {
            'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
            'Cache-Control': 'no-store'
          });
          res.end(data);
        });
      } catch {
        res.writeHead(400);
        res.end('bad request');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, base: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

async function launchBrowser() {
  if (typeof fetch !== 'function' || typeof WebSocket !== 'function') {
    throw new Error('需要 Node.js 22+（内置 fetch 与 WebSocket）');
  }
  const executable = findBrowser();
  const port = await freePort();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'neons-smoke-'));
  const child = spawn(executable, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--mute-audio',
    '--window-size=1280,900',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    'about:blank'
  ], { stdio: 'ignore' });

  let target = null;
  for (let i = 0; i < 80 && !target; i += 1) {
    await sleep(200);
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      target = list.find(item => item.type === 'page');
    } catch {}
  }
  if (!target) {
    child.kill();
    throw new Error('无头浏览器调试端口未就绪');
  }
  return { child, profile, wsUrl: target.webSocketDebuggerUrl };
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.pending = new Map();
    this.events = [];
    ws.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(JSON.stringify(message.error)));
        else resolve(message.result);
      } else if (message.method) {
        this.events.push(message);
      }
    };
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true
    });
    if (result.exceptionDetails) {
      const details = result.exceptionDetails;
      throw new Error(details.exception?.description || details.text || '页面脚本异常');
    }
    return result.result.value;
  }

  clearEvents() { this.events.length = 0; }

  async viewport(width, height) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width < 900
    });
    await sleep(120);
  }

  async navigate(url) {
    this.clearEvents();
    await this.send('Page.navigate', { url });
    for (let i = 0; i < 60; i += 1) {
      await sleep(120);
      try {
        if (await this.evaluate('document.readyState') === 'complete') break;
      } catch {}
    }
    await sleep(420);
  }

  async key(key, code, vk, modifiers = 0, text) {
    await this.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers,
      ...(text ? { text } : {})
    });
    await this.send('Input.dispatchKeyEvent', {
      type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers
    });
    await sleep(140);
  }

  pageErrors() {
    const failed = this.events
      .filter(event => event.method === 'Network.loadingFailed')
      .map(event => {
        const source = this.events.find(entry => entry.method === 'Network.requestWillBeSent'
          && entry.params.requestId === event.params.requestId);
        return `请求失败: ${event.params.errorText} ${source?.params.request.url || event.params.type}`;
      });
    const exceptions = this.events
      .filter(event => event.method === 'Runtime.exceptionThrown')
      .map(event => `页面异常: ${event.params.exceptionDetails.exception?.description || event.params.exceptionDetails.text}`);
    const logs = this.events
      .filter(event => event.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(event.params.type))
      .map(event => `控制台 ${event.params.type}: ${event.params.args.map(arg => arg.value ?? '').join(' ')}`)
      .filter(text => !IGNORE_CONSOLE.test(text));
    return [...failed, ...exceptions, ...logs];
  }
}

function createRunner() {
  const results = [];
  async function step(name, fn) {
    try {
      const detail = await fn();
      results.push({ name, ok: true, detail: detail || '' });
      console.log(`ok   ${name}${detail ? ` — ${detail}` : ''}`);
    } catch (error) {
      const message = error && error.message ? error.message : String(error);
      results.push({ name, ok: false, detail: message });
      console.log(`FAIL ${name} — ${message}`);
    }
  }
  return { step, results };
}

function must(condition, message) {
  if (!condition) throw new Error(message);
}

function noErrors(cdp, label) {
  const errors = cdp.pageErrors();
  must(errors.length === 0, `${label}: ${errors.join(' | ')}`);
}

async function noHorizontalOverflow(cdp, label) {
  must(await cdp.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), `${label}: 出现横向溢出`);
}

async function main() {
  const browser = await launchBrowser();
  const { server, base } = await startStaticServer();
  const ws = new WebSocket(browser.wsUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  const { step, results } = createRunner();

  try {
    await step('首页（1280×900）：主入口、弹窗语义/焦点圈定/Esc 归还焦点、WebP 背景', async () => {
      await cdp.viewport(1280, 900);
      await cdp.navigate(`${base}/index.html`);
      const info = await cdp.evaluate(`(() => {
        const btn = document.querySelector('[data-open="helpModal"]');
        btn.focus(); btn.click();
        const modal = document.getElementById('helpModal');
        const card = modal.querySelector('.modal-card');
        const opened = {
          role: modal.getAttribute('role'),
          ariaModal: modal.getAttribute('aria-modal'),
          hidden: modal.getAttribute('aria-hidden'),
          focusInCard: document.activeElement === card,
          labelled: document.getElementById(modal.getAttribute('aria-labelledby'))?.textContent
        };
        const bg = getComputedStyle(document.querySelector('.menu-bg')).backgroundImage;
        return { opened, bg, cards: document.querySelectorAll('.mode-card').length, adventure: document.querySelector('.mode-card.adventure')?.getAttribute('href') };
      })()`);
      must(info.cards >= 2 && info.adventure === 'game.html', '首页模式入口缺失');
      must(info.opened.role === 'dialog' && info.opened.ariaModal === 'true' && info.opened.hidden === 'false', '帮助弹窗语义不正确');
      must(info.opened.focusInCard, '打开帮助后焦点未进入弹窗面板');
      must(info.opened.labelled === '两种玩法', '帮助弹窗未指向标题');
      must(info.bg.includes('menu-courtyard.webp'), '首页背景未使用 WebP');
      const profiles = await cdp.evaluate(`(async () => {
        document.querySelector('[data-guide="enemies"]').click();
        const entries = [...document.querySelectorAll('#enemyChoices button')];
        for (const entry of entries) {
          entry.click();
          const portrait = document.getElementById('enemyPortrait');
          await portrait.decode();
          if (!document.querySelector('#enemyProfile').textContent.includes(entry.textContent)) return false;
        }
        return entries.length === 11 && document.querySelector('#enemyProfile').textContent.includes('冰甲')
          && ['莓罐熊', '荷笠蛙', '枫扇狐'].every(name => entries.some(button => button.textContent === name));
      })()`);
      must(profiles, '敌人手册缺少首领或应对说明');
      for (let i = 0; i < 7; i += 1) await cdp.key('Tab', 'Tab', 9);
      must(await cdp.evaluate(`!!document.activeElement.closest('#helpModal')`), 'Tab 焦点逃出弹窗');
      await cdp.key('Escape', 'Escape', 27);
      const after = await cdp.evaluate(`(() => {
        const modal = document.getElementById('helpModal');
        return { visible: modal.classList.contains('visible'), hidden: modal.getAttribute('aria-hidden'), back: document.activeElement?.dataset?.open === 'helpModal' };
      })()`);
      must(!after.visible && after.hidden === 'true', 'Esc 未关闭帮助弹窗');
      must(after.back, '关闭弹窗后焦点未归还触发按钮');
      must(await cdp.evaluate(`(() => {
        document.getElementById('actionModeCard').click();
        const link = document.querySelector('.trial-link');
        const box = link.getBoundingClientRect();
        return link.getAttribute('href') === 'action-levels.html#trialPanel'
          && link.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      })()`), '首页擂台入口不可点');
      await cdp.key('Escape', 'Escape', 27);
      await noHorizontalOverflow(cdp, '首页');
      noErrors(cdp, '首页');
      return '弹窗语义/焦点圈定/Esc 归还通过';
    });

    await step('首页（390×844）与减少动态效果：强制横屏、模式卡首屏可点', async () => {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await cdp.viewport(390, 844);
      await cdp.navigate(`${base}/index.html`);
      await noHorizontalOverflow(cdp, '首页窄屏');
      const menu = await cdp.evaluate(`(() => {
        const card = document.querySelector('.mode-card.adventure');
        const r = card.getBoundingClientRect();
        const hit = r.width > 0 ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
        return {
          rotated: document.documentElement.classList.contains('force-landscape') && document.body.classList.contains('force-landscape'),
          landscapeMode: document.documentElement.classList.contains('landscape-mode'),
          transform: getComputedStyle(document.body).transform,
          cardInView: r.width > 0 && r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1,
          hitCard: !!(hit && hit.closest('.mode-card'))
        };
      })()`);
      must(menu.rotated && menu.landscapeMode && menu.transform !== 'none', '首页竖屏未强制横屏显示');
      must(menu.cardInView, '首页模式卡在横屏首屏不可见');
      must(menu.hitCard, '首页模式卡被遮挡或无法点击');
      await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await sleep(120);
      const transition = await cdp.evaluate(`getComputedStyle(document.querySelector('.mode-card')).transitionDuration`);
      await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
      must(transition === '0s', `减动效下模式卡仍有过渡：${transition}`);
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      noErrors(cdp, '首页窄屏');
      return '自动横屏、模式卡首屏可见可点、减动效过渡为 0s';
    });

    await step('小屏入口（568×320 / 320×568）：两个模式完整可点，选关标题不换行', async () => {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      for (const [width, height] of [[568, 320], [320, 568]]) {
        await cdp.viewport(width, height);
        await cdp.navigate(`${base}/index.html`);
        const visible = await cdp.evaluate(`[...document.querySelectorAll('.mode-card,.header-actions button,.header-actions a')].every(el => {
          const r = el.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 &&
            el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        })`);
        must(visible, '小屏模式入口出界或被遮挡');
        noErrors(cdp, '小屏首页');
        await cdp.navigate(`${base}/action-levels.html`);
        const title = await cdp.evaluate(`document.querySelector('.header-info h1').offsetHeight`);
        must(title > 0 && title < 36, '小屏选关标题被挤成多行');
        noErrors(cdp, '小屏选关');
      }
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    });

    await step('塔防桌面（1280×900）：选关主页、开局种植、帮助弹窗键盘恢复', async () => {
      await cdp.viewport(1280, 900);
      await cdp.navigate(`${base}/game.html`);
      const home = await cdp.evaluate(`(() => ({ homeVisible: document.getElementById('homeScreen').classList.contains('visible'), nodes: document.querySelectorAll('#levelTrack .level-node').length }))()`);
      must(home.homeVisible && home.nodes > 0, '塔防选关主页未正常渲染');
      const battle = await cdp.evaluate(`(() => {
        const a = window.__nailongTower; a.game.sound = false; a.startLevel(1); a.game.custard = 500;
        const placed = a.placeUnit('ox', 2, 3);
        document.getElementById('helpButton').click();
        const modal = document.getElementById('modal');
        const card = modal.querySelector('.modal-card');
        return { placed, plants: a.game.plants.length, state: a.game.state, role: modal.getAttribute('role'), focusInCard: document.activeElement === card, visible: modal.classList.contains('visible'), logicLoaded: !!window.TowerLogic };
      })()`);
      must(battle.placed && battle.plants === 1, '塔防种植失败');
      must(battle.state === 'paused' && battle.visible && battle.role === 'dialog' && battle.focusInCard, '塔防帮助弹窗状态或焦点不正确');
      must(battle.logicLoaded, 'tower-logic.js 未加载');
      await cdp.key('Escape', 'Escape', 27);
      const resumed = await cdp.evaluate(`(() => { const a = window.__nailongTower; return { state: a.game.state, visible: document.getElementById('modal').classList.contains('visible') }; })()`);
      must(resumed.state === 'running' && !resumed.visible, 'Esc 未从帮助回到运行中的对局');
      const babyCleanup = await cdp.evaluate(`(async () => {
        const a = window.__nailongTower;
        const layer = document.getElementById('babyPerformanceLayer');
        const originalPlay = HTMLMediaElement.prototype.play;
        const trigger = () => {
          const baby = a.game.babies[0];
          baby.usesLeft = 2; baby.cooldownUntil = 0; baby.element.disabled = false;
          a.spawnZombie('basic', 0);
          baby.element.click();
        };
        // Check the real asset separately. The failure injections below remove
        // the element immediately and must not start a network transfer.
        const response = await fetch('assets/baby-laugh.mp4');
        if (!response.ok || !(await response.arrayBuffer()).byteLength) throw Error('奶娃视频缺失');
        try {
          HTMLMediaElement.prototype.play = function () {
            this.preload = 'none';
            return Promise.reject(new Error('blocked'));
          };
          trigger();
          await new Promise(resolve => setTimeout(resolve, 120));
          const afterBlocked = layer.querySelectorAll('.baby-performance').length;
          HTMLMediaElement.prototype.play = function () {
            this.preload = 'none';
            return Promise.resolve();
          };
          trigger();
          const video = layer.querySelector('.baby-performance video');
          const hasVideo = Boolean(video);
          if (video) video.dispatchEvent(new Event('error'));
          const afterError = layer.querySelectorAll('.baby-performance').length;
          return { afterBlocked, hasVideo, afterError };
        } finally {
          HTMLMediaElement.prototype.play = originalPlay;
        }
      })()`);
      must(babyCleanup.afterBlocked === 0 && babyCleanup.hasVideo && babyCleanup.afterError === 0,
        `奶娃演出播放被拒/加载错误后未回收：${JSON.stringify(babyCleanup)}`);
      await noHorizontalOverflow(cdp, '塔防桌面');
      noErrors(cdp, '塔防桌面');
      return '选关主页/种植/帮助 Esc 恢复/奶娃演出失败回收通过';
    });

    await step('塔防手机（390×844 → 844×390）：五条行完整可见、左侧两列奶家人、点选第五行种植', async () => {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await cdp.viewport(390, 844);
      await cdp.navigate(`${base}/game.html`);
      const orientation = await cdp.evaluate(`(() => {
        const o = window.GameOrientation;
        const logical = sel => { const el = document.querySelector(sel); if (!el) return null; const r = o.rect(el.getBoundingClientRect()); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
        const layout = document.querySelector('.game-layout');
        const cardGrid = document.querySelector('.card-grid');
        return {
          rotated: document.documentElement.classList.contains('force-landscape') && document.body.classList.contains('force-landscape'),
          transform: getComputedStyle(document.body).transform,
          cols: getComputedStyle(layout).gridTemplateColumns,
          vp: o.viewport(),
          deck: logical('.deck-panel'), play: logical('.play-column'), topbar: logical('.topbar'),
          cardCols: getComputedStyle(cardGrid).gridTemplateColumns,
          cardOverflow: getComputedStyle(cardGrid).overflowY,
          appScrollable: getComputedStyle(document.getElementById('app')).overflowY
        };
      })()`);
      must(orientation.rotated, '塔防竖屏未自动应用横屏旋转回退');
      must(orientation.transform !== 'none', '塔防横屏回退未旋转 body');
      const colTokens = orientation.cols.trim().split(/\s+/);
      must(colTokens.length === 2 && parseFloat(colTokens[0]) <= 220, `塔防横屏应为左卡牌栏 + 右棋盘：${orientation.cols}`);
      must(orientation.deck.right <= orientation.play.left + 1, `奶家人卡牌栏应在左侧：deck=${JSON.stringify(orientation.deck)} play=${JSON.stringify(orientation.play)}`);
      must(orientation.cardCols.trim().split(/\s+/).length === 2, `奶家人卡牌应为两列：${orientation.cardCols}`);
      must(orientation.cardOverflow === 'auto', '卡牌栏应可纵向滚动');
      must(orientation.topbar.height <= 44, `手机横屏顶栏应保持单行紧凑：${orientation.topbar.height}`);
      must(orientation.appScrollable === 'auto', '对局容器应保留纵向滚动兜底');
      await noHorizontalOverflow(cdp, '塔防手机横屏回退');
      const home = await cdp.evaluate(`(() => {
        const screen = document.getElementById('homeScreen');
        const btn = document.getElementById('homeStartButton');
        const r = btn.getBoundingClientRect();
        const hit = r.width > 0 ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
        return {
          landscapeMode: document.documentElement.classList.contains('landscape-mode'),
          inView: r.width > 0 && r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1,
          hit: !!(hit && (hit === btn || btn.contains(hit))),
          cols: getComputedStyle(document.querySelector('.home-main')).gridTemplateColumns,
          scrollable: screen.scrollHeight > screen.clientHeight
        };
      })()`);
      must(home.landscapeMode, '塔防选关主页未进入横屏紧凑模式');
      must(home.inView && home.hit, '塔防选关主页开始按钮在首屏不可见或被遮挡');
      must(home.cols.split(' ').length >= 2, `塔防选关主页未切换双列布局：${home.cols}`);
      const startedFromHome = await cdp.evaluate(`(() => {
        const btn = document.getElementById('homeStartButton');
        const r = btn.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        (hit && (hit.closest('button') || hit) || btn).click();
        const a = window.__nailongTower;
        return { homeHidden: !document.getElementById('homeScreen').classList.contains('visible'), state: a.game.state };
      })()`);
      must(startedFromHome.homeHidden && startedFromHome.state === 'running', '点击首屏开始按钮未能进入对局');
      await sleep(250);
      const result = await cdp.evaluate(`(() => {
        const a = window.__nailongTower; a.game.sound = false; a.startLevel(1); a.game.custard = 500;
        const o = window.GameOrientation; const vp = o.viewport();
        const cell = document.querySelectorAll('#grid .cell')[4 * 9 + 8];
        const cr = o.rect(cell.getBoundingClientRect());
        const boardRect = o.rect(document.querySelector('.board').getBoundingClientRect());
        const raw = cell.getBoundingClientRect();
        const hit = document.elementFromPoint(raw.left + raw.width / 2, raw.top + raw.height / 2);
        const cellHit = !!(hit && (hit === cell || cell.contains(hit)));
        const card = document.querySelector('.unit-card[data-type="egg"]');
        card.click();
        cell.click();
        const cards = [...document.querySelectorAll('.unit-card')];
        const clipped = cards.filter(item => {
          const r = item.getBoundingClientRect();
          return [...item.querySelectorAll('.card-name, .card-role, .card-cost')].some(el => {
            if (getComputedStyle(el).display === 'none') return false;
            const b = el.getBoundingClientRect();
            return b.right > r.right + 0.5 || b.bottom > r.bottom + 0.5;
          });
        }).map(item => item.dataset.type);
        return {
          plants: a.game.plants.length, clipped, cellHit,
          cellVisible: cr.left >= 0 && cr.top >= 0 && cr.right <= vp.width + 0.5 && cr.bottom <= vp.height + 0.5,
          boardVisible: boardRect.left >= 0 && boardRect.top >= 0 && boardRect.right <= vp.width + 0.5 && boardRect.bottom <= vp.height + 0.5,
          cell5: cr, vp, storedEllipsis: cards.length,
          overflowX: document.documentElement.scrollWidth > innerWidth + 1
        };
      })()`);
      must(result.plants === 1 && result.cellHit, '第五行最右格不可见或被遮挡，无法点选种植');
      must(result.cellVisible && result.boardVisible, `横屏回退下棋盘五条行未完整显示：cell5=${JSON.stringify(result.cell5)} vp=${JSON.stringify(result.vp)}`);
      must(result.clipped.length === 0, `卡牌文字被裁切：${result.clipped.join(',')}`);
      must(!result.overflowX, '塔防手机出现横向溢出');
      // 真实横屏 844×390 同样应用左卡牌两列 + 右棋盘，第五行完整可见可点
      await cdp.viewport(844, 390);
      await sleep(300);
      const realLandscape = await cdp.evaluate(`(() => {
        const o = window.GameOrientation; const vp = o.viewport();
        const logical = sel => { const el = document.querySelector(sel); const r = o.rect(el.getBoundingClientRect()); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
        const cell = document.querySelectorAll('#grid .cell')[4 * 9 + 8];
        const cr = o.rect(cell.getBoundingClientRect());
        const raw = cell.getBoundingClientRect();
        const hit = document.elementFromPoint(raw.left + raw.width / 2, raw.top + raw.height / 2);
        return {
          rotated: document.documentElement.classList.contains('force-landscape'),
          vp, deck: logical('.deck-panel'), play: logical('.play-column'), cell5: cr,
          cardCols: getComputedStyle(document.querySelector('.card-grid')).gridTemplateColumns,
          cellHit: !!(hit && (hit === cell || cell.contains(hit))),
          boardVisible: (() => { const b = o.rect(document.querySelector('.board').getBoundingClientRect()); return b.left >= 0 && b.top >= 0 && b.right <= vp.width + 0.5 && b.bottom <= vp.height + 0.5; })()
        };
      })()`);
      must(!realLandscape.rotated, '真实横屏不应保留旋转回退');
      must(realLandscape.deck.right <= realLandscape.play.left + 1 && realLandscape.cardCols.trim().split(/\s+/).length === 2, '真实横屏未按左两列卡牌 + 右棋盘布局');
      must(realLandscape.cell5.bottom <= realLandscape.vp.height + 0.5 && realLandscape.boardVisible && realLandscape.cellHit, `真实横屏第五行未完整显示或不可点击：cell5=${JSON.stringify(realLandscape.cell5)}`);
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      noErrors(cdp, '塔防手机');
      return `竖屏回退五条行可见（底边 ${Math.round(result.cell5.bottom)}/${result.vp.height}），左卡牌两列可滚动，点选第五行种植成功`;
    });

    await step('塔防横屏矮视口（844×200）：选关主页可滚动、开始按钮可点', async () => {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await cdp.viewport(844, 200);
      await cdp.navigate(`${base}/game.html`);
      const scrolled = await cdp.evaluate(`(() => {
        const screen = document.getElementById('homeScreen');
        const before = { canScroll: screen.scrollHeight > screen.clientHeight + 1, top: 0 };
        screen.scrollTop = 0;
        screen.scrollTop = screen.scrollHeight;
        const btn = document.getElementById('homeStartButton');
        const r = btn.getBoundingClientRect();
        const hit = r.width > 0 ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
        return {
          before,
          afterTop: screen.scrollTop,
          landscapeMode: document.documentElement.classList.contains('landscape-mode'),
          hit: !!(hit && (hit === btn || btn.contains(hit))),
          overflowX: document.documentElement.scrollWidth > innerWidth + 1
        };
      })()`);
      must(scrolled.landscapeMode, '塔防矮视口未进入横屏紧凑模式');
      must(scrolled.before.canScroll, '矮视口下选关主页不可滚动');
      must(scrolled.afterTop > scrolled.before.top, '选关主页滚动未生效');
      must(scrolled.hit, '滚动后开始按钮仍不可点击');
      must(!scrolled.overflowX, '矮视口选关主页出现横向溢出');
      noErrors(cdp, '塔防矮视口');
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      return '矮视口可滚动，滚动后开始按钮可点';
    });

    await step('横版桌面：升级弹窗 Tab+空格选择、暂停 Esc 恢复', async () => {
      await cdp.viewport(1280, 900);
      await cdp.navigate(`${base}/action.html?mode=endless`);
      const opened = await cdp.evaluate(`(() => {
        const a = window.__nailong; a.state.sound = false; a.resetActionGame(); a.state.sound = false;
        a.state.spawnQueue = []; a.state.enemies = []; a.state.intermission = 9999;
        a.gainXp(window.ActionLogic.xpToNext(1));
        const overlay = document.getElementById('overlay');
        return { status: a.state.status, visible: overlay.classList.contains('visible'), role: overlay.getAttribute('role'), focusCard: document.activeElement?.classList.contains('upgrade-card') };
      })()`);
      must(opened.status === 'upgrading' && opened.visible && opened.role === 'dialog' && opened.focusCard, '升级弹窗状态或焦点不正确');
      await cdp.key('Tab', 'Tab', 9);
      await cdp.key(' ', 'Space', 32, 0, ' ');
      const picked = await cdp.evaluate(`(() => { const a = window.__nailong; return { status: a.state.status, owned: a.state.ownedUpgrades.length, overlayHidden: document.getElementById('overlay').getAttribute('aria-hidden') }; })()`);
      must(picked.status === 'playing' && picked.owned === 1 && picked.overlayHidden === 'true', '空格未能选择升级并关闭弹窗');
      const paused = await cdp.evaluate(`(() => {
        const a = window.__nailong; const btn = document.getElementById('pauseButton'); btn.focus(); btn.click();
        const overlay = document.getElementById('overlay');
        return { status: a.state.status, visible: overlay.classList.contains('visible'), role: overlay.getAttribute('role') };
      })()`);
      must(paused.status === 'paused' && paused.visible && paused.role === 'dialog', '暂停弹窗未打开');
      await cdp.evaluate(`document.getElementById('pauseHelp').click()`);
      const helpOpen = await cdp.evaluate(`(() => { const a = window.__nailong; const overlay = document.getElementById('overlay'); return { status: a.state.status, helpOpen: Boolean(overlay.querySelector('.help-card')), visible: overlay.classList.contains('visible') }; })()`);
      must(helpOpen.status === 'paused' && helpOpen.visible && helpOpen.helpOpen, '暂停弹窗的玩法说明未打开');
      await cdp.key('Escape', 'Escape', 27);
      const backToPause = await cdp.evaluate(`(() => { const a = window.__nailong; const overlay = document.getElementById('overlay'); return { status: a.state.status, visible: overlay.classList.contains('visible'), pauseText: overlay.textContent.includes('游戏已暂停') }; })()`);
      must(backToPause.status === 'paused' && backToPause.visible && backToPause.pauseText, '帮助弹窗按 Esc 未返回暂停菜单');
      await cdp.key('Escape', 'Escape', 27);
      const resumed = await cdp.evaluate(`(() => { const a = window.__nailong; return { status: a.state.status, visible: document.getElementById('overlay').classList.contains('visible') }; })()`);
      must(resumed.status === 'playing' && !resumed.visible, 'Esc 未从暂停恢复');
      await noHorizontalOverflow(cdp, '横版桌面');
      noErrors(cdp, '横版桌面');
      return '升级空格选择、暂停与帮助 Esc 逐层返回通过';
    });

    await step('横版桌面：奶娃关键帧动作、挥拳/踢腿命中同帧与敌人受击反馈', async () => {
      await cdp.viewport(1280, 900);
      await cdp.navigate(`${base}/action.html?mode=endless`);
      const result = await cdp.evaluate(`(async () => {
        const a = window.__nailong;
        a.state.sound = false; a.resetActionGame(); a.state.sound = false;
        a.state.spawnQueue = []; a.state.enemies = []; a.state.intermission = 9999;
        const p = a.state.player; p.x = 320; p.y = 560;
        const x0 = p.x;
        const cfg = window.ACTION_DATA.player.pose;
        const el = document.querySelector('.player');
        const rig = el.querySelector('.player-rig');
        const sprite = el.querySelector('.player-sprite');
        const frameSizes = {};
        await Promise.all(Object.entries(window.ActionPose.frames).map(([key, src]) => new Promise(resolve => {
          const img = new Image();
          img.onload = () => { frameSizes[key] = [img.naturalWidth, img.naturalHeight]; resolve(); };
          img.onerror = () => { frameSizes[key] = null; resolve(); };
          img.src = src;
        })));
        a.state.time = 0.2; a.renderFrame();
        const idle = {
          pose: el.dataset.pose, stage: el.dataset.stage, frame: el.dataset.frame,
          src: sprite.currentSrc || sprite.src,
          loaded: sprite.complete && sprite.naturalWidth === 352,
          transform: getComputedStyle(rig).transform,
          rendered: [sprite.offsetWidth, sprite.offsetHeight]
        };
        a.state.time = 0.9; a.renderFrame();
        const idleTransform2 = getComputedStyle(rig).transform;
        const near = a.spawnEnemy('basic', p.x + 110, { speed: 0, range: -100 });
        near.hp = 500; near.maxHp = 500;
        a.state.time = 0.3; a.renderFrame();
        const combat = {
          pose: el.dataset.pose, stage: el.dataset.stage, frame: el.dataset.frame,
          bodySY: el.style.getPropertyValue('--body-sy'),
          transform: getComputedStyle(rig).transform
        };
        a.state.enemies = a.state.enemies.filter(item => item !== near);
        a.state.time = 0; a.renderFrame();
        const box = el.getBoundingClientRect();
        const sr = sprite.getBoundingClientRect();
        const align = {
          dx: Math.round(((sr.left + sr.width / 2) - (box.left + box.width / 2)) * 10) / 10,
          bottomGap: Math.round((sr.bottom - box.bottom) * 10) / 10,
          width: Math.round(sr.width), height: Math.round(sr.height)
        };
        a.pressTouch('ArrowRight', 7);
        a.update(0.02); a.renderFrame();
        const run1 = {
          pose: el.dataset.pose, stage: el.dataset.stage, frame: el.dataset.frame,
          src: sprite.currentSrc || sprite.src,
          rot: el.style.getPropertyValue('--body-rot'),
          hipRot: el.style.getPropertyValue('--hip-rot'),
          rigY: el.style.getPropertyValue('--rig-y'),
          shadowS: el.style.getPropertyValue('--shadow-s')
        };
        a.update(0.18); a.renderFrame();
        const run2 = {
          frame: el.dataset.frame, rigY: el.style.getPropertyValue('--rig-y'),
          hipRot: el.style.getPropertyValue('--hip-rot'), rot: el.style.getPropertyValue('--body-rot')
        };
        a.releaseTouch(7);
        a.update(0.05);
        // 二段跳气流：起跳同帧生成于脚下，位于角色/敌人层之下且不拦截指针；次数用尽不重复触发
        p.x = 320; p.y = 560; p.vy = 0; p.onGround = true; p.jumps = 0; p.jumpBuffer = 0; p.action = null; p.moving = false;
        document.getElementById('effectLayer').innerHTML = '';
        a.state.stats.doubleJump = true;
        a.pressTouch('Jump', 71); a.update(0.016); a.releaseTouch(71);
        const jump1 = { jumps: p.jumps, jets: document.querySelectorAll('#effectLayer .jump-jet').length };
        const preJet = { x: p.x, y: p.y };
        a.pressTouch('Jump', 72); a.update(0.016); a.releaseTouch(72);
        const jetEl = document.querySelector('#effectLayer .jump-jet');
        const jetRing = jetEl && jetEl.querySelector('.jet-ring');
        const jetStreak = jetEl && jetEl.querySelector('.jet-streak');
        const jet = {
          jumps: p.jumps,
          count: document.querySelectorAll('#effectLayer .jump-jet').length,
          parts: jetEl ? jetEl.children.length : 0,
          left: jetEl ? parseFloat(jetEl.style.left) : null,
          top: jetEl ? parseFloat(jetEl.style.top) : null,
          preX: preJet.x, preY: preJet.y,
          z: jetEl ? getComputedStyle(jetEl).zIndex : null,
          pointer: jetEl ? getComputedStyle(jetEl).pointerEvents : null,
          ringAnim: jetRing ? getComputedStyle(jetRing).animationName : null,
          streakAnim: jetStreak ? getComputedStyle(jetStreak).animationName : null
        };
        a.pressTouch('Jump', 73); a.update(0.016); a.releaseTouch(73);
        jet.afterExhausted = document.querySelectorAll('#effectLayer .jump-jet').length + ':' + p.jumps;
        p.y = 560; p.vy = 0; p.onGround = true; p.jumps = 0; p.jumpBuffer = 0; p.action = null;
        document.getElementById('effectLayer').innerHTML = '';
        a.update(0.016);
        // v2 动作帧序列：jump → apex → fall、二段跳 doubleJump、dash/残影、dive、真实落地 land 与移动打断
        const v2 = {};
        p.y = 400; p.onGround = false; p.vy = -500; a.renderFrame(); v2.rise = el.dataset.frame;
        p.vy = 30; a.renderFrame(); v2.apex = el.dataset.frame;
        p.vy = 380; a.renderFrame(); v2.fall = el.dataset.frame;
        p.vy = -500; p.airJumpTimer = 0.04; a.renderFrame(); v2.dj = el.dataset.frame;
        p.airJumpTimer = -1;
        a.state.time = Math.max(a.state.time, 1); p.dashReadyAt = 0;
        a.tryDash(); a.update(0.02); a.renderFrame();
        v2.dash = el.dataset.frame;
        v2.dashGhosts = document.querySelectorAll('#effectLayer .dash-ghost').length;
        p.action = null; p.x = 360; p.y = 420; p.vy = 200; p.onGround = false;
        document.getElementById('effectLayer').innerHTML = '';
        a.tryAttack(); a.update(0.016); a.renderFrame();
        v2.dive = el.dataset.frame;
        for (let i = 0; i < 40 && p.action === 'dive'; i++) { a.state.hitstop = 0; a.update(1 / 60); }
        a.renderFrame();
        v2.land = el.dataset.frame; v2.landY = p.y;
        a.pressTouch('ArrowRight', 77); a.update(0.016); a.releaseTouch(77); a.renderFrame();
        v2.afterLandMove = el.dataset.frame; v2.landAfterMove = p.landTimer;
        p.y = 560; p.vy = 0; p.onGround = true; p.jumps = 0; p.jumpBuffer = 0; p.action = null; p.moving = false; p.landTimer = 0;
        p.invulnUntil = 0; p.dashIframesUntil = 0;
        document.getElementById('effectLayer').innerHTML = '';
        p.x = 360; p.action = null; p.moving = false; p.hitResolved = false;
        const enemy = a.spawnEnemy('basic', p.x + 64, { speed: 0, range: -100 });
        enemy.hp = 500; enemy.maxHp = 500;
        const xHit = p.x;
        a.state.time = 0.4;
        a.tryAttack();
        a.update(window.ACTION_DATA.player.combo[0].windup - 0.02); a.renderFrame();
        const windup = { pose: el.dataset.pose, stage: el.dataset.stage, frame: el.dataset.frame, hp: enemy.hp, src: sprite.currentSrc || sprite.src };
        a.update(0.03); a.renderFrame();
        const effects = [...document.querySelectorAll('#effectLayer > *')].map(node => node.className);
        const impact = {
          pose: el.dataset.pose, stage: el.dataset.stage, frame: el.dataset.frame, hp: enemy.hp, x: p.x,
          rigX: el.style.getPropertyValue('--rig-x'), bodyRot: el.style.getPropertyValue('--body-rot'),
          src: sprite.currentSrc || sprite.src,
          rigTransform: getComputedStyle(rig).transform,
          spriteWidth: sprite.offsetWidth,
          hitClass: enemy.el.classList.contains('hit'),
          hitDx: parseFloat(enemy.el.style.getPropertyValue('--hit-dx')),
          hitRot: parseFloat(enemy.el.style.getPropertyValue('--hit-rot')),
          figureTransform: getComputedStyle(enemy.el.querySelector('.enemy-figure')).transform,
          effects
        };
        enemy.hp = 600; enemy.maxHp = 600; enemy.hurt = 0; enemy.x = p.x + 64;
        p.action = null; p.hitResolved = false; a.state.hitstop = 0;
        document.getElementById('effectLayer').innerHTML = '';
        a.state.time = 0.6;
        a.tryHeavy();
        a.update(window.ACTION_DATA.player.heavy.windup); a.renderFrame();
        const heavy = {
          pose: el.dataset.pose, stage: el.dataset.stage, frame: el.dataset.frame, hp: enemy.hp,
          rigX: el.style.getPropertyValue('--rig-x'),
          src: sprite.currentSrc || sprite.src,
          effects: [...document.querySelectorAll('#effectLayer > *')].map(node => node.className)
        };
        // 轻击三连独立关键帧 + 段间抱架（不闪 idle）采样
        a.state.enemies.length = 0;
        a.state.status = 'playing'; a.state.hitstop = 0;
        p.action = null; p.hitResolved = false; p.queuedCombo = false; p.comboIndex = 0; p.comboTimer = 0; p.moving = false;
        p.invulnUntil = 0; p.hurtUntil = 0; p.x = 360; p.y = 560; p.onGround = true;
        const dummy = a.spawnEnemy('basic', p.x + 66, { speed: 0, range: -100 });
        dummy.hp = 5000; dummy.maxHp = 5000;
        const chain = { windupFrames: [], hitFrames: [], hps: [] };
        a.tryAttack();
        for (let seg = 0; seg < 3; seg++) {
          const step = window.ACTION_DATA.player.combo[seg];
          if (seg > 0) { a.state.hitstop = 0; a.tryAttack(); }
          if (seg > 0) { a.state.hitstop = 0; a.update(window.ACTION_DATA.player.combo[seg - 1].recover + 0.01); a.renderFrame(); chain.windupFrames.push(el.dataset.frame); }
          else { a.update(0.01); a.renderFrame(); chain.windupFrames.push(el.dataset.frame); }
          a.state.hitstop = 0;
          a.update(step.windup); a.renderFrame();
          chain.hitFrames.push(el.dataset.frame);
          chain.hps.push(dummy.hp);
        }
        // 音波：fireCharge 蓄力 → windup 同帧 firePush + 掌前波纹 → 收招推掌保持/收回；朝左 reverse 波纹
        p.action = null; p.hitResolved = false; p.queuedCombo = false; p.comboIndex = 0; p.moving = false;
        p.facing = 1; p.invulnUntil = 0; a.state.hitstop = 0; a.state.time += 5; p.fireReadyAt = 0;
        document.getElementById('effectLayer').innerHTML = '';
        dummy.hp = 5000; dummy.x = p.x + 90;
        const sonic = {};
        a.tryFire(); a.update(0.04); a.renderFrame();
        sonic.windup = el.dataset.frame;
        sonic.waveBefore = document.querySelectorAll('#effectLayer .sound-wave').length;
        a.state.hitstop = 0; a.update(window.ACTION_DATA.player.fire.windup - 0.04); a.renderFrame();
        sonic.impact = el.dataset.frame;
        sonic.hpAfter = dummy.hp;
        sonic.expectedHp = 5000 - window.ACTION_DATA.player.fire.damage * a.state.stats.fireDamageMul * a.state.stats.attackDamageMul;
        const waveEl = document.querySelector('#effectLayer .sound-wave:not(.echo)');
        sonic.waveClass = waveEl ? waveEl.className : '';
        sonic.waveLeft = waveEl ? parseFloat(waveEl.style.left) : NaN;
        sonic.waveTop = waveEl ? parseFloat(waveEl.style.top) : NaN;
        sonic.waveW = waveEl ? parseFloat(waveEl.style.width) : NaN;
        sonic.pxAtWave = p.x; sonic.pyAtWave = p.y;
        sonic.expectedW = window.ACTION_DATA.player.fire.range - 64;
        const fSpan = (window.ACTION_DATA.player.pose.fireWindow) - (window.ACTION_DATA.player.pose.fireHold);
        p.actionTimer = window.ACTION_DATA.player.fire.windup + window.ACTION_DATA.player.pose.fireHold + fSpan * 0.5;
        a.renderFrame(); sonic.recEarly = el.dataset.frame;
        p.actionTimer = window.ACTION_DATA.player.fire.windup + window.ACTION_DATA.player.pose.fireHold + fSpan * 0.8;
        a.renderFrame(); sonic.recLate = el.dataset.frame;
        p.action = null; p.hitResolved = false; p.facing = -1; a.state.time += 5; p.fireReadyAt = 0; a.state.hitstop = 0;
        a.tryFire(); a.update(window.ACTION_DATA.player.fire.windup); a.renderFrame();
        const revWave = document.querySelector('#effectLayer .sound-wave.reverse');
        sonic.reverseLeft = revWave ? parseFloat(revWave.style.left) : NaN;
        sonic.revPx = p.x;
        sonic.reverseBg = revWave ? getComputedStyle(revWave).backgroundImage.includes('at right') || getComputedStyle(revWave).backgroundImage.includes('100%') : false;

        p.action = null; p.facing = 1; p.moving = false; a.state.hitstop = 0;
        a.hurtPlayer(5); a.renderFrame();
        const hurt = { pose: el.dataset.pose, stage: el.dataset.stage, frame: el.dataset.frame };
        a.state.status = 'lost'; a.renderFrame();
        const dead = { pose: el.dataset.pose, frame: el.dataset.frame, bodyRot: parseFloat(el.style.getPropertyValue('--body-rot')), src: sprite.currentSrc || sprite.src };
        return { idle, idleTransform2, combat, align, run1, run2, jump1, jet, v2, windup, impact, heavy, chain, sonic, hurt, dead, x0, xHit, cfg, frameSizes };
      })()`);
      const hit = result.impact;
      must(Object.values(result.frameSizes).every(size => size && size[0] === 352 && size[1] === 304), `关键帧素材加载异常：${JSON.stringify(result.frameSizes)}`);
      must(result.idle.pose === 'idle' && result.idle.stage === 'loop' && result.idle.frame === 'idle', `待机姿态异常：${JSON.stringify(result.idle)}`);
      must(result.idle.loaded && result.idle.rendered[0] === 176 && result.idle.rendered[1] === 152, `待机关键帧未按 176×152 显示：${JSON.stringify(result.idle)}`);
      must(/idle\.png/.test(result.idle.src), `待机素材路径异常：${result.idle.src}`);
      must(result.idle.transform !== result.idleTransform2, '待机未做上下浮动循环');
      must(Math.abs(result.align.dx) <= 0.5 && result.align.bottomGap === 8 && result.align.width === 176 && result.align.height === 152, `关键帧画布未对齐脚底锚点：${JSON.stringify(result.align)}`);
      must(result.combat.pose === 'combat' && result.combat.frame === 'idle' && parseFloat(result.combat.bodySY) < 1, `战斗待机异常：${JSON.stringify(result.combat)}`);
      must(result.run1.pose === 'run' && result.run1.stage === 'loop' && /^run(01|02|04|05)$/.test(result.run1.frame) && /run_0[1245]\.png/.test(result.run1.src), `跑动四相帧异常：${JSON.stringify(result.run1)}`);
      must(result.v2.rise === 'jump' && result.v2.apex === 'apex' && result.v2.fall === 'fall' && result.v2.dj === 'doubleJump', `v2 空中三段或二段跳帧异常：${JSON.stringify(result.v2)}`);
      must(result.v2.dash === 'dash' && result.v2.dashGhosts > 0 && result.v2.dive === 'dive', `v2 冲刺/俯冲帧或残影异常：${JSON.stringify(result.v2)}`);
      must(result.v2.land === 'land' && result.v2.landY === 560 && /^run(01|02|04|05)$/.test(result.v2.afterLandMove) && result.v2.landAfterMove === 0, `v2 落地缓冲或移动打断异常：${JSON.stringify(result.v2)}`);
      must(parseFloat(result.run1.hipRot) > 0 && (result.run1.rigY !== result.run2.rigY || result.run1.hipRot !== result.run2.hipRot), `跑动缺少起伏或髋轴前倾：${JSON.stringify({ a: result.run1, b: result.run2 })}`);
      must(result.run1.frame !== result.run2.frame, `跑动应随相位切换关键帧：${result.run1.frame} → ${result.run2.frame}`);
      must(result.jump1.jumps === 1 && result.jump1.jets === 0, `一段跳不应触发二段跳气流：${JSON.stringify(result.jump1)}`);
      must(result.jet.jumps === 2 && result.jet.count === 1 && result.jet.parts === 6, `二段跳气流未在起跳同帧生成：${JSON.stringify(result.jet)}`);
      must(result.jet.left === result.jet.preX && Math.abs(result.jet.top - (result.jet.preY + 2)) <= 0.05, `二段跳气流位置应在触发时的脚底：${JSON.stringify(result.jet)}`);
      must(result.jet.z === '1' && result.jet.pointer === 'none' && result.jet.ringAnim === 'jetRing' && result.jet.streakAnim === 'jetStreak', `二段跳气流层级/动画异常：${JSON.stringify(result.jet)}`);
      must(result.jet.afterExhausted === '1:2', `二段跳次数用尽后不应重复生成气流：${result.jet.afterExhausted}`);
      must(result.windup.pose === 'punch1' && result.windup.stage === 'windup' && result.windup.frame === 'punchPrep' && result.windup.hp === 500, `蓄力抱架帧状态异常：${JSON.stringify(result.windup)}`);
      must(hit.pose === 'punch1' && hit.stage === 'impact' && hit.frame === 'punch1', `出拳帧状态异常：${hit.pose}/${hit.stage}/${hit.frame}`);
      must(hit.hp === 486, `挥拳命中当帧应扣 14 血：${hit.hp}`);
      must(hit.x === result.xHit, `挥拳视觉前冲不应改写玩家坐标：${hit.x} vs ${result.xHit}`);
      must(hit.rigX === `${result.cfg.punchLunge[0].toFixed(2)}px` && hit.bodyRot === `${result.cfg.punchLean[0].toFixed(2)}deg`, `出拳视觉变量异常：${hit.rigX} / ${hit.bodyRot}`);
      must(/punch1\.png/.test(hit.src) && hit.spriteWidth === 176 && hit.rigTransform !== 'none', `未切到第 1 段刺拳帧：${hit.src}`);
      must(hit.hitClass && hit.hitDx > 0 && hit.hitRot > 0, `敌人受击反馈未生效：${JSON.stringify({ hitClass: hit.hitClass, hitDx: hit.hitDx, hitRot: hit.hitRot })}`);
      must(hit.figureTransform !== 'none', '敌人骨架未应用受击位移');
      must(hit.effects.some(name => name.includes('impact-burst')) && hit.effects.some(name => name === 'punch-arc') && hit.effects.some(name => name === 'damage-number'), `命中特效缺失：${hit.effects.join(',')}`);
      must(result.heavy.pose === 'heavy' && result.heavy.stage === 'impact' && result.heavy.frame === 'kick' && result.heavy.hp === 568, `重击踢腿帧异常：${JSON.stringify(result.heavy)}`);
      must(result.heavy.rigX === `${result.cfg.heavyLunge.toFixed(2)}px` && /kick\.png/.test(result.heavy.src), `重击未切到踢腿帧：${result.heavy.rigX} / ${result.heavy.src}`);
      must(result.heavy.effects.some(name => name === 'kick-arc') && result.heavy.effects.some(name => name.includes('impact-burst') && name.includes('heavy')) && result.heavy.effects.some(name => name === 'damage-number heavy'), `重击特效异常：${result.heavy.effects.join(',')}`);
      must(!result.heavy.effects.some(name => name.includes('punch-arc')), '重击不应再出现拳风');
      must(JSON.stringify(result.chain.windupFrames) === JSON.stringify(['punchPrep', 'punchPrep', 'punchPrep']) && JSON.stringify(result.chain.hitFrames) === JSON.stringify(['punch1', 'punch2', 'punch3']), `轻击三连抱架/出拳帧序列异常：${JSON.stringify(result.chain)}`);
      const s = result.sonic;
      must(s.windup === 'fireCharge' && s.waveBefore === 0 && s.impact === 'firePush' && Math.abs(s.hpAfter - s.expectedHp) < 0.01, `音波聚气/推掌与伤害同帧异常：${JSON.stringify(s)}`);
      must(s.recEarly === 'firePush' && s.recLate === 'idle', `音波收招推掌保持/收回异常：${s.recEarly}/${s.recLate}`);
      must(s.waveClass === 'sound-wave' && Math.abs(s.waveLeft - (s.pxAtWave + 64)) < 0.5 && Math.abs(s.waveTop - (s.pyAtWave - 88)) < 0.5 && Math.abs(s.waveW - s.expectedW) < 0.5, `音波掌前起点异常：${JSON.stringify(s)}`);
      must(Number.isFinite(s.reverseLeft) && Math.abs(s.reverseLeft - (s.revPx - 64)) < 0.5, `朝左音波反向亮端异常：${JSON.stringify(s)}`);
      must(result.hurt.pose === 'hurt' && result.hurt.stage === 'hold' && result.hurt.frame === 'idle', `受击姿态异常：${JSON.stringify(result.hurt)}`);
      must(result.dead.pose === 'dead' && result.dead.frame === 'idle' && result.dead.bodyRot < -30 && /idle\.png/.test(result.dead.src), `失败倒地姿态异常：${JSON.stringify(result.dead)}`);
      await noHorizontalOverflow(cdp, '横版桌面');
      noErrors(cdp, '横版动作');
      return '关键帧加载对齐、待机浮动/战斗待机、跑动四相帧与位移同步、二段跳气流同帧生成与层级、挥拳与踢腿同帧命中、敌人受击与倒地姿态通过';
    });

    await step('横版手机（390×844 → 844×390）：自动横屏、自由拖动按键、选中调大小/透明度、摇杆与持久化', async () => {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await cdp.viewport(390, 844);
      await cdp.navigate(`${base}/action.html?mode=endless`);
      const portrait = await cdp.evaluate(`(() => {
        const a = window.__nailong; a.state.sound = false;
        return {
          rotated: document.documentElement.classList.contains('force-landscape') && document.body.classList.contains('force-landscape'),
          transform: getComputedStyle(document.body).transform,
          scale: document.getElementById('stage').style.transform,
          touchUi: document.body.classList.contains('touch-ui'),
          time: a.state.time,
          status: a.state.status
        };
      })()`);
      must(portrait.rotated && portrait.transform !== 'none', '横版竖屏未自动应用横屏旋转回退');
      must(/scale\(0\.54166/.test(portrait.scale), `竖屏回退舞台未按横屏缩放：${portrait.scale}`);
      must(portrait.touchUi && portrait.status === 'playing', '自动横屏后触控层或状态机异常');
      await sleep(350);
      const advanced = await cdp.evaluate(`window.__nailong.state.time`);
      must(advanced > portrait.time, '自动横屏后战场被冻结，时间未推进');

      const fade = await cdp.evaluate(`(async () => {
        const a = window.__nailong;
        const jump = document.querySelector('[data-touch="Jump"]');
        const original = a.state.player.x;
        const move = async x => {
          a.state.player.x = x;
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
          return jump.classList.contains('over-player');
        };
        const fades = await move(105);
        const restores = !(await move(640));
        a.state.player.x = original;
        return fades && restores;
      })()`);
      must(fade, '按键重叠奶娃时未淡出，或移开后未恢复');
      const portraitSettings = await cdp.evaluate(`(() => {
        const a = window.__nailong;
        const btn = document.getElementById('touchSettingsButton');
        const visible = getComputedStyle(btn).display !== 'none';
        btn.click();
        const panel = document.getElementById('touchSettings');
        const controls = document.getElementById('touchControls');
        const o = window.GameOrientation; const vp = o.viewport();
        const bars = o.rect(document.getElementById('touchBars').getBoundingClientRect());
        const opened = {
          visible: panel.classList.contains('visible'),
          paused: a.state.status === 'paused',
          controlsShown: getComputedStyle(controls).display === 'block' && getComputedStyle(controls).zIndex === '85',
          barsFit: bars.left >= -1 && bars.top >= -1 && bars.right <= vp.width + 1 && bars.bottom <= vp.height + 1,
          sizeDisabled: document.getElementById('tsSizeInput').disabled,
          opacityDisabled: document.getElementById('tsOpacityInput').disabled,
          name: document.getElementById('tsSelectedName').textContent
        };
        document.getElementById('touchSettingsDone').click();
        return { visible, opened, resumed: a.state.status === 'playing' };
      })()`);
      must(portraitSettings.visible, '触控界面未显示设置入口');
      must(portraitSettings.opened.visible && portraitSettings.opened.paused && portraitSettings.opened.controlsShown, '设置打开后未暂停或未在原位显示可拖动按钮');
      must(portraitSettings.opened.barsFit, '旋转横屏下设置工具栏超出视口');
      must(portraitSettings.opened.sizeDisabled && portraitSettings.opened.opacityDisabled && portraitSettings.opened.name === '未选择', '未选中按钮时大小/透明度滑杆应禁用');
      must(portraitSettings.resumed, '关闭设置面板后未恢复游戏');

      await cdp.viewport(844, 390);
      await sleep(300);
      const landscape = await cdp.evaluate(`(() => {
        const a = window.__nailong; a.resetActionGame(); a.state.sound = false; a.state.spawnQueue = []; a.state.enemies = []; a.state.intermission = 9999;
        const controls = document.getElementById('touchControls');
        const x0 = a.state.player.x;
        a.pressTouch('ArrowRight', 1); a.update(0.1); const x1 = a.state.player.x; a.releaseTouch(1);
        return {
          rotated: document.documentElement.classList.contains('force-landscape'),
          touchUi: document.body.classList.contains('touch-ui'),
          controls: getComputedStyle(controls).display,
          moved: x1 > x0
        };
      })()`);
      must(!landscape.rotated, '真实横屏后旋转回退类未移除');
      must(landscape.touchUi && landscape.controls === 'block', '横屏触控层未显示');
      must(landscape.moved, '触控右键未移动奶娃');

      const dragLogical = async (from, to, steps = 7) => {
        const view = await cdp.evaluate(`({ rotated: window.GameOrientation.isRotated(), w: innerWidth, h: innerHeight })`);
        const toScreen = (p) => (view.rotated ? { x: view.w - p.y, y: p.x } : { x: p.x, y: p.y });
        const a = toScreen(from);
        const b = toScreen(to);
        await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', buttons: 1, clickCount: 1 });
        for (let i = 1; i <= steps; i += 1) {
          await cdp.send('Input.dispatchMouseEvent', {
            type: 'mouseMoved', button: 'left', buttons: 1,
            x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps
          });
          await sleep(12);
        }
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', buttons: 0, clickCount: 1 });
        await sleep(140);
      };

      const startEdit = await cdp.evaluate(`(() => {
        const a = window.__nailong; a.resetTouchSettings();
        document.getElementById('touchSettingsButton').click();
        return { open: document.getElementById('touchSettings').classList.contains('visible'), layout: a.getTouchControlLayout() };
      })()`);
      must(startEdit.open, '横屏设置编辑层未打开');
      const keyJ0 = startEdit.layout.KeyJ;
      must(Math.round(keyJ0.centerX) === 782 && Math.round(keyJ0.centerY) === 330 && Math.round(keyJ0.width) === 96, `普攻默认位置/尺寸异常：${JSON.stringify(keyJ0)}`);
      // 1) 直接拖动普攻按钮到 (430, 250)
      await dragLogical({ x: keyJ0.centerX, y: keyJ0.centerY }, { x: 430, y: 250 });
      const afterDrag = await cdp.evaluate(`(() => {
        const a = window.__nailong;
        const el = document.querySelector('.touch-btn[data-touch="KeyJ"]');
        const l = a.getTouchControlLayout();
        return {
          keyJ: l.KeyJ, jump: l.Jump,
          selected: a.getSelectedTouchControl(),
          selectedClass: el.classList.contains('layout-selected'),
          name: document.getElementById('tsSelectedName').textContent,
          sizeDisabled: document.getElementById('tsSizeInput').disabled,
          sizeValue: document.getElementById('tsSizeInput').value,
          opacityValue: document.getElementById('tsOpacityInput').value,
          stored: JSON.parse(localStorage.getItem('nailong-action-touch-settings-v2') || 'null')
        };
      })()`);
      must(Math.abs(afterDrag.keyJ.centerX - 430) < 1 && Math.abs(afterDrag.keyJ.centerY - 250) < 1, `拖动未跟随指针：${JSON.stringify(afterDrag.keyJ)}`);
      must(Math.abs(afterDrag.keyJ.x - 0.5095) < 1e-3 && Math.abs(afterDrag.keyJ.y - 0.641) < 1e-3, `拖动落点比例异常：${JSON.stringify(afterDrag.keyJ)}`);
      must(afterDrag.selected === 'KeyJ' && afterDrag.selectedClass && afterDrag.name === '普攻', '拖动后应自动选中该按钮');
      must(!afterDrag.sizeDisabled && afterDrag.sizeValue === '125' && afterDrag.opacityValue === '90', '选中后大小/透明度滑杆应启用并显示该按钮数值');
      must(afterDrag.jump.x === null && afterDrag.stored && afterDrag.stored.buttons.KeyJ.x === afterDrag.keyJ.x, '拖动结果未仅写入被拖按钮或未持久化');

      // 2) 选中按钮后调整大小与透明度（只影响该按钮）
      const adjust = await cdp.evaluate(`(() => {
        const setRange = (id, value) => { const input = document.getElementById(id); input.value = String(value); input.dispatchEvent(new Event('input', { bubbles: true })); };
        setRange('tsSizeInput', 150); setRange('tsOpacityInput', 55);
        const a = window.__nailong;
        return {
          keyJ: a.getTouchControlLayout().KeyJ, jump: a.getTouchControlLayout().Jump,
          outputs: [document.getElementById('tsSizeOut').textContent, document.getElementById('tsOpacityOut').textContent],
          inputValues: [document.getElementById('tsSizeInput').value, document.getElementById('tsOpacityInput').value],
          stored: JSON.parse(localStorage.getItem('nailong-action-touch-settings-v2') || 'null')
        };
      })()`);
      await sleep(220);
      const computed = await cdp.evaluate(`(() => {
        const j = document.querySelector('.touch-btn[data-touch="KeyJ"]');
        const k = document.querySelector('.touch-btn[data-touch="Jump"]');
        return {
          jw: Math.round(j.getBoundingClientRect().width), jh: Math.round(j.getBoundingClientRect().height),
          kw: Math.round(k.getBoundingClientRect().width), kh: Math.round(k.getBoundingClientRect().height),
          jo: Number(getComputedStyle(j).opacity), ko: Number(getComputedStyle(k).opacity)
        };
      })()`);
      must(Math.round(adjust.keyJ.width) === 115 && adjust.keyJ.opacity === 55 && adjust.jump.size === 125 && adjust.jump.opacity === 90, `大小/透明度应只作用于选中按钮：${JSON.stringify(adjust)}`);
      must(computed.jw === 115 && computed.jh === 115 && computed.kw === 80 && computed.kh === 80, `按钮实际尺寸未分别生效：${JSON.stringify(computed)}`);
      must(Math.abs(computed.jo - 0.55) < 0.03 && Math.abs(computed.ko - 0.9) < 0.03, `按钮实际透明度未分别生效：${JSON.stringify(computed)}`);
      must(adjust.outputs[0] === '150%' && adjust.outputs[1] === '55%' && adjust.stored.buttons.KeyJ.size === 150 && adjust.stored.buttons.KeyJ.opacity === 55, '滑杆读数或持久化异常');

      // 3) 点按（不移动）选中左移按钮：只切换选中，不改位置
      await dragLogical({ x: 54, y: 338 }, { x: 54, y: 338 }, 0);
      const afterTap = await cdp.evaluate(`(() => {
        const a = window.__nailong;
        return {
          selected: a.getSelectedTouchControl(), name: document.getElementById('tsSelectedName').textContent,
          left: a.getTouchControlLayout().ArrowLeft,
          values: [document.getElementById('tsSizeInput').value, document.getElementById('tsOpacityInput').value]
        };
      })()`);
      must(afterTap.selected === 'ArrowLeft' && afterTap.name === '左移' && afterTap.left.x === null, '点按按钮应只选中并保持默认位置');
      must(afterTap.values[0] === '125' && afterTap.values[1] === '90', '切换选中后滑杆应显示该按钮自己的数值');

      // 4) 拖出屏幕左上角：钳制在视口内且不进入顶部工具栏
      const keyJpos = await cdp.evaluate(`window.__nailong.getTouchControlLayout().KeyJ`);
      await dragLogical({ x: keyJpos.centerX, y: keyJpos.centerY }, { x: 2, y: 2 });
      const clamped = await cdp.evaluate(`(() => {
        const a = window.__nailong; const o = window.GameOrientation; const vp = o.viewport();
        const keyJ = a.getTouchControlLayout().KeyJ;
        const bars = o.rect(document.getElementById('touchBars').getBoundingClientRect());
        return { keyJ, jump: a.getTouchControlLayout().Jump, barsBottom: bars.bottom, vp };
      })()`);
      must(clamped.keyJ.centerX >= clamped.keyJ.width / 2 + 4 - 0.6 && clamped.keyJ.centerY >= clamped.barsBottom + clamped.keyJ.height / 2 + 4 - 1, `按钮未钳制在工具栏下方与视口内：${JSON.stringify(clamped)}`);
      must(clamped.keyJ.centerX <= clamped.vp.width - clamped.keyJ.width / 2 - 4 + 0.6 && clamped.keyJ.centerY <= clamped.vp.height - clamped.keyJ.height / 2 - 4 + 0.6, '按钮超出视口右下边界');
      must(clamped.jump.x === null && clamped.jump.y === null, '拖动一个按钮不应移动其他按钮');

      // 5) 切换虚拟摇杆：先点选方向键，隐藏后应自动取消选中；摇杆同样可拖动、调大小与透明度
      await dragLogical({ x: 54, y: 338 }, { x: 54, y: 338 }, 0);
      const toJoy = await cdp.evaluate(`(() => {
        document.querySelector('[data-dir-mode="joystick"]').click();
        const a = window.__nailong; const o = window.GameOrientation;
        const joy = document.getElementById('touchJoystick');
        const left = document.querySelector('.touch-btn[data-touch="ArrowLeft"]');
        const jr = o.rect(joy.getBoundingClientRect());
        return {
          joystickMode: document.body.classList.contains('joystick-mode'),
          joyDisplay: getComputedStyle(joy).display, arrowDisplay: getComputedStyle(left).display,
          selected: a.getSelectedTouchControl(), sizeDisabled: document.getElementById('tsSizeInput').disabled,
          joyRect: jr, layout: a.getTouchControlLayout().Joystick
        };
      })()`);
      must(toJoy.joystickMode && toJoy.joyDisplay !== 'none' && toJoy.arrowDisplay === 'none', '虚拟摇杆模式未切换显示');
      must(toJoy.selected === null && toJoy.sizeDisabled, '切换摇杆后应取消被隐藏方向键的选中');
      must(Math.round(toJoy.layout.centerX) === 99 && Math.round(toJoy.layout.centerY) === 334 && Math.round(toJoy.joyRect.width) === 170 && Math.round(toJoy.joyRect.height) === 88, `摇杆默认位置/尺寸异常：${JSON.stringify(toJoy.layout)} rect=${JSON.stringify(toJoy.joyRect)}`);
      await dragLogical({ x: toJoy.layout.centerX, y: toJoy.layout.centerY }, { x: 300, y: 225 });
      const joyDragged = await cdp.evaluate(`(() => {
        const a = window.__nailong; const l = a.getTouchControlLayout().Joystick;
        return { joy: l, selected: a.getSelectedTouchControl(), name: document.getElementById('tsSelectedName').textContent, disabled: document.getElementById('tsSizeInput').disabled, values: [document.getElementById('tsSizeInput').value, document.getElementById('tsOpacityInput').value] };
      })()`);
      must(Math.abs(joyDragged.joy.centerX - 300) < 1 && Math.abs(joyDragged.joy.centerY - 225) < 1, `摇杆拖动未跟随指针：${JSON.stringify(joyDragged.joy)}`);
      must(joyDragged.selected === 'Joystick' && joyDragged.name === '虚拟摇杆' && !joyDragged.disabled && joyDragged.values[0] === '125' && joyDragged.values[1] === '90', '拖动摇杆后应选中并显示其滑杆');
      await cdp.evaluate(`(() => { const setRange = (id, value) => { const input = document.getElementById(id); input.value = String(value); input.dispatchEvent(new Event('input', { bubbles: true })); }; setRange('tsSizeInput', 140); setRange('tsOpacityInput', 70); })()`);
      await sleep(220);
      const joyAdjusted = await cdp.evaluate(`(() => {
        const a = window.__nailong;
        const joy = document.getElementById('touchJoystick');
        const key = document.querySelector('.touch-btn[data-touch="KeyJ"]');
        const jr = joy.getBoundingClientRect(); const kr = key.getBoundingClientRect();
        return { layout: a.getTouchControlLayout(), joyW: Math.round(jr.width), joyH: Math.round(jr.height), joyOpacity: Number(getComputedStyle(joy).opacity), keyW: Math.round(kr.width), keyOpacity: Number(getComputedStyle(key).opacity), outputs: [document.getElementById('tsSizeOut').textContent, document.getElementById('tsOpacityOut').textContent] };
      })()`);
      must(joyAdjusted.joyW === 190 && joyAdjusted.joyH === 99 && Math.abs(joyAdjusted.joyOpacity - 0.7) < 0.03, `摇杆大小/透明度未生效：${JSON.stringify(joyAdjusted)}`);
      must(joyAdjusted.keyW === 115 && Math.abs(joyAdjusted.keyOpacity - 0.55) < 0.03 && joyAdjusted.outputs[0] === '140%' && joyAdjusted.outputs[1] === '70%', '调整摇杆不应影响普攻按钮');

      // 6) 关闭设置：恢复对局并保留布局
      const closed = await cdp.evaluate(`(() => {
        document.getElementById('touchSettingsDone').click();
        const a = window.__nailong;
        return {
          open: document.getElementById('touchSettings').classList.contains('visible'),
          status: a.state.status, selected: a.getSelectedTouchControl(), sizeDisabled: document.getElementById('tsSizeInput').disabled,
          controlsDisplay: getComputedStyle(document.getElementById('touchControls')).display,
          layout: a.getTouchControlLayout(),
          stored: JSON.parse(localStorage.getItem('nailong-action-touch-settings-v2') || 'null')
        };
      })()`);
      must(!closed.open && closed.status === 'playing' && closed.selected === null && closed.sizeDisabled && closed.controlsDisplay === 'block', '关闭设置后未恢复对局或未清除选中');
      must(closed.stored.dirMode === 'joystick' && closed.stored.buttons.KeyJ.size === 150 && closed.stored.buttons.KeyJ.opacity === 55 && closed.stored.buttons.KeyJ.x !== null, '普攻设置未持久化');
      must(closed.stored.buttons.Joystick.size === 140 && closed.stored.buttons.Joystick.opacity === 70 && closed.stored.buttons.Joystick.y !== null && closed.stored.buttons.Jump.x === null && closed.stored.buttons.Jump.size === 125, '摇杆/跳跃设置持久化异常');
      must(Math.abs(closed.layout.Joystick.centerX - 300) < 1 && Math.abs(closed.layout.Joystick.centerY - 225) < 1 && Math.round(closed.layout.KeyJ.width) === 115, '关闭设置后布局未保留');

      // 7) 移动并放大后的摇杆仍能控制左右移动、松手回中
      const joyMoved = await cdp.evaluate(`(() => {
        const a = window.__nailong; a.resetActionGame(); a.state.sound = false; a.state.spawnQueue = []; a.state.enemies = []; a.state.intermission = 9999;
        const joy = document.getElementById('touchJoystick'); const r = joy.getBoundingClientRect();
        const x0 = a.state.player.x;
        joy.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 31, button: 0, clientX: r.left + 6, clientY: r.top + r.height / 2 }));
        a.update(0.1); const xLeft = a.state.player.x;
        joy.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 31 }));
        a.update(0.1);
        return { movedLeft: xLeft < x0, stopped: Math.abs(a.state.player.x - xLeft) < 1e-9, status: a.state.status };
      })()`);
      must(joyMoved.movedLeft && joyMoved.stopped && joyMoved.status === 'playing', '移动后的虚拟摇杆未能控制左右移动或松开未停止');

      // 8) 刷新页面后每按钮位置/大小/透明度与方向模式仍保留
      await cdp.navigate(`${base}/action.html?mode=endless`);
      const persisted = await cdp.evaluate(`(() => {
        const a = window.__nailong; const l = a.getTouchControlLayout();
        return {
          keyJ: l.KeyJ, joystick: l.Joystick, jump: l.Jump,
          joystickMode: document.body.classList.contains('joystick-mode'),
          joyDisplay: getComputedStyle(document.getElementById('touchJoystick')).display,
          arrowDisplay: getComputedStyle(document.querySelector('.touch-btn[data-touch="ArrowLeft"]')).display
        };
      })()`);
      must(persisted.joystickMode && persisted.joyDisplay !== 'none' && persisted.arrowDisplay === 'none', '刷新后未恢复虚拟摇杆模式');
      must(persisted.keyJ.size === 150 && persisted.keyJ.opacity === 55 && Math.round(persisted.keyJ.width) === 115 && persisted.keyJ.x !== null, '刷新后普攻的位置/大小/透明度未保留');
      must(persisted.joystick.size === 140 && persisted.joystick.opacity === 70 && Math.round(persisted.joystick.width) === 190 && Math.abs(persisted.joystick.centerX - 300) < 1, '刷新后摇杆的位置/大小/透明度未保留');
      must(persisted.jump.x === null && persisted.jump.size === 125, '未修改的按钮应保持默认');

      // 9) 恢复默认：清空每按钮布局、尺寸、透明度与方向模式
      const restored = await cdp.evaluate(`(() => {
        const a = window.__nailong;
        document.getElementById('touchSettingsButton').click();
        document.getElementById('touchSettingsReset').click();
        document.getElementById('touchSettingsDone').click();
        const l = a.getTouchControlLayout();
        return {
          dirMode: a.getTouchSettings().dirMode, joystickMode: document.body.classList.contains('joystick-mode'),
          keyJ: l.KeyJ, joystick: l.Joystick,
          stored: JSON.parse(localStorage.getItem('nailong-action-touch-settings-v2') || 'null')
        };
      })()`);
      must(restored.dirMode === 'dpad' && !restored.joystickMode, '恢复默认未重置方向模式');
      must(restored.keyJ.x === null && restored.keyJ.size === 125 && restored.keyJ.opacity === 90 && Math.round(restored.keyJ.centerX) === 782 && Math.round(restored.keyJ.centerY) === 330 && Math.round(restored.keyJ.width) === 96, `恢复默认后普攻布局异常：${JSON.stringify(restored.keyJ)}`);
      must(restored.joystick.x === null && restored.joystick.size === 125 && restored.stored.dirMode === 'dpad', '恢复默认后摇杆或持久化异常');
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      noErrors(cdp, '横版手机');
      return '自动横屏不冻结 / 自由拖动与边界钳制 / 按选中按钮调大小与透明度（仅该按钮）/ 摇杆模式与拖动 / 持久化与恢复默认通过';
    });

    await step('横版选关（390×844）与强化页（390×844）：自动横屏、渲染、无溢出', async () => {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await cdp.viewport(390, 844);
      await cdp.navigate(`${base}/action-levels.html`);
      const levels = await cdp.evaluate(`(() => {
        const btn = document.getElementById('startButton');
        const r = btn.getBoundingClientRect();
        const hit = r.width > 0 ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
        const lens = getComputedStyle(document.querySelector('.level-preview'));
        return {
          rotated: document.documentElement.classList.contains('force-landscape'),
          landscapeMode: document.documentElement.classList.contains('landscape-mode'),
          cols: lens.gridTemplateColumns,
          cards: document.querySelectorAll('.level-card').length,
          startInView: r.width > 0 && r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1,
          startHit: !!(hit && (hit === btn || btn.contains(hit))),
          overflowX: document.documentElement.scrollWidth > innerWidth + 1
        };
      })()`);
      must(levels.rotated && levels.landscapeMode, '横版选关竖屏未自动应用横屏回退');
      must(/auto|px/.test(levels.cols), '横版选关预览未采用横屏双列布局');
      must(levels.cards > 0, '选关页未渲染关卡');
      must(levels.startInView && levels.startHit, '横版选关开始按钮在首屏不可见或被遮挡');
      must(!levels.overflowX, '选关页出现横向溢出');
      noErrors(cdp, '横版选关');
      await cdp.navigate(`${base}/upgrade.html`);
      const upgrade = await cdp.evaluate(`(() => {
        const shell = document.querySelector('.upgrade-shell');
        return {
          rotated: document.documentElement.classList.contains('force-landscape'),
          landscapeMode: document.documentElement.classList.contains('landscape-mode'),
          cards: document.querySelectorAll('.upgrade-card').length,
          overflowX: document.documentElement.scrollWidth > innerWidth + 1,
          hasBuy: !!document.querySelector('.upgrade-button, .card-maxed, .card-locked'),
          sharedNote: document.querySelector('.effect-shared')?.textContent || '',
          canScroll: document.body.scrollHeight > innerHeight || shell.scrollHeight > innerHeight
        };
      })()`);
      must(upgrade.rotated && upgrade.landscapeMode, '强化页竖屏未自动应用横屏回退');
      must(upgrade.cards === 13, `强化页卡片数量异常：${upgrade.cards}`);
      must(!upgrade.overflowX, '强化页出现横向溢出');
      must(upgrade.hasBuy, '强化页未渲染购买/状态区');
      must(upgrade.sharedNote.includes('三线共享'), `强化页缺少冷却共享阶梯提示：${upgrade.sharedNote}`);
      must(upgrade.canScroll, '强化页在横屏下应可纵向滚动');
      noErrors(cdp, '强化页');
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      return `选关横屏 ${levels.cards} 张（开始按钮可点）、强化 ${upgrade.cards} 张（可滚动）均无横向溢出`;
    });
    await step('四季插画加载、首批敌人与战斗路面', async () => {
      await cdp.viewport(1280, 720);
      await cdp.navigate(`${base}/action-levels.html`);
      await cdp.evaluate('ProgressStore.update(p => { p.endlessBest.wave = 33; })');
      for (const level of [1, 4, 7, 12]) {
        await cdp.navigate(`${base}/action.html?mode=level&level=${level}`);
        const scene = await cdp.evaluate(`(async () => {
          const flow = window.__nailong.state.levelFlow;
          const image = new Image();
          image.src = getComputedStyle(document.querySelector('#landscape')).backgroundImage.slice(5, -2);
          await image.decode();
          return image.src.endsWith(flow.chapter.image) && image.naturalWidth >= 1280 &&
            document.querySelector('#road').children.length === flow.screens.length &&
            document.querySelector('#weather').dataset.season === flow.chapter.season;
        })()`);
        must(scene, `第 ${level} 关背景缺失或路面长度异常`);
        noErrors(cdp, '章节场景');
      }
      await cdp.evaluate('ProgressStore.update(p => { p.endlessBest.wave = 0; })');
    });

    await step('塔防节气格与章末反制', async () => {
      await cdp.viewport(390, 844);
      await cdp.navigate(`${base}/game.html`);
      const result = await cdp.evaluate(`(async () => {
        const a = window.__nailongTower, g = a.game;
        ProgressStore.update(p => { p.highestCleared = 12; });
        g.sound = false;
        for (const [level, type] of [[3, 'bear'], [6, 'frog'], [9, 'fox'], [12, 'boss']]) {
          a.startLevel(level);
          a.spawnZombie(type, 2);
          const boss = g.zombies.at(-1);
          boss.x = 790;
          a.render();
          await document.querySelector('#zombieLayer img').decode();
          boss.nextSkill = 0;
          boss.skillCount = 2;
          a.updateZombies(.01);
          // 等待图片解码期间 rAF 仍会推进；把读条拉长，避免慢机/并行验证时反制窗口提前结束。
          if (boss.cast) boss.cast.at = g.time + 30;
          a.render();
          const img = document.querySelector('#zombieLayer img');
          await img.decode();
          const mark = document.querySelector('#guardMark');
          const name = document.querySelector('#towerBossName');
          if (mark.hidden || !document.querySelector('.season-plot') ||
              name.textContent !== a.ZOMBIES[type].name) return type + ' 首领或预警未出现';
          const r = mark.getBoundingClientRect();
          const cell = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)?.closest('.cell');
          if (!cell?.classList.contains('warn-plot')) return type + ' 预警格被遮挡';
          cell.click();
          if (boss.cast || !mark.hidden || boss.hp >= boss.maxHp) return type + ' 反制未生效';
        }
        return '';
      })()`);
      must(!result, result);
      noErrors(cdp, '塔防章末反制');
    });

    await step('四季机关、首领换帧与安全区', async () => {
      await cdp.viewport(844, 390);
      await cdp.navigate(`${base}/action-levels.html`);
      await cdp.evaluate('ProgressStore.update(p => { p.endlessBest.wave = 33; })');
      await cdp.navigate(`${base}/action-levels.html`);
      for (const level of [3, 6, 9, 12]) {
        const ok = await cdp.evaluate(`(async () => {
          selectLevel(${level});
          const art = document.querySelector('.guardian-preview');
          await art.decode();
          const r = document.querySelector('#startButton').getBoundingClientRect();
          return art.naturalWidth > 0 && document.elementFromPoint(r.x+r.width/2, r.y+r.height/2)?.id === 'startButton';
        })()`);
        must(ok, '首领选关预览或开始按钮异常');
      }
      for (const level of [3, 6, 9, 12]) {
        await cdp.navigate(`${base}/action.html?mode=level&level=${level}`);
        const ok = await cdp.evaluate(`(async () => {
          const a = window.__nailong, s = a.state;
          const feature = document.querySelector('#seasonFeature img');
          const end = s.levelFlow.screens.length - 1;
          s.sound = false;
          s.status = 'paused';
          await feature.decode();
          if (!feature.src.includes(s.feature.season + '.webp')) return false;
          a.startScreen(end);
          s.player.x = end * 1280 + 395;
          s.cameraX = end * 1280;
          s.spawnQueue = [];
          const b = a.spawnBoss();
          a.update(.01);
          await document.querySelector('.enemy.boss img').decode();
          for (let i = 0; i < 65; i++) a.update(1/60);
          a.renderFrame();
          const sprite = document.querySelector('.enemy.boss img');
          await sprite.decode();
          if (b.cfg.art && (!sprite.src.endsWith('-ready.webp') || sprite.naturalWidth !== 448)) return false;
          const cue = document.querySelector('#bossCue');
          if (!cue.textContent.includes(b.plan.title) || !document.querySelector('#seasonFeature').hidden) return false;
          if (b.plan.kind === 'maple') {
            const r = document.querySelector('#bossZones .safe').getBoundingClientRect();
            if (r.width < 50 || r.top < 0 || r.bottom > innerHeight) return false;
          }
          for (let i = 0; i < 67; i++) a.update(1/60);
          await sprite.decode();
          return !b.cfg.art || sprite.src.endsWith('-cast.webp');
        })()`);
        must(ok, `第 ${level} 关机关或首领帧异常`);
        noErrors(cdp, '首领换帧');
      }
      await cdp.evaluate('ProgressStore.update(p => { p.endlessBest.wave = 0; })');
    });

    await step('切出暂停、保存失败重试与横版连续闯关', async () => {
      await cdp.viewport(844, 390);
      await cdp.navigate(`${base}/game.html`);
      const tower = await cdp.evaluate(`(() => {
        const api = window.__nailongTower;
        api.game.sound = false;
        api.startLevel(1);
        window.dispatchEvent(new Event('blur'));
        const paused = api.game.state === 'paused';
        document.querySelector('#resumeButton').click();
        return paused && api.game.state === 'running';
      })()`);
      must(tower, '塔防切出或手动恢复失败');
      noErrors(cdp, '塔防暂停');
      for (const [width, height] of [[1280, 900], [390, 844]]) {
        await cdp.viewport(width, height);
        await cdp.navigate(`${base}/action.html?mode=level&level=1`);
        const ok = await cdp.evaluate(`(() => {
          const api = window.__nailong;
          api.state.sound = false;
          const write = Storage.prototype.setItem;
          Storage.prototype.setItem = () => { throw new DOMException('quota', 'QuotaExceededError'); };
          try { api.winLevel(); } finally { Storage.prototype.setItem = write; }
          const retry = document.querySelector('#retrySave');
          if (!retry || document.querySelector('#nextActionLevel')) return false;
          retry.click();
          return !!document.querySelector('#nextActionLevel');
        })()`);
        must(ok, '横版保存重试失败');
        await sleep(300);
        const hit = await cdp.evaluate(`Array.from(document.querySelectorAll('#overlay .result-actions > *')).filter(el => {
          const r = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }).length`);
        must(hit === 3, '结算操作被遮挡');
        noErrors(cdp, '横版结算');
        await cdp.evaluate("document.querySelector('#nextActionLevel').click()");
        await sleep(550);
        must(await cdp.evaluate('window.__nailong?.state.levelParam === 2 && ProgressStore.load().actionSelectedLevel === 2'), '未进入第 2 关或选关未同步');
        noErrors(cdp, '下一关');
      }
    });

    await step('声音偏好跨模式、配乐切换和无尽换季', async () => {
      await cdp.viewport(1280, 720);
      await cdp.navigate(`${base}/game.html`);
      await cdp.evaluate(`(() => {
        document.getElementById('soundButton').click();
        __nailongTower.startLevel(1);
        document.getElementById('pauseButton').click();
        document.getElementById('musicToggle').click();
      })()`);
      noErrors(cdp, '庭院声音');
      await cdp.navigate(`${base}/action.html?mode=endless`);
      const shared = await cdp.evaluate(`(() => {
        const api = __nailong;
        const muted = !api.state.sound;
        document.getElementById('pauseButton').click();
        const button = document.getElementById('musicToggle');
        const musicOff = button.getAttribute('aria-pressed') === 'false';
        button.click();
        document.getElementById('resumeButton').click();
        document.getElementById('soundButton').click();
        api.state.wave = 5;
        api.state.intermission = .001;
        api.update(.02);
        return muted && musicOff && api.state.sound && document.getElementById('weather').dataset.season === 'summer';
      })()`);
      must(shared, '声音偏好未保留或无尽换季失败');
      noErrors(cdp, '横版声音');
    });

    await step('四季图鉴：自动横屏、徽章点亮与镀金、跳关不补星', async () => {
      await cdp.viewport(390, 844);
      await cdp.navigate(`${base}/index.html`);
      const album = await cdp.evaluate(`(async () => {
        ProgressStore.update(p => {
          p.highestCleared = 8;
          p.actionCleared = [1,2,3,4,5,6,8];
          p.stars = { tower: {1:3,2:3,3:3}, action: {1:3,2:3,3:3} };
        });
        document.querySelector('[data-open=albumModal]').click();
        const pin = new Image();
        pin.src = getComputedStyle(document.querySelector('#album .pin')).backgroundImage.slice(5,-2);
        await pin.decode();
        return document.querySelectorAll('.badge.gold').length === 1 &&
          document.querySelectorAll('.badge.lit').length === 1 &&
          document.querySelector('#starCount').textContent === '★ 27 / 72' &&
          document.querySelector('#album .badge:nth-child(3)').textContent.includes('3/6');
      })()`);
      must(album, '图鉴星数、跳关或徽章状态错误');
      await noHorizontalOverflow(cdp, '四季图鉴');
      noErrors(cdp, '四季图鉴');
    });

    await step('存档搬家：下载、预览、取消、进度冲突和恢复', async () => {
      await cdp.viewport(844, 390);
      await cdp.navigate(`${base}/index.html`);
      const folder = path.join(browser.profile, 'backups');
      fs.mkdirSync(folder);
      await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: folder });
      await cdp.evaluate(`(() => {
        document.querySelector('[data-open=helpModal]').click();
        document.querySelector('[data-guide=backup]').click();
        document.querySelector('#downloadSave').click();
      })()`);
      let file;
      for (let i = 0; i < 30 && !file; i++) {
        await sleep(100);
        file = fs.readdirSync(folder).find(name => name.endsWith('.json'));
      }
      must(file, '未生成备份文件');
      const snapshot = fs.readFileSync(path.join(folder, file), 'utf8');
      const restored = await cdp.evaluate(`(async () => {
        const original = ${JSON.stringify(snapshot)};
        const select = async () => {
          const dt = new DataTransfer();
          dt.items.add(new File([original], 'backup.json', { type: 'application/json' }));
          const input = document.querySelector('#backupFile');
          input.files = dt.files;
          input.dispatchEvent(new Event('change'));
          for (let i = 0; i < 30 && document.querySelector('#backupReview').hidden; i++) {
            await new Promise(resolve => setTimeout(resolve, 20));
          }
          return !document.querySelector('#backupReview').hidden;
        };
        const balance = ProgressStore.load().milkCoin;
        ProgressStore.update(p => { p.milkCoin++; });
        if (!await select()) return false;
        document.querySelector('#cancelSave').click();
        if (ProgressStore.load().milkCoin !== balance + 1 || !await select()) return false;
        ProgressStore.update(p => { p.milkCoin++; });
        document.querySelector('#replaceSave').click();
        if (ProgressStore.load().milkCoin !== balance + 2 || !await select()) return false;
        document.querySelector('#replaceSave').click();
        return ProgressStore.exportBackup() === original &&
          document.querySelector('[data-milkcoin-balance]').textContent === String(balance);
      })()`);
      must(restored, '取消、跨页变更保护或恢复备份失败');
      noErrors(cdp, '存档搬家');
    });

    await step('擂台练习、连战换场与纪录', async () => {
      await cdp.viewport(844, 390);
      await cdp.navigate(`${base}/index.html`);
      await cdp.evaluate('ProgressStore.update(p => {p.actionCleared = [3,6,9,12];p.rushBestMs = 0})');
      await cdp.navigate(`${base}/action-levels.html#trialPanel`);
      const ready = await cdp.evaluate(`(async () => {
        const panel = document.querySelector('#trialPanel');
        await Promise.all([...panel.querySelectorAll('img')].map(img => img.decode()));
        panel.scrollIntoView({ block: 'nearest' });
        return panel.querySelectorAll('a[href]').length === 5 &&
          [...panel.querySelectorAll('a')].every(a => {
            const r = a.getBoundingClientRect();
            return a.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
          });
      })()`);
      must(ready, '擂台入口不可点击');
      await cdp.navigate(`${base}/action.html?mode=rush`);
      const completed = await cdp.evaluate(`(async () => {
        const a = window.__nailong, s = a.state;
        const before = ProgressStore.load();
        s.sound = false;
        for (let i = 0; i < 4; i++) {
          for (let j = 0; j < 40 && !s.boss; j++) a.update(.05);
          if (!s.boss || s.levelParam !== 3 * (i + 1)) return false;
          await document.querySelector('.enemy.boss img').decode();
          a.damageEnemy(s.boss, 99999, 0, 1);
          for (let j = 0; j < 18 && s.status === 'playing'; j++) a.update(.05);
          if (i === 3) break;
          const btn = document.querySelector('#trialPower');
          const r = btn.getBoundingClientRect();
          if (!btn.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2))) return false;
          btn.click();
        }
        await document.querySelector('.trial-emblem').decode();
        const after = ProgressStore.load();
        return s.status === 'won' && s.splits.length === 4 && after.rushBestMs > 0 &&
          JSON.stringify(after) === JSON.stringify({ ...before, rushBestMs: after.rushBestMs });
      })()`);
      must(completed, '连战结果、奖励隔离或换场失败');
      await cdp.navigate(`${base}/action.html?mode=duel&level=6`);
      must(await cdp.evaluate('window.__nailong.state.worldWidth === 1280 && window.__nailong.state.levelPhase === "boss"'), '单场练习未直达首领');
      noErrors(cdp, '擂台');
    });
  } finally {
    try { await cdp.send('Browser.close'); } catch {}
    try { ws.close(); } catch {}
    await sleep(250);
    try { browser.child.kill(); } catch {}
    await new Promise(resolve => server.close(resolve));
    await sleep(150);
    try { fs.rmSync(browser.profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch {}
  }

  const failed = results.filter(item => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 项通过，${failed.length} 项失败`);
  if (failed.length) process.exitCode = 1;
}

main().catch(error => {
  console.error(`冒烟脚本启动失败：${error.message}`);
  process.exitCode = 1;
});
