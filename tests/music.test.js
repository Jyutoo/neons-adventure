'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, createStorage } = require('./helpers/browser-env');

function audio() {
  const starts = [];
  const stops = [];
  const fades = [];
  function param() {
    return {
      setValueAtTime(value) { assert.ok(Number.isFinite(value)); },
      linearRampToValueAtTime(value) { assert.ok(Number.isFinite(value)); },
      exponentialRampToValueAtTime(value) { assert.ok(value > 0); },
      setTargetAtTime(value) { fades.push(value); }
    };
  }
  return {
    starts, stops, fades, currentTime: 1, state: 'running',
    createGain() { return { context: this, gain: param(), connect() {} }; },
    createOscillator: () => ({
      frequency: param(), connect() {},
      start(at) { starts.push(at); }, stop(at) { stops.push(at); }
    })
  };
}

test('配乐不重复排程，切后台淡出，返回时不会补播积压音符', () => {
  const { global, document } = boot({ files: ['music.js'] });
  const ctx = audio();
  const play = () => global.SeasonMusic.sync(ctx, true, 0, false);
  play();
  const count = ctx.starts.length;
  assert.ok(count > 0);
  play();
  assert.equal(ctx.starts.length, count);
  document.hidden = true;
  play();
  assert.deepEqual(ctx.fades, [0]);
  ctx.currentTime += 300;
  document.hidden = false;
  play();
  assert.ok(ctx.starts.length > count && ctx.starts.length <= count * 2);
  assert.ok(ctx.starts.slice(count).every(t => t >= ctx.currentTime));
  assert.equal(ctx.stops.length, ctx.starts.length);
  global.SeasonMusic.sync(ctx, false, 0, false);
  assert.deepEqual(ctx.fades, [0, 0]);
});

test('配乐偏好在两个玩法之间共享，关闭不影响音效或存档', () => {
  const save = createStorage();
  const load = () => boot({ files: ['music.js'], save });
  const first = load();
  const button = first.document.getElementById('musicToggle');
  first.global.SeasonMusic.bind(button);
  button.click();
  const ctx = audio();
  load().global.SeasonMusic.sync(ctx, true, 2, true);
  assert.equal(ctx.starts.length, 0);
  button.click();
  load().global.SeasonMusic.sync(ctx, true, 2, true);
  assert.ok(ctx.starts.length > 0);
  assert.equal(save.getItem('nailong-vs-zombies-progress-v3'), null);
});
