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
  /**
   * The child's player on the court, in metres. torso: one of the child's own torsos, which is what
   * their hands are measured in. shoulder: how high the shoulders are. racquet: from the hand to the
   * tip. best: how far in front of the player the ball is best met. home: where the player starts,
   * and front, back and side how far they can go. step, stride: metres on the court for each torso
   * that the child steps sideways, or forward and back.
   */
  const YOU = { torso: 0.43, shoulder: 1.075, racquet: 0.76, best: 0.5, home: 1.0, front: 3.3, back: 0, side: 2.4, step: 1.15, stride: 1.9 };

  /**
   * The opponents, easiest first. fly: seconds until the ball is best met. kind: how forgiving a hit is:
   * soft adds to the racquet's size (metres), deep to how early or late the ball can be met (metres).
   * wide: how far from the child the ball comes (metres), deepest and shortest: how far back and forward
   * it makes them go. back: how often it comes to the backhand side. lob: how often it comes in high.
   * run, reach: how fast and how wide the opponent covers the court. slip: how often it just misses.
   * games: how many games win the match.
   */
  const FOES = [
    { id: 'pudge', name: 'Pudge', kind: 'the Tortoise', place: 'Pond Lawn', fly: 2.6, soft: 0.26, deep: 0.55, wide: 1.1, shortest: 0.3, deepest: 0.1, back: 0.25, lob: 0, run: 3.4, reach: 1.1, slip: 0.08, games: 1 },
    { id: 'zing', name: 'Zing', kind: 'the Gecko', place: 'Red Desert', fly: 2.35, soft: 0.2, deep: 0.36, wide: 1.45, shortest: 0.9, deepest: 0.3, back: 0.4, lob: 0.05, run: 4, reach: 0.8, slip: 0.05, games: 1 },
    { id: 'octavia', name: 'Octavia', kind: 'the Octopus', place: 'Coral Beach', fly: 2.2, soft: 0.17, deep: 0.29, wide: 1.7, shortest: 1.2, deepest: 0.4, back: 0.5, lob: 0.12, run: 3, reach: 1.65, slip: 0.04, games: 1 },
    { id: 'brr', name: 'Brr', kind: 'the Yeti', place: 'Snow Dome', fly: 2.0, soft: 0.14, deep: 0.2, wide: 1.95, shortest: 1.5, deepest: 0.5, back: 0.5, lob: 0.16, run: 4.3, reach: 1.2, slip: 0.03, games: 2 },
    { id: 'rexina', name: 'Rexina', kind: 'the T. rex', place: 'Midnight Stadium', fly: 1.8, soft: 0.11, deep: 0.12, wide: 2.2, shortest: 1.7, deepest: 0.6, back: 0.5, lob: 0.18, run: 5.2, reach: 1.0, slip: 0.02, games: 2 },
  ];
  /** The ball machine for the endless rally: it never misses, and slowly speeds up. */
  const MACHINE = { id: 'popper', name: 'Popper', kind: 'the Ball Machine', place: 'Practice Court', fly: 2.7, soft: 0.24, deep: 0.45, wide: 1.0, shortest: 0.3, deepest: 0.1, back: 0.3, lob: 0, run: 9, reach: 9, slip: 0, games: 1 };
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
      you: { x: 0, y: YOU.home, toX: 0, toY: YOU.home, points: 0, games: 0 }, room: { left: 2, right: 2, forward: 1 }, used: 0, them: { x: 0, want: 0, y: COURT.long - 0.4, points: 0, games: 0, swingAt: -9, side: 1 },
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

  const fore = (s) => (s.hand === 'R' ? 1 : -1);
  const quicker = (s) => (s.mode === 'rally' ? Math.min(1.2, s.hits * 0.025) : Math.min(0.25, s.shots * 0.025));
  const flyTime = (s) => (s.foe.fly - quicker(s)) * (1 + 0.25 * s.ease) * (s.gift ? 0.92 : 1);
  /** How forgiving a hit is right now, in metres: the racquet's size and how early or late it may be. */
  const softOf = (s) => (s.foe.soft - (s.mode === 'rally' ? Math.min(0.12, s.hits * 0.002) : 0)) + 0.1 * s.ease;
  const deepOf = (s) => (s.foe.deep - (s.mode === 'rally' ? Math.min(0.3, s.hits * 0.005) : 0)) + 0.2 * s.ease;
  /** How far in front of the player (metres) the ball can be met. */
  const zone = (s) => ({ near: -0.35 - deepOf(s), far: 1.15 + deepOf(s) });

  // ---- the child's player ---------------------------------------------------------------------
  /** Puts the player where the child stands: steps from home in torsos, x to the right, y forward. */
  function place(s, x, y) {
    s.you.toX = clamp(x * YOU.step, -YOU.side, YOU.side);
    s.you.toY = clamp(YOU.home + y * YOU.stride, YOU.back, YOU.front);
  }
  /** A place on the child's body (torsos from between the shoulders, y down) as metres on the court. */
  const onCourt = (s, p) => ({ x: s.you.x + p.x * YOU.torso, z: YOU.shoulder - p.y * YOU.torso });

  /** The opponent hits the ball to the child. */
  function send(s, from) {
    const r = s.rand, foe = s.foe;
    const early = s.shots < 2 && s.tally.hits < 3; // the first balls come easily to the forehand side
    const high = !early && r() < foe.lob;
    const more = s.mode === 'rally' ? Math.min(1, s.hits * 0.03) : 1;
    const side = (early ? 1 : r() < foe.back * (s.mode === 'rally' ? 0.4 + 0.6 * more : 1) ? -1 : 1) * fore(s);
    // no farther than the child can step and still be in the picture
    const most = { left: Math.min(2.7, s.room.left * YOU.step + 0.75), right: Math.min(2.7, s.room.right * YOU.step + 0.75) };
    const off = high ? 0.15 + r() * 0.5 : 0.7 + (early ? 0.15 : r() * Math.max(0, foe.wide + (s.mode === 'rally' ? 0.7 * more : 0) - 0.7));
    let x = s.you.x + side * off;
    if (x > most.right || x < -most.left) x = clamp(x, -most.left, most.right);
    // how far forward or back the ball makes the child go
    const forward = Math.min(foe.shortest, s.room.forward * YOU.stride + 0.4), deep = r();
    const pull = early ? 0 : deep < 0.4 ? forward * r() : deep < 0.65 ? -foe.deepest * r() : 0;
    const meetY = YOU.home + YOU.best + pull;
    const D = flyTime(s), t0 = s.t, tMeet = t0 + D;
    let path;
    if (high) {
      // drops out of the sky: it can be met anywhere on its way down
      const land = { x: x + (x - from.x) * 0.1, y: meetY - 1.7, z: 0.12 }, k = (from.y - meetY) / (from.y - land.y);
      path = [hop(from, land, t0, t0 + D / k, 3.1), hop(land, { x: land.x, y: land.y - 1.5, z: 0.4 }, t0 + D / k, t0 + D / k + 0.5, 0.2)];
    } else {
      // up from its bounce, over the top of its hop, and down to a second bounce
      const up = clamp(D * 0.48, 0.9, 1.25), long = 3.3 + (2.6 - Math.min(2.6, D)) * 0.9, k = 0.55;
      const bounce = { x: lerp(from.x, x, (from.y - meetY - k * long) / (from.y - meetY)), y: meetY + k * long, z: 0.12 };
      const second = { x: lerp(bounce.x, x, 1 / k), y: bounce.y - long, z: 0.12 };
      const tB = tMeet - k * up;
      path = [hop(from, bounce, t0, tB, 0.8 + 0.3 * D), hop(bounce, second, tB, tB + up, 1.05), hop(second, { x: second.x + (second.x - x) * 0.6, y: second.y - 1.4, z: 0.12 }, tB + up, tB + up + 0.5, 0.4)];
      path[0].bounce = true;
    }
    s.ball = { path, to: 'you' };
    const flat = path[high ? 0 : 1];
    s.coming = { side, high, t0, tHit: tMeet, tB: high ? null : path[0].t1, tEnd: flat.t1, speed: (flat.a.y - flat.b.y) / (flat.t1 - flat.t0), at: { x, y: meetY, z: ballAt(s.ball, tMeet).z }, stand: { x: clamp(x - side * (high ? 0.3 : 0.8), -YOU.side, YOU.side), y: meetY - YOU.best }, bounced: false };
    s.phase = 'in';
    s.shots++;
    s.them.swingAt = s.t;
    emit(s, 'foeHit', { at: from, high });
    emit(s, 'coming', { side, high });
  }

  /** When and where the ball passes the player as they stand now: null when it bounces twice before. */
  function passing(s) {
    const c = s.coming, z = zone(s);
    if (!c) return null;
    const from = c.high ? c.t0 : c.tB, flat = s.ball.path[c.high ? 0 : 1];
    const at = (y) => from + ((flat.a.y - y) / (flat.a.y - flat.b.y)) * (flat.t1 - flat.t0);
    const first = Math.max(from, at(s.you.y + z.far)), last = Math.min(c.tEnd - 0.06, at(s.you.y + z.near));
    if (last - first < 0.05) return { gone: s.you.y + z.far < flat.b.y + 0.5 ? 'short' : 'deep', first, last };
    const best = clamp(at(s.you.y + YOU.best), first, last);
    return { first, last, best, at: ballAt(s.ball, best) };
  }
  /** Which way the child has to step to reach this ball: '', 'left', 'right', 'closer' or 'back'.
   *  s.near: the game says that the child is close to the screen already. */
  function stepTo(s) {
    const p = passing(s);
    if (!p) return '';
    const closer = s.near ? '' : 'closer'; // never send a child who is near the screen nearer
    if (p.gone) return p.gone === 'short' ? closer : 'back';
    const off = p.at.x - s.you.x;
    if (Math.abs(off) > 1.15) return off > 0 ? 'right' : 'left';
    return p.at.z < 0.42 && s.you.y < s.coming.stand.y - 0.4 ? closer : '';
  }

  /** How far a point is from a line between two points. Answers also how far along the line (0 to 1). */
  function toLine(p, a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, k = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    return { d: Math.hypot(p.x - a.x - dx * k, p.z - a.z - dz * k), k };
  }
  const point = root.SlamMoves ? root.SlamMoves.pointing : (h, side) => ({ x: side === 'R' ? 1 : -1, y: 0 });
  /** The hand and the racquet's tip on the court, for a hand at h. */
  function racquetAt(s, h) {
    const way = point(h, s.hand), a = onCourt(s, h);
    return { a, b: { x: a.x + way.x * YOU.racquet, z: a.z - way.y * YOU.racquet } };
  }

  /**
   * Follows the racquet along a swing and looks for the moment it meets the ball. The swing's places all
   * carry the time they were seen, so the ball is looked up where it was at that same moment.
   */
  function meets(s, sw, find) {
    const pts = sw.pts, last = pts[pts.length - 1], before = pts[pts.length - 2] || last;
    const all = pts.slice();
    // the camera sees only some moments of a fast swing, and may lose its end: carry on a little
    const dt = last.t - before.t, on = sw.done ? (sw.lost ? 0.1 : 0.04) : 0.05;
    if (sw.blind && last.t - pts[0].t > 0.004) {
      // the hand came out of the middle of the body, where the camera can't tell it from the rest:
      // this swing began farther back than where it was first seen
      const p = pts[0], T = last.t - p.t, vx = (last.x - p.x) / T, vy = (last.y - p.y) / T, v = Math.hypot(vx, vy) || 1, back = Math.min(1, Math.max(0, 1.1 + p.x * (vx / v))) / v;
      all.unshift({ t: p.t - back, x: p.x - vx * back, y: p.y - vy * back * 0.3 });
    }
    if (dt > 0.004) { const q = on / dt; all.push({ t: last.t + on, x: last.x + (last.x - before.x) * q, y: last.y + (last.y - before.y) * q }); }
    let best = null;
    for (let i = 1; i < all.length; i++) {
      const p = all[i - 1], q = all[i], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 0.12));
      for (let j = i === 1 ? 0 : 1; j <= n; j++) {
        const k = j / n, t = lerp(p.t, q.t, k) - s.lag;
        const r = racquetAt(s, { x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) });
        const m = find(t, r);
        if (m && (!best || m.off < best.off)) { const len = Math.hypot(q.x - p.x, q.y - p.y) || 1; best = Object.assign(m, { t, dx: (q.x - p.x) / len, dy: (q.y - p.y) / len }); }
      }
    }
    return best;
  }

  /** The child's shot: where it goes, and whether the opponent will get there. m: how the ball was met. */
  function strike(s, from, m, stroke) {
    const r = s.rand, foe = s.foe, them = s.them;
    // the ball follows the hand: early pulls it farther across, late sends it the other way
    let tx;
    if (stroke === 'serve') tx = m.dx * 2.6 + (m.dx > 0 ? 0.3 : -0.3);
    else tx = from.x * 0.25 + m.dx * (0.4 + 0.95 * m.early) * 2.8;
    tx = clamp(tx, -3.2, 3.2);
    if (m.grade === 'weak') tx *= 0.5;
    const lift = clamp(-m.dy, 0, 1);
    const pace = (m.grade === 'super' ? 1.08 : m.grade === 'weak' ? 1.8 : 1.45) - 0.22 * m.power + 0.25 * lift;
    const D = pace * (stroke === 'smash' ? 0.8 : 1) * (s.mode === 'rally' ? 1.05 : 1);
    const t0 = Math.max(m.t, s.t - 0.1), t1 = t0 + D;
    const meetAt = { x: tx, y: them.y, z: 1.15 };
    const bounce = { x: lerp(from.x, tx, 0.8), y: 9.4, z: 0.12 };
    const tB = t0 + D * 0.72;
    const need = Math.max(0, Math.abs(tx - them.x) - foe.reach);
    const can = foe.run * Math.max(0, D - 0.22);
    const gets = need <= can;
    const stretch = can > 0 ? clamp(need / can, 0, 1) : 1;
    let slip = foe.slip + 0.2 * stretch * stretch + Math.min(0.3, Math.max(0, s.shots - 4) * 0.016) + (m.grade === 'super' ? 0.08 : 0) + 0.12 * s.ease;
    if (stroke === 'serve') slip *= 0.45;
    if (m.grade === 'weak') slip *= 0.35;
    if (s.mode === 'rally') slip = 0;
    const fails = !gets || r() < slip;
    const arc = (m.grade === 'weak' ? 1.9 : m.grade === 'super' ? 0.7 : 0.95) + 1.1 * lift + (stroke === 'smash' || stroke === 'serve' ? -0.4 : 0);
    const path = [hop(from, bounce, t0, tB, Math.max(arc, 0.6)), hop(bounce, meetAt, tB, t1, 0.4, 0.2)];
    if (fails) path.push(hop(meetAt, { x: tx * 1.25, y: 15.5, z: 0.4 }, t1, t1 + 0.7, 0.15));
    path[0].bounce = true;
    s.ball = { path, to: 'them', bounced: false };
    s.coming = null;
    s.gift = m.grade === 'weak'; // a soft ball comes back faster
    s.phase = 'out';
    s.out = { t1, tx, gets, fails, tB };
    them.want = gets ? tx - Math.sign(tx - them.x || 1) * Math.min(foe.reach * 0.7, Math.abs(tx - them.x)) : tx - Math.sign(tx - them.x) * (foe.reach + 0.55);
    them.side = Math.sign(tx - them.x) || 1;
    s.shots++;
    if (stroke !== 'serve') {
      s.hits++;
      s.tally.hits++;
      s.tally[stroke]++;
      if (m.grade === 'super') s.supers++;
      // cameras differ in how late their pictures are: learn it from the hits themselves
      s.lag = clamp(s.lag - m.offT * 0.14, -0.08, 0.2);
    } else s.tally.serves++;
    s.best = Math.max(s.best, s.hits);
    s.tally.longest = Math.max(s.tally.longest, s.shots);
    emit(s, 'hit', { at: from, stroke, grade: m.grade, early: m.early || 0, power: m.power, to: tx });
  }

  const powerOf = (sw) => clamp((sw.speed - 5) / 11, 0, 1);
  /**
   * The child is swinging. sw: { id, pts: [{ t (on the match's clock), x, y }], speed, done, lost, blind }: the
   * hand's way so far, in torsos from between the shoulders. Comes again with every new camera picture
   * of the same swing, and one last time, `done`, when the swing is over.
   */
  function swing(s, sw) {
    if (s.over || sw.id === s.used) return;
    if (sw.id !== s.lastSwing) { s.lastSwing = sw.id; s.tally.swings++; emit(s, 'whoosh', {}); }
    if (s.phase === 'serve') { serve(s, sw); return; }
    if (s.phase !== 'in') return;
    const c = s.coming, z = zone(s), size = 0.27 + softOf(s) + (sw.blind ? 0.12 : 0); // kinder where the camera couldn't see it all
    const m = meets(s, sw, (t, r) => {
      if (t < c.t0 + 0.2) return null;
      const b = ballAt(s.ball, t), deep = b.y - s.you.y;
      if (deep < z.near || deep > z.far || t > c.tEnd) return null;
      const { d, k } = toLine(b, r.a, r.b);
      return d <= size ? { off: d + 0.3 * Math.abs(k - 0.7), d, k, b, deep } : null;
    });
    // the hand going out to the ball's side, or up under a high ball, is the wind-up: it only counts
    // when it is right on the ball just in time
    const wind = m && (c.high ? m.dy < -0.3 : m.dx * Math.sign(m.b.x - s.you.x) > 0.3);
    if (!m || (wind && Math.abs(m.deep - YOU.best) > 0.3)) { if (sw.done) missed(s, sw); return; }
    m.early = clamp((m.deep - YOU.best) / (m.deep > YOU.best ? z.far - YOU.best : YOU.best - z.near), -1, 1);
    m.offT = (m.deep - YOU.best) / c.speed;
    m.power = powerOf(sw);
    const late = Math.abs(m.early), low = m.b.z < 0.4;
    m.grade = late > 0.85 || m.d > size * 0.85 || low || wind ? 'weak' : late < 0.32 && m.d < 0.18 && m.power > 0.2 ? 'super' : 'good';
    const stroke = m.b.z > 1.5 && m.dy > 0.25 ? 'smash' : (m.b.x - s.you.x) * fore(s) >= 0 ? 'fore' : 'back';
    s.used = sw.id;
    strike(s, { x: m.b.x, y: m.b.y, z: Math.max(0.3, m.b.z) }, m, stroke);
  }

  /** A swing is over and the ball wasn't in its way: says why, when that helps the child. */
  function missed(s, sw) {
    const c = s.coming, p = passing(s), a = sw.pts[0], b = sw.pts[sw.pts.length - 1];
    const t0 = a.t - s.lag, t1 = b.t - s.lag;
    s.used = sw.id;
    if (!p || t1 < c.tHit - 1) return;
    const step = stepTo(s);
    if (step) { c.told = true; emit(s, 'miss', { why: 'far', step }); return; }
    // out toward the ball and before it is there: that was the wind-up
    const out = p.at ? Math.sign(p.at.x - s.you.x) * (b.x - a.x) : 0;
    if (t1 < p.first) { c.early = true; return; } // the real swing may still come
    if (t0 > p.last) { c.told = true; emit(s, 'miss', { why: 'late' }); return; }
    if (out > 0.4) return;
    const hand = racquetAt(s, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), ball = ballAt(s.ball, clamp((t0 + t1) / 2, p.first, p.last));
    const dz = ball.z - (hand.a.z + hand.b.z) / 2;
    c.told = true;
    emit(s, 'miss', { why: Math.abs(dz) > 0.55 ? (dz > 0 ? 'high' : 'low') : 'by' });
  }

  /** The child's own serve: the ball goes up beside them, and an arm coming down through it sends it off. */
  function serve(s, sw) {
    const waited = s.t - s.serveFrom, easy = waited > 7;
    if (waited < 0.5) return;
    const p = sw.pts, dy = p[p.length - 1].y - p[0].y, dx = p[p.length - 1].x - p[0].x;
    // the arm on its way up is not a serve; a child who can't find the move may use any swing after a while
    if (!easy && dy < 0.25 * Math.hypot(dx, dy)) return;
    const size = easy ? 9 : 0.5 + softOf(s);
    const m = meets(s, sw, (t, r) => { const { d } = toLine(serveBall(s, t), r.a, r.b); return d <= size ? { off: d, d } : null; });
    if (!m) { if (sw.done) { s.used = sw.id; emit(s, 'miss', { why: 'serve' }); } return; }
    const high = Math.abs(Math.sin(s.toss + (m.t - s.t) * TOSS));
    s.used = sw.id;
    m.power = powerOf(sw);
    m.grade = high > 0.8 && m.d < 0.4 && m.power > 0.15 ? 'super' : 'good';
    m.early = 0;
    strike(s, serveBall(s, m.t), m, 'serve');
  }

  const TOSS = 2.2;
  const serveBall = (s, t) => ({ x: s.you.x + fore(s) * 0.32, y: s.you.y + 0.35, z: 1.4 + 0.75 * Math.abs(Math.sin(s.toss + ((t === undefined ? s.t : t) - s.t) * TOSS)), spin: s.t * 4 });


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
    s.them.want = 0;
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
    const you = s.you, k = 1 - Math.exp(-dt / 0.05), wasX = you.x;
    you.x += (you.toX - you.x) * k;
    you.y += (you.toY - you.y) * k;
    you.running = Math.abs(you.x - wasX) / dt > 0.7 ? Math.sign(you.x - wasX) : 0;
    glide(s.them, s.mode === 'rally' ? 5 : s.foe.run * 1.12);

    if (s.phase === 'ready' && t >= s.until) {
      s.shots = 0;
      if (s.mode !== 'rally') s.hits = 0;
      if (s.server === 'you') { s.phase = 'serve'; s.toss = 0; s.serveFrom = t; s.ball = null; emit(s, 'yourServe', {}); } else { s.phase = 'foeServe'; s.until = t + 1.1; s.ball = null; emit(s, 'foeServe', {}); }
    } else if (s.phase === 'serve') {
      s.toss += dt * TOSS;
      if (t - s.serveFrom > 40) { s.phase = 'foeServe'; s.until = t + 1.1; s.ball = null; emit(s, 'foeServe', {}); } // nobody waits for ever
    } else if (s.phase === 'foeServe' && t >= s.until) {
      send(s, { x: s.them.x + 0.3, y: s.them.y - 0.3, z: s.mode === 'rally' ? 1.25 : 2.2 });
    } else if (s.phase === 'in') {
      const c = s.coming;
      if (c.tB && !c.bounced && t >= c.tB) { c.bounced = true; emit(s, 'bounce', { at: s.ball.path[1].a }); }
      const p = passing(s);
      if (t > (p.gone ? c.tEnd : p.last) + s.wait + Math.max(0, s.lag)) {
        if (c.early && !c.told) emit(s, 'miss', { why: 'early' });
        givePoint(s, 'them', 'missed');
      }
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

  root.SlamEngine = { COURT, YOU, FOES, MACHINE, LIVES, SHOWN, rng, createMatch, place, tick, swing, drain, ballAt, serveBall, passing, stepTo, zone, softOf, racquetAt, fore, call, replay, stars, nextEase };
})(typeof window !== 'undefined' ? window : globalThis);
