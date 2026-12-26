/* Hand Slam: all the sound, made on the spot with Web Audio. The tunes are made for this game; no
   recordings are used. */
(function (root) {
  'use strict';
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // one tune for each court: key, steps of the chords, and a marimba line in eighth notes ('.' rests)
  const TUNES = {
    'Pond Lawn': { key: 55, beat: 0.52, chords: [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]], line: '0.4.7.4.5.9.c.9.0.4.7.9.b.7.5.2.' },
    'Red Desert': { key: 52, beat: 0.46, chords: [[0, 3, 7], [0, 3, 7], [5, 8, 12], [7, 10, 14]], line: '0..3..7.0..3..a.5..8..c.7.a.7.5.' },
    'Coral Beach': { key: 57, beat: 0.5, chords: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], line: '0.47..4.9.c.7...5.9c..9.b.7.2...' },
    'Snow Dome': { key: 50, beat: 0.45, chords: [[0, 4, 7], [2, 5, 9], [9, 12, 16], [7, 11, 14]], line: '7.c.b.7.9.5.2.5.9.c.e.c.b.7.2.7.' },
    'Midnight Stadium': { key: 45, beat: 0.4, chords: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]], line: '0.0.7.a.8.8.c.8.3.7.a.7.a.e.a.7.' },
    'Practice Court': { key: 53, beat: 0.5, chords: [[0, 4, 7], [5, 9, 12], [2, 5, 9], [7, 11, 14]], line: '0...4.7.5...9.7.2...5.9.7.5.4.2.' },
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
        music = ctx.createGain(); music.gain.value = 0.3;
        fx = ctx.createGain(); fx.gain.value = 0.9;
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

    function eighth(s, i, t) {
      const { key, chords, line } = s.tune, n = i % 32, chord = chords[Math.floor(n / 8)];
      const c = line[n];
      if (c !== '.') { const m = key + 12 + parseInt(c, 16); tone(music, 'sine', hz(m), hz(m), t, 0.42, 0.5); tone(music, 'sine', hz(m) * 4, hz(m) * 4, t, 0.07, 0.14); }
      if (n % 8 === 0 || n % 8 === 5) tone(music, 'triangle', hz(key - 12 + chord[0]), hz(key - 12 + chord[0]), t, 0.4, 0.6);
      if (n % 4 === 2) chord.forEach((q) => tone(music, 'triangle', hz(key + q), hz(key + q), t, 0.12, 0.1));
      noise(music, t, 0.04, n % 2 ? 0.14 : 0.07, 'highpass', 7500);
      if (n % 4 === 0) tone(music, 'sine', 120, 45, t, 0.14, 0.5);
    }
    function pump() {
      if (!song || !ctx || ctx.state !== 'running') return;
      const step = song.tune.beat / 2;
      while (song.at < ctx.currentTime + 0.18) { if (song.at > ctx.currentTime - 0.03) eighth(song, song.i, Math.max(song.at, ctx.currentTime)); song.i++; song.at += step; }
    }
    function play(place) {
      if (song && song.place === place) return;
      stop();
      if (!ctx || !TUNES[place]) return;
      song = { place, tune: TUNES[place], i: 0, at: ctx.currentTime + 0.2 };
      timer = setInterval(pump, 40);
    }
    function stop() { clearInterval(timer); song = null; }

    const now = () => ctx.currentTime;
    const say = {
      hit(k) { const t = now(); noise(fx, t, 0.05, 0.6, 'bandpass', 1500 + 900 * k, 700); tone(fx, 'sine', 420 + 120 * k, 150, t, 0.11, 0.95); tone(fx, 'triangle', 900 + 300 * k, 500, t, 0.05, 0.4); if (k > 0.9) { noise(fx, t, 0.4, 0.22, 'highpass', 3500); [0, 7, 12].forEach((n, i) => tone(fx, 'triangle', hz(79 + n), hz(79 + n), t + 0.03 + i * 0.045, 0.25, 0.2)); } },
      foeHit() { const t = now(); tone(fx, 'sine', 330, 140, t, 0.09, 0.5); noise(fx, t, 0.04, 0.25, 'bandpass', 1200, 600); },
      bounce() { const t = now(); tone(fx, 'sine', 210, 95, t, 0.09, 0.55); noise(fx, t, 0.04, 0.18, 'lowpass', 900); },
      whoosh() { noise(fx, now(), 0.2, 0.22, 'bandpass', 700, 2300, 0.06); },
      cue(high) { tone(fx, 'triangle', high ? 700 : 520, high ? 1400 : 660, now(), 0.16, 0.14); },
      win() { [0, 4, 7, 12].forEach((n, i) => tone(fx, 'triangle', hz(72 + n), hz(72 + n), now() + i * 0.07, 0.3, 0.3)); this.clap(1); },
      lose() { [4, 0].forEach((n, i) => tone(fx, 'triangle', hz(60 + n), hz(60 + n), now() + i * 0.16, 0.3, 0.26)); },
      clap(k) { const t = now(); for (let i = 0; i < 26 * k; i++) noise(fx, t + Math.random() * 1.3 * k, 0.05, 0.05 + Math.random() * 0.09, 'bandpass', 1100 + Math.random() * 900); noise(fx, t, 1.4 * k, 0.09, 'bandpass', 900, 1300, 0.3); },
      game() { [0, 4, 7, 12, 16, 19].forEach((n, i) => { tone(fx, 'triangle', hz(67 + n), hz(67 + n), now() + i * 0.1, 0.5, 0.28); tone(fx, 'square', hz(55 + n), hz(55 + n), now() + i * 0.1, 0.2, 0.05); }); this.clap(1.8); },
      tap() { tone(fx, 'triangle', 660, 880, now(), 0.08, 0.25); },
      warn() { [0, 0.16].forEach((d) => tone(fx, 'triangle', 740, 520, now() + d, 0.13, 0.35)); },
    };
    const sounds = {};
    for (const k of Object.keys(say)) sounds[k] = (...a) => { if (ctx && ctx.state === 'running') say[k](...a); };
    return {
      start, play, stop, sounds,
      hold() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
      go() { if (ctx) ctx.resume().catch(() => {}); },
      mute(v) { muted = v; if (master) master.gain.setTargetAtTime(v ? 0 : 0.9, ctx.currentTime, 0.02); },
      soft(v) { if (music) music.gain.setTargetAtTime(v ? 0.12 : 0.3, ctx.currentTime, 0.1); },
    };
  }
  root.SlamSound = { create, TUNES };
})(typeof window !== 'undefined' ? window : globalThis);
