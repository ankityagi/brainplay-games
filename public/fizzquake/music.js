/* Fizzquake: all the sound, made on the spot with Web Audio. The tunes are made for this game; no
   recordings are used. The tune's clock is also the game's clock, so bubbles land on the beat. */
(function (root) {
  'use strict';
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // each groove: the key, four bars of chords (steps up from the key), and sixteenth-note patterns
  const GROOVES = [
    { key: 45, chords: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], bass: 'x..x..x.x..x.xx.', kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', stab: '..x..x....x..x..', wave: 'sawtooth' },
    { key: 43, chords: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]], bass: 'x.x...x.x.x..x..', kick: 'x.....x.x.......', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.xx', stab: 'x.....x.....x...', wave: 'square' },
    { key: 48, chords: [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]], bass: 'x...x..xx...x.x.', kick: 'x...x...x...x.x.', snare: '....x.......x...', hat: '..xx..x...xx..x.', stab: '..x...x...x...x.', wave: 'triangle' },
    { key: 40, chords: [[0, 3, 7], [5, 8, 12], [8, 12, 15], [7, 11, 14]], bass: 'xx.xx.x.xx.xx.x.', kick: 'x..x..x...x..x..', snare: '....x.......x...', hat: 'x.xxx.x.x.xxx.x.', stab: '....x..x....x..x', wave: 'sawtooth' },
    { key: 46, chords: [[0, 4, 7], [2, 5, 9], [4, 7, 11], [5, 9, 12]], bass: 'x..x.x..x..x.x..', kick: 'x...x...x...x...', snare: '....x..x.x..x...', hat: '..x.x.x...x.x.x.', stab: 'x..x..x...x..x..', wave: 'square' },
  ];

  function create() {
    let ctx = null, master, music, fx, noiseBuf;
    let muted = false;
    let song = null;
    let timer = 0;

    function start() {
      if (!ctx) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC({ latencyHint: 'interactive' });
        const squash = ctx.createDynamicsCompressor();
        squash.threshold.value = -14;
        squash.ratio.value = 5;
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.9;
        music = ctx.createGain();
        music.gain.value = 0.5;
        fx = ctx.createGain();
        fx.gain.value = 0.85;
        music.connect(squash);
        fx.connect(squash);
        squash.connect(master);
        master.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      return true;
    }
    const now = () => (ctx ? ctx.currentTime : 0);

    function env(out, t, peak, attack, len) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      g.connect(out);
      return g;
    }
    function tone(out, type, from, to, t, len, peak, o) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len * ((o && o.bend) || 1));
      const g = env(out, t, peak, (o && o.attack) || 0.004, len);
      if (o && o.cut) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(o.cut, t);
        f.frequency.exponentialRampToValueAtTime(Math.max(80, o.cut * 0.3), t + len);
        osc.connect(f);
        f.connect(g);
      } else osc.connect(g);
      osc.start(t);
      osc.stop(t + len + 0.03);
    }
    function noise(out, t, len, peak, type, freq, to) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.Q.value = 0.9;
      f.frequency.setValueAtTime(freq, t);
      if (to) f.frequency.exponentialRampToValueAtTime(to, t + len);
      src.connect(f);
      f.connect(env(out, t, peak, 0.003, len));
      src.start(t, Math.random() * 0.5);
      src.stop(t + len + 0.03);
    }

    const drum = {
      kick: (t, v) => { tone(music, 'sine', 150, 44, t, 0.22, 0.95 * v, { bend: 0.4 }); },
      snare: (t, v) => { noise(music, t, 0.16, 0.5 * v, 'highpass', 1500); tone(music, 'triangle', 210, 140, t, 0.1, 0.35 * v); },
      hat: (t, v) => { noise(music, t, 0.045, 0.2 * v, 'highpass', 8000); },
      clap: (t) => { for (const d of [0, 0.012, 0.026]) noise(music, t + d, 0.1, 0.3, 'bandpass', 1500); },
      cow: (t, hi) => { tone(music, 'square', hi ? 840 : 630, hi ? 838 : 628, t, 0.12, 0.28); tone(music, 'square', hi ? 1245 : 945, hi ? 1243 : 943, t, 0.09, 0.14); },
    };

    /** Plays one sixteenth of the tune. */
    function sixteenth(s, i, t) {
      const g = s.groove;
      const six = i % 16;
      const bar = Math.floor(i / 16);
      const beatNo = i / 4;
      const { chords, key } = g;
      const chord = chords[bar % 4];
      const on = (p) => p[six] === 'x';
      if (s.calm) {
        if (six === 0) chord.forEach((n) => tone(music, 'triangle', hz(key + 12 + n), hz(key + 12 + n), t, s.beat * 3.6, 0.13, { attack: 0.25 }));
        if (six % 4 === 2) noise(music, t, 0.05, 0.06, 'highpass', 7000);
        if (six === 0 || six === 10) tone(music, 'sine', hz(key), hz(key), t, 0.5, 0.35);
        if (six % 4 === 0) tone(music, 'sine', hz(key + 24 + chord[(i / 4) % 3]), hz(key + 24 + chord[(i / 4) % 3]), t, 0.5, 0.12);
        return;
      }
      if (beatNo < s.countIn) {
        if (six % 4 === 0) drum.cow(t, beatNo === s.countIn - 1);
        if (beatNo >= s.countIn - 1) noise(music, t, 0.1, 0.16 + 0.06 * (i % 4), 'highpass', 3000);
        return;
      }
      const boss = beatNo >= s.bossBeat && beatNo < s.bossBeat + 16;
      const into = (beatNo - s.countIn) / Math.max(1, s.bossBeat - s.countIn);
      if (beatNo >= s.bossBeat + 16) {
        if (beatNo === s.bossBeat + 16) { chord.concat([12]).forEach((n) => tone(music, 'triangle', hz(key + 12 + n), hz(key + 12 + n), t, 1.2, 0.2)); drum.kick(t, 1); drum.clap(t); }
        return;
      }
      if (boss ? six % 4 === 0 || six === 14 : on(g.kick)) drum.kick(t, 1);
      if (on(g.snare)) (into > 0.5 ? drum.clap(t) : drum.snare(t, 0.8), into > 0.5 && drum.snare(t, 0.6));
      if (boss ? six % 2 === 0 : into > 0.1 && on(g.hat)) drum.hat(t, six % 4 === 2 ? 1 : 0.6);
      if (on(g.bass)) {
        const n = key - 12 + chord[0] + (six === 11 || six === 13 ? 12 : 0);
        tone(music, g.wave === 'triangle' ? 'sawtooth' : g.wave, hz(n), hz(n), t, 0.2, 0.32, { cut: boss ? 1400 : 700 });
      }
      if ((into > 0.25 || boss) && on(g.stab)) chord.forEach((n) => tone(music, 'sawtooth', hz(key + 12 + n), hz(key + 12 + n), t, 0.13, 0.07, { cut: 2400 }));
      if ((into > 0.55 || boss) && six % 2 === 0) {
        const n = key + 24 + chord[(i / 2) % 3] + (six >= 8 ? 12 : 0);
        tone(music, 'square', hz(n), hz(n), t, 0.09, 0.035);
      }
      if (boss && six === 0) tone(music, 'sawtooth', hz(key + 12) * (1 + (bar % 4) * 0.12), hz(key + 24), t, s.beat * 4, 0.05, { attack: 0.3, cut: 3000 });
    }

    function pump() {
      if (!song || !ctx || ctx.state !== 'running') return;
      const step = song.beat / 4;
      while (song.zero + song.next * step < ctx.currentTime + 0.16) {
        const t = song.zero + song.next * step;
        if (t > ctx.currentTime - 0.02) sixteenth(song, song.next, Math.max(t, ctx.currentTime));
        song.next++;
      }
    }
    /** Starts a tune; its time 0 is a moment from now. */
    function play(o) {
      stop();
      song = { groove: GROOVES[(o.tune || 0) % GROOVES.length], beat: o.beat, countIn: o.countIn || 0, bossBeat: o.bossBeat || 1e9, calm: !!o.calm, zero: now() + (o.lead || 0.25), next: 0 };
      if (ctx) timer = setInterval(pump, 30);
    }
    function stop() {
      clearInterval(timer);
      song = null;
    }

    /** A note that fits the chord now playing, so popping bubbles plays along with the tune. */
    function tuneNote(step) {
      if (!song) return 72;
      const beatNo = Math.max(0, (now() - song.zero) / song.beat);
      const chord = song.groove.chords[Math.floor(beatNo / 4) % 4];
      const order = [0, 1, 2, 1, 2, 0, 2, 1];
      return song.groove.key + 24 + chord[order[step % 8]] + (step % 8 === 4 ? 12 : 0);
    }

    const say = {
      pop(step, big) {
        const t = now(), n = hz(tuneNote(step));
        tone(fx, 'sine', 320, 1500, t, 0.07, 0.5);
        noise(fx, t, 0.1, 0.35, 'bandpass', 2600, 900);
        tone(fx, 'triangle', n, n, t, 0.34, 0.42);
        tone(fx, 'square', n * 2, n * 2, t, 0.14, 0.07);
        if (big) { tone(fx, 'triangle', n * 1.5, n * 1.5, t + 0.05, 0.4, 0.3); noise(fx, t, 0.35, 0.3, 'highpass', 4000); }
      },
      soft() { tone(fx, 'sine', 300, 620, now(), 0.09, 0.35); },
      miss() { tone(fx, 'triangle', 260, 90, now(), 0.28, 0.22); noise(fx, now(), 0.3, 0.08, 'lowpass', 1400, 300); },
      boom() { const t = now(); tone(fx, 'sine', 150, 34, t, 0.55, 0.9); noise(fx, t, 0.5, 0.6, 'lowpass', 1500, 110); [0, 1, 2].forEach((i) => tone(fx, 'square', 330 - i * 70, 300 - i * 70, t + 0.16 + i * 0.13, 0.12, 0.13)); },
      snip() { const t = now(); noise(fx, t, 0.09, 0.5, 'highpass', 5200); tone(fx, 'square', 2300, 900, t, 0.08, 0.13); noise(fx, t + 0.09, 0.08, 0.4, 'highpass', 6200); tone(fx, 'triangle', 700, 180, t + 0.14, 0.5, 0.3); },
      gloveBack() { [0, 5, 9].forEach((n, i) => tone(fx, 'triangle', hz(74 + n), hz(74 + n), now() + i * 0.06, 0.22, 0.28)); },
      trapCue(t) { const a = t || now(); [0, 0.13].forEach((d) => tone(fx, 'sawtooth', 196, 185, a + d, 0.1, 0.16, { cut: 1500 })); },
      jumpCue(t) { tone(fx, 'triangle', 420, 1050, t || now(), 0.3, 0.2); },
      duckCue(t) { tone(fx, 'triangle', 900, 260, t || now(), 0.34, 0.2); },
      full() { [0, 4, 7, 12].forEach((n, i) => tone(fx, 'square', hz(76 + n), hz(76 + n), now() + i * 0.07, 0.18, 0.12)); },
      quake() {
        const t = now();
        tone(fx, 'sine', 110, 30, t, 0.9, 0.9);
        noise(fx, t, 0.9, 0.55, 'lowpass', 2400, 120);
        for (let i = 0; i < 9; i++) tone(fx, 'sine', 500 + i * 130, 1400 + i * 160, t + 0.04 * i, 0.08, 0.2);
      },
      bossIn() { tone(fx, 'sawtooth', 70, 220, now(), 0.9, 0.3, { cut: 1600 }); },
      bossHit() { tone(fx, 'sine', 240, 520, now(), 0.09, 0.45); noise(fx, now(), 0.07, 0.25, 'bandpass', 1800); },
      tick() { tone(fx, 'square', 880, 880, now(), 0.06, 0.12); },
      go() { [0, 7, 12].forEach((n, i) => tone(fx, 'triangle', hz(72 + n), hz(72 + n), now() + i * 0.06, 0.4, 0.25)); },
      cheer() { [0, 4, 7, 12, 16].forEach((n, i) => tone(fx, 'triangle', hz(67 + n), hz(67 + n), now() + i * 0.09, 0.5, 0.25)); noise(fx, now(), 1, 0.12, 'highpass', 5000); },
    };
    const sounds = {};
    for (const k of Object.keys(say)) sounds[k] = (...a) => { if (ctx && ctx.state === 'running') say[k](...a); };

    return {
      start, play, stop, sounds,
      time: () => (song && ctx ? ctx.currentTime - song.zero : 0),
      running: () => !!ctx && ctx.state === 'running',
      hold: () => { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
      go: () => { if (ctx) ctx.resume().catch(() => {}); },
      mute(v) { muted = v; if (master) master.gain.setTargetAtTime(v ? 0 : 0.9, ctx.currentTime, 0.02); },
      toCtx: (songT) => (song ? song.zero + songT : 0),
    };
  }

  root.FizzMusic = { create, GROOVES };
})(typeof window !== 'undefined' ? window : globalThis);
