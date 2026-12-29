import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES, usesPlayTime } from '../src/lib/games';

const DIR = resolve(__dirname, '../public/run-hop-bop');
const read = (f: string) => readFileSync(resolve(DIR, f), 'utf8');

interface P2 { x: number; y: number }
interface Point extends P2 { score: number }
interface Move { type: string; hand?: 'L' | 'R'; side?: string; t: number }
interface Body { seen: boolean; unit: number; size: number; anchor: P2; cadence: number; feetSeen: boolean; inAir: boolean }
interface Hero { x: number; h: number; vx: number; ground: boolean; hang: number; teeter: boolean; jumps: number }
interface Foe { x: number; hp: number; act: string; at: number; until: number; alive: boolean; big: boolean; fightT: number }
interface Vent { x: number; h: number; off: number }
interface Level { goal: number; gaps: { x0: number; x1: number }[]; foes: unknown[]; ground: { x0: number; x1: number; h: number }[]; pads: { x: number; w: number }[]; bells: P2[]; place: string; vents: Vent[] }
interface State { t: number; lag: number; phase: string; over?: boolean; hero: Hero; hearts: number; lost: number; stars: number; fight: number; foes: Foe[]; lv: Level; bridges: { on: boolean }[]; tally: { jumps: number; falls: number; punches: number }; flag: number; got: number; total: number }
interface Ahead { what: string; x: number; w: number; d: number; v: number; vent: Vent }
interface View { x0: number; y0: number; x1: number; y1: number }
interface Bop {
  BopMoves: {
    NEAR: { start: number; nudge: number; stop: number }; createBody(): Body; update(b: Body, pts: Point[], t: number): Body; takeEvents(b: Body): Move[];
    spot(b: Body, v: View, tall: number): string; tooNear(b: Body, tall: number): number; beside(b: Body, side: number, w: number): { from: number; to: number } | null; someone(pts: Point[], b: Body): boolean;
  };
  BopEngine: {
    STAGES: { name: string; place: string; map: string }[]; VENT: { on: number; off: number; w: number }; PHYS: { hang: number }; speedOf(c: number): number; gaitOf(v: number): string; build(n: number): Level;
    createState(n: number, o?: { lag?: number; flag?: number; easy?: number }): State; tick(s: State, dt: number): void; legs(s: State, c: number): void; jump(s: State): boolean; punch(s: State, hand: string): string;
    drain(s: State): { type: string; why?: string }[]; ahead(s: State): Ahead[]; ventPhase(s: State, v: Vent): number;
  };
}
const win = {} as Bop;
for (const f of ['moves.js', 'engine.js']) new Function('window', read(f))(win);
const { BopMoves: M, BopEngine: E } = win;

/**
 * A made-up child in front of the camera, in torsos from the middle of the shoulders. up: how far the whole
 * body is off the ground, L and R: how far each foot is lifted, armL and armR: 0 hanging or swinging, 1 punched out.
 */
interface Pose { up?: number; L?: number; R?: number; armL?: number; armR?: number; swing?: number; down?: number; lean?: number; unit?: number; feet?: number; wave?: number }
function child(o: Pose = {}): Point[] {
  const u = o.unit ?? 105, up = (o.up ?? 0) - (o.down ?? 0), s = o.swing ?? 0;
  const p = (x: number, y: number, score = 0.7): Point => ({ x: 480 + (x + (o.lean ?? 0) * Math.max(0, 1 - y)) * u, y: 210 + (y - up) * u, score });
  const leg = (side: number, lift: number): [Point, Point] => { const f = lift + (o.up ?? 0); return [{ ...p(side * 0.27, 1.75), y: 210 + (1.75 - lift * 0.5 - (o.up ?? 0) + (o.down ?? 0) * 0.45) * u }, { ...p(side * 0.28, 2.5, o.feet ?? 0.7), y: 210 + (2.5 - f) * u }]; };
  const arm = (side: number, k: number, sw: number): [Point, Point] => {
    if (o.wave) return [p(side * 0.75, -0.25), p(side * (0.85 + 0.2 * Math.sin(o.wave)), -0.8)];
    const e = { x: side * (0.52 - 0.1 * k), y: 0.56 - 0.42 * k - 0.05 * Math.abs(sw) }, h = { x: side * (0.4 - 0.2 * k), y: 0.5 - 0.28 * sw * (1 - k) - 0.58 * k };
    return [p(e.x, e.y), p(h.x, h.y)];
  };
  const [eL, wL] = arm(-1, o.armL ?? 0, s), [eR, wR] = arm(1, o.armR ?? 0, -s), [kL, aL] = leg(-1, o.L ?? 0), [kR, aR] = leg(1, o.R ?? 0);
  return [p(0, -0.62), p(-0.1, -0.7), p(0.1, -0.7), p(-0.2, -0.65), p(0.2, -0.65), p(-0.36, 0), p(0.36, 0), eL, eR, wL, wR, p(-0.24, 1), p(0.24, 1), kL, kR, aL, aR];
}
let salt = 1;
const shiver = (k = 0.025) => { salt = (salt * 16807) % 2147483647; return (salt / 2147483647 - 0.5) * 2 * k * 105; };
/** Plays a body through the tracker's eyes. Answers every move seen and the cadence at each moment. */
function watch(secs: number, pose: (t: number) => Pose, fps = 30) {
  const b = M.createBody(), moves: Move[] = [], pace: [number, number][] = [];
  for (let t = 0; t < secs; t += 1 / fps) {
    M.update(b, child(pose(t)).map((q) => ({ ...q, x: q.x + shiver(), y: q.y + shiver() })), t);
    moves.push(...M.takeEvents(b));
    pace.push([t, b.cadence]);
  }
  return { b, moves, pace, count: (type: string) => moves.filter((m) => m.type === type).length, at: (t: number) => pace.filter(([q]) => Math.abs(q - t) < 0.5).map(([, c]) => c).sort((p, q) => p - q)[Math.floor(fps * 0.4)] };
}
const jog = (t: number, cad: number, lift = 0.28): Pose => { const s = Math.sin(t * Math.PI * cad); return { L: Math.max(0, s) * lift, R: Math.max(0, -s) * lift, up: 0.07 * Math.cos(t * Math.PI * cad) ** 2, swing: s }; };
const hop = (t: number, at: number, high = 0.45): Pose => { const q = t - at, fly = 2 * Math.sqrt((2 * high) / 25); if (q < -0.24 || q > fly + 0.2) return {}; if (q < 0) return { down: 0.28 * Math.sin((Math.PI * (q + 0.24)) / 0.24) }; if (q > fly) return { down: 0.2 * Math.sin((Math.PI * (q - fly)) / 0.2) }; return { up: Math.sqrt(2 * high * 25) * q - 12.5 * q * q }; };
const fist = (t: number, at: number) => { const q = t - at; return q < 0 || q > 0.45 ? 0 : q < 0.18 ? q / 0.18 : q < 0.24 ? 1 : 1 - (q - 0.24) / 0.21; };

describe('Run Hop Bop: what the camera makes of a child', () => {
  it('reads slow jogging as slow and running as fast, at any camera speed', () => {
    for (const fps of [30, 15, 10]) for (const cad of [1.6, 2.6, 4.2]) {
      const w = watch(6, (t) => (t < 1 ? {} : jog(t, cad)), fps);
      expect(w.at(4.5), `${cad} steps a second at ${fps} pictures`).toBeGreaterThan(cad * 0.8);
      expect(w.at(4.5), `${cad} steps a second at ${fps} pictures`).toBeLessThan(cad * 1.25);
    }
    expect(['still', 'walk', 'jog', 'run']).toEqual([0, 1.6, 2.8, 4.3].map((c) => E.gaitOf(E.speedOf(c))));
  });
  it('stops soon after the legs do', () => {
    const w = watch(6, (t) => (t < 1 || t > 4 ? {} : jog(t, 3)));
    expect(w.pace.filter(([t]) => t > 4.7).every(([, c]) => c === 0)).toBe(true);
  });
  it('takes no step, jump or punch from a child who stands, sways, bends down, waves or walks up closer', () => {
    const idle: Record<string, (t: number) => Pose> = {
      stands: () => ({}), sways: (t) => ({ lean: 0.25 * Math.sin(t * 2.4) }), bends: (t) => ({ down: 0.35 * Math.max(0, Math.sin(t * 1.8)) }),
      waves: (t) => (t < 1 ? {} : { wave: t * 9 }), nears: (t) => ({ unit: 90 + t * 5 }),
    };
    for (const [name, pose] of Object.entries(idle)) for (const fps of [30, 12]) {
      const w = watch(7, pose, fps);
      expect([w.count('jump'), Math.max(...w.pace.map(([, c]) => c))], `${name} at ${fps}`).toEqual([0, 0]);
      if (name !== 'waves') expect(w.count('punch'), `${name} at ${fps}`).toBe(0);
    }
  });
  it('jogging and running set off no jump and no punch, even with a lot of bounce and swinging arms', () => {
    for (const fps of [30, 12]) for (const cad of [1.6, 2.8, 4.4]) {
      const w = watch(9, (t) => (t < 1 ? {} : { ...jog(t, cad, 0.35), up: 0.13 * Math.cos(t * Math.PI * cad) ** 2 }), fps);
      expect([w.count('jump'), w.count('punch')], `${cad} at ${fps}`).toEqual([0, 0]);
    }
  });
  it('sees every real jump, standing or out of a run, once, and takes no step or punch from it', () => {
    for (const fps of [30, 12]) {
      const still = watch(9, (t) => hop(t, Math.round((t - 1.5) / 1.5) * 1.5 + 1.5, 0.35), fps);
      expect(still.count('jump')).toBeGreaterThanOrEqual(5);
      expect(still.count('jump')).toBeLessThanOrEqual(6);
      expect([still.count('punch'), Math.max(...still.pace.map(([, c]) => c))]).toEqual([0, 0]);
      const run = watch(5, (t) => (t > 2.7 && t < 3.6 ? hop(t, 3) : t < 0.8 ? {} : jog(t, 3)), fps);
      expect(run.moves.filter((m) => m.type === 'jump').map((m) => m.t > 3 && m.t < 3.25)).toEqual([true]);
    }
  });
  it('sees punches from a child who stands, and takes no step or jump from them', () => {
    const at = [1.5, 2.1, 2.6, 3.1, 3.7, 4.2];
    const w = watch(5.5, (t) => ({ armL: Math.max(...at.filter((_, i) => i % 2).map((q) => fist(t, q))), armR: Math.max(...at.filter((_, i) => !(i % 2)).map((q) => fist(t, q))) }));
    expect(w.moves.filter((m) => m.type === 'punch').map((m) => m.hand)).toEqual(['R', 'L', 'R', 'L', 'R', 'L']);
    expect([w.count('jump'), Math.max(...w.pace.map(([, c]) => c))]).toEqual([0, 0]);
  });
  it('asks for a spot where the feet show, and stops a child who comes too near', () => {
    const view = { x0: 0, y0: 0, x1: 960, y1: 540 };
    const spot = (o: Pose) => { const b = M.createBody(); for (let i = 0; i < 40; i++) M.update(b, child(o), i / 30); return [M.spot(b, view, 540), M.tooNear(b, 540)]; };
    expect(spot({})).toEqual(['good', 0]);
    expect(spot({ unit: 30 })).toEqual(['closer', 0]);
    expect(spot({ unit: 170 })).toEqual(['back', 2]);
    expect(spot({ feet: 0.05 })).toEqual(['feet', 0]);
    expect(spot({ unit: 150 })[1]).toBe(1);
  });
});

/** Plays a stage with the three moves only, each a little late as the camera is. */
function play(n: number, o: { jumps?: boolean; punches?: boolean; legs?: number; lag?: number; secs?: number } = {}) {
  const lag = o.lag ?? 0.2, s = E.createState(n, { lag }), late: { at: number; go: () => void }[] = [], log: string[] = [];
  let hopAt = -9, fistAt = 0, stamped = -1;
  const send = (go: () => void) => late.push({ at: s.t + lag, go });
  while (!s.over && s.t < (o.secs ?? 300)) {
    const p = s.hero, list = E.ahead(s), v = Math.max(1.5, p.vx);
    let c = o.legs ?? 3;
    if (s.fight >= 0) {
      const f = s.foes[s.fight];
      if (f.act === 'lift') { if (o.jumps !== false && f.until - s.t < 0.3 && stamped !== f.at) { stamped = f.at; send(() => E.jump(s)); } } else if (o.punches !== false && s.t > fistAt && s.t - f.fightT > 0.4) { const hand = Math.round(s.t * 2) % 2 ? 'L' : 'R'; send(() => E.punch(s, hand)); fistAt = s.t + 0.5; }
    } else if (s.phase === 'gong' && s.t > fistAt) { send(() => E.punch(s, 'R')); fistAt = s.t + 1; } else if (o.legs === undefined) {
      const spout = list.find((a) => a.what === 'vent');
      if (spout && spout.d < 2.4 && spout.d > 0.4 && E.VENT.off - E.ventPhase(s, spout.vent) < 1.6) c = 0;
      if (list.some((a) => (a.what === 'gap' && a.w > 3 && a.d < 7) || (a.what === 'bridge' && a.d < 3))) c = c && 4.4;
    }
    const next = list.find((a) => ['gap', 'block', 'step', 'roller'].includes(a.what) && a.d > -0.3);
    if (o.jumps !== false && next && s.fight < 0 && p.ground && s.t - hopAt > 0.8) {
      const lead = next.what === 'gap' ? 0.45 : next.what === 'roller' ? 1.7 : 1.1, closing = v + (next.what === 'roller' ? next.v : 0);
      if ((next.d - lead) / closing < lag) { hopAt = s.t; send(() => E.jump(s)); }
    }
    const want = s.phase === 'play' && s.t - hopAt > 0.7 + lag ? c : 0;
    send(() => E.legs(s, want));
    while (late.length && late[0].at <= s.t) late.shift()!.go();
    E.tick(s, 1 / 60);
    log.push(...E.drain(s).map((e) => (e.why ? `${e.type}:${e.why}` : e.type)));
  }
  return { s, log };
}

describe('Run Hop Bop: the rules', () => {
  it('has ten stages, each in a scenery of its own, longer and with more to do as they go', () => {
    expect(E.STAGES).toHaveLength(10);
    expect(new Set(E.STAGES.map((s) => s.place)).size).toBe(10);
    const lv = E.STAGES.map((_, i) => E.build(i + 1));
    for (const l of lv) { expect(l.gaps.length).toBeGreaterThanOrEqual(6); expect(l.foes.length).toBeGreaterThanOrEqual(2); }
    expect(lv[9].goal).toBeGreaterThan(lv[0].goal * 1.8);
    expect(Math.max(...lv[9].gaps.map((g) => g.x1 - g.x0))).toBeGreaterThan(Math.max(...lv[0].gaps.map((g) => g.x1 - g.x0)));
  });
  it('can be finished in every stage by jogging, jumping and punching, with a quick camera or a slow one', () => {
    for (let n = 1; n <= 10; n++) for (const lag of [0.1, 0.3]) {
      const { s, log } = play(n, { lag });
      expect(s.phase, `stage ${n}, camera ${lag} late: ${log.filter((e) => e.startsWith('ouch'))}`).toBe('won');
      expect(s.stars).toBeGreaterThanOrEqual(2);
    }
  });
  it('moves the hero only while the child jogs, and faster when they run', () => {
    const go = (c: number) => { const s = E.createState(1); E.legs(s, c); for (let i = 0; i < 90; i++) E.tick(s, 1 / 60); return s.hero.x - s.lv.gaps[0].x0 * 0 - E.createState(1).hero.x; };
    expect(go(0)).toBe(0);
    expect(go(1.6)).toBeGreaterThan(2);
    expect(go(4.4)).toBeGreaterThan(go(1.6) * 2);
  });
  it('drops a child who runs over a gap without jumping, and lets nobody through a stage without jumps', () => {
    for (let n = 1; n <= 10; n++) for (const lag of [0.1, 0.4]) {
      const { s } = play(n, { jumps: false, secs: 90, lag });
      expect(s.phase, `stage ${n}`).not.toBe('won');
      expect(s.hero.x, `stage ${n}`).toBeLessThan(s.lv.goal * 0.3);
      // every single gap, taken at full speed
      const lv = E.build(n);
      for (const g of lv.gaps) {
        const q = E.createState(n, { lag });
        q.foes = []; Object.assign(q.hero, { x: g.x0 - 1.2, h: lv.ground.find((e) => Math.abs(e.x1 - g.x0) < 0.01)!.h, vx: 6 });
        E.legs(q, 5);
        for (let i = 0; i < 150 && q.phase === 'play'; i++) E.tick(q, 1 / 60);
        expect(q.phase, `stage ${n}, gap at ${g.x0.toFixed(0)}`).toBe('fallen');
      }
    }
  });
  it('stops at the edge when the legs stop, and a jump from there gets over a small gap', () => {
    const s = E.createState(1), edge = s.lv.gaps[0].x0;
    E.legs(s, 3);
    while (s.hero.x < edge - 0.35) E.tick(s, 1 / 60);
    E.legs(s, 0);
    for (let i = 0; i < 120; i++) E.tick(s, 1 / 60);
    expect([s.hero.ground, s.hero.teeter, s.lost]).toEqual([true, true, 0]);
    E.jump(s);
    for (let i = 0; i < 70; i++) E.tick(s, 1 / 60);
    expect(s.hero.ground && s.hero.x > s.lv.gaps[0].x1).toBe(true);
    expect(s.lost).toBe(0);
  });
  it('still takes a jump that comes a moment after the edge, as late as the camera is', () => {
    for (const lag of [0.1, 0.25, 0.4]) {
      const s = E.createState(1, { lag }), edge = s.lv.gaps[0].x0;
      E.legs(s, 3);
      while (s.hero.x < edge + 0.2) E.tick(s, 1 / 60);
      for (let t = 0; t < lag; t += 1 / 60) E.tick(s, 1 / 60);
      expect(E.jump(s)).toBe(true);
      E.legs(s, 0);
      for (let i = 0; i < 70; i++) E.tick(s, 1 / 60);
      expect([s.hero.ground, s.lost], `camera ${lag} late`).toEqual([true, 0]);
    }
  });
  it('lets nobody past a Snaggle without boxing', () => {
    const { s } = play(1, { punches: false, secs: 200 });
    expect(s.phase).toBe('out');
    expect(s.hero.x).toBeLessThan(s.foes[0].x);
  });
  it('goes on from the last flag after running out of hearts, for one star', () => {
    const s = E.createState(2, { flag: 0 });
    expect(s.hearts).toBe(3);
    expect(s.hero.x).toBeGreaterThan(s.lv.goal * 0.35);
  });
});

describe('Run Hop Bop on the site', () => {
  const files = readdirSync(DIR);
  it('is a free camera game', () => {
    const game = GAMES.find((g) => g.id === 'runhopbop')!;
    expect(game.shelf).toBe('camera');
    expect(usesPlayTime(game)).toBe(false);
  });
  it('never sends, saves or records the camera picture, and loads nothing from other sites', () => {
    for (const f of files.filter((q) => /\.(js|html)$/.test(q))) {
      const text = read(f);
      expect(text, f).not.toMatch(/XMLHttpRequest|sendBeacon|WebSocket|RTCPeerConnection|MediaRecorder|toDataURL|toBlob|fetch\(|https?:\/\//);
    }
    expect(read('game.js')).toMatch(/audio: false/);
  });
  it('stays small, because the tracker is shared with Fizzquake', () => {
    expect(files.reduce((n, f) => n + statSync(resolve(DIR, f)).size, 0)).toBeLessThan(300 * 1024);
    for (const m of read('index.html').matchAll(/(?:src|url\()="?(\/[^")]+)/g)) expect(statSync(resolve(__dirname, '../public', `.${m[1]}`)).isFile(), m[1]).toBe(true);
  });
});
