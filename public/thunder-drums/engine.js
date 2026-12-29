/* Thunder Drums: the rules. A chart is the list of beats to hit in one song; a state is one player's
   go at it. Times are in seconds on the song's own clock. No drawing, no camera, no sound. */
(function (root) {
  'use strict';
  const { SONGS, write } = root.DrumSongs;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const COUNT_IN = 4; // beats of clicks before the first bar
  /** How far from the beat a stroke may land, in seconds. */
  const WINDOW = { perfect: 0.075, good: 0.125, late: 0.2 };
  /** How long a beat falls from the cloud to its drum, in seconds. */
  const FALL = 2.1;
  const SIDE = { splash: 'L', boom: 'L', crack: 'R', crash: 'R', k0: 'K', k1: 'K', k2: 'K', k3: 'K' };

  function makeChart(songId, kit) {
    const song = SONGS.find((s) => s.id === songId) || SONGS[0];
    const beat = 60 / song.bpm;
    const score = write(song, kit);
    const notes = score.drums.map((d, id) => ({ id, t: (COUNT_IN + d.at) * beat, lane: d.lane, side: SIDE[d.lane] }));
    for (const n of notes) n.pair = notes.some((m) => m !== n && m.t === n.t);
    return { song, kit, beat, score, notes, length: (COUNT_IN + score.beats) * beat };
  }
  /** Eight easy beats to find out how late this device, screen and child are together. */
  function warmChart(kit) {
    const beat = 0.8;
    const lanes = ['boom', 'crack', 'boom', 'crack', 'boom', 'crack', 'boom', 'crack'];
    const notes = lanes.map((lane, id) => ({ id, t: (COUNT_IN + id) * beat, lane, side: SIDE[lane], pair: false }));
    return { warm: true, kit, beat, notes, length: (COUNT_IN + lanes.length) * beat };
  }

  /**
   * The keyboard's part of a song, for feet: the tune, with a stomp only as often as feet can manage.
   * Each stomp carries the tune on until the next one (`run`: the notes it plays), so when every stomp
   * lands, the whole melody is there, and where one is missed, that bit of the melody is missing.
   */
  function makeKeys(songId, kit) {
    const base = makeChart(songId, kit), { song, beat, score } = base;
    const gap = kit === 2 ? 0.9 : 0.55; // seconds between stomps, at least
    const notes = [];
    for (const n of score.tune) {
      const last = notes[notes.length - 1];
      if (Number.isInteger(n.at) && (!last || (n.at - last.at) * beat >= gap)) notes.push({ at: n.at, t: (COUNT_IN + n.at) * beat, note: n.note, run: [n], side: 'K' });
      else if (last) last.run.push(n);
    }
    // high notes to the right, like on a real keyboard, with no leaps across the whole of it
    const sorted = notes.map((n) => n.note).sort((a, b) => a - b);
    const cut = [0.25, 0.5, 0.75].map((q) => sorted[Math.floor(sorted.length * q)]);
    let was = 1;
    notes.forEach((n, id) => {
      const want = cut.filter((c) => n.note >= c).length;
      was = clamp(want, was - (kit === 2 ? 1 : 2), was + (kit === 2 ? 1 : 2));
      Object.assign(n, { id, lane: `k${was}`, pair: false });
    });
    return { song, kit, beat, score, notes, keys: true, length: base.length };
  }
  function warmKeys() {
    const c = warmChart(2), row = ['k1', 'k2', 'k1', 'k2', 'k0', 'k1', 'k3', 'k2'];
    return Object.assign(c, { keys: true, notes: c.notes.map((n, i) => Object.assign(n, { lane: row[i], side: 'K' })) });
  }

  function createState(chart, o) {
    return {
      chart,
      notes: chart.notes.map((n) => Object.assign({ state: 'wait', off: 0 }, n)),
      lag: (o && o.lag) || 0, // how late this player's strokes arrive: screen, sound and camera together
      offs: [], hits: 0, perfect: 0, misses: 0, extras: 0, streak: 0, best: 0, score: 0,
      lastStroke: { L: -9, R: -9, K: -9 }, lastExtra: -9, over: false, events: [], first: 0,
    };
  }
  const mistakes = (s) => s.misses + s.extras;
  const multiplier = (streak) => 1 + Math.min(3, Math.floor(streak / 10));
  const reach = (s) => (s.chart.warm ? 0.36 : WINDOW.late);

  /** Is a beat due on this side around time t? The stroke finder is quicker then. */
  function due(s, side, t) {
    const at = t - s.lag;
    return s.notes.some((n) => n.state === 'wait' && n.side === side && Math.abs(n.t - at) < reach(s) + 0.06);
  }
  const wanted = (s, t) => s.notes.filter((n) => n.state === 'wait' && Math.abs(n.t - (t - s.lag)) < reach(s) + 0.04).map((n) => n.lane);

  /** One stroke on a drum, landing at time t. Answers the beat it hit, or null. */
  function strike(s, lane, t, o) {
    const at = t - s.lag;
    const side = SIDE[lane];
    const since = t - s.lastStroke[side];
    let best = null;
    for (const n of s.notes) {
      if (n.state !== 'wait' || n.lane !== lane) continue;
      const d = Math.abs(n.t - at);
      if (d <= reach(s) && (!best || d < Math.abs(best.t - at))) best = n;
    }
    if (best) {
      s.lastStroke[side] = t;
      const off = at - best.t;
      best.state = 'hit';
      best.off = off;
      const grade = Math.abs(off) <= WINDOW.perfect ? 'perfect' : Math.abs(off) <= WINDOW.good ? 'good' : 'ok';
      best.grade = grade;
      s.hits++;
      if (grade === 'perfect') s.perfect++;
      s.streak++;
      s.best = Math.max(s.best, s.streak);
      const points = { perfect: 100, good: 75, ok: 50 }[grade] * multiplier(s.streak - 1);
      s.score += points;
      s.offs.push(off + s.lag);
      // the same lateness every time isn't the player's fault: the game leans toward it, a little at a time
      if (!s.chart.warm && s.offs.length > 5) s.lag = clamp(s.lag + (median(s.offs.slice(-15)) - s.lag) * 0.12, -0.12, 0.45);
      s.events.push({ type: 'hit', note: best, grade, off, points, streak: s.streak });
      return best;
    }
    // Not a mistake: a hand passing by, a bounce, a beat that was only just missed or hit on the other
    // drum of that side (it already counts as missed), or drumming along where the song has a rest.
    const soft = o && o.soft;
    const nearSide = s.notes.some((n) => n.side === side && Math.abs(n.t - at) < 0.34);
    const inSong = s.notes.some((n) => Math.abs(n.t - at) < s.chart.beat * 1.6);
    if (!soft) s.lastStroke[side] = t;
    if (soft) return null;
    // feet have to walk from key to key, so a step is never a mistake
    if (s.chart.keys || s.chart.warm || nearSide || !inSong || since < 0.36 || t - s.lastExtra < 0.6) { s.events.push({ type: 'free', lane }); return null; }
    s.extras++;
    s.lastExtra = t;
    s.streak = 0;
    s.events.push({ type: 'extra', lane });
    return null;
  }

  /** Moves the song on to time t: beats nobody hit in time are missed. `behind`: how old the newest camera picture is. */
  function tick(s, t, behind) {
    const gone = t - s.lag - reach(s) - Math.max(0.05, behind || 0);
    for (let i = s.first; i < s.notes.length; i++) {
      const n = s.notes[i];
      if (n.t > gone) break;
      if (n.state === 'wait') {
        n.state = 'miss';
        s.misses++;
        s.streak = 0;
        s.events.push({ type: 'miss', note: n });
      }
      s.first = i + 1;
    }
    if (!s.over && s.first >= s.notes.length && t > s.chart.length) { s.over = true; s.events.push({ type: 'over' }); }
  }
  function drain(s) { const e = s.events; s.events = []; return e; }

  function median(a) {
    const b = a.slice().sort((p, q) => p - q);
    return b.length ? (b[Math.floor((b.length - 1) / 2)] + b[Math.floor(b.length / 2)]) / 2 : 0;
  }
  /** After the warm-up: how late the strokes came, or null when too few were hit to tell. */
  function learnedLag(s) {
    if (s.offs.length < 4) return null;
    return clamp(median(s.offs), -0.12, 0.45);
  }
  function stars(s) {
    const k = s.hits / Math.max(1, s.notes.length + s.extras);
    return k >= 0.92 ? 3 : k >= 0.75 ? 2 : k >= 0.5 ? 1 : 0;
  }
  /**
   * Two players are one band with one score. A drum beat and a key that belong together, both hit, are
   * worth more. Answers how many such moments are new since the last call.
   */
  function together(band, states) {
    const [a, b] = states;
    let fresh = 0;
    for (const n of a.notes) {
      if (n.state !== 'hit' || band.pairs.has(n.t)) continue;
      const m = b.notes.find((q) => Math.abs(q.t - n.t) < 0.02);
      if (m && m.state === 'hit') { band.pairs.add(n.t); fresh++; }
    }
    band.bonus += fresh * 50;
    band.score = a.score + b.score + band.bonus;
    return fresh;
  }
  const createBand = () => ({ score: 0, bonus: 0, pairs: new Set() });
  function bandStars(states) {
    const k = states.reduce((n, s) => n + s.hits, 0) / Math.max(1, states.reduce((n, s) => n + s.notes.length + s.extras, 0));
    return k >= 0.9 ? 3 : k >= 0.7 ? 2 : k >= 0.45 ? 1 : 0;
  }
  /**
   * When the drum should sound, for a stroke called at `now` that is meant for beat `n`: right away,
   * or, for a hand that is a touch early, on the beat itself. `n` null: right away.
   */
  const soundAt = (n, now) => (n && n.t > now ? Math.min(n.t, now + 0.09) : now);

  root.DrumEngine = { COUNT_IN, WINDOW, FALL, SIDE, makeChart, warmChart, makeKeys, warmKeys, together, createBand, bandStars, createState, due, wanted, strike, tick, drain, mistakes, multiplier, learnedLag, median, stars, soundAt };
})(typeof window !== 'undefined' ? window : globalThis);
