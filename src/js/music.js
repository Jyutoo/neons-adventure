/* Original courtyard theme. Each bar is eight quavers, dots are rests.
   The two campaigns share a melody. Seasons change its key and voicing. */
(function () {
  'use strict';
  const key = 'nailong-season-music';
  const masterKey = 'nailong-sound';
  function soundEnabled() {
    try { return localStorage.getItem(masterKey) !== 'off'; } catch { return true; }
  }
  function saveSound(on) {
    try { localStorage.setItem(masterKey, on ? 'on' : 'off'); } catch {}
  }

  let enabled = true;
  try { enabled = localStorage.getItem(key) !== 'off'; } catch {}

  const seasons = [
    { key: 60, bpm: 98, voice: 'triangle', decay: .46 },
    { key: 62, bpm: 112, voice: 'sine', decay: .36 },
    { key: 57, bpm: 92, voice: 'triangle', decay: .76 },
    { key: 65, bpm: 82, voice: 'sine', decay: 1.15 }
  ];
  const scale = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
  const chords = {
    C: [0,4,7,11], G: [-5,-1,2,7], Am: [-3,0,4,7], F: [-7,-3,0,4],
    Dm: [2,5,9,12], Em: [-8,-5,-1,2]
  };
  const theme = [
    ['C', '2.4.5.42'], ['G', '1...4..1'], ['Am', '2.457.5.'], ['F', '4.2.0...'],
    ['Dm','1.3.52.1'], ['Em','2...4.2.'], ['F', '0.245.7.'], ['G', '4...1...'],
    ['Am','7.5.4.2.'], ['Em','4..21...'], ['F', '0.2.4.57'], ['C', '9...7...'],
    ['Dm','8.7.5..3'], ['G', '4.1.2.1.'], ['C', '0.......'], ['G', '......01']
  ];
  const battle = [
    ['Am','5..52.45'], ['F','7.5...32'], ['Dm','1..13.51'], ['Em','2.4.6...'],
    ['Am','7..75.42'], ['F','3.5...75'], ['Dm','8..85.31'], ['Em','2.4.6.42']
  ];
  let bus;
  let next = 0;
  let step = 0;
  let combat = false;

  function stop() {
    if (!bus) return;
    bus.gain.setTargetAtTime(0, bus.context.currentTime, .012);
    bus = null;
  }

  function note(ctx, at, midi, duration, volume, voice, drum = false) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = voice;
    osc.frequency.setValueAtTime(440 * 2 ** ((midi - 69) / 12), at);
    if (drum) osc.frequency.exponentialRampToValueAtTime(53, at + .1);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(volume, at + .009);
    env.gain.exponentialRampToValueAtTime(.00001, at + duration);
    osc.connect(env);
    env.connect(bus);
    osc.start(at);
    osc.stop(at + duration + .02);
  }

  function sync(ctx, playing, season, boss) {
    if (!ctx || ctx.state !== 'running' || !playing || !enabled || document.hidden) {
      stop();
      return;
    }
    const now = ctx.currentTime;
    if (combat !== boss) {
      combat = boss;
      step = 0;
      next = now;
    }
    if (!bus) {
      bus = ctx.createGain();
      bus.connect(ctx.destination);
      next = now;
    }
    if (next > now + .1) return;
    // Resume on the next note after a long frame, never burst through a backlog.
    if (next < now) next = now;
    const part = seasons[season];
    const score = boss ? battle : theme;
    const [name, melody] = score[Math.floor(step / 8) % score.length];
    const beat = step % 8;
    const root = part.key;
    const chord = chords[name];
    if (beat === 0 || beat === 4) {
      note(ctx, next, root - 12 + chord[beat === 0 ? 0 : 2], .82, .019, 'sine');
    }
    if (beat % 2 === 1) {
      const degree = [1,2,3,2][(beat - 1) / 2];
      note(ctx, next, root + chord[degree], .4, .006, 'triangle');
    }
    const pitch = melody[beat];
    if (pitch !== '.') {
      const midi = root + scale[Number(pitch)];
      note(ctx, next, midi, part.decay, .016, part.voice);
      if (season === 3 || season === 1) note(ctx, next, midi + 12, .2, .003, 'sine');
    }
    if (boss && [0,3,4,6].includes(beat)) note(ctx, next, 48, .2, .025, 'sine', true);
    step++;
    next += 30 / (boss ? 140 : part.bpm);
  }

  function bind(button) {
    function refresh() {
      button.textContent = enabled ? '♫ 配乐开' : '♫ 配乐关';
      button.setAttribute('aria-pressed', String(enabled));
    }
    refresh();
    button.addEventListener('click', () => {
      enabled = !enabled;
      if (!enabled) stop();
      try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch {}
      refresh();
    });
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  window.addEventListener('pagehide', stop);
  window.SeasonMusic = { sync, bind, soundEnabled, saveSound };
})();
