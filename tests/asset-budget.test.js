'use strict';
/**
 * H-5 素材体积预算护栏：
 *  - 首页庭院背景与 README 宣传图改用 WebP，并守住体积上限；
 *  - 旧 PNG 不再留在仓库，CSS / README 不残留旧引用。
 *
 * Run:  node --test tests/asset-budget.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');

function readWebpSize(file) {
  const buf = fs.readFileSync(file);
  assert.equal(buf.subarray(0, 4).toString('latin1'), 'RIFF', `${file} 不是 RIFF 容器`);
  assert.equal(buf.subarray(8, 12).toString('latin1'), 'WEBP', `${file} 不是 WebP`);
  const chunk = buf.subarray(12, 16).toString('latin1');
  if (chunk === 'VP8X') {
    return { bytes: buf.length, width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  }
  if (chunk === 'VP8 ') {
    return { bytes: buf.length, width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { bytes: buf.length, width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  throw new Error(`未知 WebP 块 ${chunk}`);
}

test('H-5 首页庭院背景改为 WebP：尺寸保持 1536×1024，体积低于 250KB，旧 PNG 已移除', () => {
  const file = path.join(SRC, 'assets', 'menu-courtyard.webp');
  assert.ok(fs.existsSync(file), '缺少 src/assets/menu-courtyard.webp');
  const info = readWebpSize(file);
  assert.deepEqual([info.width, info.height], [1536, 1024], '背景分辨率应与原图一致');
  assert.ok(info.bytes <= 250 * 1024, `背景 WebP 体积 ${info.bytes} 应 ≤ 250KB`);
  assert.ok(info.bytes >= 40 * 1024, `背景 WebP 体积 ${info.bytes} 过小，疑似损坏或纯色`);
  assert.ok(!fs.existsSync(path.join(SRC, 'assets', 'menu-courtyard.png')), '旧 PNG 仍留在 assets 中');
});

test('H-5 四个样式表都引用 WebP 背景且不残留 PNG 引用', () => {
  for (const name of ['menu.css', 'styles.css', 'upgrade.css', 'action-levels.css']) {
    const css = fs.readFileSync(path.join(SRC, 'css', name), 'utf8');
    assert.ok(css.includes('../assets/menu-courtyard.webp'), `${name} 未引用 menu-courtyard.webp`);
    assert.ok(!css.includes('menu-courtyard.png'), `${name} 仍残留旧 PNG 引用`);
  }
  const styles = fs.readFileSync(path.join(SRC, 'css', 'styles.css'), 'utf8');
  assert.ok(styles.split('menu-courtyard.webp').length - 1 >= 2, 'styles.css 的两处庭院背景都要替换');
});

test('H-5 README 宣传图改为 WebP：尺寸保持 1942×809，体积低于 300KB，旧 PNG 已移除', () => {
  const file = path.join(ROOT, 'docs', 'images', 'readme-banner.webp');
  assert.ok(fs.existsSync(file), '缺少 docs/images/readme-banner.webp');
  const info = readWebpSize(file);
  assert.deepEqual([info.width, info.height], [1942, 809], '宣传图分辨率应与原图一致');
  assert.ok(info.bytes <= 300 * 1024, `宣传图 WebP 体积 ${info.bytes} 应 ≤ 300KB`);
  assert.ok(info.bytes >= 50 * 1024, `宣传图 WebP 体积 ${info.bytes} 过小，疑似损坏`);
  assert.ok(!fs.existsSync(path.join(ROOT, 'docs', 'images', 'readme-banner.png')), '旧宣传图 PNG 仍留在 docs 中');
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes('docs/images/readme-banner.webp'), 'README 未指向 WebP 宣传图');
  assert.ok(!readme.includes('readme-banner.png'), 'README 仍残留旧 PNG 引用');
});
