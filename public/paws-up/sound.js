/* Paws Up: all the sound, made on the spot with Web Audio. The tunes are made for this game; no
   recordings are used. */
(function (root) {
  'use strict';
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // one tune for each ring: key, length of a beat, chords, a bass line and a tune in eighth notes ('.' rests)
  const TUNES = {
    'Treetop Gym': { key: 48, beat: 0.5, chords: [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]], bass: '0.0.4.7.', line: '0.4.7.9.c.9.5...0.4.7.4.b.7.2...' },
    'Barn Brawl': { key: 50, beat: 0.42, chords: [[0, 4, 7], [0, 4, 7], [5, 9, 12], [7, 11, 14]], bass: '0.7.0.7.', line: '4.4.7.4.0.4.7.c.9.9.c.9.b.7.5.2.' },
    'Outback Ring': { key: 45, beat: 0.44, chords: [[0, 3, 7], [3, 7, 10], [5, 8, 12], [7, 10, 14]], bass: '0..0..7.', line: '0..3..7.a..7..3.5..8..c.a.7.3.2.' },
    'Pier Pavilion': { key: 53, beat: 0.41, chords: [[0, 4, 7], [9, 12, 16], [2, 5, 9], [7, 11, 14]], bass: '0.7.4.7.', line: '7.4.0.4.c.9.4.9.5.2.9.5.b.7.b.e.' },
    'Snowpine Lodge': { key: 47, beat: 0.4, chords: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 11, 14]], bass: '0.0.7.0.', line: '0.7.3.7.c.8.f.c.8.5.c.8.b.7.2.7.' },
    'Champion Arena': { key: 43, beat: 0.36, chords: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]], bass: '00.0.0a7', line: '0.0.7.a.8.8.c.f.3.7.a.f.a.e.h.e.' },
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
      hit(k, n) { const t = now(); noise(fx, t, 0.07, 0.8, 'lowpass', 1500 + 900 * k, 300); tone(fx, 'sine', 170 + 60 * k, 55, t, 0.16, 1); noise(fx, t, 0.03, 0.4, 'highpass', 2500); if (n > 1) tone(fx, 'triangle', hz(66 + Math.min(12, n) * 2), hz(66 + Math.min(12, n) * 2), t + 0.02, 0.14, 0.16); },
      super() { const t = now(); tone(fx, 'sine', 240, 34, t, 0.5, 1); noise(fx, t, 0.4, 0.8, 'lowpass', 3000, 160); [0, 4, 7, 12, 16].forEach((n, i) => tone(fx, 'square', hz(72 + n), hz(72 + n), t + 0.05 + i * 0.045, 0.22, 0.09)); },
      block() { const t = now(); noise(fx, t, 0.06, 0.4, 'bandpass', 700, 400); tone(fx, 'triangle', 150, 100, t, 0.08, 0.5); },
      swish() { noise(fx, now(), 0.16, 0.2, 'bandpass', 800, 2600, 0.05); },
      wind(kind) { const t = now(), a = { any: 420, duck: 620, lean: 520 }[kind] || 420; if (kind === 'duck') tone(fx, 'triangle', a, a * 0.55, t, 0.24, 0.3); else if (kind === 'lean') { tone(fx, 'triangle', a, a, t, 0.1, 0.3); tone(fx, 'triangle', a * 1.35, a * 1.35, t + 0.11, 0.13, 0.3); } else tone(fx, 'triangle', a, a * 1.5, t, 0.2, 0.28); },
      strike() { noise(fx, now(), 0.17, 0.34, 'bandpass', 500, 1700, 0.05); },
      dodge(n) { const t = now(); noise(fx, t, 0.24, 0.3, 'bandpass', 1300, 3600, 0.08); tone(fx, 'triangle', hz(76 + n * 3), hz(81 + n * 3), t, 0.16, 0.24); },
      ouch(k) { const t = now(); noise(fx, t, 0.12, 0.9 * k, 'lowpass', 900, 160); tone(fx, 'sine', 120, 42, t, 0.24, k); tone(fx, 'sawtooth', 330, 150, t + 0.03, 0.2, 0.13 * k); },
      dizzy() { const t = now(); for (let i = 0; i < 4; i++) tone(fx, 'sine', 880 - i * 60, 1250 - i * 90, t + i * 0.12, 0.12, 0.13); },
      charged() { const t = now(); [0, 4, 7, 12, 16, 19].forEach((n, i) => tone(fx, 'triangle', hz(67 + n), hz(67 + n), t + i * 0.05, 0.24, 0.22)); },
      bell(n) { for (let i = 0; i < (n || 1); i++) { const t = now() + i * 0.24; for (const [m, p] of [[1, 0.5], [2.41, 0.28], [3.93, 0.16], [5.2, 0.08]]) tone(fx, 'sine', 880 * m, 878 * m, t, 1 / m + 0.35, p); noise(fx, t, 0.02, 0.4, 'highpass', 4000); } },
      count(n) { tone(fx, 'triangle', 330 + n * 40, 330 + n * 40, now(), 0.2, 0.4); },
      fall() { const t = now(); tone(fx, 'sine', 900, 120, t, 0.55, 0.22); tone(fx, 'sine', 90, 30, t + 0.55, 0.4, 1); noise(fx, t + 0.55, 0.3, 0.8, 'lowpass', 500, 90); },
      cheer(k) { const t = now(); noise(fx, t, 1.6 * k, 0.17, 'bandpass', 800, 1300, 0.35); for (let i = 0; i < 26 * k; i++) noise(fx, t + Math.random() * 1.4 * k, 0.05, 0.05 + Math.random() * 0.09, 'bandpass', 1100 + Math.random() * 900); },
      win() { [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => { tone(fx, 'triangle', hz(60 + n), hz(60 + n), now() + i * 0.1, 0.5, 0.28); tone(fx, 'square', hz(48 + n), hz(48 + n), now() + i * 0.1, 0.2, 0.05); }); this.cheer(1.7); },
      lose() { [7, 4, 0, -5].forEach((n, i) => tone(fx, 'triangle', hz(60 + n), hz(60 + n), now() + i * 0.2, 0.34, 0.26)); },
      tap() { tone(fx, 'triangle', 520, 780, now(), 0.08, 0.25); },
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
  root.PawsSound = { create, TUNES };
})(typeof window !== 'undefined' ? window : globalThis);
