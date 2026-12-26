/* Thunder Drums: all the sound, made on the spot with Web Audio; no recordings are used. The band
   plays the song without its drums: those are the player's, and they sound only when they are hit.
   The song's clock is also the game's clock. */
(function (root) {
  'use strict';
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const GROOVES = {
    // eight half-beats a bar. bass: steps of the chord (1 root, 5 fifth, 8 octave); strum: when the chord sounds
    march: { bass: '1.5.1.5.', strum: '..x...x.', shake: 'x.x.x.x.', strumLen: 0.35 },
    stomp: { bass: '1..15.1.', strum: '..x...xx', shake: 'x.x.x.x.', strumLen: 0.22 },
    sway: { bass: '1..5.8..', strum: 'x..x....', shake: 'xxxxxxxx', strumLen: 1.1 },
    disco: { bass: '18181818', strum: '.x.x.x.x', shake: '.x.x.x.x', strumLen: 0.16 },
    rock: { bass: '11111151', strum: 'x..x..x.', shake: 'x.x.x.x.', strumLen: 0.4 },
  };

  function create() {
    let ctx = null, master, band, drums, fx, noiseBuf;
    let muted = false;
    let song = null;
    let timer = 0;
    let full = 0; // 0 to 1: how big the band plays, up with the player's streak

    function start() {
      if (!ctx) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC({ latencyHint: 'interactive' });
        const squash = ctx.createDynamicsCompressor();
        squash.threshold.value = -12;
        squash.ratio.value = 4;
        squash.attack.value = 0.002;
        squash.release.value = 0.12;
        const bus = (v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(squash); return g; };
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.95;
        band = bus(0.5);
        fx = bus(0.7);
        squash.connect(master);
        // the player's drums go straight out: the compressor would hold them back a few thousandths of a second
        drums = ctx.createGain();
        drums.gain.value = 0.72;
        drums.connect(master);
        // rounds off the loudest moments, so many sounds at once don't crackle
        const soft = ctx.createWaveShaper();
        const curve = new Float32Array(1025);
        for (let i = 0; i < 1025; i++) { const v = (i / 512 - 1) * 1.6; curve[i] = Math.tanh(v) * 0.92; }
        soft.curve = curve;
        const into = ctx.createGain();
        into.gain.value = 1 / 1.6;
        master.connect(into);
        into.connect(soft);
        soft.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      return true;
    }
    const now = () => (ctx ? ctx.currentTime : 0);

    function env(out, t, peak, attack, len, hold) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + attack);
      // a note that is held keeps most of its loudness and then lets go
      if (hold) g.gain.linearRampToValueAtTime(peak * 0.62, t + Math.max(attack + 0.01, len * 0.78));
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      g.connect(out);
      return g;
    }
    function tone(out, type, from, to, t, len, peak, o) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len * ((o && o.bend) || 1));
      if (o && o.detune) osc.detune.value = o.detune;
      const g = env(out, t, peak, (o && o.attack) || 0.004, len, o && o.hold);
      if (o && o.cut) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(o.cut, t);
        f.frequency.exponentialRampToValueAtTime(Math.max(80, o.cut * (o.close || 0.3)), t + len);
        osc.connect(f);
        f.connect(g);
      } else osc.connect(g);
      osc.start(t);
      osc.stop(t + len + 0.03);
    }
    function noise(out, t, len, peak, type, freq, to, q) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.Q.value = q || 0.9;
      f.frequency.setValueAtTime(freq, t);
      if (to) f.frequency.exponentialRampToValueAtTime(to, t + len);
      src.connect(f);
      f.connect(env(out, t, peak, 0.001, len));
      src.start(t, Math.random() * 0.5);
      src.stop(t + len + 0.03);
    }
    /** The shimmer of a cymbal: a handful of high notes that don't belong together. */
    function metal(t, base, len, peak) {
      for (const r of [1, 1.342, 1.523, 1.77, 2.13, 2.61]) {
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = base * r;
        const f = ctx.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = 5200;
        osc.connect(f);
        f.connect(env(drums, t, peak, 0.001, len));
        osc.start(t);
        osc.stop(t + len + 0.03);
      }
    }

    /** The player's own drums. t: when, on the sound clock; v: how hard, 0.5 to 1.1. */
    const kit = {
      boom(t, v) {
        tone(drums, 'sine', 190, 52, t, 0.5, 1.05 * v, { bend: 0.22, attack: 0.001 });
        tone(drums, 'triangle', 240, 96, t, 0.16, 0.5 * v, { bend: 0.4, attack: 0.001 }); // small speakers can't play the low part
        noise(drums, t, 0.03, 0.55 * v, 'lowpass', 3200);
        noise(drums, t + 0.02, 0.7, 0.13 * v, 'lowpass', 420, 90); // a little thunder behind it
      },
      crack(t, v) {
        noise(drums, t, 0.21, 0.75 * v, 'highpass', 1700);
        noise(drums, t, 0.05, 0.6 * v, 'bandpass', 3600);
        tone(drums, 'triangle', 330, 175, t, 0.13, 0.7 * v, { bend: 0.3, attack: 0.001 });
        tone(drums, 'sine', 210, 160, t, 0.12, 0.4 * v, { attack: 0.001 });
      },
      splash(t, v) { metal(t, 540, 0.42, 0.075 * v); noise(drums, t, 0.38, 0.5 * v, 'highpass', 7200); noise(drums, t, 0.03, 0.4 * v, 'bandpass', 5200); },
      crash(t, v) { metal(t, 390, 1.15, 0.085 * v); noise(drums, t, 1.1, 0.5 * v, 'highpass', 4300); noise(drums, t, 0.05, 0.5 * v, 'bandpass', 3000); },
    };

    /** The tune's own instruments. */
    const voices = {
      marimba(out, m, t, len, v) { tone(out, 'sine', hz(m), hz(m), t, 0.8, 0.6 * v); tone(out, 'sine', hz(m) * 3.93, hz(m) * 3.93, t, 0.09, 0.2 * v); tone(out, 'triangle', hz(m), hz(m), t, 0.2, 0.16 * v); },
      horn(out, m, t, len, v) { for (const d of [-6, 6]) tone(out, 'sawtooth', hz(m), hz(m), t, Math.max(0.22, len * 0.95), 0.2 * v, { attack: 0.02, cut: 2100, close: 0.45, detune: d, hold: true }); },
      vibes(out, m, t, len, v) { tone(out, 'sine', hz(m), hz(m), t, 1.5, 0.5 * v); tone(out, 'sine', hz(m) * 4, hz(m) * 4, t, 0.35, 0.1 * v); tone(out, 'triangle', hz(m), hz(m), t, 0.5, 0.12 * v); },
      pluck(out, m, t, len, v) { tone(out, 'square', hz(m), hz(m), t, Math.max(0.3, len * 0.9), 0.15 * v, { cut: 4200, close: 0.15, hold: true }); tone(out, 'sawtooth', hz(m), hz(m), t, Math.max(0.24, len * 0.8), 0.14 * v, { cut: 3000, close: 0.2, detune: 9, hold: true }); },
      guitar(out, m, t, len, v) { for (const [d, r] of [[-5, 1], [5, 1], [0, 1.5]]) tone(out, 'sawtooth', hz(m) * r, hz(m) * r, t, Math.max(0.24, len * 0.98), (r === 1 ? 0.19 : 0.08) * v, { attack: 0.006, cut: 2700, close: 0.5, detune: d, hold: true }); },
    };
    const lead = (s, n, t, v) => voices[s.song.voice](band, n.note, t, n.len * s.beat, v);

    /** Plays one half-beat of the song. */
    function step(s, i, t) {
      const beatNo = i / 2;
      if (s.warm || beatNo < s.countIn) {
        if (i % 2 === 0) {
          const last = beatNo === s.countIn - 1;
          if (beatNo < s.countIn) { tone(band, 'square', last ? 1320 : 990, last ? 1320 : 990, t, 0.07, 0.3); noise(band, t, 0.03, 0.4, 'bandpass', 2600); }
          else { tone(band, 'triangle', hz(48 + [0, 0, 5, 7][Math.floor(beatNo / 2) % 4]), hz(48 + [0, 0, 5, 7][Math.floor(beatNo / 2) % 4]), t, 0.5, 0.45); noise(band, t, 0.04, 0.2, 'highpass', 7000); }
        }
        return;
      }
      const { score, groove, song: sg } = s;
      const at = beatNo - s.countIn;
      if (at >= score.beats) return;
      const k = i % 8;
      const c = score.chords.filter((q) => q.at <= at).pop();
      const triad = [0, c.minor ? 3 : 4, 7];
      const ending = at >= score.beats - 4;
      const low = 36 + c.root - (c.root > 7 ? 12 : 0);
      if (ending) {
        if (at === score.beats - 4) {
          tone(band, 'sawtooth', hz(low), hz(low), t, s.beat * 3.6, 0.4, { cut: 500, hold: true });
          for (const n of triad.concat(12)) tone(band, 'triangle', hz(60 + c.root + n - 12), hz(60 + c.root + n - 12), t, s.beat * 3.8, 0.15, { attack: 0.01, hold: true });
        }
      } else {
        const b = groove.bass[k];
        if (b !== '.') { const n = low + { 1: 0, 5: 7, 8: 12 }[b]; tone(band, 'sawtooth', hz(n), hz(n), t, s.beat * 0.46, 0.4, { cut: 620, close: 0.6, hold: true }); tone(band, 'triangle', hz(n + 12), hz(n + 12), t, s.beat * 0.42, 0.18, { hold: true }); }
        if (groove.strum[k] === 'x') triad.forEach((n, j) => { const m = 60 + ((c.root + n) % 12); tone(band, 'triangle', hz(m), hz(m), t + j * 0.008, groove.strumLen, 0.11, { attack: 0.006, hold: true }); tone(band, 'sawtooth', hz(m), hz(m), t + j * 0.008, groove.strumLen, 0.03, { cut: 1800, hold: true }); });
        if (groove.shake[k] === 'x') noise(band, t, 0.05, k % 4 === 2 ? 0.16 : 0.1, 'highpass', 8200);
        // a good streak brings in claps and a sparkle on top
        if (full > 0.45 && k % 4 === 2) for (const d of [0, 0.011, 0.023]) noise(band, t + d, 0.09, 0.22 * full, 'bandpass', 1500);
        if (full > 0.8 && k % 2 === 1) { const m = 84 + ((c.root + triad[(i >> 1) % 3]) % 12); tone(band, 'triangle', hz(m), hz(m), t, 0.14, 0.07); }
      }
      for (const n of score.tune) {
        if (n.at < at || n.at >= at + 0.5) continue;
        const when = t + (n.at - at) * s.beat;
        if (s.playTune) lead(s, n, when, 0.9);
        // and a second voice below the tune
        if (full > 0.45 && !ending) { const below = triad.map((q) => c.root + q).reduce((best, q) => { let m = n.note - 3; while ((m - q) % 12 !== 0) m--; return Math.max(best, m); }, 0); voices[sg.voice](band, below, when, n.len * s.beat, 0.36 * full); }
      }
    }

    function pump() {
      if (!song || !ctx || ctx.state !== 'running') return;
      const half = song.beat / 2;
      while (song.zero + song.next * half < ctx.currentTime + 0.18) {
        const t = song.zero + song.next * half;
        if (t > ctx.currentTime - 0.02) step(song, song.next, Math.max(t, ctx.currentTime));
        song.next++;
      }
    }
    /** Starts a song; its time 0 is a moment from now. o: { chart, countIn, playTune, lead }. */
    function play(o) {
      stop();
      const { chart } = o;
      full = 0;
      song = { warm: !!chart.warm, song: chart.song, score: chart.score, beat: chart.beat, groove: chart.song && GROOVES[chart.song.groove], countIn: o.countIn, playTune: o.playTune !== false, zero: now() + (o.lead || 0.4), next: 0 };
      if (ctx) timer = setInterval(pump, 30);
    }
    function stop() { clearInterval(timer); song = null; }

    const say = {
      miss() { tone(fx, 'sine', 210, 120, now(), 0.16, 0.2); },
      extra() { tone(fx, 'square', 170, 130, now(), 0.12, 0.1, { cut: 900 }); },
      tick() { tone(fx, 'square', 880, 880, now(), 0.06, 0.12); },
      near() { tone(fx, 'triangle', 900, 260, now(), 0.34, 0.3); },
      go() { [0, 7, 12].forEach((n, i) => tone(fx, 'triangle', hz(67 + n), hz(67 + n), now() + i * 0.06, 0.4, 0.3)); },
      streak() { [0, 4, 7, 12].forEach((n, i) => tone(fx, 'triangle', hz(76 + n), hz(76 + n), now() + i * 0.05, 0.2, 0.18)); },
      thunder() { const t = now(); noise(fx, t, 0.16, 0.5, 'highpass', 1200); noise(fx, t + 0.04, 1.7, 0.75, 'lowpass', 900, 70); tone(fx, 'sine', 90, 34, t + 0.04, 1.1, 0.5); },
      cheer() { [0, 4, 7, 12, 16].forEach((n, i) => tone(fx, 'triangle', hz(67 + n), hz(67 + n), now() + i * 0.09, 0.5, 0.28)); noise(fx, now(), 1.1, 0.14, 'highpass', 5000); },
    };
    const sounds = {};
    for (const k of Object.keys(say)) sounds[k] = (...a) => { if (ctx && ctx.state === 'running') say[k](...a); };

    return {
      start, play, stop, sounds,
      /** One of the player's drums, at a time on the song's clock (or right now). */
      drum(lane, songT, v) { if (ctx && ctx.state === 'running') kit[lane](Math.max(ctx.currentTime, song && songT !== null ? song.zero + songT : 0), v || 1); },
      grow(v) { full = v; },
      /** The keyboard: one stomp plays its bit of the tune, the first note now and the rest where they belong. */
      keys(n, songT) {
        if (!ctx || ctx.state !== 'running' || !song || !song.song) return;
        n.run.forEach((q, i) => {
          const own = song.zero + (song.countIn + q.at) * song.beat;
          const t = Math.max(ctx.currentTime, i ? own : song.zero + songT);
          voices[song.song.voice](drums, q.note, t, q.len * song.beat, 0.85);
          tone(drums, 'triangle', hz(q.note), hz(q.note), t, 0.3, 0.3);
        });
      },
      /** A key stomped with no beat due: a soft note of the chord, so it never sounds wrong. */
      key(i) {
        if (!ctx || ctx.state !== 'running') return;
        const at = song && song.score ? ctx.currentTime - song.zero : 0;
        const c = song && song.score && song.score.chords.filter((q) => (q.at + song.countIn) * song.beat <= at).pop();
        const m = 60 + (c ? c.root : 0) + [0, c && c.minor ? 3 : 4, 7, 12][i];
        tone(drums, 'triangle', hz(m), hz(m), ctx.currentTime, 0.4, 0.4);
        tone(drums, 'sine', hz(m) * 2, hz(m) * 2, ctx.currentTime, 0.25, 0.16);
      },
      time: () => (song && ctx ? ctx.currentTime - song.zero : 0),
      running: () => !!ctx && ctx.state === 'running',
      /** How long this device says a sound takes from here to its speaker. Not every browser knows. */
      outDelay: () => (ctx ? Math.min(0.4, ctx.outputLatency || ctx.baseLatency || 0) : 0),
      hold: () => { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
      go: () => { if (ctx) ctx.resume().catch(() => {}); },
      mute(v) { muted = v; if (master) master.gain.setTargetAtTime(v ? 0 : 0.95, ctx.currentTime, 0.02); },
    };
  }

  root.DrumMusic = { create, GROOVES };
})(typeof window !== 'undefined' ? window : globalThis);
