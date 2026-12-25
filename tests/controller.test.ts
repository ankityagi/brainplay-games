import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES } from '../src/lib/games';

const src = readFileSync(resolve(__dirname, '../public/controller.js'), 'utf8');

type Bind = { b?: number; a?: number; s?: number; h?: number; d?: number };
type PadMap = Record<string, Bind[]>;
interface Pad {
  id: string;
  index: number;
  mapping: string;
  buttons: { pressed: boolean; value: number }[];
  axes: number[];
}
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface GameButtons {
  menus: Record<string, { back: string; main: string }>;
  keys: Record<string, string>;
  keys2?: Record<string, string>;
}
interface Pure {
  BUTTONS: string[];
  STANDARD: PadMap;
  GUESS: PadMap;
  GAMES: Record<string, GameButtons>;
  STAGE_GAMES: Record<string, { keys?: Record<string, string>; cursor?: string }>;
  hatDir(v: number): number;
  readPad(pad: Pad, map: PadMap): Record<string, boolean>;
  mapFor(pad: Pad, saved: Record<string, PadMap>): PadMap;
  createSetup(): { i: number; map: PadMap; done: boolean; note: string; step(): string; feed(pad: Pad): void };
  pickNext(boxes: Box[], cur: Box, dir: string): number;
}

/** The part of controller.js that needs no page, loaded the way Node would. */
function loadPure(): Pure {
  const g: { BrainPad?: Pure } = {};
  new Function('window', 'globalThis', src)(undefined, g);
  return g.BrainPad!;
}
const P = loadPure();

const pad = (over: Partial<Pad> = {}): Pad => ({
  id: 'test',
  index: 0,
  mapping: '',
  buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })),
  axes: [0, 0],
  ...over,
});
const press = (p: Pad, i: number, on = true) => {
  p.buttons[i] = { pressed: on, value: on ? 1 : 0 };
};
const on = (p: Pad, map: PadMap) => P.BUTTONS.filter((k) => P.readPad(p, map)[k]);

describe('reading a controller', () => {
  it('reads the D-pad, the stick and the face buttons of a standard controller', () => {
    const p = pad({ mapping: 'standard' });
    press(p, 0);
    press(p, 15);
    p.axes = [0, -0.9];
    expect(on(p, P.mapFor(p, {}))).toEqual(['up', 'right', 'a']);
  });

  it('ignores a stick that is only drifting', () => {
    expect(on(pad({ mapping: 'standard', axes: [0.2, -0.3] }), P.STANDARD)).toEqual([]);
  });

  it('understands a D-pad sent as one axis, diagonals included', () => {
    expect([-1, -0.428, 0.143, 0.714].map(P.hatDir)).toEqual([0, 2, 4, 6]);
    expect(P.hatDir(1.2857)).toBe(-1);
    expect(P.hatDir(0)).toBe(-1);
    const p = pad({ axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, -0.714] });
    expect(on(p, P.GUESS)).toEqual(['up', 'right']);
  });

  it('uses saved set-up answers for that controller only', () => {
    const map = { a: [{ b: 7 }] };
    const p = pad({ id: 'cheap' });
    press(p, 7);
    expect(on(p, P.mapFor(p, { cheap: map }))).toEqual(['a']);
    expect(P.mapFor(pad({ id: 'other' }), { cheap: map })).toBe(P.GUESS);
  });
});

describe('controller set-up', () => {
  function answer(s: ReturnType<Pure['createSetup']>, p: Pad, down: () => void, up: () => void) {
    s.feed(p);
    down();
    s.feed(p);
    s.feed(p);
    up();
    s.feed(p);
  }

  it('learns a cheap pad whose D-pad arrives as two axes', () => {
    const p = pad();
    const s = P.createSetup();
    press(p, 9); // the press that opened the screen must not count as an answer
    s.feed(p);
    expect(s.i).toBe(0);
    press(p, 9, false);
    for (const [axis, v] of [[1, -1], [1, 1], [0, -1], [0, 1]]) answer(s, p, () => (p.axes[axis] = v), () => (p.axes[axis] = 0));
    for (const b of [2, 1, 3, 0, 4, 5, 9, 8]) answer(s, p, () => press(p, b), () => press(p, b, false));
    expect(s.done).toBe(true);
    expect(s.map).toEqual({
      up: [{ a: 1, s: -1 }], down: [{ a: 1, s: 1 }], left: [{ a: 0, s: -1 }], right: [{ a: 0, s: 1 }],
      a: [{ b: 2 }], b: [{ b: 1 }], x: [{ b: 3 }], y: [{ b: 0 }], l: [{ b: 4 }], r: [{ b: 5 }], start: [{ b: 9 }], select: [{ b: 8 }],
    });
  });

  it('learns a D-pad that is one 8-way axis', () => {
    const p = pad({ axes: [0, 0, 1.2857] });
    const s = P.createSetup();
    for (const v of [-1, 0.143, 0.714, -0.428]) answer(s, p, () => (p.axes[2] = v), () => (p.axes[2] = 1.2857));
    expect(s.i).toBe(4);
    p.axes[2] = -0.714;
    expect(on(p, s.map)).toEqual(['up', 'right']);
  });

  it('lets a two-button homemade controller skip the buttons it lacks with left', () => {
    const p = pad({ buttons: Array.from({ length: 6 }, () => ({ pressed: false, value: 0 })), axes: [] });
    const s = P.createSetup();
    for (const b of [0, 1, 2, 3, 4, 5]) answer(s, p, () => press(p, b), () => press(p, b, false));
    expect(s.step()).toBe('x');
    for (let i = 0; i < 6; i++) answer(s, p, () => press(p, 2), () => press(p, 2, false));
    expect(s.done).toBe(true);
    expect(Object.keys(s.map)).toEqual(['up', 'down', 'left', 'right', 'a', 'b']);
  });

  it('asks again when a button is already taken', () => {
    const p = pad();
    const s = P.createSetup();
    answer(s, p, () => press(p, 12), () => press(p, 12, false));
    answer(s, p, () => press(p, 12), () => press(p, 12, false));
    expect(s.step()).toBe('down');
    expect(s.note).toContain('already in use');
  });
});

describe('moving the highlight', () => {
  const grid = Array.from({ length: 6 }, (_, i) => ({ x: (i % 3) * 220, y: Math.floor(i / 3) * 120, w: 200, h: 100 }));
  it('goes to the neighbour in that direction and stops at the edge', () => {
    expect(P.pickNext(grid, grid[1], 'right')).toBe(2);
    expect(P.pickNext(grid, grid[1], 'left')).toBe(0);
    expect(P.pickNext(grid, grid[1], 'down')).toBe(4);
    expect(P.pickNext(grid, grid[4], 'up')).toBe(1);
    expect(P.pickNext(grid, grid[2], 'right')).toBe(-1);
  });
  it('visits the nearest row before one further down', () => {
    const rows = [{ x: 600, y: 200, w: 200, h: 80 }, { x: 0, y: 500, w: 200, h: 50 }];
    expect(P.pickNext(rows, { x: 0, y: 0, w: 200, h: 100 }, 'down')).toBe(0);
  });
});

describe('buttons for each game', () => {
  const page = (slug: string) =>
    readdirSync(resolve(__dirname, '../public', slug))
      .filter((f) => /\.(html|js)$/.test(f) && f !== 'three.min.js')
      .map((f) => readFileSync(resolve(__dirname, '../public', slug, f), 'utf8'))
      .join('\n');

  for (const game of GAMES.filter((g) => g.embedSrc)) {
    const slug = game.embedSrc!.split('/')[1];
    it(`${game.title} is mapped to keys and menus that really exist`, () => {
      const g = P.GAMES[slug];
      expect(g, slug).toBeTruthy();
      const text = page(slug);
      for (const id of Object.keys(g.menus)) expect(text, id).toContain(`id="${id}"`);
      for (const m of Object.values(g.menus)) {
        for (const id of `${m.back} ${m.main}`.match(/#\w+/g) ?? []) expect(text, id).toContain(`id="${id.slice(1)}"`);
      }
      for (const code of [...Object.values(g.keys), ...Object.values(g.keys2 ?? {})]) expect(text, code).toMatch(new RegExp(`\\b${code}\\b`));
    });
    it(`${game.title} needs only a D-pad, four buttons, L, R, Start and Select`, () => {
      for (const k of [...Object.keys(P.GAMES[slug].keys), ...Object.keys(P.GAMES[slug].keys2 ?? {})]) expect(P.BUTTONS).toContain(k);
    });
  }

  it('gives the two players separate keys in every two-player game', () => {
    for (const slug of ['zoom-valley', 'dino-trucks', 'dino-duel']) {
      const g = P.GAMES[slug];
      const shared = Object.values(g.keys).filter((c) => Object.values(g.keys2!).includes(c));
      expect(shared.filter((c) => c !== 'KeyC'), slug).toEqual([]); // one camera button for both
    }
  });

  it('is loaded by the site from its own address', () => {
    const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
    expect(html).toContain('<script src="/controller.js" defer></script>');
    expect(src).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
  });
});
