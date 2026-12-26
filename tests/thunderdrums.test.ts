import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES, usesPlayTime } from '../src/lib/games';

const PUB = resolve(__dirname, '../public');
const DIR = resolve(PUB, 'thunder-drums');
const read = (f: string) => readFileSync(resolve(DIR, f), 'utf8');

interface Point { x: number; y: number; score: number }
interface Note { id: number; t: number; lane: string; side: 'L' | 'R' | 'K'; state?: string; run?: { at: number }[] }
interface Chart { beat: number; length: number; notes: Note[] }
interface State { chart: Chart; notes: Note[]; lag: number; hits: number; misses: number; extras: number; score: number; streak: number; over: boolean; perfect: number }
interface Stroke { hand: string; t: number; seenT: number; x: number; y: number; speed: number; soft: boolean }
interface Song { id: string; bpm: number; form: string[]; parts: Record<string, { chords: string[]; tune: string[] }>; drums: Record<string, Record<string, string>> }
interface Drums {
  FizzMoves: { createBody(): object; update(b: object, p: Point[], t: number): object };
  DrumStrokes: {
    KIT: { id: string; side: 'L' | 'R'; high: boolean; x: number; y: number }[];
    create(): object; update(s: object, b: object, t: number, due?: { L: boolean; R: boolean }): void;
    takeEvents(s: object): Stroke[]; takeLandings(s: object): { t: number; struckT: number }[]; drumAt(e: { x: number; y: number }, wanted: string[], low: boolean): string;
    KEYS: number; keyX(i: number): number; keyAt(x: number, wanted?: string[]): string | null;
    updateFeet(s: object, b: object, board: { x: number; y: number; unit: number }, t: number, due: boolean): void;
  };
  DrumSongs: { SONGS: Song[]; write(s: Song, kit: number): { tune: { at: number; len: number; note: number }[]; drums: { at: number; lane: string }[]; beats: number } };
  DrumEngine: {
    makeChart(id: string, kit: number): Chart; warmChart(kit: number): Chart; makeKeys(id: string, kit: number): Chart; warmKeys(): Chart;
    createBand(): { score: number; bonus: number; pairs: Set<number> }; together(band: object, s: State[]): number; bandStars(s: State[]): number; createState(c: Chart, o?: { lag: number }): State;
    due(s: State, side: string, t: number): boolean; wanted(s: State, t: number): string[];
    strike(s: State, lane: string, t: number, o?: { soft: boolean }): Note | null; tick(s: State, t: number, behind?: number): void;
    mistakes(s: State): number; stars(s: State): number; learnedLag(s: State): number | null; soundAt(n: Note | null, now: number): number;
  };
}
const win = {} as Drums;
for (const f of ['fizzquake/moves.js', 'thunder-drums/strokes.js', 'thunder-drums/songs.js', 'thunder-drums/engine.js']) new Function('window', readFileSync(resolve(PUB, f), 'utf8'))(win);
const { FizzMoves: M, DrumStrokes: K, DrumSongs, DrumEngine: E } = win;

/** A pretend drummer's body. Each hand lifts, comes down on its drum at the beat, and stays there until the next lift. */
function body(t: number, notes: Note[], o: { late: number; size: number; lift: number }): Point[] {
  const ease = (k: number) => { const q = Math.max(0, Math.min(1, k)); return q * q * (3 - 2 * q); };
  const p: Point[] = Array.from({ length: 17 }, () => ({ x: 320, y: 100, score: 0.9 }));
  const set = (i: number, x: number, y: number) => { p[i] = { x: 320 + x * o.size, y: 200 + y * o.size, score: 0.9 }; };
  for (const [side, s, sh, el, wr] of [['L', -1, 5, 7, 9], ['R', 1, 6, 8, 10]] as const) {
    const mine = notes.filter((n) => n.side === side).map((n) => ({ t: n.t + o.late, d: K.KIT.find((d) => d.id === n.lane)! }));
    const i = mine.findIndex((n) => n.t > t);
    const next = i < 0 ? undefined : mine[i], prev = i < 0 ? mine[mine.length - 1] : mine[i - 1];
    let x = prev ? prev.d.x * 0.85 : s * 0.5, y = prev ? prev.d.y : 0.75;
    if (next) {
      const gap = prev ? next.t - prev.t : 9, down = Math.min(0.2, gap * 0.4), up = Math.min(0.3, gap * 0.5), top = next.d.y - o.lift;
      if (t > next.t - down) { const k = ease((t - next.t + down) / down); x = next.d.x * 0.85; y = top + (next.d.y - top) * k; }
      else { const k = ease((t - next.t + down + up) / up); x += (next.d.x * 0.85 - x) * k; y += (top - y) * k; }
    }
    set(sh, s * 0.36, 0);
    set(el, (s * 0.36 + x) / 2 + s * 0.1, y / 2 + 0.15);
    set(wr, x, y);
  }
  for (const [i, x, y] of [[0, 0, -0.62], [11, -0.24, 1], [12, 0.24, 1], [13, -0.3, 1.8], [14, 0.3, 1.8], [15, -0.3, 2.5], [16, 0.3, 2.5]]) set(i, x, y);
  return p;
}
/** Plays a whole song through the same code as a real player, with pictures that come late. */
function play(song: string, kit: number, o: { fps?: number; late?: number; size?: number; lift?: number; still?: boolean; skip?: (n: Note) => boolean; camera?: number } = {}) {
  const s = E.createState(E.makeChart(song, kit), { lag: 0 });
  const b = M.createBody(), st = K.create();
  const wanted = o.still ? [] : s.chart.notes.filter((n) => !o.skip?.(n));
  const heard: number[] = [];
  const camera = o.camera ?? 0.09;
  for (let t = 0; !s.over && t < 200; t += 1 / (o.fps ?? 30)) {
    M.update(b, body(t, wanted, { late: o.late ?? 0.03, size: o.size ?? 80, lift: o.lift ?? 0.55 }), t);
    K.update(st, b, t, { L: E.due(s, 'L', t), R: E.due(s, 'R', t) });
    for (const e of K.takeEvents(st)) {
      const n = E.strike(s, K.drumAt(e, E.wanted(s, e.t), kit === 2), e.t, e);
      if (n) heard.push(E.soundAt(n, t + camera) - n.t - (o.late ?? 0.03));
    }
    E.tick(s, t + camera, camera);
  }
  return { s, heard };
}

describe('Thunder Drums', () => {
  it('is a free Play game that uses no play time', () => {
    const game = GAMES.find((g) => g.id === 'thunderdrums')!;
    expect(game.embedSrc).toBe('/thunder-drums/index.html');
    expect(usesPlayTime(game)).toBe(false);
  });

  it('keeps the camera picture on the device: nothing in the game can record or send', () => {
    const own = readdirSync(DIR).filter((f) => /\.(js|html)$/.test(f));
    expect(own).toHaveLength(8);
    for (const f of own) {
      const src = read(f);
      expect(src, f).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|RTCPeer|MediaRecorder|toDataURL|toBlob|captureStream|indexedDB|FormData/);
      expect(src.match(/https?:\/\/[^\s'"]+/g) ?? [], f).toEqual([]);
    }
    // only the song, the scores, the timing and the sound choice are remembered
    expect(read('game.js').match(/setItem\([^;]+/g)).toEqual(['setItem(KEY, JSON.stringify(save))']);
    expect(read('game.js')).toContain('audio: false');
  });

  it('finds every file its page asks for, the ones it shares with Fizzquake too', () => {
    const files = [...read('index.html').matchAll(/(?:src|url)[=(]"(\/[^"]+)"/g)].map((m) => m[1]);
    expect(files).toContain('/fizzquake/tracker.js');
    for (const f of files) expect(statSync(resolve(PUB, `.${f}`)).size, f).toBeGreaterThan(500);
  });

  it('has five complete songs whose drums two hands can play', () => {
    expect(DrumSongs.SONGS).toHaveLength(5);
    for (const song of DrumSongs.SONGS) {
      for (const part of Object.values(song.parts)) for (const bar of part.tune) expect(bar.split(' ').reduce((n, x) => n + Number(x.split(':')[1]), 0), `${song.id} ${bar}`).toBe(4);
      for (const kit of [2, 4]) {
        for (const line of Object.values(song.drums[kit])) for (const bar of line.split(' ')) expect(bar, `${song.id} ${line}`).toMatch(/^[bcshBHx.]{8}$/);
        const chart = E.makeChart(song.id, kit);
        expect(chart.length).toBeGreaterThan(50);
        if (kit === 2) expect(new Set(chart.notes.map((n) => n.lane))).toEqual(new Set(['boom', 'crack']));
        for (const side of ['L', 'R']) {
          const mine = chart.notes.filter((n) => n.side === side);
          for (let i = 1; i < mine.length; i++) expect(mine[i].t - mine[i - 1].t, `${song.id} ${kit} ${side}`).toBeGreaterThan(0.45);
        }
      }
    }
  });

  it('counts every hit of a player who plays every beat, on every song, with 2 and 4 drums', () => {
    for (const song of DrumSongs.SONGS) for (const kit of [2, 4]) {
      const { s } = play(song.id, kit);
      const at = `${song.id} ${kit}`;
      expect(s.over, at).toBe(true);
      expect(s.hits / s.notes.length, at).toBeGreaterThan(0.97);
      expect(s.extras, at).toBeLessThan(2);
      expect(E.stars(s), at).toBe(3);
    }
  });

  it('works for small and big players, gentle and wild ones, slow devices and late screens', () => {
    for (const o of [{ size: 45 }, { size: 110 }, { lift: 0.32 }, { lift: 0.9 }, { fps: 15 }, { fps: 60 }, { late: 0.18, camera: 0.2 }]) {
      const { s } = play('boots', 2, o);
      expect(s.hits / s.notes.length, JSON.stringify(o)).toBeGreaterThan(0.94);
    }
  });

  it('sounds each drum soon after the hand lands, though the picture is late', () => {
    const { heard } = play('puddle', 2, { camera: 0.12 });
    const middle = heard.sort((a, b) => a - b)[Math.floor(heard.length / 2)];
    expect(middle).toBeLessThan(0.07);
    expect(middle).toBeGreaterThan(-0.06);
  });

  it('gives a player who stands still nothing, and one who skips beats exactly those mistakes', () => {
    const still = play('puddle', 2, { still: true }).s;
    expect(still.hits).toBe(0);
    expect(still.misses).toBe(still.notes.length);
    const { s } = play('roof', 2, { skip: (n) => n.id % 5 === 0 });
    expect(Math.abs(E.mistakes(s) - s.notes.filter((n) => n.id % 5 === 0).length)).toBeLessThan(4);
  });

  it('makes wild drumming cost mistakes, but not drumming along in a rest or a hand passing by', () => {
    const s = E.createState(E.makeChart('puddle', 2));
    const [a, b] = s.notes;
    E.strike(s, a.lane, a.t);
    expect(s.hits).toBe(1);
    E.strike(s, 'boom', (a.t + b.t) / 2, { soft: true });
    expect(s.extras).toBe(0);
    E.strike(s, 'boom', (a.t + b.t) / 2);
    expect(s.extras).toBe(1);
    expect(s.streak).toBe(0);
    E.strike(s, 'boom', 0.2);
    expect(s.extras).toBe(1);
  });

  it('learns from the warm-up how late everything is, and says nothing when too few beats were hit', () => {
    const s = E.createState(E.warmChart(2));
    for (const n of s.notes) E.strike(s, n.lane, n.t + 0.21);
    expect(E.learnedLag(s)).toBeCloseTo(0.21, 2);
    const few = E.createState(E.warmChart(2));
    E.strike(few, 'boom', few.notes[0].t);
    expect(E.learnedLag(few)).toBeNull();
  });

  it('finds the first strokes of a song right after the warm-up, when the clock starts again', () => {
    const chart = E.makeChart('puddle', 2), b = M.createBody(), st = K.create();
    const at = (t: number, notes: Note[]) => { M.update(b, body(t, notes, { late: 0, size: 80, lift: 0.55 }), t); K.update(st, b, t, { L: true, R: true }); return K.takeEvents(st); };
    for (let t = 6; t < 9; t += 1 / 30) at(t, []);
    let found = 0;
    for (let t = 0; t < chart.notes[3].t + 0.3; t += 1 / 30) found += at(t, chart.notes.slice(0, 4)).length;
    expect(found).toBe(4);
  });

  it('tells the drums apart by side and height, and forgives a high lift when a low drum is due', () => {
    expect(K.drumAt({ x: -0.7, y: 0.5 }, [], false)).toBe('boom');
    expect(K.drumAt({ x: 0.9, y: -0.6 }, [], false)).toBe('crash');
    expect(K.drumAt({ x: 0.7, y: -0.5 }, ['crack'], false)).toBe('crack');
    expect(K.drumAt({ x: -0.7, y: -0.6 }, [], true)).toBe('boom');
  });

  it('gives the keyboard player the whole tune, at a pace feet can manage', () => {
    for (const song of DrumSongs.SONGS) for (const kit of [2, 4]) {
      const c = E.makeKeys(song.id, kit), at = `${song.id} ${kit}`;
      expect(c.length, at).toBe(E.makeChart(song.id, kit).length);
      expect(c.notes.reduce((n, q) => n + q.run!.length, 0), at).toBe(DrumSongs.write(song, kit).tune.length);
      for (let i = 1; i < c.notes.length; i++) {
        expect(c.notes[i].t - c.notes[i - 1].t, at).toBeGreaterThan(kit === 2 ? 0.89 : 0.54);
        expect(Math.abs(Number(c.notes[i].lane[1]) - Number(c.notes[i - 1].lane[1])), at).toBeLessThan(kit === 2 ? 2 : 3);
      }
    }
  });

  /** A pretend keyboard player: the nearer foot lifts, moves over the key and comes down on the beat. */
  function stomp(song: string, kit: number, o: { fps?: number; still?: boolean } = {}) {
    const s = E.createState(E.makeKeys(song, kit), { lag: 0 });
    const st = K.create(), board = { x: 320, y: 440, unit: 80 };
    const at = { L: -0.31, R: 0.31 }, plan: { t: number; foot: 'L' | 'R'; from: number; to: number }[] = [];
    if (!o.still) for (const n of s.chart.notes) {
      const to = K.keyX(Number(n.lane[1])), foot = Math.abs(at.L - to) <= Math.abs(at.R - to) ? 'L' : 'R';
      plan.push({ t: n.t + 0.03, foot, from: at[foot], to });
      at[foot] = to;
    }
    for (let t = 0; !s.over && t < 200; t += 1 / (o.fps ?? 25)) {
      const raw = Array.from({ length: 17 }, () => ({ x: 320, y: 200, score: 0.9 }));
      for (const [foot, i] of [['L', 15], ['R', 16]] as const) {
        const mine = plan.filter((q) => q.foot === foot), next = mine.find((q) => q.t > t);
        let x = next ? next.from : mine.length ? mine[mine.length - 1].to : foot === 'L' ? -0.31 : 0.31, y = 0;
        if (next && t > next.t - 0.4) { const k = (t - next.t + 0.4) / 0.4; x += (next.to - next.from) * Math.min(1, k * 2); y = -0.3 * Math.sin(Math.PI * Math.min(1, k)); }
        raw[i] = { x: 320 + x * 80, y: 440 + y * 80, score: 0.9 };
      }
      K.updateFeet(st, { seen: true, raw }, board, t, E.due(s, 'K', t));
      for (const e of K.takeEvents(st)) { const key = K.keyAt(e.x, E.wanted(s, e.t)); if (key) E.strike(s, key, e.t, e); }
      E.tick(s, t + 0.1, 0.1);
    }
    return s;
  }
  it('counts the stomps of a player who plays every key, and none for one who stands still', () => {
    for (const song of ['puddle', 'roof', 'storm']) for (const kit of [2, 4]) {
      const s = stomp(song, kit);
      expect(s.hits / s.notes.length, `${song} ${kit}`).toBeGreaterThan(0.95);
      expect(s.extras).toBe(0);
    }
    expect(stomp('puddle', 2, { still: true }).hits).toBe(0);
    expect(stomp('boots', 2, { fps: 13 }).hits).toBeGreaterThan(44);
  });

  it('scores a band of two together, with more for beats that both of them hit', () => {
    const drums = play('puddle', 2).s, keys = stomp('puddle', 2), band = E.createBand();
    const both = E.together(band, [drums, keys]);
    expect(both).toBeGreaterThan(20);
    expect(band.score).toBe(drums.score + keys.score + both * 50);
    expect(E.together(band, [drums, keys])).toBe(0);
    expect(E.bandStars([drums, keys])).toBe(3);
  });

  it('knows which key a foot is on, and when it is beside the keyboard', () => {
    for (let i = 0; i < K.KEYS; i++) expect(K.keyAt(K.keyX(i) + 0.2)).toBe(`k${i}`);
    expect(K.keyAt(K.keyX(1) + 0.36, ['k1'])).toBe('k1');
    expect(K.keyAt(2.2)).toBeNull();
  });
});
