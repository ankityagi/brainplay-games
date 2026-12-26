/* Hand Slam: the rules of the tennis. Pure numbers, no drawing, no camera, no clock of its own, so
   tests can play whole matches. The court is in metres: x to the right of the screen, y away from the
   child (0 = the child's end), z up. The ball is always somewhere on `state.ball.path`. */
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

  const COURT = { long: 12, net: 6, half: 3.6, high: 0.95 };
  /** Where the ball meets the racquet, from the middle of the child's player: beside them, or overhead. */
  const REACH = { side: 0.98, z: 1.0, y: 0.45, up: 2.15, upX: 0.3 };
  const HOME_Y = 0;

  /**
   * The opponents, easiest first. fly: seconds the ball takes to reach the child. window: how far off
   * (seconds) a swing may be. back: how often the ball comes to the backhand side. lob: how often it
   * comes in high. run, reach: how fast and how wide the opponent covers the court. slip: how often it
   * just misses. games: how many games win the match.
   */
  const FOES = [
    { id: 'pudge', name: 'Pudge', kind: 'the Tortoise', place: 'Pond Lawn', fly: 2.35, window: 0.4, back: 0.2, lob: 0, run: 3.7, reach: 1.2, slip: 0.05, games: 1 },
    { id: 'zing', name: 'Zing', kind: 'the Gecko', place: 'Red Desert', fly: 2.1, window: 0.33, back: 0.42, lob: 0.06, run: 4.4, reach: 0.85, slip: 0.05, games: 1 },
    { id: 'octavia', name: 'Octavia', kind: 'the Octopus', place: 'Coral Beach', fly: 1.95, window: 0.29, back: 0.5, lob: 0.16, run: 3.2, reach: 1.75, slip: 0.035, games: 1 },
    { id: 'brr', name: 'Brr', kind: 'the Yeti', place: 'Snow Dome', fly: 1.75, window: 0.245, back: 0.5, lob: 0.18, run: 4.6, reach: 1.3, slip: 0.03, games: 2 },
    { id: 'rexina', name: 'Rexina', kind: 'the T. rex', place: 'Midnight Stadium', fly: 1.58, window: 0.215, back: 0.5, lob: 0.2, run: 5.6, reach: 1.0, slip: 0.02, games: 2 },
  ];
  /** The ball machine for the endless rally: it never misses, and slowly speeds up. */
  const MACHINE = { id: 'popper', name: 'Popper', kind: 'the Ball Machine', place: 'Practice Court', fly: 2.5, window: 0.42, back: 0.25, lob: 0, run: 9, reach: 9, slip: 0, games: 1 };
  const LIVES = 3;
  const GET_READY = 1.5;
  const POINT_REST = 2.6;

  /**
   * o: { foe: a FOES entry or 'machine', seed, hand: 'L' or 'R' (the racquet hand on the screen),
   * ease: 0 to 1, how much slower and kinder than usual }.
   */
  function createMatch(o) {
    const rally = o.foe === 'machine';
    return {
      mode: rally ? 'rally' : 'match', foe: rally ? MACHINE : o.foe, rand: rng(o.seed || 1), hand: o.hand || 'R', ease: o.ease || 0,
      t: 0, phase: 'ready', until: GET_READY + 0.6, server: rally ? 'foe' : 'you',
      you: { x: 0, want: 0, points: 0, games: 0 }, them: { x: 0, want: 0, y: COURT.long - 0.4, points: 0, games: 0, swingAt: -9, side: 1 },
      ball: null, shots: 0, hits: 0, best: 0, lives: LIVES, supers: 0, lag: 0, wait: 0.16, gift: false, lostPoints: 0, over: false, won: false, coming: null, toss: 0, events: [],
      tally: { swings: 0, hits: 0, fore: 0, back: 0, smash: 0, serves: 0, longest: 0 },
    };
  }
  const emit = (s, type, more) => s.events.push(Object.assign({ type }, more));
  function drain(s) { const e = s.events; s.events = []; return e; }

  // ---- the ball's way through the air ---------------------------------------------------------
  /** A hop from a to b between t0 and t1, `arc` metres above the straight line at its middle. */
  const hop = (a, b, t0, t1, arc, slow) => ({ a, b, t0, t1, arc, slow: slow || 0 });
  function ballAt(ball, t) {
    if (!ball) return null;
    const path = ball.path;
    let p = path[0];
    for (const q of path) if (t >= q.t0) p = q;
    const last = p === path[path.length - 1];
    let k = (t - p.t0) / (p.t1 - p.t0);
    if (!last) k = clamp(k, 0, 1);
    k = Math.max(0, k);
    // `slow`: loses speed along the way, as a ball does after it bounces
    const go = p.slow ? (k <= 1 ? k + p.slow * k * (1 - k) : 1 + (k - 1) * (1 - p.slow)) : k;
    let z = lerp(p.a.z, p.b.z, k) + 4 * p.arc * k * (1 - k);
    if (last && k > 1) z = Math.max(0.12, z);
    return { x: lerp(p.a.x, p.b.x, go), y: lerp(p.a.y, p.b.y, go), z, spin: t * 9 };
  }

  /** Where the child's racquet meets a ball of this kind. */
  function meet(youX, side, high) {
    return high ? { x: youX + side * REACH.upX, y: REACH.y, z: REACH.up } : { x: youX + side * REACH.side, y: REACH.y, z: REACH.z };
  }
  const fore = (s) => (s.hand === 'R' ? 1 : -1);
  const flyTime = (s) => {
    const quick = s.mode === 'rally' ? Math.min(1.25, s.hits * 0.024) : Math.min(0.25, s.shots * 0.025);
    return (s.foe.fly - quick) * (1 + 0.28 * s.ease) * (s.gift ? 0.9 : 1);
  };
  const windowOf = (s) => (s.foe.window - (s.mode === 'rally' ? Math.min(0.3, s.hits * 0.005) : 0)) * (1 + 0.3 * s.ease);

  /** The opponent hits the ball to the child. */
  function send(s, from) {
    const early = s.shots < 2 && s.tally.hits < 3; // the first balls always come to the easy side
    const r = s.rand;
    const high = !early && r() < s.foe.lob;
    const turnTo = early ? 1 : r() < (s.mode === 'rally' ? Math.min(0.5, 0.1 + s.hits * 0.03) : s.foe.back) ? -1 : 1;
    const side = turnTo * fore(s);
    const youX = clamp((r() - 0.5) * 3.2, -1.5, 1.5);
    const at = meet(youX, side, high);
    const D = flyTime(s) * (high ? 1.12 : 1);
    const t0 = s.t, tHit = t0 + D;
    let path;
    if (high) {
      const past = { x: at.x + (at.x - from.x) * 0.06, y: at.y - 1, z: 0.6 };
      path = [hop(from, at, t0, tHit, 1.9), hop(at, past, tHit, tHit + 0.7, 0.1)];
    } else {
      const tB = t0 + D * 0.6;
      const k = 0.78;
      const bounce = { x: lerp(from.x, at.x, k), y: 3.1, z: 0.12 };
      path = [hop(from, bounce, t0, tB, 0.9 + 0.35 * D), hop(bounce, at, tB, tHit, (at.z - 0.12) / 4 + 0.06, 0.45)];
      path[0].bounce = true;
    }
    s.ball = { path, to: 'you' };
    s.coming = { side, high, t0, tHit, tB: high ? null : t0 + D * 0.6, at, stroke: high ? 'smash' : side === fore(s) ? 'fore' : 'back', bounced: false, tipped: false };
    s.you.want = youX;
    s.phase = 'in';
    s.shots++;
    s.them.swingAt = s.t;
    emit(s, 'foeHit', { at: from, high });
    emit(s, 'coming', { stroke: s.coming.stroke, side, high });
  }

  /** What a swing is worth against the ball that is coming: null when it has nothing to do with it. */
  function judge(s, sw) {
    const c = s.coming;
    if (!c) return null;
    const off = sw.t - s.lag - c.tHit;
    const w = windowOf(s);
    if (off < -w || off > w) return off < -w ? { early: true, off } : null;
    // out toward the ball is the wind-up, unless it ends up at the ball just in time
    const out = sw.dx * c.side;
    if (!c.high && out > 0.55 && off < -0.1 && sw.from.x * c.side < 1) return null;
    // well ahead of time, only a real swing in toward the body counts (or down, for a high ball)
    if (off < -0.2 && (c.high ? sw.dy < 0.3 : out > -0.3)) return null;
    // a swing on the far side of the body misses, except against the kindest opponents
    const wrong = !c.high && sw.from.x * c.side < -0.55 && sw.dx * c.side < 0.3;
    if (wrong && windowOf(s) < 0.34) return { wrong: true, off };
    const low = c.high && sw.from.y > 0.35 && sw.dy > -0.2;
    const k = Math.abs(off) / w;
    const grade = wrong || low || k > 0.8 ? 'weak' : k < 0.3 ? 'super' : 'good';
    return { off, k, grade, power: clamp((sw.speed - 3) / 13, 0, 1) };
  }

  /** The child's shot: where it goes, and whether the opponent will get there. */
  function strike(s, from, j, stroke, side) {
    const r = s.rand, foe = s.foe, them = s.them;
    const w = windowOf(s);
    let tx;
    if (stroke === 'serve') tx = (r() < 0.5 ? -1 : 1) * lerp(0.6, 2.6, j.power);
    else if (j.grade === 'super') tx = (them.x > 0.15 ? -1 : them.x < -0.15 ? 1 : r() < 0.5 ? -1 : 1) * 2.9;
    else tx = clamp((j.off / w) * 3.3 * side + (r() - 0.5) * 0.8, -3, 3); // early pulls it across, late pushes it wide
    if (j.grade === 'weak') tx *= 0.5;
    const pace = j.grade === 'super' ? 0.95 : j.grade === 'weak' ? 1.75 : lerp(1.4, 1.1, j.power);
    const D = pace * (stroke === 'smash' ? 0.82 : 1) * (s.mode === 'rally' ? 1.05 : 1);
    const t1 = s.t + D;
    const meetAt = { x: tx, y: them.y, z: 1.15 };
    const bounce = { x: lerp(from.x, tx, 0.8), y: 9.4, z: 0.12 };
    const tB = s.t + D * 0.72;
    const need = Math.max(0, Math.abs(tx - them.x) - foe.reach);
    const can = foe.run * Math.max(0, D - 0.22);
    const gets = need <= can;
    const stretch = can > 0 ? clamp(need / can, 0, 1) : 1;
    let slip = foe.slip + 0.2 * stretch * stretch + Math.min(0.3, Math.max(0, s.shots - 4) * 0.016) + (j.grade === 'super' ? 0.06 : 0) + 0.12 * s.ease;
    if (stroke === 'serve') slip *= 0.45;
    if (j.grade === 'weak') slip *= 0.35;
    if (s.mode === 'rally') slip = 0;
    const fails = !gets || r() < slip;
    const arc = (j.grade === 'weak' ? 2.1 : j.grade === 'super' ? 0.75 : 1.2) + (stroke === 'smash' || stroke === 'serve' ? -0.55 : 0);
    const path = [hop(from, bounce, s.t, tB, Math.max(arc, 0.55)), hop(bounce, meetAt, tB, t1, 0.4, 0.2)];
    if (fails) path.push(hop(meetAt, { x: lerp(tx, tx * 1.25, 1), y: 15.5, z: 0.4 }, t1, t1 + 0.7, 0.15));
    path[0].bounce = true;
    s.ball = { path, to: 'them', bounced: false };
    s.coming = null;
    s.gift = j.grade === 'weak'; // a soft ball comes back faster
    s.phase = 'out';
    s.out = { t1, tx, gets, fails, tB };
    them.want = gets ? tx - Math.sign(tx - them.x || 1) * Math.min(foe.reach * 0.7, Math.abs(tx - them.x)) : tx - Math.sign(tx - them.x) * (foe.reach + 0.55);
    them.side = Math.sign(tx - them.x) || 1;
    s.shots++;
    if (stroke !== 'serve') {
      s.hits++;
      s.tally.hits++;
      s.tally[stroke]++;
      if (j.grade === 'super') s.supers++;
      // cameras differ in how late their pictures are: learn it from the swings themselves
      s.lag = clamp(s.lag + (j.off) * 0.18, -0.12, 0.16);
    } else s.tally.serves++;
    s.best = Math.max(s.best, s.hits);
    s.tally.longest = Math.max(s.tally.longest, s.shots);
    emit(s, 'hit', { at: from, stroke, grade: j.grade, off: j.off || 0, power: j.power, side });
  }

  /** The child swung. sw: { t (on the match's clock), dx, dy, speed, from, hand }. */
  function swing(s, sw) {
    if (s.over) return;
    s.tally.swings++;
    if (s.phase === 'serve') {
      // a swing that comes down serves, from above the shoulder harder; the arm on its way up doesn't.
      // A child who can't find the move may serve with any swing after a while.
      if (s.t - s.serveFrom < 0.5 || (sw.dy < 0.15 && s.t - s.serveFrom < 6)) { emit(s, 'whoosh', {}); return; }
      const over = sw.from.y < 0 && sw.dy > 0.2;
      const lift = Math.abs(Math.sin(s.toss));
      const at = { x: s.you.x + fore(s) * 0.35, y: 0.5, z: serveBall(s).z };
      strike(s, at, { off: 0, grade: over && lift > 0.8 ? 'super' : 'good', power: clamp((sw.speed - 3) / 13, 0, 1) * (over ? 1 : 0.6) }, 'serve', fore(s));
      return;
    }
    if (s.phase !== 'in') { emit(s, 'whoosh', {}); return; }
    const j = judge(s, sw);
    if (!j) { emit(s, 'whoosh', {}); return; }
    if (j.early) { if (j.off > -0.75 && sw.dx * s.coming.side < 0.4) emit(s, 'tooEarly', {}); return; }
    if (j.wrong) { emit(s, 'wrongSide', {}); return; }
    const at = ballAt(s.ball, s.t);
    strike(s, { x: at.x, y: Math.max(0.2, at.y), z: Math.max(0.35, at.z) }, j, s.coming.stroke, s.coming.side);
  }

  const serveBall = (s) => ({ x: s.you.x + fore(s) * 0.35, y: 0.5, z: 1.35 + 1.05 * Math.abs(Math.sin(s.toss)), spin: s.t * 4 });

  function givePoint(s, who, why) {
    s.ball = s.ball && Object.assign(s.ball, { dead: true });
    s.coming = null;
    const rally = s.shots;
    s.phase = 'point';
    s.until = s.t + POINT_REST;
    if (s.mode === 'rally') {
      s.lives--;
      emit(s, 'point', { who: 'them', why, rally, lives: s.lives });
      if (s.lives <= 0) finish(s, false);
      return;
    }
    if (who === 'them') s.lostPoints++;
    const w = who === 'you' ? s.you : s.them, l = who === 'you' ? s.them : s.you;
    w.points++;
    // at 40 all the next point wins, so no game drags on
    if (w.points >= 4) {
      w.games++;
      s.lastGame = `${s.you.points}-${s.them.points}`;
      w.points = l.points = 0;
      s.server = s.server === 'you' ? 'foe' : 'you';
      if (w.games >= s.foe.games) { emit(s, 'point', { who, why, rally, game: true, match: true }); finish(s, who === 'you'); return; }
      emit(s, 'point', { who, why, rally, game: true });
      return;
    }
    emit(s, 'point', { who, why, rally });
  }
  function finish(s, won) {
    s.phase = 'over';
    s.won = won;
    s.until = s.t + 2.8;
    emit(s, 'matchOver', { won });
  }

  /** After a break in the middle of a rally: nobody loses the point, it is played again. */
  function replay(s) {
    s.phase = 'ready';
    s.until = s.t + 1.6;
    s.ball = null;
    s.coming = null;
    s.shots = 0;
    s.you.want = s.them.want = 0;
  }

  const LOVE = ['love', 'fifteen', 'thirty', 'forty'];
  const SHOWN = ['0', '15', '30', '40'];
  /** The score as an umpire says it: the server's points first. */
  function call(s) {
    const a = s.server === 'you' ? s.you.points : s.them.points, b = s.server === 'you' ? s.them.points : s.you.points;
    if (a === 3 && b === 3) return 'Deuce! Next point wins';
    if (a === b) return `${LOVE[a][0].toUpperCase()}${LOVE[a].slice(1)} all`;
    return `${LOVE[a][0].toUpperCase()}${LOVE[a].slice(1)}, ${LOVE[b]}`;
  }

  function tick(s, dt) {
    if (s.over) return;
    s.t += dt;
    const t = s.t;
    const glide = (who, speed) => { const d = who.want - who.x; who.x += clamp(d, -speed * dt, speed * dt); who.running = Math.abs(d) > 0.05 ? Math.sign(d) : 0; };
    glide(s.you, 3.4);
    glide(s.them, s.mode === 'rally' ? 5 : s.foe.run * 1.12);

    if (s.phase === 'ready' && t >= s.until) {
      s.shots = 0;
      if (s.mode !== 'rally') s.hits = 0;
      if (s.server === 'you') { s.phase = 'serve'; s.toss = 0; s.serveFrom = t; s.ball = null; emit(s, 'yourServe', {}); } else { s.phase = 'foeServe'; s.until = t + 1.1; s.ball = null; emit(s, 'foeServe', {}); }
    } else if (s.phase === 'serve') {
      s.toss += dt * 2.6;
      if (t - s.serveFrom > 14) swing(s, { t, dx: 0, dy: 1, speed: 5, from: { x: 0, y: 0 } }); // nobody waits for ever
    } else if (s.phase === 'foeServe' && t >= s.until) {
      send(s, { x: s.them.x + 0.3, y: s.them.y - 0.3, z: s.mode === 'rally' ? 1.25 : 2.2 });
    } else if (s.phase === 'in') {
      const c = s.coming;
      if (c.tB && !c.bounced && t >= c.tB) { c.bounced = true; emit(s, 'bounce', { at: s.ball.path[1].a }); }
      if (t > c.tHit + windowOf(s) + s.wait + Math.max(0, s.lag)) givePoint(s, 'them', 'missed');
    } else if (s.phase === 'out') {
      const o = s.out;
      if (!s.ball.bounced && t >= o.tB) { s.ball.bounced = true; emit(s, 'bounce', { at: s.ball.path[1].a }); }
      if (t >= o.t1) {
        if (!o.fails) send(s, { x: o.tx, y: s.them.y, z: 1.15 });
        else if (!s.ball.missed) { s.ball.missed = true; s.them.swingAt = o.gets ? t : -9; emit(s, 'foeMiss', { gets: o.gets }); }
        if (o.fails && t >= o.t1 + 0.35) givePoint(s, 'you', o.gets ? 'fumble' : 'winner');
      } else if (!o.fails && t > o.t1 - 0.12) s.them.swingAt = o.t1 - 0.12;
      if (o.fails && t < o.t1) s.them.want = lerp(s.them.x, s.them.want, 1);
      if (s.phase === 'in' || s.phase === 'point') s.them.want = clamp(s.them.x * 0.4, -1, 1);
    } else if (s.phase === 'point' && t >= s.until) {
      s.phase = 'ready';
      s.until = t + 0.5;
      s.ball = null;
      s.you.want = 0;
      s.them.want = 0;
      emit(s, 'next', {});
    } else if (s.phase === 'over' && t >= s.until) s.over = true;
  }

  /** 1 to 3 stars for a match won, or for a rally by its length. */
  function stars(s) {
    if (s.mode === 'rally') return s.hits >= 30 ? 3 : s.hits >= 15 ? 2 : s.hits >= 6 ? 1 : 0;
    if (!s.won) return 0;
    const lost = s.lostPoints;
    return lost <= 1 ? 3 : lost <= 2 + s.foe.games ? 2 : 1;
  }
  /** After a lost match the next one is kinder; after a win it goes back to normal. */
  const nextEase = (s, ease) => clamp(s.won ? ease - 0.34 : ease + 0.34, 0, 1);

  root.SlamEngine = { COURT, REACH, HOME_Y, FOES, MACHINE, LIVES, SHOWN, rng, createMatch, tick, swing, drain, ballAt, serveBall, meet, fore, windowOf, call, replay, stars, nextEase };
})(typeof window !== 'undefined' ? window : globalThis);
