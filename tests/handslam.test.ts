import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES } from '../src/lib/games';

const DIR = resolve(__dirname, '../public/hand-slam');
const read = (f: string) => readFileSync(resolve(DIR, f), 'utf8');

interface P2 { x: number; y: number }
interface Point extends P2 { score: number }
interface Swing { t: number; dx: number; dy: number; speed: number; from: P2; hand?: string; type?: string }
interface Body { seen: boolean; unit: number; size: number; up: { L: number; R: number }; anchor: P2 }
interface Foe { id: string; name: string; place: string; window: number; fly: number; games: number }
interface Coming { side: number; high: boolean; tHit: number; stroke: string }
interface Match {
  t: number; phase: string; over: boolean; won: boolean; hits: number; lives: number; coming: Coming | null; server: string; lag: number; wait: number;
  you: { points: number; games: number; x: number }; them: { points: number; games: number; x: number }; tally: { hits: number; back: number; smash: number; longest: number };
}
interface Ev { type: string; who?: string; grade?: string; stroke?: string; off?: number }
interface View { x0: number; y0: number; x1: number; y1: number }
interface Slam {
  SlamMoves: { createBody(): Body; update(b: Body, pts: Point[], t: number): Body; takeEvents(b: Body): Swing[]; spot(b: Body, v: View, tall: number): string; tooNear(b: Body, tall: number): number; leaving(b: Body, v: View): string };
  SlamEngine: {
    FOES: Foe[]; rng(seed: number): () => number; createMatch(o: { foe: Foe | 'machine'; seed: number; hand?: string; ease?: number }): Match; tick(s: Match, dt: number): void; swing(s: Match, sw: Swing): void;
    drain(s: Match): Ev[]; call(s: Match): string; replay(s: Match): void; stars(s: Match): number; nextEase(s: Match, e: number): number; windowOf(s: Match): number;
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
/** Films one swing from `a` to `b` that begins at 1 s, and answers the swings that were noticed. */
function film(a: P2, b: P2, o: { fps?: number; unit?: number; secs?: number; hand?: 'L' | 'R' } = {}) {
  const body = M.createBody();
  const got: Swing[] = [];
  for (let t = 0; t < 2; t += 1 / (o.fps ?? 30)) {
    const w = smooth((t - 0.35) / 0.55), g = smooth((t - 1) / (o.secs ?? 0.35));
    const h = { x: REST.x + (a.x - REST.x) * w + (b.x - a.x) * g, y: REST.y + (a.y - REST.y) * w + (b.y - a.y) * g };
    const other = { x: -0.5, y: 0.5 };
    const pts = o.hand === 'L' ? person(o.unit ?? 120, { x: -h.x, y: h.y }, { x: 0.5, y: 0.5 }) : person(o.unit ?? 120, other, h);
    M.update(body, pts, t);
    got.push(...M.takeEvents(body));
  }
  return got.filter((e) => e.t > 0.98);
}

describe('Hand Slam swings', () => {
  it('sees one swing, in the right direction and at the right time, on slow and fast cameras, near and far, with either hand', () => {
    for (const fps of [12, 15, 30, 60]) for (const unit of [60, 100, 160]) for (const hand of ['L', 'R'] as const) {
      const got = film({ x: 1.45, y: 0.1 }, { x: -0.5, y: -0.2 }, { fps, unit, hand });
      const label = `${fps} a second, ${unit} px, ${hand}`;
      expect(got.length, label).toBe(1);
      expect(got[0].dx * (hand === 'R' ? 1 : -1), label).toBeLessThan(-0.8);
      expect(Math.abs(got[0].t - 1.17), label).toBeLessThan(0.09);
    }
  });

  it('sees a smash come down, and takes no notice of a slow hand or a child who stands still', () => {
    const smash = film({ x: 0.5, y: -1.1 }, { x: 0.1, y: 0.7 });
    expect(smash).toHaveLength(1);
    expect(smash[0].dy).toBeGreaterThan(0.8);
    expect(film({ x: 1.2, y: 0.1 }, { x: 0.2, y: 0.1 }, { secs: 1 })).toHaveLength(0);
    const body = M.createBody();
    const r = E.rng(4);
    for (let t = 0; t < 20; t += 1 / 30) M.update(body, person(120, { x: -0.6 + r() * 0.06, y: 0.4 + r() * 0.06 }, { x: 0.6 + r() * 0.06, y: 0.4 + r() * 0.06 }), t);
    expect(M.takeEvents(body)).toHaveLength(0);
  });

  it('is not fooled when the two hands trade places for one picture', () => {
    const body = M.createBody();
    for (let i = 0; i < 90; i++) M.update(body, i % 20 === 10 ? person(120, { x: -0.6, y: 0.5 }, { x: -0.58, y: 0.5 }) : person(120, { x: -0.6, y: 0.5 }, { x: 0.6, y: 0.5 }), i / 30);
    expect(M.takeEvents(body)).toHaveLength(0);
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
    expect(M.spot(at(200), view, 720)).toBe('back');
    expect(M.spot(at(130, 90), view, 720)).toBe('right');
    expect(M.spot(at(130, 880), view, 720)).toBe('left');
    expect([130, 205, 240].map((u) => M.tooNear(at(u), 720))).toEqual([0, 1, 2]);
  });
});

/** Plays a match with a child whose timing is off by up to `off` seconds. skip: how often they don't swing. */
function play(foe: Foe | 'machine', seed: number, o: { off?: number; skip?: number; hand?: string; bias?: number; ease?: number } = {}) {
  const s = E.createMatch({ foe, seed, hand: o.hand ?? 'R', ease: o.ease });
  const r = E.rng(seed * 31 + 7);
  let plan: { t: number; c: Coming | null } | null = null;
  const seen: Record<string, number> = {};
  while (!s.over && s.t < 1500) {
    E.tick(s, 1 / 60);
    for (const e of E.drain(s)) {
      seen[e.type] = (seen[e.type] ?? 0) + 1;
      if (e.type === 'yourServe') plan = { t: s.t + 1.2, c: null };
      if (e.type === 'coming' && r() >= (o.skip ?? 0)) plan = { t: s.coming!.tHit + (o.bias ?? 0) + (r() * 2 - 1) * (o.off ?? 0.1), c: s.coming };
    }
    if (plan && s.t >= plan.t) {
      const { c, t } = plan;
      plan = null;
      E.swing(s, !c || c.high ? { t, dx: 0, dy: 1, speed: 9, from: { x: 0.4, y: -0.9 } } : { t, dx: -c.side, dy: 0, speed: 9, from: { x: c.side * 1.3, y: 0.1 } });
    }
  }
  return { s, seen };
}
const seeds = Array.from({ length: 24 }, (_, i) => i + 1);
const winRate = (foe: Foe, o: Parameters<typeof play>[2]) => seeds.filter((n) => play(foe, n, o).s.won).length / seeds.length;

describe('Hand Slam matches', () => {
  it('can be won against everyone by a child with good timing, with either hand, and always ends', () => {
    for (const foe of E.FOES) for (const hand of ['L', 'R']) for (const n of [1, 2, 3, 4]) {
      const { s } = play(foe, n, { off: 0.1, hand });
      expect(s.over, foe.name).toBe(true);
      expect(s.won, `${foe.name} ${hand} ${n}`).toBe(true);
      expect(Math.max(s.you.games, s.them.games)).toBe(foe.games);
      expect(s.t).toBeLessThan(420);
    }
  });

  it('gets harder from one opponent to the next, and nobody wins by standing still', () => {
    const wobbly = { off: 0.34, skip: 0.1 };
    const rates = E.FOES.map((f) => winRate(f, wobbly));
    expect(rates[0]).toBeGreaterThan(0.6);
    expect(rates[4]).toBeLessThan(0.4);
    expect(rates[0]).toBeGreaterThan(rates[3]);
    for (const foe of E.FOES) expect(winRate(foe, { skip: 1 }), foe.name).toBe(0);
    // after losses the same opponent goes easier
    expect(winRate(E.FOES[3], { ...wobbly, ease: 1 })).toBeGreaterThan(rates[3]);
  });

  it('takes the wind-up for what it is, waits for the real swing, and misses a swing on the wrong side', () => {
    const upTo = (left: number) => { const s = E.createMatch({ foe: E.FOES[2], seed: 9, hand: 'R' }); s.server = 'foe'; while (!(s.coming && s.coming.tHit - s.t <= left)) E.tick(s, 1 / 120); E.drain(s); return s; };
    const side = 1; // the first balls always come to the forehand
    let s = upTo(0.25);
    E.swing(s, { t: s.t, dx: side, dy: -0.2, speed: 9, from: { x: 0.5, y: 0.5 } });
    expect(s.phase).toBe('in');
    while (s.coming!.tHit > s.t) E.tick(s, 1 / 120);
    E.swing(s, { t: s.t, dx: -side, dy: 0, speed: 9, from: { x: 1.4, y: 0.1 } });
    expect(s.phase).toBe('out');
    expect(E.drain(s).find((e) => e.type === 'hit')?.grade).toBe('super');
    s = upTo(0.02);
    E.swing(s, { t: s.t, dx: -0.2, dy: 1, speed: 9, from: { x: -1.2, y: 0 } });
    expect(E.drain(s).map((e) => e.type)).toContain('wrongSide');
  });

  it('serves when the arm comes down, not while it goes up', () => {
    const s = E.createMatch({ foe: E.FOES[0], seed: 3 });
    while (s.phase !== 'serve') E.tick(s, 1 / 60);
    for (let i = 0; i < 60; i++) E.tick(s, 1 / 60);
    E.swing(s, { t: s.t, dx: 0, dy: -1, speed: 9, from: { x: 0.5, y: 0.5 } });
    expect(s.phase).toBe('serve');
    E.swing(s, { t: s.t, dx: -0.2, dy: 1, speed: 9, from: { x: 0.4, y: -1 } });
    expect(s.phase).toBe('out');
  });

  it('learns how late a camera is, and gives a late picture time to arrive', () => {
    const { s } = play('machine', 3, { off: 0.05, bias: 0.12 });
    expect(s.lag).toBeGreaterThan(0.06);
    const m = E.createMatch({ foe: E.FOES[0], seed: 2, hand: 'R' });
    m.server = 'foe';
    m.wait = 0.4;
    while (!m.coming) E.tick(m, 1 / 60);
    const { tHit } = m.coming!;
    while (m.t < tHit + 0.7) E.tick(m, 1 / 60);
    E.swing(m, { t: tHit + 0.02, dx: -1, dy: 0, speed: 8, from: { x: 1.3, y: 0 } });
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
    const long = play(E.FOES[4], 5, { off: 0.1 }).s;
    expect(long.tally.back).toBeGreaterThan(0);
    const smashes = seeds.reduce((n, k) => n + play(E.FOES[3], k, { off: 0.1 }).s.tally.smash, 0);
    expect(smashes).toBeGreaterThan(5);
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
      for (const x of [-2.5, 2.5]) { const p = L.put(x, 0.45, 1); expect(p.x, `${w}x${h}`).toBeGreaterThan(w * 0.02); expect(p.x).toBeLessThan(w * 0.98); }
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
