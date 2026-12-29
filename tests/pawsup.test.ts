import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES, usesPlayTime } from '../src/lib/games';

const DIR = resolve(__dirname, '../public/paws-up');
const read = (f: string) => readFileSync(resolve(DIR, f), 'utf8');

interface P2 { x: number; y: number }
interface Point extends P2 { score: number }
interface Punch { type: string; hand: 'L' | 'R'; t: number }
interface Body { seen: boolean; unit: number; size: number; anchor: P2; duck: number; lean: number }
interface Side { power: number; wins: number; down: boolean; scars: number }
interface Act { kind: string; t0: number; t1: number; type?: string; dodge?: string; guard?: string; side?: number; held?: number }
interface Foe { id: string; name: string; place: string; wind: number; slip: number; nerve: number; moves: Record<string, number> }
interface Fight {
  foe: Foe; t: number; phase: string; until: number; clock: number; round: number; over: boolean; won: boolean; you: Side; them: Side; act: Act; streak: number; charged: boolean; wait: number;
  tally: { taken: number; dodged: number; landed: number; grazed: number; supers: number; slipped: number };
}
interface Ev { type: string; who?: string; why?: string; dodge?: string; kind?: string; graze?: boolean }
interface View { x0: number; y0: number; x1: number; y1: number }
interface Paws {
  PawsMoves: {
    createBody(): Body; update(b: Body, pts: Point[], t: number): Body; takeEvents(b: Body): Punch[]; dodge(b: Body): { duck: number; lean: number };
    spot(b: Body, v: View, tall: number): string; tooNear(b: Body, tall: number): number; beside(b: Body, side: number, w: number): { from: number; to: number } | null; someone(pts: Point[], b: Body): boolean;
  };
  PawsEngine: {
    FOES: Foe[]; MOVES: Record<string, { dodge: string }>; ROUND: number; rng(seed: number): () => number;
    createFight(o: { foe: Foe; seed: number; ease?: number; learned?: Record<string, number> }): Fight; tick(s: Fight, dt: number): void; body(s: Fight, p: { t: number; duck: number; lean: number }): void;
    punch(s: Fight, p: { t: number; hand: string }): string; drain(s: Fight): Ev[]; hurtOf(f: Side): number; stars(s: Fight): number; nextEase(s: Fight, e: number): number; settleDown(s: Fight): void;
  };
}
const win = {} as Paws;
for (const f of ['moves.js', 'engine.js']) new Function('window', read(f))(win);
const { PawsMoves: M, PawsEngine: E } = win;

/**
 * A made-up boxer in front of the camera, seen as a real one is: `out` is how far each arm is punched at
 * the camera (the elbow comes up and the forearm looks short), `down` and `lean` are in torsos.
 */
function boxer(o: { unit?: number; cx?: number; L?: number; R?: number; down?: number; lean?: number; hang?: boolean } = {}): Point[] {
  const u = o.unit ?? 110, cx = o.cx ?? 480, cy = 240;
  const p = (x: number, y: number, score = 0.7): Point => ({ x: cx + (x + (o.lean ?? 0) * Math.max(0, Math.min(1.4, 1 - y))) * u, y: cy + (y + (o.down ?? 0)) * u, score });
  const arm = (s: number, k: number) => {
    const e0 = o.hang ? { x: s * 0.52, y: 0.44 } : { x: s * 0.55, y: 0.43 }, h0 = o.hang ? { x: s * 0.5, y: 0.85 } : { x: s * 0.28, y: -0.04 };
    const e1 = { x: s * 0.42, y: 0.15 }, h1 = { x: s * 0.2, y: -0.12 };
    return [p(e0.x + (e1.x - e0.x) * k, e0.y + (e1.y - e0.y) * k), p(h0.x + (h1.x - h0.x) * k, h0.y + (h1.y - h0.y) * k)];
  };
  const [eL, wL] = arm(-1, o.L ?? 0), [eR, wR] = arm(1, o.R ?? 0);
  const legs = (x: number, y: number) => ({ ...p(x, y), x: cx + x * u });
  return [p(0, -0.62), p(-0.1, -0.7), p(0.1, -0.7), p(-0.2, -0.65), p(0.2, -0.65), p(-0.36, 0), p(0.36, 0), eL, eR, wL, wR, p(-0.24, 1), p(0.24, 1), legs(-0.3, 1.7), legs(0.3, 1.7), legs(-0.3, 2.4), legs(0.3, 2.4)];
}
const bump = (t: number, at: number, out: number, hold: number, back: number) => { const u = t - at; const k = u < 0 ? 0 : u < out ? u / out : u < out + hold ? 1 : Math.max(0, 1 - (u - out - hold) / back); return k * k * (3 - 2 * k); };
function film(secs: number, fps: number, at: (t: number) => Parameters<typeof boxer>[0], noise = 0.02) {
  const b = M.createBody(), r = E.rng(9), punches: Punch[] = [], dodges: { t: number; duck: number; lean: number }[] = [];
  for (let t = 0; t < secs; t += 1 / fps) {
    const o = at(t), u = o?.unit ?? 110;
    M.update(b, boxer(o).map((p) => ({ ...p, x: p.x + (r() - 0.5) * noise * 2 * u, y: p.y + (r() - 0.5) * noise * 2 * u })), t);
    punches.push(...M.takeEvents(b));
    dodges.push({ t, ...M.dodge(b) });
  }
  return { b, punches, dodges };
}

describe('Paws Up moves', () => {
  it('counts each punch once, for the right hand, on slow and fast cameras, small and tall, from a guard or from hanging arms', () => {
    for (const fps of [12, 15, 30, 60]) for (const unit of [60, 110, 160]) for (const hang of [false, true]) {
      const { punches } = film(5, fps, (t) => ({ unit, hang, L: bump(t, 1, 0.18, 0.05, 0.24) + bump(t, 2.4, 0.18, 0.05, 0.24), R: bump(t, 1.7, 0.18, 0.05, 0.24) + bump(t, 2.8, 0.18, 0.05, 0.24) }));
      expect(punches.map((p) => p.hand).join(''), `${fps} a second, ${unit} px, ${hang ? 'hanging' : 'guard'}`).toBe('LRLR');
      for (const [i, at] of [1, 1.7, 2.4, 2.8].entries()) expect(punches[i].t - at).toBeLessThan(0.27);
    }
  });

  it('takes no notice of a child who stands, sways or hops', () => {
    expect(film(12, 30, (t) => ({ lean: Math.sin(t * 2) * 0.06, down: -Math.abs(Math.sin(t * 5)) * 0.12 }), 0.03).punches).toHaveLength(0);
    const hop = film(8, 30, (t) => ({ down: -Math.max(0, Math.sin(t * 6)) * 0.3 }));
    expect(hop.dodges.filter((d) => d.t > 1 && (d.duck > 1 || Math.abs(d.lean) > 1)).length).toBeLessThan(4);
  });

  it('sees a duck and a lean to either side, equally for a small child and a tall one', () => {
    for (const unit of [55, 110, 165]) {
      const { dodges } = film(8, 20, (t) => ({ unit, down: bump(t, 2, 0.25, 0.4, 0.3) * 0.6, lean: bump(t, 4, 0.25, 0.4, 0.3) * 0.45 - bump(t, 6, 0.25, 0.4, 0.3) * 0.45 }));
      const at = (a: number) => dodges.filter((d) => d.t > a + 0.2 && d.t < a + 0.6);
      expect(Math.max(...at(2).map((d) => d.duck)), `${unit}`).toBeGreaterThan(1);
      expect(Math.max(...at(4).map((d) => d.lean))).toBeGreaterThan(1);
      expect(Math.min(...at(6).map((d) => d.lean))).toBeLessThan(-1);
      expect(dodges.filter((d) => (d.t > 1 && d.t < 1.9) || (d.t > 3.2 && d.t < 3.9)).every((d) => d.duck < 1 && Math.abs(d.lean) < 1)).toBe(true);
    }
  });

  it('nobody can win by staying down: a crouch becomes the new way of standing', () => {
    const { dodges } = film(9, 20, (t) => ({ down: t > 1.5 ? 0.6 : 0 }));
    expect(dodges.find((d) => d.t > 2)!.duck).toBeGreaterThan(1);
    expect(dodges[dodges.length - 1].duck).toBeLessThan(0.3);
  });

  it('sends a child who is too close back, and spots a second person beside them', () => {
    const at = (unit: number, cx = 480) => film(2, 20, () => ({ unit, cx })).b;
    const view = { x0: 0, y0: 0, x1: 960, y1: 720 };
    expect(M.spot(at(130), view, 720)).toBe('good');
    expect(M.spot(at(200), view, 720)).toBe('back');
    expect(M.spot(at(130, 90), view, 720)).toBe('right');
    expect([130, 205, 240].map((u) => M.tooNear(at(u), 720))).toEqual([0, 1, 2]);
    const me = at(120, 300), strip = M.beside(me, 1, 960)!;
    expect(strip.from).toBeGreaterThan(300 + 120);
    expect(M.someone(boxer({ unit: 115, cx: 620 }), me)).toBe(true);
    expect(M.someone(boxer({ unit: 40, cx: 620 }), me)).toBe(false); // far behind
    expect(M.someone(boxer({ unit: 115, cx: 620 }).map((p) => ({ ...p, score: 0.2 })), me)).toBe(false);
    expect(M.beside(at(120, 130), -1, 960)).toBeNull();
  });
});

/** Boxes a fight. dodge: how often the child gets out of the way, right: how often the right way, rate: punches a second. */
interface Kid { dodge: number; right: number; rate: number; late?: number }
function box(foe: Foe, seed: number, k: Kid, ease = 0) {
  const s = E.createFight({ foe, seed, ease, learned: { any: 3, duck: 3, lean: 3 } }), r = E.rng(seed * 17 + 3), seen: Ev[] = [];
  let next = 0, hand = 'L', plan: { from: number; to: number; duck: boolean } | null = null;
  while (!s.over && s.t < 900) {
    E.tick(s, 1 / 60);
    for (const e of E.drain(s)) {
      seen.push(e);
      if (e.type === 'wind' && r() < k.dodge) { const at = Math.max(s.t + 0.35, s.act.t1 - 0.12 + (r() - 0.5) * 0.24); plan = { from: at, to: at + 0.55, duck: (e.dodge === 'duck') === (r() < k.right) }; }
    }
    const on = plan && s.t > plan.from && s.t < plan.to;
    E.body(s, { t: s.t, duck: on && plan!.duck ? 1.3 : 0, lean: on && !plan!.duck ? 1.3 : 0 });
    if (s.phase === 'fight' && !on && s.t > next) { hand = hand === 'L' ? 'R' : 'L'; E.punch(s, { t: s.t, hand }); next = s.t + (0.7 + 0.6 * r()) / k.rate; }
  }
  return { s, seen };
}
const seeds = Array.from({ length: 24 }, (_, i) => i + 1);
const GOOD: Kid = { dodge: 0.95, right: 0.96, rate: 2.2 }, LEARNING: Kid = { dodge: 0.62, right: 0.72, rate: 1.6 };
const wins = (foe: Foe, k: Kid, ease = 0) => seeds.filter((n) => box(foe, n, k, ease).s.won).length / seeds.length;

describe('Paws Up fights', () => {
  it('has six stages, each with a different animal and quicker than the one before', () => {
    expect(E.FOES).toHaveLength(6);
    expect(new Set(E.FOES.map((f) => f.id)).size).toBe(6);
    for (let i = 1; i < 6; i++) expect(E.FOES[i].wind).toBeLessThan(E.FOES[i - 1].wind);
  });

  it('gets harder from stage to stage, and a child who boxes well can win them all', () => {
    const rates = E.FOES.map((f) => wins(f, LEARNING));
    expect(rates[0]).toBe(1);
    expect(rates[5]).toBeLessThan(0.25);
    for (let i = 1; i < 6; i++) expect(rates[i], E.FOES[i].name).toBeLessThanOrEqual(rates[i - 1] + 0.05);
    for (const f of E.FOES) expect(wins(f, GOOD), f.name).toBeGreaterThan(0.85);
  });

  it('can not be won by waving the arms about, from the third animal on, nor by standing still, ever', () => {
    for (const f of E.FOES.slice(2)) expect(wins(f, { dodge: 0, right: 1, rate: 3 }), f.name).toBe(0);
    for (const f of E.FOES) expect(wins(f, { dodge: 0, right: 1, rate: 0.01 }), f.name).toBe(0);
  });

  it('goes easier on a child who has lost, and back to normal after a win', () => {
    const f = E.FOES[3];
    expect(wins(f, LEARNING, 1)).toBeGreaterThan(wins(f, LEARNING) + 0.3);
    const lost = box(E.FOES[5], 2, { dodge: 0, right: 1, rate: 1 }).s, won = box(E.FOES[0], 2, GOOD).s;
    expect(E.nextEase(lost, 0)).toBeGreaterThan(0.2);
    expect(E.nextEase(won, 0.4)).toBe(0);
    expect(E.stars(won)).toBe(3);
    expect(E.stars(lost)).toBe(0);
  });

  it('takes two rounds to win, and a round ends with a fall or with the clock', () => {
    for (const f of E.FOES) for (const n of [1, 2, 3]) {
      const { s, seen } = box(f, n, GOOD);
      expect(s.over).toBe(true);
      expect(Math.max(s.you.wins, s.them.wins)).toBe(2);
      expect(seen.filter((e) => e.type === 'roundOver')).toHaveLength(s.you.wins + s.them.wins);
      expect(s.t).toBeLessThan(260);
    }
    const slow = box(E.FOES[0], 4, { dodge: 1, right: 1, rate: 0.2 });
    expect(slow.seen.some((e) => e.type === 'roundOver' && e.why === 'time')).toBe(true);
  });

  /** Between two attacks, with nothing covered. */
  function between(foe: Foe, seed: number, ease = 0) {
    const s = E.createFight({ foe, seed, ease });
    while (s.phase !== 'fight') E.tick(s, 1 / 60);
    s.act = { kind: 'ready', t0: s.t, t1: s.t + 9, guard: '', felt: 0 } as never;
    return s;
  }
  const slips = (foe: Foe, ease = 0) => seeds.filter((n) => E.punch(between(foe, n * 31, ease), { t: 0, hand: 'L' }) === 'slipped').length;

  it('has nimble animals: they slip punches, and more so from stage to stage', () => {
    for (let i = 1; i < 6; i++) expect(E.FOES[i].slip).toBeGreaterThan(E.FOES[i - 1].slip);
    expect(slips(E.FOES[5])).toBeGreaterThan(slips(E.FOES[0]));
    expect(slips(E.FOES[5], 1)).toBeLessThan(slips(E.FOES[5]));
    const s = between(E.FOES[5], 31 * seeds.find((n) => E.punch(between(E.FOES[5], n * 31), { t: 0, hand: 'L' }) === 'slipped')!), power = s.them.power;
    expect([E.punch(s, { t: s.t, hand: 'L' }), E.punch(s, { t: s.t, hand: 'R' })]).toEqual(['slipped', 'slipped']);
    expect(s.them.power).toBe(power);
    // one who has just missed is dizzy, and a super punch finds everybody
    s.act = { kind: 'open', t0: s.t, t1: s.t + 9 };
    for (let i = 0; i < 12; i++) expect(E.punch(s, { t: s.t, hand: 'L' })).toBe('open');
    for (const n of seeds) { const q = between(E.FOES[5], n); q.charged = true; expect(E.punch(q, { t: q.t, hand: 'L' })).toBe('super'); }
  });

  it('lets only so many punches land before it hops away and answers', () => {
    for (const foe of E.FOES) {
      const s = between(foe, 5);
      let landed = 0;
      for (let i = 0; i < 200 && s.act.kind === 'ready'; i++) { if (E.punch(s, { t: s.t, hand: 'L' }) === 'hit') landed++; for (let k = 0; k < 24 && s.act.kind === 'ready'; k++) E.tick(s, 1 / 60); if (s.act.kind === 'ready') s.act.t1 = s.t + 9; }
      expect([landed, s.act.kind], foe.name).toEqual([foe.nerve, 'dance']);
      expect(E.punch(s, { t: s.t, hand: 'R' })).toBe('slipped');
      while (s.act.kind === 'dance') E.tick(s, 1 / 60);
      expect(s.act.kind).toBe('wind');
    }
  });

  it('always gives time to dodge, and gets quicker for a child who keeps winning with three stars', () => {
    const f = E.FOES[5], best = box(E.FOES[0], 2, GOOD).s;
    let e = 0;
    for (let i = 0; i < 6; i++) e = E.nextEase(best, e);
    expect(e).toBe(-0.75);
    for (const n of seeds) { const s = E.createFight({ foe: f, seed: n, ease: e, learned: { any: 1, duck: 1, lean: 1 } }); let was: Act | null = null; while (!s.over && s.t < 60) { E.tick(s, 1 / 60); if (s.act?.kind === 'wind' && s.act !== was) { was = s.act; expect(was.t1 - was.t0).toBeGreaterThan(0.65); } } }
    expect(wins(f, GOOD, e)).toBeGreaterThan(0.8);
    expect(E.nextEase(box(f, 2, { dodge: 0, right: 1, rate: 1 }).s, e)).toBeGreaterThan(0.2); // and gentle again after a defeat
  });

  /** A fight that is about to be hit by the given kind of punch. */
  function facing(dodge: string) {
    for (let n = 1; n < 80; n++) {
      const s = E.createFight({ foe: E.FOES[5], seed: n, learned: { any: 1, duck: 1, lean: 1 } });
      while (s.t < 12 && !(s.act?.kind === 'wind' && s.act.dodge === dodge)) E.tick(s, 1 / 60);
      if (s.act?.dodge === dodge) { Object.assign(s.tally, { taken: 0, dodged: 0, grazed: 0 }); s.you.power = 100; return s; }
    }
    throw new Error(dodge);
  }
  const meet = (s: Fight, duck: number, lean: number) => { while (s.act.kind === 'wind') E.tick(s, 1 / 60); for (let i = 0; i < 40 && s.act.kind === 'strike'; i++) { E.body(s, { t: s.t, duck, lean }); E.tick(s, 1 / 60); } return s; };

  it('ducking really dodges a hook and leaning really dodges a slam, but not the other way round', () => {
    expect(meet(facing('duck'), 1.2, 0).tally).toMatchObject({ dodged: 1, taken: 0 });
    expect(meet(facing('duck'), 0, 1.2).tally).toMatchObject({ dodged: 0, taken: 1 });
    expect(meet(facing('lean'), 0, -1.2).tally).toMatchObject({ dodged: 1, taken: 0 });
    expect(meet(facing('lean'), 1.2, 0).tally).toMatchObject({ dodged: 0, taken: 1 });
    for (const [d, l] of [[1.2, 0], [0, 1.2], [0, -1.2]]) expect(meet(facing('any'), d, l).tally.dodged).toBe(1);
    const near = meet(facing('duck'), 0.8, 0), full = meet(facing('duck'), 0, 0);
    expect(near.tally.grazed).toBe(1);
    expect(near.you.power).toBeGreaterThan(full.you.power);
  });

  it('gives a late camera time: a dodge seen a third of a second later still counts', () => {
    const s = facing('duck');
    s.wait = 0.4;
    while (s.act.kind === 'wind') E.tick(s, 1 / 60);
    const hit = s.t + 0.13;
    while (s.t < hit + 0.33) E.tick(s, 1 / 60);
    E.body(s, { t: hit, duck: 1.2, lean: 0 });
    E.tick(s, 1 / 60);
    expect(s.tally).toMatchObject({ dodged: 1, taken: 0 });
  });

  it('waits for a child who has never dodged this kind of punch', () => {
    const s = E.createFight({ foe: E.FOES[0], seed: 3 });
    while (s.act?.kind !== 'wind') E.tick(s, 1 / 60);
    const due = s.act.t1;
    while (s.act.kind === 'wind') E.tick(s, 1 / 60);
    expect(s.t).toBeGreaterThan(due + 2);
  });

  it('looks more and more hurt, falls when the power is gone, and gets up with a plaster on', () => {
    const s = E.createFight({ foe: E.FOES[0], seed: 1 });
    expect([100, 75, 55, 35, 15].map((power) => E.hurtOf({ power, down: false, scars: 0, wins: 0 }))).toEqual([0, 1, 2, 3, 4]);
    while (s.phase !== 'fight') E.tick(s, 1 / 60);
    s.you.power = 1;
    s.learned = { any: 1, duck: 1, lean: 1 } as never;
    while (s.phase === 'fight') E.tick(s, 1 / 60);
    expect([s.phase, s.you.down, E.hurtOf(s.you)]).toEqual(['down', true, 5]);
    while (s.phase !== 'bell') E.tick(s, 1 / 60);
    expect([s.round, s.them.wins, s.you.power, s.you.down]).toEqual([2, 1, 100, false]);
    expect(E.hurtOf(s.you)).toBeGreaterThan(0);
  });

  it('charges a super punch with three dodges in a row, and a guard stops everything else', () => {
    const s = E.createFight({ foe: E.FOES[5], seed: 2 });
    while (s.phase !== 'fight') E.tick(s, 1 / 60);
    s.act = { kind: 'ready', t0: s.t, t1: s.t + 9, guard: 'both' };
    s.foe = { ...s.foe, slip: 0 };
    expect(E.punch(s, { t: s.t, hand: 'L' })).toBe('blocked');
    s.act.guard = 'L';
    expect([E.punch(s, { t: s.t, hand: 'L' }), E.punch(s, { t: s.t, hand: 'R' })]).toEqual(['blocked', 'hit']);
    s.act.guard = 'both';
    s.charged = true;
    expect(E.punch(s, { t: s.t, hand: 'L' })).toBe('super');
    expect(s.act.kind).toBe('open');
    expect(seeds.reduce((n, i) => n + box(E.FOES[2], i, GOOD).s.tally.supers, 0)).toBeGreaterThan(20);
  });

  it('a punch that was on its way when play stopped never lands', () => {
    const s = facing('lean');
    while (s.act.kind === 'wind') E.tick(s, 1 / 60);
    E.settleDown(s);
    for (let i = 0; i < 60; i++) E.tick(s, 1 / 60);
    expect(s.you.power).toBe(100);
  });
});

describe('Paws Up page', () => {
  const html = read('index.html');
  it('is on the list of games, and free', () => {
    const g = GAMES.find((q) => q.id === 'pawsup')!;
    expect(g.embedSrc).toBe('/paws-up/index.html');
    expect(usesPlayTime(g)).toBe(false);
  });

  it('gives every opponent a ring of their own', () => {
    const rings = read('ring.js'), art = read('boxers.js'), tunes = read('sound.js');
    for (const f of E.FOES) { for (const code of [rings, tunes]) expect(code).toContain(`'${f.place}'`); expect(art).toContain(`A.${f.id} =`); }
  });

  it('loads everything from this site and never records or sends the camera picture', () => {
    for (const src of [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1])) expect(src).toMatch(/^\/(paws-up\/|fizzquake\/tracker\.js$)/);
    for (const f of readdirSync(DIR).filter((n) => n.endsWith('.js'))) {
      const code = read(f);
      expect(code, f).not.toMatch(/https?:\/\//);
      expect(code, f).not.toMatch(/MediaRecorder|toDataURL|toBlob|sendBeacon|XMLHttpRequest|WebSocket|RTCPeer|fetch\(/);
    }
    expect(read('game.js')).toContain('audio: false');
    expect(readFileSync(resolve(__dirname, '../src/components/EmbeddedGame.tsx'), 'utf8')).toContain('camera');
  });

  it('shares the body tracker with Fizzquake instead of carrying its own copy', () => {
    for (const f of ['tracker.js', 'vendor/tf.js', 'vendor/movenet.json', 'vendor/movenet.bin']) expect(statSync(resolve(DIR, '../fizzquake', f)).size).toBeGreaterThan(1000);
    expect(readdirSync(DIR).reduce((n, f) => n + statSync(resolve(DIR, f)).size, 0)).toBeLessThan(300e3);
  });
});
