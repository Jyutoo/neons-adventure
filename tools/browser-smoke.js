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
      .map(event => `请求失败: ${event.params.errorText}`);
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

function noHorizontalOverflow(cdp, label) {
  must(cdp.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), `${label}: 出现横向溢出`);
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
      for (let i = 0; i < 7; i += 1) await cdp.key('Tab', 'Tab', 9);
      must(await cdp.evaluate(`!!document.activeElement.closest('#helpModal')`), 'Tab 焦点逃出弹窗');
      await cdp.key('Escape', 'Escape', 27);
      const after = await cdp.evaluate(`(() => {
        const modal = document.getElementById('helpModal');
        return { visible: modal.classList.contains('visible'), hidden: modal.getAttribute('aria-hidden'), back: document.activeElement?.dataset?.open === 'helpModal' };
      })()`);
      must(!after.visible && after.hidden === 'true', 'Esc 未关闭帮助弹窗');
      must(after.back, '关闭弹窗后焦点未归还触发按钮');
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
      await noHorizontalOverflow(cdp, '塔防桌面');
      noErrors(cdp, '塔防桌面');
      return '选关主页/种植/帮助 Esc 恢复通过';
    });

    await step('塔防手机（390×844）：自动旋转横屏布局、点选种植、卡牌文字不裁切', async () => {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await cdp.viewport(390, 844);
      await cdp.navigate(`${base}/game.html`);
      const orientation = await cdp.evaluate(`(() => {
        const layout = document.querySelector('.game-layout');
        return {
          rotated: document.documentElement.classList.contains('force-landscape') && document.body.classList.contains('force-landscape'),
          transform: getComputedStyle(document.body).transform,
          cols: getComputedStyle(layout).gridTemplateColumns
        };
      })()`);
      must(orientation.rotated, '塔防竖屏未自动应用横屏旋转回退');
      must(orientation.transform !== 'none', '塔防横屏回退未旋转 body');
      must(/326px/.test(orientation.cols), `塔防横屏未切换左棋盘右卡牌栏：${orientation.cols}`);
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
      const result = await cdp.evaluate(`(() => {
        const a = window.__nailongTower; a.game.sound = false; a.startLevel(1); a.game.custard = 500;
        const card = document.querySelector('.unit-card[data-type="egg"]');
        card.click();
        const cards = [...document.querySelectorAll('.unit-card')];
        const clipped = cards.filter(item => {
          const r = item.getBoundingClientRect();
          return [...item.querySelectorAll('.card-name, .card-role, .card-cost')].some(el => {
            if (getComputedStyle(el).display === 'none') return false;
            const b = el.getBoundingClientRect();
            return b.right > r.right + 0.5 || b.bottom > r.bottom + 0.5;
          });
        }).map(item => item.dataset.type);
        document.querySelectorAll('#grid .cell')[4 * 9 + 8].click();
        return { plants: a.game.plants.length, clipped, overflowX: document.documentElement.scrollWidth > innerWidth + 1 };
      })()`);
      must(result.plants === 1, '横屏回退下点选种植失败');
      must(result.clipped.length === 0, `卡牌文字被裁切：${result.clipped.join(',')}`);
      must(!result.overflowX, '塔防手机出现横向溢出');
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      noErrors(cdp, '塔防手机');
      return '自动横屏布局、点选种植成功、卡牌无裁切';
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
      await cdp.key('Escape', 'Escape', 27);
      const resumed = await cdp.evaluate(`(() => { const a = window.__nailong; return { status: a.state.status, visible: document.getElementById('overlay').classList.contains('visible') }; })()`);
      must(resumed.status === 'playing' && !resumed.visible, 'Esc 未从暂停恢复');
      await noHorizontalOverflow(cdp, '横版桌面');
      noErrors(cdp, '横版桌面');
      return '升级空格选择与暂停 Esc 恢复通过';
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
        p.action = null; a.state.hitstop = 0;
        a.hurtPlayer(5); a.renderFrame();
        const hurt = { pose: el.dataset.pose, stage: el.dataset.stage, frame: el.dataset.frame };
        a.state.status = 'lost'; a.renderFrame();
        const dead = { pose: el.dataset.pose, frame: el.dataset.frame, bodyRot: parseFloat(el.style.getPropertyValue('--body-rot')), src: sprite.currentSrc || sprite.src };
        return { idle, idleTransform2, combat, align, run1, run2, windup, impact, heavy, hurt, dead, x0, xHit, cfg, frameSizes };
      })()`);
      const hit = result.impact;
      must(Object.values(result.frameSizes).every(size => size && size[0] === 352 && size[1] === 304), `关键帧素材加载异常：${JSON.stringify(result.frameSizes)}`);
      must(result.idle.pose === 'idle' && result.idle.stage === 'loop' && result.idle.frame === 'idle', `待机姿态异常：${JSON.stringify(result.idle)}`);
      must(result.idle.loaded && result.idle.rendered[0] === 176 && result.idle.rendered[1] === 152, `待机关键帧未按 176×152 显示：${JSON.stringify(result.idle)}`);
      must(/idle\.png/.test(result.idle.src), `待机素材路径异常：${result.idle.src}`);
      must(result.idle.transform !== result.idleTransform2, '待机未做上下浮动循环');
      must(Math.abs(result.align.dx) <= 0.5 && result.align.bottomGap === 8 && result.align.width === 176 && result.align.height === 152, `关键帧画布未对齐脚底锚点：${JSON.stringify(result.align)}`);
      must(result.combat.pose === 'combat' && result.combat.frame === 'idle' && parseFloat(result.combat.bodySY) < 1, `战斗待机异常：${JSON.stringify(result.combat)}`);
      must(result.run1.pose === 'run' && result.run1.stage === 'loop' && /^run[A-D]$/.test(result.run1.frame) && /run[A-D]\.png/.test(result.run1.src), `跑动四相帧异常：${JSON.stringify(result.run1)}`);
      must(parseFloat(result.run1.hipRot) > 0 && (result.run1.rigY !== result.run2.rigY || result.run1.hipRot !== result.run2.hipRot), `跑动缺少起伏或髋轴前倾：${JSON.stringify({ a: result.run1, b: result.run2 })}`);
      must(result.run1.frame !== result.run2.frame, `跑动应随相位切换关键帧：${result.run1.frame} → ${result.run2.frame}`);
      must(result.windup.pose === 'punch1' && result.windup.stage === 'windup' && result.windup.frame === 'idle' && result.windup.hp === 500, `蓄力帧状态异常：${JSON.stringify(result.windup)}`);
      must(hit.pose === 'punch1' && hit.stage === 'impact' && hit.frame === 'punch', `出拳帧状态异常：${hit.pose}/${hit.stage}/${hit.frame}`);
      must(hit.hp === 486, `挥拳命中当帧应扣 14 血：${hit.hp}`);
      must(hit.x === result.xHit, `挥拳视觉前冲不应改写玩家坐标：${hit.x} vs ${result.xHit}`);
      must(hit.rigX === `${result.cfg.punchLunge[0].toFixed(2)}px` && hit.bodyRot === `${result.cfg.punchLean[0].toFixed(2)}deg`, `出拳视觉变量异常：${hit.rigX} / ${hit.bodyRot}`);
      must(/punch\.png/.test(hit.src) && hit.spriteWidth === 176 && hit.rigTransform !== 'none', `未切到侧视挥拳帧：${hit.src}`);
      must(hit.hitClass && hit.hitDx > 0 && hit.hitRot > 0, `敌人受击反馈未生效：${JSON.stringify({ hitClass: hit.hitClass, hitDx: hit.hitDx, hitRot: hit.hitRot })}`);
      must(hit.figureTransform !== 'none', '敌人骨架未应用受击位移');
      must(hit.effects.some(name => name.includes('impact-burst')) && hit.effects.some(name => name === 'punch-arc') && hit.effects.some(name => name === 'damage-number'), `命中特效缺失：${hit.effects.join(',')}`);
      must(result.heavy.pose === 'heavy' && result.heavy.stage === 'impact' && result.heavy.frame === 'kick' && result.heavy.hp === 568, `重击踢腿帧异常：${JSON.stringify(result.heavy)}`);
      must(result.heavy.rigX === `${result.cfg.heavyLunge.toFixed(2)}px` && /kick\.png/.test(result.heavy.src), `重击未切到踢腿帧：${result.heavy.rigX} / ${result.heavy.src}`);
      must(result.heavy.effects.some(name => name === 'kick-arc') && result.heavy.effects.some(name => name.includes('impact-burst') && name.includes('heavy')) && result.heavy.effects.some(name => name === 'damage-number heavy'), `重击特效异常：${result.heavy.effects.join(',')}`);
      must(!result.heavy.effects.some(name => name.includes('punch-arc')), '重击不应再出现拳风');
      must(result.hurt.pose === 'hurt' && result.hurt.stage === 'hold' && result.hurt.frame === 'idle', `受击姿态异常：${JSON.stringify(result.hurt)}`);
      must(result.dead.pose === 'dead' && result.dead.frame === 'idle' && result.dead.bodyRot < -30 && /idle\.png/.test(result.dead.src), `失败倒地姿态异常：${JSON.stringify(result.dead)}`);
      await noHorizontalOverflow(cdp, '横版桌面');
      noErrors(cdp, '横版动作');
      return '关键帧加载对齐、待机浮动/战斗待机、跑动四相帧与位移同步、挥拳与踢腿同帧命中、敌人受击与倒地姿态通过';
    });

    await step('横版手机（390×844 → 844×390）：自动横屏回退、不冻结、触控按键与移动', async () => {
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
      const portraitSettings = await cdp.evaluate(`(() => {
        const a = window.__nailong;
        const btn = document.getElementById('touchSettingsButton');
        const visible = getComputedStyle(btn).display !== 'none';
        btn.click();
        const panel = document.getElementById('touchSettings');
        const card = panel.querySelector('.touch-settings-card');
        const r = card.getBoundingClientRect();
        const opened = {
          visible: panel.classList.contains('visible'),
          paused: a.state.status === 'paused',
          controlsHidden: getComputedStyle(document.getElementById('touchControls')).display === 'none',
          fits: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1
        };
        document.getElementById('touchSettingsDone').click();
        return { visible, opened, resumed: a.state.status === 'playing' };
      })()`);
      must(portraitSettings.visible, '触控界面未显示设置入口');
      must(portraitSettings.opened.visible && portraitSettings.opened.paused && portraitSettings.opened.controlsHidden, '设置面板打开后未暂停或未隐藏触控按键');
      must(portraitSettings.opened.fits, '旋转横屏下设置面板超出视口');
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
      must(landscape.touchUi && landscape.controls === 'flex', '横屏触控层未显示');
      must(landscape.moved, '触控右键未移动奶娃');
      const settings = await cdp.evaluate(`(() => {
        const a = window.__nailong;
        document.getElementById('touchSettingsButton').click();
        const panel = document.getElementById('touchSettings');
        const opened = { visible: panel.classList.contains('visible'), paused: a.state.status === 'paused' };
        const setRange = (key, value) => {
          const input = document.querySelector('[data-ts="' + key + '"]');
          input.value = String(value);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        };
        setRange('size', 150); setRange('opacity', 60); setRange('leftX', 25);
        document.querySelector('[data-dir-mode="joystick"]').click();
        const rootStyle = document.documentElement.style;
        const applied = {
          scale: rootStyle.getPropertyValue('--touch-scale'),
          opacity: rootStyle.getPropertyValue('--touch-opacity'),
          leftX: rootStyle.getPropertyValue('--touch-left-x'),
          joystick: document.body.classList.contains('joystick-mode'),
          joyOwnDisplay: getComputedStyle(document.getElementById('touchJoystick')).display,
          arrowsHidden: getComputedStyle(document.querySelector('.touch-btn[data-touch="ArrowLeft"]')).display === 'none',
          stored: JSON.parse(localStorage.getItem('nailong-action-touch-settings-v1') || 'null')
        };
        document.getElementById('touchSettingsDone').click();
        applied.jumpWidth = Math.round(document.querySelector('.touch-btn[data-touch="Jump"]').getBoundingClientRect().width);
        applied.joyShown = getComputedStyle(document.getElementById('touchJoystick')).display !== 'none' && applied.joyOwnDisplay !== 'none';
        applied.attackOpacity = Number(getComputedStyle(document.querySelector('.touch-btn[data-touch="KeyJ"]')).opacity);
        a.resetActionGame(); a.state.sound = false; a.state.spawnQueue = []; a.state.enemies = []; a.state.intermission = 9999;
        const joy = document.getElementById('touchJoystick');
        const r = joy.getBoundingClientRect();
        const x0 = a.state.player.x;
        joy.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 31, button: 0, clientX: r.left + 6, clientY: r.top + r.height / 2 }));
        a.update(0.1);
        const xLeft = a.state.player.x;
        joy.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 31 }));
        a.update(0.1);
        const movedLeft = xLeft < x0;
        const stopped = Math.abs(a.state.player.x - xLeft) < 1e-9;
        a.setTouchSettings(a.DEFAULT_TOUCH_SETTINGS);
        return { opened, applied, joyMovedLeft: movedLeft, joyStopped: stopped, statusAfter: a.state.status, joystickReset: !document.body.classList.contains('joystick-mode') };
      })()`);
      must(settings.opened.visible && settings.opened.paused, '横屏设置面板未打开或未暂停');
      must(settings.applied.scale === '1.5' && settings.applied.opacity === '0.6', `大小/透明度未即时生效：${JSON.stringify(settings.applied)}`);
      must(settings.applied.leftX === '25px', `左侧位置未即时生效：${settings.applied.leftX}`);
      must(settings.applied.joystick && settings.applied.joyShown && settings.applied.arrowsHidden, '虚拟摇杆模式未切换显示');
      must(settings.applied.jumpWidth >= 90, `按钮调大后尺寸未变化：${settings.applied.jumpWidth}`);
      must(Math.abs(settings.applied.attackOpacity - 0.6) < 0.03, `透明度未应用到按钮：${settings.applied.attackOpacity}`);
      must(settings.applied.stored && settings.applied.stored.size === 150 && settings.applied.stored.dirMode === 'joystick', '设置未持久化到 localStorage');
      must(settings.joyMovedLeft && settings.joyStopped, '虚拟摇杆拖动未控制左右移动或松开未停止');
      must(settings.statusAfter === 'playing' && settings.joystickReset, '关闭设置后未恢复游戏或未重置方向模式');
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      noErrors(cdp, '横版手机');
      return '自动横屏不冻结/触控移动/设置即改即用/摇杆移动通过';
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
          canScroll: document.body.scrollHeight > innerHeight || shell.scrollHeight > innerHeight
        };
      })()`);
      must(upgrade.rotated && upgrade.landscapeMode, '强化页竖屏未自动应用横屏回退');
      must(upgrade.cards === 13, `强化页卡片数量异常：${upgrade.cards}`);
      must(!upgrade.overflowX, '强化页出现横向溢出');
      must(upgrade.hasBuy, '强化页未渲染购买/状态区');
      must(upgrade.canScroll, '强化页在横屏下应可纵向滚动');
      noErrors(cdp, '强化页');
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      return `选关横屏 ${levels.cards} 张（开始按钮可点）、强化 ${upgrade.cards} 张（可滚动）均无横向溢出`;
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
