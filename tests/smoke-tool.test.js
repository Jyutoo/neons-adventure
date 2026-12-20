'use strict';
/**
 * H-6 浏览器冒烟脚本护栏：
 *  - 脚本存在、语法有效、仅使用 Node 内置模块；
 *  - 覆盖五个页面、桌面/手机视口、关键交互与清理动作；
 *  - 文档记录运行命令与 CHROME_PATH 覆盖方式。
 *
 * Run:  node --test tests/smoke-tool.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const TOOL = path.join(ROOT, 'tools', 'browser-smoke.js');

test('H-6 浏览器冒烟脚本存在、语法有效且只依赖 Node 内置模块', () => {
  assert.ok(fs.existsSync(TOOL), '缺少 tools/browser-smoke.js');
  const syntax = spawnSync(process.execPath, ['--check', TOOL], { encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr);
  const src = fs.readFileSync(TOOL, 'utf8');
  const requires = [...src.matchAll(/require\(['"]([^'"]+)['"]\)/g)].map(match => match[1]);
  assert.ok(requires.length >= 5, '冒烟脚本应使用内置模块实现服务器与浏览器控制');
  for (const name of requires) {
    assert.ok(name.startsWith('node:'), `冒烟脚本不应依赖第三方模块：${name}`);
  }
  for (const marker of ['CHROME_PATH', 'startStaticServer', 'mkdtempSync', 'Network.loadingFailed', 'Runtime.exceptionThrown', 'Browser.close', 'rmSync']) {
    assert.ok(src.includes(marker), `冒烟脚本缺少 ${marker}`);
  }
});

test('H-6 冒烟脚本覆盖五个页面、三档视口与关键交互', () => {
  const src = fs.readFileSync(TOOL, 'utf8');
  for (const page of ['index.html', 'game.html', 'action.html', 'action-levels.html', 'upgrade.html']) {
    assert.ok(src.includes(page), `冒烟脚本未覆盖 ${page}`);
  }
  for (const snippet of ['1280, 900', '390, 844', '844, 390', 'setTouchEmulationEnabled', 'prefers-reduced-motion', 'ariaModal', 'placeUnit', 'gainXp', 'pressTouch', 'retrySave', 'nextActionLevel', 'resumeButton', 'over-player', 'albumModal', 'enemyChoices', '枫扇狐', '冰甲', 'trial-link', 'musicToggle', 'replaceSave', '568, 320', '320, 568', 'seasonFeature', 'bossZones', 'guardian-preview', 'guardMark', 'towerBossName', 'season-plot', 'trialPanel', 'trialPower', 'rushBestMs']) {
    assert.ok(src.includes(snippet), `冒烟脚本缺少核心场景片段 ${snippet}`);
  }
  assert.ok(/IGNORE_CONSOLE\s*=\s*\/AudioContext\|autoplay\/i/.test(src), '应只过滤已知的音频自动播放提示');
});

test('H-6 README 与 AGENTS 记录冒烟命令、CHROME_PATH 与清理约定', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes('node tools/browser-smoke.js'));
  assert.ok(readme.includes('CHROME_PATH'));
  const agents = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');
  assert.ok(agents.includes('node tools/browser-smoke.js'));
  assert.ok(agents.includes('CHROME_PATH'));
  assert.ok(agents.includes('随机本地端口'));
});
