import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES } from '../src/lib/games';

const DIR = resolve(__dirname, '../public/hand-slam');
const read = (f: string) => readFileSync(resolve(DIR, f), 'utf8');

interface P2 { x: number; y: number }
interface Point extends P2 { score: number }
interface Swing { id: number; pts: (P2 & { t: number })[]; speed: number; done: boolean; lost?: boolean; blind?: boolean }
interface Hand extends P2 { seen: boolean }
interface Body { seen: boolean; unit: number; size: number; grip: string; up: { L: number; R: number }; hands: { L: Hand; R: Hand } }
interface Foe { id: string; name: string; place: string; fly: number; games: number }
interface Spot { x: number; y: number }
interface Coming { side: number; high: boolean; t0: number; tHit: number; stand: Spot; at: Spot }
interface Passing { gone?: string; first: number; last: number; best: number; at: Spot & { z: number } }
interface Match {
  t: number; phase: string; over: boolean; won: boolean; hits: number; lives: number; coming: Coming | null; server: string; lag: number; wait: number; ball: unknown;
  you: Spot & { points: number; games: number }; them: { points: number; games: number; x: number }; tally: { hits: number; fore: number; back: number; smash: number; longest: number };
}
interface Ev { type: string; who?: string; grade?: string; stroke?: string; why?: string; step?: string; to?: number; early?: number }
interface View { x0: number; y0: number; x1: number; y1: number }
interface Slam {
  SlamMoves: { createBody(): Body; update(b: Body, pts: Point[], t: number): Body; takeEvents(b: Body): Swing[]; setHome(b: Body, w: number, h: number): void; place(b: Body, w: number, h: number): P2; spot(b: Body, v: View, tall: number): string; tooNear(b: Body, tall: number): number };
  SlamEngine: {
    YOU: { torso: number; shoulder: number; home: number; step: number; stride: number }; FOES: Foe[]; rng(seed: number): () => number; createMatch(o: { foe: Foe | 'machine'; seed: number; hand?: string; ease?: number }): Match;
    place(s: Match, x: number, y: number): void; tick(s: Match, dt: number): void; swing(s: Match, sw: Swing): void; passing(s: Match): Passing | null; stepTo(s: Match): string; fore(s: Match): number;
    drain(s: Match): Ev[]; call(s: Match): string; replay(s: Match): void; stars(s: Match): number;
  };
  SlamCourt: { PLACES: Record<string, unknown>; lens(w: number, h: number): { put(x: number, y: number, z: number): { x: number; y: number; k: number } } };
}
const win = {} as Slam;
for (const f of ['tracker.js', 'moves.js', 'engine.js', 'court.js']) new Function('window', read(f))(win);
const { SlamMoves: M, SlamEngine: E, SlamCourt: C } = win;

/** A made-up body, `unit` pixels from shoulder to hip, with its hands at the given places (in torsos). */
function person(unit: number, L: P2, R: P2, cx = 480, cy = 260): Point[] {
  const p = (x: number, y: number): Point => ({ x: cx + x * unit, y: cy + y * unit, score: 0.8 });
  const elbow = (s: number, h: P2) => p((s * 0.36 + h.x) / 2 + s * 0.05, h.y / 2 + 0.1);
  return [p(0, -0.6), p(-0.1, -0.7), p(0.1, -0.7), p(-0.2, -0.65), p(0.2, -0.65), p(-0.36, 0), p(0.36, 0), elbow(-1, L), elbow(1, R), p(L.x, L.y), p(R.x, R.y), p(-0.25, 1), p(0.25, 1), p(-0.3, 1.7), p(0.3, 1.7), p(-0.3, 2.4), p(0.3, 2.4)];
}
const REST: P2 = { x: 0.5, y: 0.5 };
const smooth = (k: number) => { const q = Math.max(0, Math.min(1, k)); return q * q * (3 - 2 * q); };
/** Films one swing from `a` to `b` that begins at 1 s, and answers the swings that were noticed, as they ended. */
function film(a: P2, b: P2, o: { fps?: number; unit?: number; secs?: number; hand?: 'L' | 'R' } = {}) {
  const body = M.createBody();
  body.grip = o.hand ?? 'R';
  const got = new Map<number, Swing>();
  for (let t = 0; t < 2.2; t += 1 / (o.fps ?? 30)) {
    const w = smooth((t - 0.1) / 0.8), g = smooth((t - 1) / (o.secs ?? 0.35));
    const h = { x: REST.x + (a.x - REST.x) * w + (b.x - a.x) * g, y: REST.y + (a.y - REST.y) * w + (b.y - a.y) * g };
    const pts = o.hand === 'L' ? person(o.unit ?? 120, { x: -h.x, y: h.y }, { x: 0.5, y: 0.5 }) : person(o.unit ?? 120, { x: -0.5, y: 0.5 }, h);
    M.update(body, pts, t);
    for (const e of M.takeEvents(body)) got.set(e.id, e);
  }
  return [...got.values()].filter((e) => e.pts[0].t > 0.9);
}
const way = (e: Swing) => { const p = e.pts[0], q = e.pts[e.pts.length - 1]; return { x: q.x - p.x, y: q.y - p.y, t: (p.t + q.t) / 2 }; };
/** A child who stands, walks or steps, with their hands hanging. at: where they are, in pixels, and how big. */
function walk(at: (t: number) => { cx: number; unit: number }, secs: number, hands: (t: number) => [P2, P2] = () => [{ x: -0.55, y: 0.6 }, { x: 0.55, y: 0.6 }]) {
  const b = M.createBody(), r = E.rng(7), shake = () => (r() - 0.5) * 0.08;
  const swings: Swing[] = [];
  for (let t = 0; t < secs; t += 1 / 30) {
    const { cx, unit } = at(t), [L, R] = hands(t);
    M.update(b, person(unit, { x: L.x + shake(), y: L.y + shake() }, { x: R.x + shake(), y: R.y + shake() }, cx), t);
    if (Math.abs(t - 1) < 1 / 60) M.setHome(b, 960, 720);
    swings.push(...M.takeEvents(b));
  }
  return { b, swings, place: M.place(b, 960, 720) };
}

describe('Hand Slam and the child in front of the camera', () => {
  it('sees one swing, in the right direction and at the right time, on slow and fast cameras, near and far, with either hand', () => {
    for (const fps of [12, 15, 30, 60]) for (const unit of [60, 100, 160]) for (const hand of ['L', 'R'] as const) {
      const got = film({ x: 1.45, y: 0.1 }, { x: -0.5, y: -0.2 }, { fps, unit, hand });
      const label = `${fps} a second, ${unit} px, ${hand}`;
      expect(got.length, label).toBe(1);
      expect(way(got[0]).x * (hand === 'R' ? 1 : -1), label).toBeLessThan(-0.7);
      expect(Math.abs(way(got[0]).t - 1.17), label).toBeLessThan(0.09);
    }
  });

  it('sees an arm come down, and takes no notice of a slow hand', () => {
    const smash = film({ x: 0.5, y: -1.1 }, { x: 0.1, y: 0.7 });
    expect(smash).toHaveLength(1);
    expect(way(smash[0]).y).toBeGreaterThan(0.8);
    expect(film({ x: 1.2, y: 0.1 }, { x: 0.2, y: 0.1 }, { secs: 1 })).toHaveLength(0);
  });

  it('never takes a child who stands, steps or runs about for one who swings', () => {
    expect(walk(() => ({ cx: 480, unit: 120 }), 20).swings).toHaveLength(0);
    // two metres a second from side to side, and to and fro
    expect(walk((t) => ({ cx: 480 + 200 * Math.sin(t * 2.4), unit: 120 + 25 * Math.sin(t * 1.7) }), 20).swings).toHaveLength(0);
    // the same with the racquet hand held out at the side, as if to block
    expect(walk((t) => ({ cx: 480 + 200 * Math.sin(t * 2.4), unit: 120 }), 20, () => [{ x: -0.55, y: 0.6 }, { x: 1.3, y: 0.1 }]).swings).toHaveLength(0);
  });

  it('is not fooled when the camera takes one hand for the other', () => {
    const r = E.rng(5);
    const mixed = walk(() => ({ cx: 480, unit: 120 }), 30, () => (r() < 0.12 ? [{ x: -0.55, y: 0.6 }, { x: -0.5, y: 0.6 }] : r() < 0.12 ? [{ x: 0.5, y: 0.6 }, { x: 0.55, y: 0.6 }] : [{ x: -0.55, y: 0.6 }, { x: 0.55, y: 0.6 }]));
    expect(mixed.swings).toHaveLength(0);
  });

  it('knows where the child steps: left, right, closer and back', () => {
    const to = (cx: number, unit: number) => walk((t) => { const k = smooth((t - 1.5) / 0.5); return { cx: 480 + (cx - 480) * k, unit: 120 + (unit - 120) * k }; }, 3).place;
    const still = to(480, 120);
    expect(Math.hypot(still.x, still.y)).toBeLessThan(0.12);
    expect(to(600, 120).x).toBeCloseTo(1, 1);
    expect(to(360, 120).x).toBeCloseTo(-1, 1);
    expect(to(480, 145).y).toBeGreaterThan(0.8);
    expect(to(480, 105).y).toBeLessThan(-0.6);
  });

  it('does not take a raised arm, which lifts the shoulders, for a step', () => {
    // the arm goes up at the start, which is when the court is laid out, and later once more
    const up = (t: number) => (t > 0.7 && t < 1.6) || (t > 2.5 && t < 3.2);
    const at = (secs: number) => walk((t) => ({ cx: 480, unit: up(t) ? 133 : 120 }), secs, (t) => [{ x: -0.55, y: 0.6 }, up(t) ? { x: 0.4, y: -1.1 } : { x: 0.55, y: 0.6 }]).place;
    for (const secs of [2.4, 3.1, 4]) expect(Math.abs(at(secs).y), `${secs} s`).toBeLessThan(0.2);
  });

  it('takes the raised hand for the racquet hand, and neither when both go up', () => {
    const lift = (L: P2, R: P2) => { const b = M.createBody(); for (let t = 0; t < 1.5; t += 1 / 30) M.update(b, person(120, L, R), t); return b.up; };
    const down = 0.5, up = -1.1;
    expect(lift({ x: -0.5, y: down }, { x: 0.5, y: up }).R).toBeGreaterThan(0.6);
    expect(lift({ x: -0.5, y: up }, { x: 0.5, y: down }).L).toBeGreaterThan(0.6);
    const both = lift({ x: -0.5, y: up }, { x: 0.5, y: up });
    expect(Math.max(both.L, both.R)).toBe(0);
  });

  it('asks a child who is too close to step back, and stops the game when they come closer still', () => {
    const at = (unit: number, cx = 480) => { const b = M.createBody(); for (let t = 0; t < 2; t += 1 / 30) M.update(b, person(unit, { x: -0.6, y: 0.5 }, { x: 0.6, y: 0.5 }, cx), t); return b; };
    const view = { x0: 0, y0: 0, x1: 960, y1: 720 };
    expect(M.spot(at(130), view, 720)).toBe('good');
    expect(M.spot(at(180), view, 720)).toBe('back');
    expect(M.spot(at(130, 90), view, 720)).toBe('right');
    expect(M.spot(at(130, 880), view, 720)).toBe('left');
    expect([130, 215, 245].map((u) => M.tooNear(at(u), 720))).toEqual([0, 1, 2]);
  });
});

/** The way of a racquet hand (in torsos) from one place to another, half way at time t. */
let ids = 0;
function sweep(t: number, a: P2, b: P2, secs = 0.3): Swing {
  const pts = Array.from({ length: 10 }, (_, i) => ({ t: t + (i / 9 - 0.5) * secs, x: a.x + ((b.x - a.x) * i) / 9, y: a.y + ((b.y - a.y) * i) / 9 }));
  return { id: ++ids, pts, speed: (Math.hypot(b.x - a.x, b.y - a.y) / secs) * 1.5, done: true };
}
/** A swing through a place on the court (metres), to the other side of the body. */
function through(s: Match, t: number, at: Spot & { z: number }, o: { up?: number; dir?: number } = {}): Swing {
  const f = E.fore(s), side = Math.sign(at.x - s.you.x) || 1, y = (E.YOU.shoulder - at.z) / E.YOU.torso;
  if (at.z > 1.5) return sweep(t, { x: f * 0.5, y: -1.3 }, { x: f * 0.1, y: 0.7 });
  // the racquet's head is farther out than the hand
  const x = Math.max(0.4, Math.abs(at.x - s.you.x) / E.YOU.torso - 1), d = -side * (o.dir ?? 1), up = o.up ?? 0;
  const reach = (v: number) => Math.max(-1.5, Math.min(1.5, v)); // no arm is longer
  return sweep(t, { x: reach(side * x - d * 0.7), y: y + up * 0.7 }, { x: reach(side * x + d * 0.7), y: y - up * 0.7 }, 0.24);
}

interface Kid { off?: number; skip?: number; hand?: string; bias?: number; ease?: number; walks?: number }
/** Plays a match with a child who steps to the ball and swings, up to `off` seconds early or late. */
function play(foe: Foe | 'machine', seed: number, o: Kid = {}) {
  const s = E.createMatch({ foe, seed, hand: o.hand ?? 'R', ease: o.ease });
  const r = E.rng(seed * 31 + 7), me = { x: 0, y: 0 }, go = { x: 0, y: 0 }, seen: Record<string, number> = {};
  let plan: { c: Coming; off: number } | null = null, serveAt = 0;
  while (!s.over && s.t < 1500) {
    for (const k of ['x', 'y'] as const) me[k] += Math.max(-1, Math.min(1, (go[k] - me[k]) * 60)) * ((o.walks ?? 2.5) / 60);
    E.place(s, me.x, me.y);
    E.tick(s, 1 / 60);
    for (const e of E.drain(s)) {
      seen[e.type] = (seen[e.type] ?? 0) + 1;
      if (e.type === 'yourServe') serveAt = s.t + 1.2;
      if (e.type === 'hit') Object.assign(go, { x: me.x * 0.6, y: 0 });
      if (e.type === 'coming') {
        const c = s.coming!;
        Object.assign(go, { x: c.stand.x / E.YOU.step, y: (c.stand.y - E.YOU.home) / E.YOU.stride });
        plan = r() >= (o.skip ?? 0) ? { c, off: (o.bias ?? 0) + (r() * 2 - 1) * (o.off ?? 0.1) } : null;
      }
    }
    if (s.phase === 'serve' && serveAt && s.t >= serveAt && !(o.skip === 1)) { serveAt = s.t + 1; E.swing(s, sweep(s.t - 0.05, { x: E.fore(s) * 0.55, y: -1.3 }, { x: E.fore(s) * 0.2, y: 0.7 })); }
    const p = plan && plan.c === s.coming ? E.passing(s) : null;
    if (p && !p.gone && s.t > p.best + plan!.off + 0.12) { E.swing(s, through(s, p.best + plan!.off, p.at)); plan = null; }
  }
  return { s, seen };
}
const seeds = Array.from({ length: 16 }, (_, i) => i + 1);
const winRate = (foe: Foe, o: Kid) => seeds.filter((n) => play(foe, n, o).s.won).length / seeds.length;
/** A match stopped with the ball `left` seconds from the best place to meet it, the child standing where they should. */
function upTo(left: number, foe = 2, off: Partial<P2> = {}, seed = 9) {
  const s = E.createMatch({ foe: E.FOES[foe], seed, hand: 'R' });
  s.server = 'foe';
  while (!(s.coming && E.passing(s) && E.passing(s)!.best - s.t <= left)) {
    if (s.coming) E.place(s, s.coming.stand.x / E.YOU.step + (off.x ?? 0), (s.coming.stand.y - E.YOU.home) / E.YOU.stride + (off.y ?? 0));
    E.tick(s, 1 / 120);
    if (s.t > 20) throw new Error('no ball');
  }
  E.drain(s);
  return s;
}
const hitOf = (s: Match) => E.drain(s).find((e) => e.type === 'hit');

describe('Hand Slam contact', () => {
  it('leaves the ball alone unless a swing goes through it, however close the child is', () => {
    // standing right at every ball, with the racquet hand still in its way
    for (const foe of E.FOES) {
      const { s, seen } = play(foe, 3, { skip: 1 });
      expect(seen.hit ?? 0, foe.name).toBe(0);
      expect(s.won).toBe(false);
    }
  });

  it('needs the swing to be where the ball is, when it is there', () => {
    const meets = (dt: number, o: { x?: number; z?: number } = {}) => { const s = upTo(-0.02, 3), p = E.passing(s)!; E.swing(s, through(s, p.best + dt, { ...p.at, x: p.at.x + (o.x ?? 0), z: p.at.z + (o.z ?? 0) })); return s.phase === 'out'; };
    expect(meets(0)).toBe(true);
    expect([meets(-0.7), meets(0.6)]).toEqual([false, false]);
    expect(meets(0, { z: -1.1 })).toBe(false);
    // on the wrong side of the body
    const s = upTo(-0.02, 3), p = E.passing(s)!;
    E.swing(s, sweep(p.best, { x: -1.5, y: 0.2 }, { x: -1.4, y: -0.6 }));
    expect(s.phase).toBe('in');
    // too far away: the child has to step
    const far = upTo(-0.02, 3, { x: -1.3 }), q = E.passing(far)!;
    expect(E.stepTo(far)).toBe('right');
    E.swing(far, sweep(q.best, { x: 1.4, y: 0.1 }, { x: -0.4, y: 0 }));
    expect(far.phase).toBe('in');
    expect(E.drain(far).find((e) => e.type === 'miss')).toMatchObject({ why: 'far', step: 'right' });
  });

  it('takes the hand going out to the ball for the wind-up, and waits for the real swing', () => {
    const s = upTo(-0.02, 2), p = E.passing(s)!;
    E.swing(s, sweep(p.best - 0.3, { x: 0.4, y: 0.4 }, { x: 1.4, y: 0.1 }));
    expect(s.phase).toBe('in');
    E.swing(s, through(s, p.best, p.at));
    expect(hitOf(s)?.grade).toBe('super');
  });

  it('sends the ball the way the hand goes, farther across when it is early', () => {
    const shot = (dt: number, o: { up?: number; dir?: number } = {}) => { const s = upTo(-0.1, 0), p = E.passing(s)!; E.swing(s, through(s, p.best + dt, p.at, o)); return hitOf(s)!; };
    const usual = shot(0), up = shot(0, { up: 1 });
    expect(usual.to).toBeLessThan(-0.3);
    expect(shot(-0.12).to).toBeLessThan(usual.to! - 0.3);
    expect(shot(0.12).to).toBeGreaterThan(usual.to! + 0.3);
    expect(Math.abs(up.to!)).toBeLessThan(Math.abs(usual.to!));
    expect(shot(0, { dir: -1 }).to).toBeGreaterThan(0.3);
  });

  it('moves the player only where the child goes', () => {
    const s = upTo(0.3, 2), was = { ...s.you };
    for (let i = 0; i < 60; i++) E.tick(s, 1 / 60);
    expect(Math.hypot(s.you.x - was.x, s.you.y - was.y)).toBeLessThan(0.05);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 0.8], [0, -0.4]]) {
      E.place(s, x, y);
      for (let i = 0; i < 40; i++) E.tick(s, 1 / 60);
      expect(s.you.x).toBeCloseTo(x * E.YOU.step, 1);
      expect(s.you.y).toBeCloseTo(E.YOU.home + y * E.YOU.stride, 1);
    }
  });

  it('serves when the arm comes down through the ball, not while it goes up', () => {
    const s = E.createMatch({ foe: E.FOES[0], seed: 3 });
    while (s.phase !== 'serve') E.tick(s, 1 / 60);
    for (let i = 0; i < 60; i++) E.tick(s, 1 / 60);
    E.swing(s, sweep(s.t, { x: 0.6, y: 0.6 }, { x: 0.5, y: -1.3 }));
    expect(s.phase).toBe('serve');
    E.swing(s, sweep(s.t, { x: 0.5, y: -1.3 }, { x: 0.2, y: 0.7 }));
    expect(s.phase).toBe('out');
  });
});

describe('Hand Slam matches', () => {
  it('can be won against everyone by a child who steps and swings well, with either hand, and always ends', () => {
    for (const foe of E.FOES) for (const hand of ['L', 'R']) for (const n of [1, 2, 3]) {
      const { s } = play(foe, n, { off: 0.08, hand });
      expect(s.won, `${foe.name} ${hand} ${n}`).toBe(true);
      expect(Math.max(s.you.games, s.them.games)).toBe(foe.games);
      expect(s.t).toBeLessThan(480);
    }
  });

  it('gets harder from one opponent to the next', () => {
    const wobbly = { off: 0.36, skip: 0.08, walks: 1.6 };
    const rates = E.FOES.map((f) => winRate(f, wobbly));
    expect(rates[0]).toBeGreaterThan(0.6);
    expect(rates[4]).toBeLessThan(0.4);
    // the last ones can't be beaten from one spot
    expect(winRate(E.FOES[4], { off: 0.1, walks: 0 })).toBeLessThan(0.2);
    // after losses the same opponent goes easier
    expect(winRate(E.FOES[3], { ...wobbly, ease: 1 })).toBeGreaterThan(rates[3]);
  });

  it('learns how late a camera is, and gives a late picture time to arrive', () => {
    const lag = (bias: number) => play('machine', 3, { off: 0.05, bias }).s.lag;
    expect(lag(0.2)).toBeGreaterThan(lag(0) + 0.05);
    const m = upTo(0.05, 0);
    m.wait = 0.4;
    const p = E.passing(m)!;
    while (m.t < p.last + 0.3) E.tick(m, 1 / 60);
    E.swing(m, through(m, p.best, p.at));
    expect(m.phase).toBe('out');
  });

  it('scores like tennis: the server first, and one last point at forty all', () => {
    const s = E.createMatch({ foe: E.FOES[0], seed: 1 });
    const say = (a: number, b: number) => { s.you.points = a; s.them.points = b; return E.call(s); };
    expect([say(0, 0), say(1, 0), say(2, 1), say(3, 0), say(1, 1), say(3, 3)]).toEqual(['Love all', 'Fifteen, love', 'Thirty, fifteen', 'Forty, love', 'Fifteen all', 'Deuce! Next point wins']);
    s.server = 'foe';
    expect(say(0, 2)).toBe('Thirty, love');
  });

  it('brings backhands and high balls later on, and ends a rally after three missed balls', () => {
    const long = play(E.FOES[4], 5, { off: 0.08 }).s;
    expect(long.tally.back).toBeGreaterThan(0);
    expect(seeds.reduce((n, k) => n + play(E.FOES[3], k, { off: 0.08 }).s.tally.smash, 0)).toBeGreaterThan(5);
    const none = play('machine', 1, { skip: 1 });
    expect(none.s.hits).toBe(0);
    expect(none.seen.point).toBe(3);
    const good = play('machine', 2, { off: 0.12 }).s;
    expect(good.hits).toBeGreaterThan(20);
    expect(E.stars(good)).toBeGreaterThan(1);
  });

  it('plays an interrupted ball again without taking a point', () => {
    const s = E.createMatch({ foe: E.FOES[1], seed: 4 });
    s.server = 'foe';
    while (s.phase !== 'in') E.tick(s, 1 / 60);
    E.replay(s);
    expect([s.phase, s.coming, s.them.points, s.server]).toEqual(['ready', null, 0, 'foe']);
  });
});

describe('Hand Slam page', () => {
  const html = read('index.html');

  it('is on the list of games and gives every opponent a court that fits the screen', () => {
    expect(GAMES.find((g) => g.id === 'handslam')?.embedSrc).toBe('/hand-slam/index.html');
    for (const foe of E.FOES) expect(C.PLACES[foe.place], foe.name).toBeDefined();
    for (const [w, h] of [[1080, 752], [1440, 800], [810, 1000], [1920, 1080]]) {
      const L = C.lens(w, h);
      for (const x of [-2.5, 2.5]) { const p = L.put(x, 0.9, 1); expect(p.x, `${w}x${h}`).toBeGreaterThan(w * 0.02); expect(p.x).toBeLessThan(w * 0.98); }
      expect(L.put(0, 0, 0).y).toBeLessThan(h);
    }
  });

  it('loads everything from this site and never records or sends the camera picture', () => {
    for (const src of [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1])) expect(src).toMatch(/^\/hand-slam\//);
    for (const f of readdirSync(DIR).filter((n) => n.endsWith('.js'))) {
      const code = read(f);
      expect(code, f).not.toMatch(/https?:\/\//);
      expect(code, f).not.toMatch(/MediaRecorder|toDataURL|toBlob|sendBeacon|XMLHttpRequest|WebSocket|RTCPeer|fetch\(/);
    }
    expect(read('game.js')).toContain('audio: false');
    expect(readFileSync(resolve(__dirname, '../src/components/EmbeddedGame.tsx'), 'utf8')).toContain('camera');
  });

  it('stays small enough to download once', () => {
    const size = (d: string): number => readdirSync(d).reduce((n, f) => { const p = resolve(d, f); return n + (statSync(p).isDirectory() ? size(p) : statSync(p).size); }, 0);
    expect(size(DIR)).toBeLessThan(8e6);
  });
});
