import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES } from '../src/lib/games';

const DIR = resolve(__dirname, '../public/fizzquake');
const read = (f: string) => readFileSync(resolve(DIR, f), 'utf8');

interface Point { x: number; y: number; score: number }
interface Note { id: number; t: number; beat: number; kind: 'hand' | 'jump' | 'duck'; lane: string; state: string }
interface Body {
  seen: boolean; unit: number; size: number; arm: number; ducking: boolean; inAir: boolean; handsUpFor: number;
  anchor: { x: number; y: number }; events: { type: string }[];
}
interface State {
  chart: { beat: number; bossFrom: number; length: number; notes: Note[]; speed: { id: string } };
  notes: Note[]; over: boolean; hits: number; misses: number; score: number; combo: number; meter: number;
  moves: { swats: number; jumps: number; ducks: number; claps: number }; boss: { state: string };
}
interface View { x0: number; y0: number; x1: number; y1: number }
interface Pose { beat?: number; boss?: boolean; late?: number; clapAt?: number; handsUp?: boolean; skip?: (n: Note) => boolean }
interface Fizz {
  FizzMoves: {
    createBody(): Body; update(b: Body, pts: Point[], t: number): Body; takeEvents(b: Body): { type: string }[];
    spot(b: Body, view: View, tall?: number): string; tooNear(b: Body, tall: number): number;
    padAt(b: Body, lane: string): { x: number; y: number }; NEAR: { start: number; nudge: number; stop: number };
  };
  FizzEngine: {
    SPEEDS: Record<string, { beats: number }>; COUNT_IN: number; REST: number; LONG_REST: number;
    makeRound(speed: string, round: number, seed: number, ease: number, two?: boolean): State['chart'];
    createState(speed: string, round: number, seed: number, ease: number): State;
    sense(s: State, b: Body, e: { type: string }[], t: number): void; tick(s: State, t: number): void;
    drain(s: State): { type: string; rating?: string }[]; stars(s: State): number; nextEase(s: State, e: number): number; restAfter(r: number): number;
  };
  FizzDancer: { pose(t: number, notes: Note[], o: Pose): Point[]; place(p: Point[], x: number, y: number, u: number): Point[] };
  FizzTracker: { cropAround(p: Point[], w: number, h: number): { x: number; y: number; s: number }; wholeFrame(w: number, h: number): { x: number; y: number; s: number } };
  FizzMusic: { GROOVES: Record<string, string | number | number[][]>[] };
}
const win = {} as Fizz;
for (const f of ['tracker.js', 'moves.js', 'engine.js', 'dancer.js', 'music.js']) new Function('window', read(f))(win);
const { FizzMoves: M, FizzEngine: E, FizzDancer: D, FizzTracker: T, FizzMusic } = win;

/** A pretend child plays a whole round through the same code as a real one. */
function play(speed: string, round: number, o: { fps?: number; size?: number; still?: boolean; late?: number; claps?: boolean; skip?: boolean } = {}) {
  const s = E.createState(speed, round, 7, 0);
  const b = M.createBody();
  const seen: Record<string, number> = {};
  let clapAt: number | undefined;
  for (let t = -2; !s.over && t < 120; t += 1 / (o.fps ?? 20)) {
    if (o.claps && s.meter >= 1 && (clapAt === undefined || t > clapAt + 1)) clapAt = t + 0.4;
    const pose = o.still ? D.pose(0, [], {}) : D.pose(t, s.notes, { beat: s.chart.beat, boss: s.boss.state === 'on', late: o.late, clapAt, skip: o.skip ? (n) => n.id % 2 === 0 : undefined });
    M.update(b, D.place(pose, 320, 200, o.size ?? 70), t);
    const moves = M.takeEvents(b);
    if (t <= 0) continue;
    E.sense(s, b, moves, t);
    E.tick(s, t);
    for (const e of E.drain(s)) seen[e.type] = (seen[e.type] ?? 0) + 1;
  }
  return { s, seen };
}

describe('Fizzquake', () => {
  it('is listed as a Play game, and its frame may use the camera', () => {
    const game = GAMES.find((g) => g.id === 'fizzquake');
    expect(game?.embedSrc).toBe('/fizzquake/index.html');
    expect(game?.category).toBe('play');
    expect(readFileSync(resolve(__dirname, '../src/components/EmbeddedGame.tsx'), 'utf8')).toMatch(/allow="[^"]*camera/);
  });

  it('keeps the camera picture on the device: nothing in the game can record or send', () => {
    const own = readdirSync(DIR).filter((f) => /\.(js|html)$/.test(f));
    expect(own).toHaveLength(9);
    for (const f of own) {
      const src = read(f);
      expect(src, f).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|RTCPeer|MediaRecorder|toDataURL|toBlob|captureStream|indexedDB|FormData/);
      expect(src.match(/https?:\/\/[^\s'"]+/g) ?? [], f).toEqual([]);
    }
    // only the speed, best scores and the sound choice are remembered
    expect(read('game.js').match(/setItem\([^;]+/g)).toEqual(['setItem(KEY, JSON.stringify(save))']);
    expect(read('game.js')).toContain('audio: false');
  });

  it('has the body tracker and its model saved with the site', () => {
    for (const f of ['tf.js', 'movenet.json', 'movenet.bin', 'tfjs-backend-wasm-simd.wasm', 'LICENSE-APACHE.txt', 'CREDITS.md']) expect(statSync(resolve(DIR, 'vendor', f)).size, f).toBeGreaterThan(500);
    const model = JSON.parse(read('vendor/movenet.json'));
    expect(model.weightsManifest[0].paths).toEqual(['movenet.bin']);
    const bytes = model.weightsManifest[0].weights.reduce((n: number, w: { shape: number[]; dtype: string; quantization?: { dtype: string } }) => n + w.shape.reduce((a, c) => a * c, 1) * ({ float16: 2, uint8: 1, uint16: 2, int32: 4, float32: 4 }[w.quantization?.dtype ?? w.dtype] ?? 4), 0);
    expect(statSync(resolve(DIR, 'vendor/movenet.bin')).size).toBe(bytes);
  });

  it('lets a child who does every move pop everything, at every speed and size', () => {
    for (const speed of Object.keys(E.SPEEDS)) for (const round of [1, 2, 3, 5, 8]) for (const size of [45, 95]) {
      const { s } = play(speed, round, { size });
      const at = `${speed} round ${round} size ${size}`;
      expect(s.over, at).toBe(true);
      expect(s.hits / s.notes.length, at).toBeGreaterThan(0.93);
      expect(s.boss.state, at).toBe('popped');
      expect(E.stars(s), at).toBe(3);
    }
  });

  it('still works on a slow device and for a child who is a little late', () => {
    const { s } = play('slow', 3, { fps: 10, late: 0.22 });
    expect(s.hits / s.notes.length).toBeGreaterThan(0.85);
  });

  it('allows for pictures that are few and half a second old, and a still child still gets nothing', () => {
    expect(play('slow', 1, { fps: 4, late: 0.5 }).s.hits).toBeGreaterThan(play('slow', 1).s.notes.length * 0.85);
    expect(play('slow', 1, { fps: 4, still: true }).s.score).toBe(0);
  });

  it('gives nothing for standing still, and part of the stars for half the moves', () => {
    expect(play('mid', 4, { still: true }).s.score).toBe(0);
    const half = play('mid', 4, { skip: true }).s;
    expect(half.misses).toBeGreaterThan(8);
    expect(E.stars(half)).toBeLessThan(3);
    expect(E.nextEase(play('mid', 4, { still: true }).s, 0)).toBe(-1);
  });

  it('counts jumps and ducks once each, and a big clap clears the screen when the fizz is full', () => {
    const { s, seen } = play('mid', 3, { claps: true });
    const jumps = s.notes.filter((n) => n.kind === 'jump').length;
    const ducks = s.notes.filter((n) => n.kind === 'duck').length;
    expect(jumps + ducks).toBeGreaterThan(3);
    expect(s.moves.jumps).toBeGreaterThanOrEqual(jumps - 1);
    expect(s.moves.jumps).toBeLessThanOrEqual(jumps + 1);
    expect(Math.abs(s.moves.ducks - ducks)).toBeLessThanOrEqual(1);
    expect(seen.bigClap).toBeGreaterThan(0);
    expect(s.moves.claps).toBe(seen.bigClap);
  });

  it('leaves time to land and stand up, and brings in moves one at a time', () => {
    for (const speed of Object.keys(E.SPEEDS)) for (let round = 1; round <= 9; round++) for (let seed = 1; seed <= 12; seed++) {
      const { notes, bossFrom, length, beat } = E.makeRound(speed, round, seed, (seed % 5) - 2);
      const at = `${speed} ${round} ${seed}`;
      expect(length, at).toBeLessThan(62);
      expect(notes[0].beat, at).toBe(E.COUNT_IN);
      expect(notes.filter((n) => n.kind === 'jump').length, at).toBeGreaterThan(0);
      if (round < 3) expect(notes.some((n) => n.kind === 'duck'), at).toBe(false);
      if (round < 2) expect(notes.some((n) => n.lane[0] === 'L'), at).toBe(false);
      notes.forEach((n, i) => {
        const next = notes[i + 1];
        if (next && next.t !== n.t) expect(next.beat - n.beat, at).toBeGreaterThanOrEqual(n.kind === 'hand' ? 1 : 2);
      });
      expect(bossFrom - notes[notes.length - 1].t, at).toBeGreaterThan(1.5 * beat);
    }
  });

  it('gives a rest after every round and a longer one after every third', () => {
    expect([1, 2, 3, 4, 5, 6].map(E.restAfter)).toEqual([25, 25, 45, 25, 25, 45]);
  });

  const view = { x0: 0, y0: 0, x1: 640, y1: 480 };
  const stand = (x: number, y: number, u: number, b = M.createBody(), from = 0, o: Pose = { handsUp: true }) => {
    for (let i = 0; i < 30; i++) M.update(b, D.place(D.pose(0, [], o), x, y, u), from + i / 20);
    return b;
  };

  it('knows when the child is too near, too far or out of the picture', () => {
    expect(M.spot(M.createBody(), view)).toBe('nobody');
    expect(M.spot(stand(320, 200, 90), view)).toBe('good');
    expect(stand(320, 200, 90).handsUpFor).toBeGreaterThan(0.5);
    expect(M.spot(stand(320, 240, 140), view)).toBe('back');
    expect(M.spot(stand(320, 240, 30), view)).toBe('closer');
    expect(M.spot(stand(90, 200, 90), view)).toBe('right');
    expect(M.spot(stand(560, 200, 90), view)).toBe('left');
  });

  it('notices a child who walks up to the screen during play, and when they are back', () => {
    const b = stand(320, 200, 100);
    expect(M.tooNear(b, 480)).toBe(0);
    const levels = new Set<number>();
    // two seconds of walking forward, arms swinging
    for (let i = 0; i <= 60; i++) {
      M.update(b, D.place(D.pose(i / 20, [], { boss: true }), 320, 200 + i, 100 + i), 2 + i / 20);
      levels.add(M.tooNear(b, 480));
    }
    expect([...levels]).toEqual([0, 1, 2]);
    stand(320, 200, 100, b, 6);
    expect(b.size).toBeLessThan(M.NEAR.start * 480);
    expect(M.tooNear(b, 480)).toBe(0);
  });

  it('does not take a duck, a jump or swinging arms for coming close', () => {
    for (const speed of ['slow', 'fast']) {
      const s = E.createState(speed, 5, 7, 0);
      const b = M.createBody();
      for (let t = -1; t < 40; t += 0.05) {
        M.update(b, D.place(D.pose(t, s.notes, { beat: s.chart.beat }), 320, 200, 112), t);
        expect(M.tooNear(b, 480), `${speed} ${t}`).toBe(0);
      }
    }
  });

  it('is not fooled when the model mixes up left and right for a moment', () => {
    const s = E.createState('mid', 1, 7, 0);
    s.boss.state = 'on';
    const b = M.createBody();
    for (let i = 0; i < 80; i++) {
      const p = D.place(D.pose(0, [], {}), 320, 200, 80);
      const mixed = p.slice();
      if (i % 5 > 2) for (let k = 1; k < 17; k += 2) [mixed[k], mixed[k + 1]] = [p[k + 1], p[k]];
      M.update(b, mixed, i / 20);
      E.sense(s, b, M.takeEvents(b), i / 20);
    }
    expect(s.score).toBe(0);
  });

  it('hangs the bubbles nearer for shorter arms, so nobody has to walk to them', () => {
    const long = stand(320, 200, 90);
    const short = M.createBody();
    for (let i = 0; i < 40; i++) {
      const p = D.pose(i / 20, [], {});
      M.update(short, D.place(p, 320, 200, 90), i / 20);
    }
    for (let i = 0; i < 40; i++) M.update(long, D.place(D.pose(1, [{ id: 0, t: 1, beat: 0, kind: 'hand', lane: 'MR', state: '' }], {}), 320, 200, 90), 3 + i / 20);
    expect(long.arm).toBeGreaterThan(short.arm);
    expect(M.padAt(long, 'MR').x).toBeGreaterThan(M.padAt(short, 'MR').x);
  });

  it('gives two players the same round, never with both arms wide', () => {
    for (const speed of Object.keys(E.SPEEDS)) for (let round = 1; round < 8; round++) {
      const a = E.makeRound(speed, round, 11, 0, true);
      expect(E.makeRound(speed, round, 11, 0, true).notes).toEqual(a.notes);
      expect(new Set(a.notes.map((n) => n.t)).size, `${speed} ${round}`).toBe(a.notes.length);
    }
    expect(E.makeRound('fast', 6, 11, 0).notes.length).toBeGreaterThan(new Set(E.makeRound('fast', 6, 11, 0).notes.map((n) => n.t)).size);
  });

  it('looks closer around the body once it has found one', () => {
    const near = T.cropAround(D.place(D.pose(0, [], {}), 700, 200, 60), 960, 720);
    expect(near.s).toBeLessThan(500);
    expect(Math.abs(near.x + near.s / 2 - 700)).toBeLessThan(20);
    const lost = D.place(D.pose(0, [], {}), 700, 200, 60).map((p) => ({ ...p, score: 0.05 }));
    expect(T.cropAround(lost, 960, 720)).toEqual(T.wholeFrame(960, 720));
  });

  it('has five tunes of its own, each a full bar long', () => {
    expect(FizzMusic.GROOVES).toHaveLength(5);
    for (const g of FizzMusic.GROOVES) for (const k of ['bass', 'kick', 'snare', 'hat', 'stab']) expect(g[k]).toMatch(/^[x.]{16}$/);
  });
});
