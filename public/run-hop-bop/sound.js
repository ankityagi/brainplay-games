/* Run Hop Bop: all the sound, made on the spot with Web Audio. The tunes are made for this game; no
   recordings are used. */
(function (root) {
  'use strict';
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // one tune for each ring: key, length of a beat, chords, a bass line and a tune in eighth notes ('.' rests)
  const TUNES = {
    hills: { key: 48, beat: 0.42, chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], bass: '0.7.4.7.', line: '0.4.7.c.9.7.5...b.7.e.b.c.g.c...' },
    beach: { key: 53, beat: 0.44, chords: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], bass: '0..0.7..', line: '7..9c..7.4..c.9..5.9c..9b.7..2..' },
    wood: { key: 50, beat: 0.4, chords: [[0, 3, 7], [5, 8, 12], [3, 7, 10], [7, 10, 14]], bass: '0.7.0.7.', line: '7.3.0.3.8.5.c.8.7.3.a.7.e.a.7.2.' },
    canyon: { key: 45, beat: 0.43, chords: [[0, 4, 7], [10, 14, 17], [5, 9, 12], [0, 4, 7]], bass: '0.0.7.0.', line: '0.4.7..4a...h.e.c.9.5.9.7.4.0...' },
    snow: { key: 55, beat: 0.41, chords: [[0, 4, 7], [4, 7, 11], [5, 9, 12], [7, 11, 14]], bass: '0.4.7.4.', line: 'c.7.4.7.b.7.4.7.c.9.5.9.e.b.7.b.' },
    cave: { key: 46, beat: 0.45, chords: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [2, 5, 10]], bass: '0...7.0.', line: '0..3..7.8..c..f.a..7..3.5.2.a...' },
    jungle: { key: 48, beat: 0.37, chords: [[0, 3, 7], [0, 3, 7], [5, 8, 12], [7, 10, 14]], bass: '0.0.a.7.', line: '0.33.5.7a.7.5.3.8.c.8.5.7.a.e.a.' },
    roofs: { key: 50, beat: 0.39, chords: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 11, 14]], bass: '0.7.c.7.', line: '7.c.f.c.8.c.f.c.8.5.c.8.b.7.b.e.' },
    clouds: { key: 53, beat: 0.4, chords: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], bass: '0.7.0.7.', line: 'c.g.e.c.b.e.i.e.c.g.e.9.9.c.h.c.' },
    ember: { key: 43, beat: 0.35, chords: [[0, 3, 7], [8, 12, 15], [10, 14, 17], [7, 11, 14]], bass: '00.0.0a7', line: '0.0.7.c.8.8.f.c.a.a.h.e.b.7.e.j.' },
    boss: { key: 41, beat: 0.32, chords: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [7, 11, 14]], bass: '0.00.0.7', line: '0.3.7.6.8.5.1.5.c.7.3.7.b.7.e.b.' },
  };

  function create() {
    let ctx = null, master, music, fx, noiseBuf, song = null, timer = 0, muted = false;
    function start() {
      if (!ctx) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC({ latencyHint: 'interactive' });
        const squash = ctx.createDynamicsCompressor();
        squash.threshold.value = -14; squash.ratio.value = 5;
        master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
        music = ctx.createGain(); music.gain.value = 0.26;
        fx = ctx.createGain(); fx.gain.value = 0.95;
        music.connect(squash); fx.connect(squash); squash.connect(master); master.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      return true;
    }
    function env(out, t, peak, attack, len) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      g.connect(out);
      return g;
    }
    function tone(out, type, from, to, t, len, peak, attack) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(from, t);
      if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
      o.connect(env(out, t, peak, attack || 0.003, len));
      o.start(t); o.stop(t + len + 0.03);
    }
    function noise(out, t, len, peak, type, freq, to, attack) {
      const s = ctx.createBufferSource();
      s.buffer = noiseBuf; s.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type; f.Q.value = 0.9;
      f.frequency.setValueAtTime(freq, t);
      if (to) f.frequency.exponentialRampToValueAtTime(to, t + len);
      s.connect(f); f.connect(env(out, t, peak, attack || 0.003, len));
      s.start(t, Math.random() * 0.5); s.stop(t + len + 0.03);
    }

    const note = (c) => parseInt(c, 36);
    function eighth(s, i, t) {
      const { key, chords, line, bass } = s.tune, n = i % 32, chord = chords[Math.floor(n / 8)];
      const c = line[n], b = bass[n % 8];
      if (c !== '.') { const m = key + 24 + note(c); tone(music, 'square', hz(m), hz(m), t, 0.2, 0.14); tone(music, 'triangle', hz(m), hz(m), t, 0.3, 0.4); }
      if (b !== '.') { const m = key - 12 + chord[0] + (note(b) === 0 ? 0 : note(b)); tone(music, 'sawtooth', hz(m), hz(m), t, 0.2, 0.22); tone(music, 'sine', hz(m), hz(m), t, 0.24, 0.6); }
      if (n % 4 === 2) chord.forEach((q) => tone(music, 'triangle', hz(key + 12 + q), hz(key + 12 + q), t, 0.1, 0.14));
      noise(music, t, 0.035, n % 2 ? 0.16 : 0.08, 'highpass', 8000);
      if (n % 8 === 0 || n % 8 === 5) tone(music, 'sine', 130, 42, t, 0.16, 0.8);
      if (n % 8 === 4) { noise(music, t, 0.13, 0.4, 'bandpass', 1900, 900); tone(music, 'triangle', 210, 120, t, 0.08, 0.3); }
    }
    function pump() {
      if (!song || !ctx || ctx.state !== 'running') return;
      const step = song.tune.beat / 2;
      while (song.at < ctx.currentTime + 0.18) { if (song.at > ctx.currentTime - 0.03) eighth(song, song.i, Math.max(song.at, ctx.currentTime)); song.i++; song.at += step; }
    }
    function stop() { clearInterval(timer); song = null; }
    function play(where) {
      if (song && song.where === where) return;
      stop();
      if (!ctx || !TUNES[where]) return;
      song = { where, tune: TUNES[where], i: 0, at: ctx.currentTime + 0.2 };
      timer = setInterval(pump, 40);
    }

    const now = () => ctx.currentTime;
    const say = {
      step(k) { const t = now(); noise(fx, t, 0.045, 0.1 + 0.1 * k, 'lowpass', 900 + 500 * k, 300); tone(fx, 'sine', 150, 85, t, 0.05, 0.16 + 0.12 * k); },
      jump() { const t = now(); tone(fx, 'triangle', 300, 760, t, 0.2, 0.34); noise(fx, t, 0.14, 0.16, 'bandpass', 700, 2300, 0.03); },
      spring() { const t = now(); tone(fx, 'triangle', 220, 1100, t, 0.36, 0.4); tone(fx, 'sine', 90, 300, t, 0.2, 0.5); },
      land() { const t = now(); noise(fx, t, 0.07, 0.34, 'lowpass', 700, 200); tone(fx, 'sine', 130, 55, t, 0.1, 0.5); },
      bell(n) { const t = now(), m = 79 + [0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, n)]; for (const [k, p] of [[1, 0.24], [2.76, 0.09], [5.4, 0.03]]) tone(fx, 'sine', hz(m) * k, hz(m) * k, t, 0.5 / k + 0.1, p); },
      heart() { const t = now(); [0, 4, 7, 12].forEach((n, i) => tone(fx, 'triangle', hz(72 + n), hz(72 + n), t + i * 0.06, 0.24, 0.26)); },
      flag() { const t = now(); [0, 7, 12].forEach((n, i) => tone(fx, 'square', hz(67 + n), hz(67 + n), t + i * 0.09, 0.22, 0.1)); [0, 7, 12].forEach((n, i) => tone(fx, 'triangle', hz(67 + n), hz(67 + n), t + i * 0.09, 0.3, 0.25)); },
      bump() { const t = now(); tone(fx, 'sine', 150, 60, t, 0.14, 0.7); noise(fx, t, 0.05, 0.3, 'lowpass', 800, 300); },
      edge() { const t = now(); for (let i = 0; i < 5; i++) tone(fx, 'triangle', 520 + (i % 2) * 130, 520 + (i % 2) * 130, t + i * 0.055, 0.05, 0.16); },
      fall() { tone(fx, 'triangle', 900, 130, now(), 0.75, 0.3); },
      splash() { const t = now(); noise(fx, t, 0.4, 0.5, 'lowpass', 1800, 300); },
      ouch(k) { const t = now(); noise(fx, t, 0.12, 0.9 * k, 'lowpass', 900, 160); tone(fx, 'sine', 120, 42, t, 0.24, k); tone(fx, 'sawtooth', 330, 150, t + 0.03, 0.2, 0.13 * k); },
      plank() { const t = now(); tone(fx, 'triangle', 230, 120, t, 0.08, 0.3); noise(fx, t, 0.05, 0.2, 'bandpass', 1200, 600); },
      shot() { const t = now(); tone(fx, 'sine', 260, 60, t, 0.24, 0.7); noise(fx, t, 0.12, 0.35, 'lowpass', 1200, 300); },
      spout() { noise(fx, now(), 0.9, 0.16, 'bandpass', 900, 1700, 0.12); },
      swish() { noise(fx, now(), 0.16, 0.2, 'bandpass', 800, 2600, 0.05); },
      hit(n) { const t = now(); noise(fx, t, 0.07, 0.8, 'lowpass', 2100, 300); tone(fx, 'sine', 215, 55, t, 0.16, 1); noise(fx, t, 0.03, 0.4, 'highpass', 2500); tone(fx, 'triangle', hz(66 + Math.min(12, n) * 2), hz(66 + Math.min(12, n) * 2), t + 0.02, 0.14, 0.16); },
      grr() { const t = now(); tone(fx, 'sawtooth', 95, 170, t, 0.4, 0.2, 0.08); tone(fx, 'square', 62, 100, t, 0.4, 0.14, 0.08); },
      swing() { noise(fx, now(), 0.2, 0.5, 'bandpass', 500, 1700, 0.05); },
      stamp() { const t = now(); tone(fx, 'sine', 110, 28, t, 0.5, 1); noise(fx, t, 0.3, 0.7, 'lowpass', 600, 90); },
      dizzy() { const t = now(); for (let i = 0; i < 4; i++) tone(fx, 'sine', 880 - i * 60, 1250 - i * 90, t + i * 0.12, 0.12, 0.13); },
      down() { const t = now(); tone(fx, 'square', 300, 1300, t, 0.4, 0.1); tone(fx, 'triangle', 300, 1300, t, 0.4, 0.26); [0, 4, 7, 12].forEach((n, i) => tone(fx, 'triangle', hz(72 + n), hz(72 + n), t + 0.12 + i * 0.07, 0.24, 0.24)); },
      gong() { const t = now(); for (const [m, p, l] of [[1, 0.6, 3], [2.01, 0.34, 2.4], [2.76, 0.24, 1.8], [4.1, 0.12, 1.2], [5.4, 0.08, 0.8]]) tone(fx, 'sine', 262 * m, 261 * m, t, l, p); noise(fx, t, 0.04, 0.5, 'highpass', 2500); },
      phew() { tone(fx, 'triangle', hz(76), hz(83), now(), 0.16, 0.24); },
      cheer(k) { const t = now(); noise(fx, t, 1.4 * k, 0.15, 'bandpass', 800, 1300, 0.35); for (let i = 0; i < 22 * k; i++) noise(fx, t + Math.random() * 1.3 * k, 0.05, 0.05 + Math.random() * 0.09, 'bandpass', 1100 + Math.random() * 900); },
      win() { [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => { tone(fx, 'triangle', hz(60 + n), hz(60 + n), now() + 0.3 + i * 0.1, 0.5, 0.28); tone(fx, 'square', hz(48 + n), hz(48 + n), now() + 0.3 + i * 0.1, 0.2, 0.05); }); },
      lose() { [7, 4, 0, -5].forEach((n, i) => tone(fx, 'triangle', hz(60 + n), hz(60 + n), now() + i * 0.2, 0.34, 0.26)); },
      tap() { tone(fx, 'triangle', 520, 780, now(), 0.08, 0.25); },
      good() { const t = now(); tone(fx, 'triangle', hz(79), hz(79), t, 0.12, 0.28); tone(fx, 'triangle', hz(84), hz(84), t + 0.09, 0.2, 0.28); },
      warn() { [0, 0.16].forEach((d) => tone(fx, 'triangle', 740, 520, now() + d, 0.13, 0.35)); },
    };
    const sounds = {};
    for (const k of Object.keys(say)) sounds[k] = (...a) => { if (ctx && ctx.state === 'running') say[k](...a); };
    return {
      start, play, stop, sounds,
      hold() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
      go() { if (ctx) ctx.resume().catch(() => {}); },
      mute(v) { muted = v; if (master) master.gain.setTargetAtTime(v ? 0 : 0.9, ctx.currentTime, 0.02); },
      soft(v) { if (music) music.gain.setTargetAtTime(v ? 0.12 : 0.26, ctx.currentTime, 0.1); },
    };
  }
  root.BopSound = { create, TUNES };
})(typeof window !== 'undefined' ? window : globalThis);
