/* audio.js — 两模式共用的轻量 Web Audio 合成音效。
   只负责一次性打击/操作音，不管理配乐（配乐由 music.js 负责），无外部音频依赖。 */
(function (root) {
  'use strict';

  let noiseBuffer = null;
  let noiseContext = null;

  function tone(ctx, frequency, duration, type = 'sine', volume = 0.025, delay = 0) {
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(0.02, duration));
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration);
  }

  function getNoiseBuffer(ctx) {
    if (noiseBuffer && noiseContext === ctx) return noiseBuffer;
    noiseContext = ctx;
    const length = Math.floor(ctx.sampleRate * 0.4);
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return noiseBuffer;
  }

  function noiseBurst(ctx, {
    duration = 0.07, volume = 0.03, frequency = 1400, q = 0.8, delay = 0, type = 'bandpass'
  } = {}) {
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(frequency, start);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  function pop(ctx, volume = 0.03, pitch = 400, delay = 0, duration = 0.07) {
    noiseBurst(ctx, { duration: duration * 0.8, volume, frequency: pitch * 3.2, q: 0.7, delay });
    tone(ctx, pitch, duration * 0.8, 'triangle', volume * 0.8, delay);
    tone(ctx, pitch * 0.55, duration, 'sine', volume, delay + 0.012);
  }

  // 轻微音高抖动让连续命中不机械；幅度约 ±6%。
  function vary(base, spread = 0.06) {
    return base * (1 + (Math.random() * 2 - 1) * spread);
  }

  const EFFECTS = {
    select: c => tone(c, 440, 0.06, 'sine', 0.015),
    deny: c => tone(c, 150, 0.14, 'square', 0.015),
    plant: c => { tone(c, 220, 0.09, 'sine'); tone(c, 330, 0.12, 'sine', 0.025, 0.07); },
    collect: c => { tone(c, 660, 0.1, 'sine'); tone(c, 880, 0.15, 'sine', 0.025, 0.07); },
    produce: c => tone(c, 520, 0.12, 'sine', 0.012),
    shovel: c => tone(c, 190, 0.12, 'triangle'),
    start: c => { tone(c, 330, 0.12); tone(c, 440, 0.12, 'sine', 0.025, 0.1); tone(c, 660, 0.2, 'sine', 0.025, 0.2); },
    levelup: c => [523, 659, 784].forEach((f, i) => tone(c, f, 0.18, 'sine', 0.025, i * 0.09)),
    win: c => [523, 659, 784, 1047].forEach((f, i) => tone(c, f, 0.3, 'sine', 0.025, i * 0.13)),
    lose: c => [300, 240, 180].forEach((f, i) => tone(c, f, 0.3, 'triangle', 0.025, i * 0.16)),

    jump: c => { pop(c, 0.028, vary(430, 0.04), 0, 0.075); tone(c, vary(560, 0.04), 0.07, 'sine', 0.015, 0.02); },
    swing: c => {
      noiseBurst(c, { duration: 0.055, volume: 0.016, frequency: vary(1500, 0.12), q: 0.9 });
      pop(c, 0.022, vary(300, 0.08), 0, 0.055);
    },
    hit: c => {
      noiseBurst(c, { duration: 0.045, volume: 0.02, frequency: vary(720, 0.1), q: 0.8 });
      tone(c, vary(95, 0.06), 0.09, 'triangle', 0.02);
      tone(c, vary(190, 0.05), 0.045, 'square', 0.008, 0.004);
    },
    'hit-heavy': c => {
      noiseBurst(c, { duration: 0.085, volume: 0.032, frequency: vary(420, 0.08), q: 0.7, type: 'lowpass' });
      tone(c, vary(64, 0.05), 0.18, 'sawtooth', 0.026);
      tone(c, vary(120, 0.05), 0.08, 'square', 0.012, 0.01);
    },
    heavy: c => {
      noiseBurst(c, { duration: 0.13, volume: 0.03, frequency: vary(560, 0.08), q: 0.6, type: 'lowpass' });
      tone(c, vary(92, 0.05), 0.15, 'sawtooth', 0.026);
      tone(c, vary(58, 0.05), 0.2, 'triangle', 0.022, 0.025);
      pop(c, 0.028, vary(170, 0.06), 0.02, 0.09);
    },
    fire: c => {
      noiseBurst(c, { duration: 0.2, volume: 0.028, frequency: 820, q: 0.55, type: 'lowpass' });
      tone(c, 155, 0.17, 'sawtooth', 0.02);
      tone(c, 620, 0.2, 'sine', 0.018, 0.03);
      tone(c, 880, 0.14, 'sine', 0.012, 0.075);
      pop(c, 0.018, 300, 0, 0.08);
    },
    dash: c => {
      noiseBurst(c, { duration: 0.12, volume: 0.02, frequency: 1300, q: 0.6 });
      tone(c, 520, 0.08, 'triangle', 0.015);
      tone(c, 820, 0.065, 'sine', 0.012, 0.035);
    },
    hurt: c => {
      noiseBurst(c, { duration: 0.08, volume: 0.022, frequency: 360, q: 0.7 });
      tone(c, 110, 0.15, 'square', 0.018);
    },
    death: c => {
      pop(c, 0.028, 210, 0, 0.09);
      tone(c, 160, 0.14, 'triangle', 0.018, 0.03);
      tone(c, 90, 0.18, 'sine', 0.015, 0.06);
    },
    shield: c => {
      pop(c, 0.034, 340, 0, 0.06);
      tone(c, 880, 0.06, 'square', 0.012);
      tone(c, 1320, 0.13, 'triangle', 0.014, 0.025);
      noiseBurst(c, { duration: 0.09, volume: 0.02, frequency: 2600, q: 0.8, delay: 0.02, type: 'highpass' });
    },
    ice: c => {
      noiseBurst(c, { duration: 0.2, volume: 0.026, frequency: 2500, q: 0.9, type: 'highpass' });
      tone(c, 1180, 0.11, 'sine', 0.014);
      tone(c, 1560, 0.18, 'triangle', 0.012, 0.05);
      pop(c, 0.022, 720, 0.02, 0.06);
    },
    landing: c => {
      noiseBurst(c, { duration: 0.16, volume: 0.034, frequency: 260, q: 0.6, type: 'lowpass' });
      tone(c, 58, 0.22, 'sine', 0.026);
      pop(c, 0.028, 130, 0, 0.1);
    },
    boss: c => { tone(c, 70, 0.5, 'sawtooth', 0.04); noiseBurst(c, { duration: 0.25, volume: 0.02, frequency: 220, q: 0.5, type: 'lowpass' }); },

    throw: c => { pop(c, 0.032, vary(340, 0.06), 0, 0.065); pop(c, 0.018, vary(470, 0.06), 0.05, 0.045); },
    snake: c => {
      pop(c, 0.032, vary(300, 0.06), 0, 0.08);
      noiseBurst(c, { duration: 0.11, volume: 0.022, frequency: 2300, q: 1.1, delay: 0.015, type: 'highpass' });
      tone(c, vary(210, 0.06), 0.1, 'triangle', 0.014, 0.03);
    },
    monkey: c => { pop(c, 0.028, vary(520, 0.06), 0, 0.055); pop(c, 0.024, vary(700, 0.06), 0.055, 0.05); },
    tiger: c => {
      pop(c, 0.028, vary(180, 0.06), 0, 0.09);
      noiseBurst(c, { duration: 0.09, volume: 0.02, frequency: 620, q: 0.7, delay: 0.01, type: 'lowpass' });
      tone(c, vary(190, 0.05), 0.07, 'sawtooth', 0.014);
      tone(c, vary(110, 0.05), 0.1, 'triangle', 0.013, 0.045);
    },
    ox: c => {
      noiseBurst(c, { duration: 0.09, volume: 0.022, frequency: 300, q: 0.7, type: 'lowpass' });
      tone(c, 112, 0.17, 'sawtooth', 0.015);
      tone(c, 82, 0.2, 'triangle', 0.013, 0.08);
    },
    goat: c => {
      pop(c, 0.026, vary(380, 0.06), 0, 0.07);
      tone(c, 500, 0.06, 'square', 0.011);
      tone(c, 410, 0.09, 'square', 0.012, 0.065);
    },
    horse: c => {
      noiseBurst(c, { duration: 0.1, volume: 0.022, frequency: 900, q: 0.6 });
      tone(c, 250, 0.08, 'sawtooth', 0.014);
      tone(c, 370, 0.12, 'triangle', 0.012, 0.06);
    },
    impact: c => { noiseBurst(c, { duration: 0.04, volume: 0.014, frequency: vary(950, 0.1), q: 0.8 }); tone(c, 110, 0.05, 'square', 0.01); },
    bite: c => { noiseBurst(c, { duration: 0.04, volume: 0.012, frequency: 420, q: 0.7 }); tone(c, 85, 0.06, 'sawtooth', 0.008); },
    heal: c => { pop(c, 0.02, 520, 0, 0.09); tone(c, 520, 0.15, 'sine', 0.014); tone(c, 690, 0.18, 'sine', 0.014, 0.08); },
    bark: c => { pop(c, 0.022, vary(240, 0.05), 0, 0.06); tone(c, 180, 0.08, 'square', 0.013); tone(c, 140, 0.1, 'square', 0.013, 0.1); },
    wave: c => { noiseBurst(c, { duration: 0.16, volume: 0.018, frequency: 700, q: 0.5 }); tone(c, 220, 0.18, 'triangle'); tone(c, 330, 0.2, 'triangle', 0.025, 0.13); }
  };

  function play(name, ctx, enabled = true) {
    if (!enabled || !ctx) return false;
    const effect = EFFECTS[name];
    if (!effect) return false;
    effect(ctx);
    return true;
  }

  const api = Object.freeze({
    tone,
    noiseBurst,
    pop,
    play,
    has: name => Object.prototype.hasOwnProperty.call(EFFECTS, name),
    names: () => Object.keys(EFFECTS)
  });
  root.GameAudio = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
