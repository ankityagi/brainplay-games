import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES, usesPlayTime } from '../src/lib/games';

const DIR = resolve(__dirname, '../public/fizzquake');
const read = (f: string) => readFileSync(resolve(DIR, f), 'utf8');

interface Point { x: number; y: number; score: number }
interface Note { id: number; t: number; beat: number; kind: 'hand' | 'jump' | 'duck' | 'bomb' | 'knife'; lane: string; state: string }
interface Body {
  seen: boolean; unit: number; size: number; arm: number; ducking: boolean; inAir: boolean; handsUpFor: number;
  anchor: { x: number; y: number }; events: { type: string }[]; fence: { x0: number; x1: number } | null;
}
interface State {
  chart: { beat: number; bossFrom: number; length: number; notes: Note[]; speed: { id: string } };
  notes: Note[]; good: number; bombs: number; cuts: number; out: { L: number; R: number }; over: boolean; hits: number; misses: number; score: number; combo: number; meter: number;
  moves: { swats: number; jumps: number; ducks: number; claps: number }; boss: { state: string };
}
interface View { x0: number; y0: number; x1: number; y1: number }
interface Pose { beat?: number; boss?: boolean; late?: number; clapAt?: number; handsUp?: boolean; skip?: (n: Note) => boolean }
interface Fizz {
  FizzMoves: {
    createBody(): Body; update(b: Body, pts: Point[], t: number): Body; takeEvents(b: Body): { type: string }[];
    spot(b: Body, view: View, tall?: number): string; tooNear(b: Body, tall: number): number; farBack(b: Body, tall: number, came: boolean): boolean;
    level(a: Body, b: Body, tall: number, was?: boolean): { ok: boolean; who: number; way: string; unit: number };
    leaving(b: Body, view: View): string;
    padAt(b: Body, lane: string): { x: number; y: number }; NEAR: { start: number; nudge: number; stop: number };
  };
  FizzEngine: {
    BOMB_COST: number; HAND_OUT: number; isTrap(n: Note): boolean;
    SPEEDS: Record<string, { beats: number }>; COUNT_IN: number; REST: number; LONG_REST: number;
    makeRound(speed: string, round: number, seed: number, ease: number, two?: boolean): State['chart'];
    createState(speed: string, round: number, seed: number, ease: number, carry?: null, two?: boolean): State;
    sense(s: State, b: Body, e: { type: string }[], t: number): void; tick(s: State, t: number): void;
    drain(s: State): { type: string; rating?: string }[]; stars(s: State): number; nextEase(s: State, e: number): number; restAfter(r: number): number;
  };
  FizzStream: {
    fit(vw: number, vh: number, w: number, h: number): { k: number; h: number };
    put(map: object, p: { x: number; y: number }): { x: number; y: number };
    heights(map: object, b: Body[]): { up: number; r: number; low: number };
    bossAt(map: object, b: Body, box: { x0: number; x1: number }, high: object): { x: number; y: number; r: number };
  };
  FizzDancer: { pose(t: number, notes: Note[], o: Pose): Point[]; place(p: Point[], x: number, y: number, u: number): Point[] };
  FizzTracker: { cropAround(p: Point[], w: number, h: number): { x: number; y: number; s: number }; wholeFrame(w: number, h: number): { x: number; y: number; s: number } };
  FizzMusic: { GROOVES: Record<string, string | number | number[][]>[] };
}
const win = {} as Fizz;
for (const f of ['tracker.js', 'moves.js', 'engine.js', 'dancer.js', 'music.js', 'art.js', 'stream.js']) new Function('window', read(f))(win);
const { FizzMoves: M, FizzEngine: E, FizzDancer: D, FizzTracker: T, FizzMusic, FizzStream: V } = win;

/** A pretend child plays a whole round through the same code as a real one. */
function play(speed: string, round: number, o: { fps?: number; size?: number; still?: boolean; late?: number; claps?: boolean; skip?: boolean; seed?: number; two?: boolean; greedy?: boolean } = {}) {
  const s = E.createState(speed, round, o.seed ?? 7, 0, null, o.two);
  // a greedy child swats at everything that flies in, bombs and knives too
  const wanted = o.greedy ? s.notes.map((n) => (E.isTrap(n) ? { ...n, kind: 'hand' as const } : n)) : s.notes;
  const b = M.createBody();
  const seen: Record<string, number> = {};
  let clapAt: number | undefined;
  for (let t = -2; !s.over && t < 120; t += 1 / (o.fps ?? 20)) {
    if (o.claps && s.meter >= 1 && (clapAt === undefined || t > clapAt + 1)) clapAt = t + 0.4;
    const pose = o.still ? D.pose(0, [], {}) : D.pose(t, wanted, { beat: s.chart.beat, boss: s.boss.state === 'on', late: o.late, clapAt, skip: o.skip ? (n) => n.id % 2 === 0 : undefined });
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
  it('is a free camera game, and its frame may use the camera', () => {
    const game = GAMES.find((g) => g.id === 'fizzquake');
    expect(game?.embedSrc).toBe('/fizzquake/index.html');
    expect(game?.shelf).toBe('camera');
    expect(usesPlayTime(game!)).toBe(false);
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
      expect(s.hits / s.good, at).toBeGreaterThan(0.93);
      expect(s.boss.state, at).toBe('popped');
      expect(E.stars(s), at).toBe(3);
    }
  });

  it('still works on a slow device and for a child who is a little late', () => {
    const { s } = play('slow', 3, { fps: 10, late: 0.22 });
    expect(s.hits / s.good).toBeGreaterThan(0.85);
  });

  it('allows for pictures that are few and half a second old, and a still child still gets nothing', () => {
    expect(play('slow', 1, { fps: 4, late: 0.5 }).s.hits).toBeGreaterThan(play('slow', 1).s.good * 0.85);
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
      const { notes: all, bossFrom, length, beat } = E.makeRound(speed, round, seed, (seed % 5) - 2);
      const notes = all.filter((n) => !E.isTrap(n));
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

  it('sends only the child who came too close back to the starting line', () => {
    const between = (M.NEAR.start + M.NEAR.nudge) / 2;
    const b = M.createBody();
    stand(320, 200, 100, b, 0);
    b.size = between * 480;
    expect(M.tooNear(b, 480)).toBe(0);
    expect(M.farBack(b, 480, false)).toBe(true);
    expect(M.farBack(b, 480, true)).toBe(false);
    b.size = (M.NEAR.nudge + 0.005) * 480;
    expect(M.farBack(b, 480, false)).toBe(false);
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
      const good = a.notes.filter((n) => !E.isTrap(n));
      expect(new Set(good.map((n) => n.t)).size, `${speed} ${round}`).toBe(good.length);
    }
    expect(E.makeRound('fast', 6, 11, 0).notes.some((n) => (n as { pair?: boolean }).pair)).toBe(true);
  });

  it('has bombs in every round and knives from the second, never where a child has to swat', () => {
    for (const speed of Object.keys(E.SPEEDS)) for (let round = 1; round <= 8; round++) for (const two of [false, true]) {
      let bombs = 0, knives = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const { notes, bossFrom } = E.makeRound(speed, round, seed, 0, two);
        for (const n of notes.filter(E.isTrap)) {
          if (n.kind === 'bomb') bombs++; else { knives++; expect(bossFrom - n.t).toBeGreaterThan(E.HAND_OUT); }
          expect(n.lane).toMatch(/^[HM][LR]$/);
          for (const m of notes) if (m !== n && Math.abs(m.t - n.t) < 0.9) expect([m.kind, m.lane[1] !== n.lane[1]], `${speed} ${round} ${seed}`).toEqual(['hand', true]);
        }
      }
      expect(bombs, `${speed} ${round}`).toBeGreaterThan(11);
      if (round < 2) expect(knives).toBe(0); else expect(knives, `${speed} ${round}`).toBeGreaterThan(8);
    }
  });

  it('never blames a child who only swats the bubbles', () => {
    for (const speed of Object.keys(E.SPEEDS)) for (const round of [1, 3, 6]) for (let seed = 1; seed <= 8; seed++) for (const fps of [7, 24]) {
      const { s } = play(speed, round, { seed, fps, two: seed % 2 === 0, late: seed % 3 ? 0 : 0.2 });
      expect([s.bombs, s.cuts], `${speed} ${round} ${seed} ${fps}`).toEqual([0, 0]);
    }
  });

  it('takes points for a bomb, and one hand for a few seconds for a knife', () => {
    const good = play('mid', 3).s, greedy = play('mid', 3, { greedy: true });
    expect(greedy.s.bombs).toBeGreaterThan(1);
    expect(greedy.s.cuts).toBe(1);
    expect(greedy.seen.handBack).toBe(1);
    expect(greedy.s.hits).toBeLessThan(good.hits);
    expect(greedy.s.score).toBeLessThan(good.score - E.BOMB_COST * greedy.s.bombs);
    // never below nothing
    expect(play('mid', 1, { greedy: true, skip: false }).s.score).toBeGreaterThanOrEqual(0);
  });

  it('asks the child who looks bigger to step back until both look the same size', () => {
    const tall = stand(480, 180, 96), small = stand(160, 220, 66);
    expect(M.level(small, tall, 480)).toMatchObject({ ok: false, who: 1, way: 'back', unit: small.unit });
    expect(M.level(tall, small, 480)).toMatchObject({ ok: false, who: 0, way: 'back' });
    expect(M.level(small, stand(480, 200, 71), 480).ok).toBe(true);
    // already far away: the smaller one comes closer instead
    expect(M.level(stand(160, 220, 48), stand(480, 200, 70), 480)).toMatchObject({ ok: false, who: 0, way: 'closer' });
  });

  it('makes a tall and a short child jump the same share of their own height', () => {
    const least = (u: number) => {
      for (let up = 0.02; up < 0.8; up += 0.01) {
        const s = E.createState('mid', 1, 7, 0, null, true);
        const jump = s.notes.find((n) => n.kind === 'jump')!;
        const b = M.createBody();
        for (let t = jump.t - 3; t < jump.t + 0.6; t += 0.04) {
          const a = (t - jump.t + 0.2) / 0.5;
          const lift = a > 0 && a < 1 ? up * 4 * a * (1 - a) : 0;
          M.update(b, D.place(D.pose(0, [], {}), 320, 200 - lift * u, u), t);
          E.sense(s, b, M.takeEvents(b), t);
        }
        if (jump.state === 'popped') return up;
      }
      return 9;
    };
    expect(least(100)).toBeCloseTo(least(60), 1);
    expect(least(100)).toBeGreaterThan(0.14);

    // on the screen as well: the same gap over both heads, though the tall one is near the top
    const map = V.fit(640, 480, 1080, 752);
    const kids = [stand(160, 230, 62), stand(480, 165, 92)];
    const high = V.heights(map, kids);
    const gaps = kids.map((b, i) => {
      const at = V.bossAt(map, b, { x0: i * 540, x1: (i + 1) * 540 }, high);
      return (V.put(map, b.anchor).y - at.y - at.r) / (b.unit * map.k);
    });
    expect(gaps[0]).toBeCloseTo(gaps[1], 5);
    expect(gaps[1]).toBeGreaterThan(0.95); // over the head, not in front of the face
  });

  it('keeps every target inside a child\'s own half, and only then says they are leaving it', () => {
    const b = stand(250, 200, 70);
    expect(M.padAt(b, 'MR').x).toBeGreaterThan(320);
    b.fence = { x0: 0, x1: 320 };
    for (const lane of ['HR', 'MR', 'LR']) expect(M.padAt(b, lane).x, lane).toBeLessThan(320);
    expect(M.padAt(b, 'ML').x).toBeGreaterThan(0);
    expect(M.leaving(b, { x0: 0, y0: 0, x1: 320, y1: 480 })).toBe('');
    expect(M.leaving(stand(285, 200, 70), { x0: 0, y0: 0, x1: 320, y1: 480 })).toBe('left');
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
