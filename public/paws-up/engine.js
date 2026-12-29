/* Paws Up: the rules of the boxing. Pure numbers, no drawing, no camera, no clock of its own, so tests
   can box whole fights. The game feeds it what the child does (`body` and `punch`) and reads `events`. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const FULL = 100;
  const ROUND = 60; // seconds
  const WINS = 2; // rounds that win the fight
  const REST = 9; // seconds in the corner between rounds
  const DOWN = 4.2; // seconds on the floor before the round is called
  /**
   * The ways an opponent can attack. dodge: what gets the child out of the way ('any' = duck or lean).
   * slow: how much longer the wind-up is. hurts: how much worse it is than a straight punch.
   */
  const MOVES = {
    jab: { dodge: 'any', slow: 1, hurts: 1 },
    hook: { dodge: 'duck', slow: 1.12, hurts: 1.1 },
    slam: { dodge: 'lean', slow: 1.18, hurts: 1.25 },
    charge: { dodge: 'lean', slow: 1.45, hurts: 1.7 },
  };
  /**
   * The six stages, easiest first. wind: seconds of warning before a punch lands. gap: seconds between
   * two attacks. combo: how often an attack is one, two or three punches. cover: how often both gloves
   * are up between attacks; side: how often just one is. tough: how little a punch does. hurts: power
   * lost to a punch. open: seconds the opponent is wide open after missing.
   * slip: how often they duck out of the way of a punch between attacks. nerve: how many punches they
   * let land between attacks before they dance out of reach and come straight back with one of their own.
   * feet: how far they step about.
   */
  const FOES = [
    { id: 'noodle', name: 'Noodle', kind: 'the Sloth', place: 'Treetop Gym', wind: 1.4, gap: [1.7, 2.6], combo: [0.8, 0.2, 0], cover: 0, side: 0.2, slip: 0.18, nerve: 5, feet: 0.2, tough: 1.4, hurts: 10, open: 2.3, moves: { jab: 1 } },
    { id: 'peck', name: 'Peck', kind: 'the Rooster', place: 'Barn Brawl', wind: 1.15, gap: [1.4, 2.2], combo: [0.55, 0.45, 0], cover: 0.25, side: 0.1, slip: 0.25, nerve: 5, feet: 0.42, tough: 1.5, hurts: 11, open: 2.1, moves: { jab: 0.6, slam: 0.4 } },
    { id: 'boomer', name: 'Boomer', kind: 'the Kangaroo', place: 'Outback Ring', wind: 1.04, gap: [1.25, 2.0], combo: [0.45, 0.5, 0.05], cover: 0.35, side: 0.2, slip: 0.33, nerve: 5, feet: 0.5, tough: 1.65, hurts: 12, open: 2.0, moves: { jab: 0.35, hook: 0.65 } },
    { id: 'clawdia', name: 'Clawdia', kind: 'the Crab', place: 'Pier Pavilion', wind: 0.97, gap: [1.1, 1.8], combo: [0.35, 0.45, 0.2], cover: 0.35, side: 0.5, slip: 0.38, nerve: 4, feet: 0.62, tough: 1.7, hurts: 12, open: 1.95, moves: { jab: 0.2, hook: 0.4, slam: 0.4 } },
    { id: 'grizz', name: 'Grizz', kind: 'the Bear', place: 'Snowpine Lodge', wind: 0.9, gap: [1.0, 1.6], combo: [0.25, 0.45, 0.3], cover: 0.55, side: 0.25, slip: 0.42, nerve: 4, feet: 0.4, tough: 1.9, hurts: 13, open: 1.9, moves: { jab: 0.25, hook: 0.35, slam: 0.4 } },
    { id: 'titan', name: 'Titan', kind: 'the Rhino', place: 'Champion Arena', wind: 0.82, gap: [0.9, 1.5], combo: [0.2, 0.4, 0.4], cover: 0.6, side: 0.3, slip: 0.48, nerve: 3, feet: 0.45, tough: 2.1, hurts: 14, open: 1.8, moves: { jab: 0.25, hook: 0.3, slam: 0.25, charge: 0.2 } },
  ];
  /** Power a landed punch takes, before the opponent's toughness: any time, and while they are wide open. */
  const HIT = { usual: 1.7, open: 4.2, super: 15, blocked: 0.2 };
  /** A dodge counts from a little before the punch arrives to a little after. */
  const WINDOW = { before: 0.24, after: 0.12 };
  const SUPER = 3; // dodges in a row that charge the super punch
  const KEEN = -0.75; // as quick as an opponent gets for a child who keeps winning
  const FAIR = 0.66; // seconds of warning there always is, or nobody could dodge
  const SLIP = 0.34; // seconds a boxer who slips a punch is out of the way
  const DANCE = 0.75; // seconds of dancing out of reach before the answer comes

  /** o: { foe: a FOES entry, seed, ease: 0 to 1 (slower and softer), below 0 (quicker and tougher), learned: { any, duck, lean } (dodges done before) } */
  function createFight(o) {
    const s = {
      foe: o.foe, rand: rng(o.seed || 1), ease: o.ease || 0, learned: Object.assign({ any: 0, duck: 0, lean: 0 }, o.learned),
      t: 0, phase: 'intro', until: 2.6, round: 1, clock: ROUND, wait: 0.2, over: false, won: false,
      you: { power: FULL, wins: 0, down: false, hurtAt: -9, side: 1, scars: 0 }, them: { power: FULL, wins: 0, down: false, hurtAt: -9, side: 1, scars: 0 },
      act: null, plan: [], poses: [], slip: null, streak: 0, charged: false, combo: 0, events: [], rounds: [],
      tally: { thrown: 0, landed: 0, blocked: 0, slipped: 0, dodged: 0, grazed: 0, taken: 0, supers: 0, best: 0 },
    };
    return s;
  }
  const emit = (s, type, more) => s.events.push(Object.assign({ type }, more));
  function drain(s) { const e = s.events; s.events = []; return e; }

  /** 0 = fresh, 4 = nearly down. */
  const hurtOf = (f) => (f.down ? 5 : Math.max(f.scars, f.power > 80 ? 0 : f.power > 60 ? 1 : f.power > 40 ? 2 : f.power > 20 ? 3 : 4));

  // ---- what the opponent does -------------------------------------------------------------------
  // act.kind: 'ready' (between attacks), 'dance' (out of reach, about to answer), 'wind', 'strike', 'open' (missed, dizzy), 'back' (recovering)
  function ready(s, first) {
    const f = s.foe, r = s.rand, [a, b] = f.gap;
    const q = r();
    const low = s.them.power < 35 ? 0.85 : 1; // in a hurry when it gets close
    s.act = { kind: 'ready', t0: s.t, t1: s.t + (first ? 1.6 : lerp(a, b, r()) * low * (1 + 0.25 * s.ease)), felt: 0, guard: first ? '' : q < f.cover ? 'both' : q < f.cover + f.side ? (r() < 0.5 ? 'L' : 'R') : '' };
  }
  function pick(s, list) {
    let q = s.rand() * Object.values(list).reduce((n, v) => n + v, 0);
    for (const k of Object.keys(list)) { q -= list[k]; if (q <= 0) return k; }
    return Object.keys(list)[0];
  }
  function attack(s) {
    const f = s.foe, r = s.rand();
    const n = r < f.combo[0] ? 1 : r < f.combo[0] + f.combo[1] ? 2 : 3;
    s.plan = [];
    let side = s.rand() < 0.5 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      let type = pick(s, f.moves);
      if (type === 'charge' && (i > 0 || n > 1)) type = 'slam';
      s.plan.push({ type, side });
      side = -side;
    }
    s.dodgedAll = true;
    wind(s, true);
  }
  function wind(s, first) {
    const m = s.plan.shift(), M = MOVES[m.type];
    const secs = Math.max(FAIR, s.foe.wind * M.slow * (first ? 1 : 0.82) * (1 + 0.3 * s.ease));
    // the first time a dodge is needed, the punch waits for the child to find it
    const teach = s.learned[M.dodge] < 1;
    s.act = { kind: 'wind', t0: s.t, t1: s.t + secs, type: m.type, side: m.side, dodge: M.dodge, teach, held: 0, first };
    emit(s, 'wind', { move: m.type, side: m.side, dodge: M.dodge, teach });
  }

  /** How well the child was out of the way between two moments: 1 or more is a clean dodge. */
  function dodgeBetween(s, need, from, to) {
    let best = 0, duck = 0, lean = 0;
    for (const p of s.poses) if (p.t >= from && p.t <= to) {
      const l = Math.abs(p.lean), k = need === 'duck' ? p.duck : need === 'lean' ? l : Math.hypot(Math.max(0, p.duck), l);
      if (k > best) { best = k; duck = p.duck; lean = p.lean; }
    }
    return { best, duck, lean, way: duck > Math.abs(lean) ? 'duck' : lean < 0 ? 'L' : 'R' };
  }
  function settle(s) {
    const a = s.act, d = dodgeBetween(s, a.dodge, a.tHit - WINDOW.before, a.tHit + WINDOW.after);
    if (d.best < 1 && s.t < a.tHit + s.wait) return; // the picture of this moment may still be on its way
    a.done = true;
    a.t1 = s.t + 0.24;
    if (d.best >= 1) {
      a.result = 'dodged';
      a.way = d.way;
      s.tally.dodged++;
      s.learned[a.dodge]++;
      s.streak++;
      emit(s, 'dodged', { way: d.way, streak: s.streak, last: !s.plan.length });
      if (s.streak >= SUPER && !s.charged) { s.charged = true; emit(s, 'charged'); }
      return;
    }
    s.dodgedAll = false;
    s.streak = 0;
    s.combo = 0;
    const graze = d.best > 0.62;
    const cost = s.foe.hurts * MOVES[a.type].hurts * (graze ? 0.35 : 1) * (1 - 0.45 * s.ease);
    a.result = graze ? 'graze' : 'hit';
    s.you.power = Math.max(0, s.you.power - cost);
    s.you.hurtAt = s.t;
    s.you.side = a.side;
    s.tally[graze ? 'grazed' : 'taken']++;
    emit(s, 'hurt', { graze, move: a.type, side: a.side, dodge: a.dodge, cost });
    if (s.you.power <= 0) knockDown(s, 'you');
  }

  function knockDown(s, who) {
    s[who].down = true;
    s.phase = 'down';
    s.until = s.t + DOWN;
    s.count = 0;
    s.act = { kind: who === 'them' ? 'fallen' : 'cheer', t0: s.t, t1: s.until };
    emit(s, 'down', { who });
  }
  function endRound(s, winner, why) {
    s[winner].wins++;
    s.rounds.push({ winner, why, left: s.you.power });
    for (const f of [s.you, s.them]) f.scars = Math.min(2, Math.max(f.scars, hurtOf(f) >= 3 ? 2 : hurtOf(f) >= 2 ? 1 : 0));
    s.act = { kind: winner === 'you' ? 'sad' : 'cheer', t0: s.t, t1: s.t + 99 };
    s.charged = false;
    s.streak = s.combo = 0;
    const last = s[winner].wins >= WINS;
    emit(s, 'roundOver', { who: winner, why, last });
    if (last) { s.over = true; s.won = winner === 'you'; s.phase = 'over'; emit(s, 'fightOver', { won: s.won }); } else { s.phase = 'rest'; s.until = s.t + REST; }
  }
  function nextRound(s) {
    s.round++;
    s.clock = ROUND;
    for (const f of [s.you, s.them]) { f.power = FULL; f.down = false; f.hurtAt = -9; }
    s.phase = 'bell';
    s.until = s.t + 2;
    s.act = { kind: 'ready', t0: s.t, t1: s.until, guard: '' };
    emit(s, 'round', { n: s.round });
  }

  function tick(s, dt) {
    if (s.over) return;
    s.t += dt;
    if (s.phase === 'intro') {
      if (!s.act) { s.act = { kind: 'enter', t0: s.t, t1: s.until }; emit(s, 'enter'); }
      if (s.t >= s.until) { s.phase = 'bell'; s.until = s.t + 2; s.act = { kind: 'ready', t0: s.t, t1: s.until, guard: '' }; emit(s, 'round', { n: 1 }); }
      return;
    }
    if (s.phase === 'bell') { if (s.t >= s.until) { s.phase = 'fight'; emit(s, 'bell'); ready(s, true); } return; }
    if (s.phase === 'rest') { if (s.t >= s.until) nextRound(s); return; }
    if (s.phase === 'down') {
      const n = Math.floor((s.t - (s.until - DOWN) - 0.7) / 0.9) + 1;
      if (n > s.count && n <= 3) { s.count = n; emit(s, 'count', { n }); }
      if (s.t >= s.until) endRound(s, s.you.down ? 'them' : 'you', 'ko');
      return;
    }
    const a = s.act;
    s.clock = Math.max(0, s.clock - dt);
    if (s.clock <= 0 && a.kind !== 'strike') { emit(s, 'time'); endRound(s, s.you.power >= s.them.power ? 'you' : 'them', 'time'); return; }
    if (a.kind === 'wind') {
      if (s.t >= a.t1) {
        if (a.teach && a.held < 2.6 && dodgeBetween(s, a.dodge, s.t - 0.35, s.t).best < 1) { a.held += dt; a.t1 += dt; a.t0 += dt; if (!a.told) { a.told = true; emit(s, 'waiting', { dodge: a.dodge }); } return; }
        s.act = { kind: 'strike', t0: s.t, tHit: s.t + 0.13, t1: s.t + 9, type: a.type, side: a.side, dodge: a.dodge, done: false };
        emit(s, 'strike', { move: a.type, side: a.side });
      }
    } else if (a.kind === 'strike') {
      if (!a.done) { if (s.t >= a.tHit) settle(s); } else if (s.t >= a.t1) {
        if (s.plan.length) wind(s, false);
        else if (s.dodgedAll) { s.act = { kind: 'open', t0: s.t, t1: s.t + s.foe.open * (1 + 0.25 * s.ease) }; emit(s, 'open'); } else s.act = { kind: 'back', t0: s.t, t1: s.t + 0.55 };
      }
    } else if (a.kind === 'open') { if (s.t >= a.t1) { s.combo = 0; ready(s); } } else if (a.kind === 'back') { if (s.t >= a.t1) ready(s); } else if (s.t >= a.t1) attack(s); // from 'ready' and from 'dance'
  }

  // ---- what the child does ----------------------------------------------------------------------
  /** How far down and to the side the child is (1 = a full dodge), seen at time t of the fight. */
  function body(s, p) {
    s.poses.push(p);
    while (s.poses.length > 1 && s.t - s.poses[0].t > 1.6) s.poses.shift();
  }
  /** A punch. Answers what became of it: 'hit', 'open', 'super', 'blocked', 'slipped', or '' when nobody was there to hit. */
  function punch(s, p) {
    if (s.phase !== 'fight') return '';
    const a = s.act, them = s.them;
    s.tally.thrown++;
    // two fists are flying past each other: nothing lands while a punch is on its way in
    if (a.kind === 'strike') { emit(s, 'whiff', { hand: p.hand }); return ''; }
    // nimble feet: a boxer who is neither dizzy nor busy with a punch of their own may not be there any more
    const free = a.kind === 'ready' || a.kind === 'dance';
    if (free && !s.charged && (a.kind === 'dance' || (s.slip && s.t < s.slip.t0 + SLIP) || s.rand() < Math.min(0.6, s.foe.slip * (1 - 0.6 * s.ease)))) {
      if (!s.slip || s.t >= s.slip.t0 + SLIP) s.slip = { t0: s.t, side: p.hand === 'L' ? 1 : -1, low: s.rand() < 0.35 };
      s.tally.slipped++;
      s.combo = 0;
      if (a.kind === 'ready') a.t1 = Math.max(s.t + 0.4, a.t1 - 0.35); // and the answer comes sooner
      emit(s, 'slipped', { hand: p.hand });
      return 'slipped';
    }
    const open = a.kind === 'open';
    const guarded = a.kind === 'ready' && (a.guard === 'both' || a.guard === p.hand);
    const strong = s.charged;
    let kind = strong ? 'super' : open ? 'open' : guarded ? 'blocked' : 'hit';
    const cost = (kind === 'super' ? HIT.super : kind === 'open' ? HIT.open : kind === 'blocked' ? HIT.blocked : HIT.usual) / s.foe.tough * (1 + 0.4 * Math.max(0, s.ease) + 0.2 * Math.min(0, s.ease));
    them.power = Math.max(0, them.power - cost);
    them.side = p.hand === 'L' ? 1 : -1; // the head goes the other way
    if (kind === 'blocked') {
      s.tally.blocked++;
      emit(s, 'blocked', { hand: p.hand, side: a.guard });
    } else {
      them.hurtAt = s.t;
      s.tally.landed++;
      s.combo++;
      s.tally.best = Math.max(s.tally.best, s.combo);
      if (strong) { s.charged = false; s.streak = 0; s.tally.supers++; if (a.kind !== 'open') { s.plan = []; s.act = { kind: 'open', t0: s.t, t1: s.t + s.foe.open * 0.7 }; } }
      emit(s, 'landed', { hand: p.hand, kind, combo: s.combo, cost });
    }
    if (them.power <= 0) { knockDown(s, 'them'); return kind; }
    if (s.act === a && a.kind === 'ready' && ++a.felt >= s.foe.nerve + Math.round(2 * s.ease)) { s.act = { kind: 'dance', t0: s.t, t1: s.t + DANCE, side: p.hand === 'L' ? 1 : -1 }; emit(s, 'dance'); }
    return kind;
  }

  /** After an interruption: whatever punch was on its way never happened. */
  function settleDown(s) {
    if (s.phase !== 'fight') return;
    s.plan = [];
    s.poses = [];
    ready(s, true);
  }

  /** 3 stars: both rounds and plenty of power left. 2: both rounds, or a fight with few hits taken. */
  function stars(s) {
    if (!s.won) return 0;
    const left = s.rounds.filter((r) => r.winner === 'you').reduce((n, r) => n + r.left, 0) / WINS;
    return s.them.wins === 0 && left >= 55 ? 3 : s.them.wins === 0 || left >= 55 ? 2 : 1;
  }
  /** How gently the same opponent starts next time: gentler after a defeat, back to normal after a win, and quicker each time a child wins with three stars. */
  const nextEase = (s, ease) => (!s.won ? Math.min(1, Math.max(0, ease) + (s.you.wins ? 0.25 : 0.4)) : stars(s) < 3 || ease > 0 ? Math.max(Math.min(0, ease), ease - 0.5) : Math.max(KEEN, ease - 0.25));

  root.PawsEngine = { FOES, MOVES, FULL, ROUND, WINS, REST, DOWN, HIT, SUPER, SLIP, DANCE, rng, createFight, tick, body, punch, drain, settleDown, hurtOf, stars, nextEase, dodgeBetween };
})(typeof window !== 'undefined' ? window : globalThis);
