import { describe, expect, it } from 'vitest';
import { ART, artSvg } from '../src/games/coding/art';
import { B, game, ground, level, who } from '../src/games/coding/kit';
import { LESSONS, nextHint } from '../src/games/coding/lessons';
import { Block, Key, OPS, Op, Project, Stack, levelBlocks, makeBlock, parts, projectBlocks, walk } from '../src/games/coding/model';
import { PLACES, placeSvg } from '../src/games/coding/places';
import { cloneBlock, drop, findBlock, settle, take, tidy } from '../src/games/coding/program';
import { STARTERS } from '../src/games/coding/starters';
import { clean } from '../src/games/coding/store';
import { World } from '../src/games/coding/world';

const one = (...stacks: Block[][]) => game('t', 'T', [level('paper', who('me', 'zippy', 200, 200, {}, ...stacks), who('it', 'star', 500, 200))]);
const me = (w: World) => w.beings.find((b) => b.def.id === 'me')!;
const hold = (w: World, ...keys: Key[]) => {
  for (const k of ['left', 'right', 'up', 'down', 'a'] as Key[]) if (keys.includes(k)) !w.held.has(k) && w.press(k); else w.release(k);
};
/** Walks a character straight to a spot. */
const steer = (w: World, id: string, x: number, y: number, also: Key[] = []) => {
  const b = w.beings.find((q) => q.def.id === id);
  if (!b) return;
  const k: Key[] = [...also];
  if (x > b.x + 6) k.push('right');
  if (x < b.x - 6) k.push('left');
  if (y > b.y + 6) k.push('down');
  if (y < b.y - 6) k.push('up');
  hold(w, ...k);
};

describe('blocks', () => {
  it('every block has words, help and values that match', () => {
    for (const [op, s] of Object.entries(OPS) as [Op, (typeof OPS)[Op]][]) {
      expect(s.help.length, op).toBeGreaterThan(8);
      const names = parts(op).flatMap((p) => ('arg' in p ? [p.arg] : 'slot' in p ? [p.slot] : []));
      const spec = s as { args?: object; slots?: string[] };
      expect(names.sort(), op).toEqual([...Object.keys(spec.args ?? {}), ...(spec.slots ?? [])].sort());
    }
  });

  const stack = (...blocks: Block[]): Stack => ({ id: 's', x: 0, y: 0, blocks });
  it('takes a block with everything under it, or alone', () => {
    const [a, b, c] = [makeBlock('start'), makeBlock('right'), makeBlock('up')];
    const all = [stack(a, b, c)];
    expect(take(all, b.id).taken).toEqual([b, c]);
    expect(take(all, b.id).stacks[0].blocks).toEqual([a]);
    expect(take(all, b.id, true).stacks[0].blocks).toEqual([a, c]);
    expect(all[0].blocks).toHaveLength(3);
  });
  it('joins blocks inside trays and slots, at any depth', () => {
    const loop = B('forever', {}, { body: [B('if')] });
    let s = [stack(B('start'), loop)];
    const cond = loop.body![0];
    s = drop(s, [B('and')], { kind: 'slot', block: cond.id, slot: 'test' });
    const and = findBlock(s, cond.id)!.test!;
    s = drop(s, [B('edge')], { kind: 'slot', block: and.id, slot: 'b' });
    s = drop(s, [B('turn')], { kind: 'list', list: { block: cond.id, tray: 'body' }, index: 0 });
    expect([...walk(s[0].blocks)].map((b) => b.op)).toEqual(['start', 'forever', 'if', 'and', 'edge', 'turn']);
    expect(findBlock(take(s, and.id).stacks, cond.id)!.test).toBeNull();
  });
  it('a question that is replaced, or blocks after a last block, come loose instead of getting lost', () => {
    const i = B('if', {}, { test: B('edge') });
    let s = drop([stack(i)], [B('chance')], { kind: 'slot', block: i.id, slot: 'test' });
    expect(s.map((x) => x.blocks[0].op)).toEqual(['if', 'edge']);
    s = drop([stack(B('start'), B('up'))], [B('win')], { kind: 'list', list: { stack: 's' }, index: 1 });
    expect(s.map((x) => x.blocks.map((b) => b.op))).toEqual([['start', 'win'], ['up']]);
  });
  it('stacks never end up on top of each other', () => {
    const at = (id: string, x: number, y: number, n: number): Stack => ({ id, x, y, blocks: Array.from({ length: n }, () => B('up')) });
    const s = settle([at('a', 16, 16, 4), at('b', 40, 100, 2), at('c', 400, 60, 1)]);
    expect(s.map((q) => q.id)).toEqual(['a', 'b', 'c']);
    expect(s[1].y).toBeGreaterThanOrEqual(16 + 4 * 48);
    expect(s[2]).toMatchObject({ x: 400, y: 60 });
  });
  it('copies get their own ids and tidy keeps every stack', () => {
    const b = B('repeat', {}, { body: [B('up')] });
    const c = cloneBlock(b);
    expect(c.id).not.toBe(b.id);
    expect(c.body![0].id).not.toBe(b.body![0].id);
    expect(tidy(Array.from({ length: 9 }, () => ({ ...stack(B('start'), B('up')), id: String(Math.random()) }))).length).toBe(9);
  });
  it('a damaged save is repaired or refused, never a crash', () => {
    expect(clean(null)).toBeNull();
    expect(clean({ id: 'x', levels: [] })).toBeNull();
    const p = one([B('start'), B('right', { n: 2 })]);
    expect(clean(JSON.parse(JSON.stringify(p)))!.levels[0].actors[0].stacks[0].blocks).toEqual(p.levels[0].actors[0].stacks[0].blocks);
    const bad = JSON.parse(JSON.stringify(p));
    bad.levels[0].place = 'gone';
    bad.levels[0].actors[0].art = 'gone';
    bad.levels[0].actors[0].stacks[0].blocks.push({ id: 'z', op: 'teleport' }, { id: 'y', op: 'if' });
    const c = clean(bad)!;
    expect(c.levels[0].place in PLACES && c.levels[0].actors[0].art in ART).toBe(true);
    expect(c.levels[0].actors[0].stacks[0].blocks.map((b) => b.op)).toEqual(['start', 'right', 'if']);
    new World(c).play(1);
  });
});

describe('running a game', () => {
  it('one step is one square, one block after the other', () => {
    const w = new World(one([B('start'), B('right', { n: 3 }), B('up', { n: 2 })])).play(3);
    expect(me(w).x).toBeCloseTo(350);
    expect(me(w).y).toBeCloseTo(100);
  });
  it('holding a key keeps going and stacks run side by side', () => {
    const w = new World(one([B('key', { key: 'right' }), B('right')], [B('key', { key: 'down' }), B('down')]));
    hold(w, 'right', 'down');
    w.play(0.9);
    expect(me(w).x).toBeGreaterThan(350);
    expect(me(w).y).toBeGreaterThan(300);
    hold(w);
    w.play(1);
    expect((me(w).x - 200) % 50).toBeCloseTo(0);
  });
  it('if, or else, and, or, not and empty slots', () => {
    const run = (q: Block | null) => new World(one([B('start'), B('ifelse', {}, { test: q, body: [B('plus', { n: 1 })], other: [B('plus', { n: 10 })] })])).play(0.2).score;
    const yes = () => B('score', { cmp: 'exactly', n: 0 });
    const no = () => B('score', { cmp: 'atleast', n: 1 });
    expect(run(yes())).toBe(1);
    expect(run(no())).toBe(10);
    expect(run(null)).toBe(10);
    expect(run(B('and', {}, { a: yes(), b: no() }))).toBe(10);
    expect(run(B('and', {}, { a: yes(), b: yes() }))).toBe(1);
    expect(run(B('or', {}, { a: no(), b: yes() }))).toBe(1);
    expect(run(B('not', {}, { a: no() }))).toBe(1);
  });
  it('repeat, repeat until, wait until', () => {
    expect(new World(one([B('start'), B('repeat', { n: 4 }, { body: [B('plus')] })])).play(1).score).toBe(4);
    const w = new World(one([B('start'), B('until', {}, { test: B('touching', { who: 'it' }), body: [B('right')] }), B('win')])).play(5);
    expect(w.status).toBe('win');
    const u = new World(one([B('start'), B('waituntil', {}, { test: B('held', { key: 'a' }) }), B('win')])).play(1);
    expect(u.status).toBe('play');
    u.press('a');
    expect(u.play(0.1).status).toBe('win');
  });
  it('touching starts once per bump, and again after moving apart', () => {
    const w = new World(one([B('start'), B('goto', { spot: '@it' }), B('wait', { n: 1 }), B('goto', { spot: 'home' }), B('wait', { n: 1 }), B('goto', { spot: '@it' })], [B('touch', { who: 'it' }), B('plus')]));
    expect(w.play(0.8).score).toBe(1);
    expect(w.play(3).score).toBe(2);
  });
  it('lives run out, bells ring, levels follow each other and score carries over', () => {
    expect(new World(one([B('start'), B('repeat', { n: 3 }, { body: [B('hurt')] })])).play(1).status).toBe('lose');
    const p = one([B('start'), B('plus', { n: 5 }), B('ring', { bell: 'blue' })], [B('hear', { bell: 'blue' }), B('next')]);
    p.levels.push(level('moon', who('me', 'zippy', 100, 100, {}, [B('start'), B('waituntil', {}, { test: B('score', { n: 5 }) }), B('next')])));
    const w = new World(p).play(0.2);
    expect(w.level === 1 || w.status === 'win').toBe(true);
    expect(w.play(1).status).toBe('win');
  });
  it('falls onto the floor and onto things, is carried, and is stopped by walls', () => {
    const p = game('f', 'F', [level('valley', who('me', 'zippy', 200, 60, { falls: true }, [B('key', { key: 'right' }), B('right')]), who('lift', 'crate', 200, 300, {}, [B('start'), B('wait', { n: 1.5 }), B('left', { n: 1 })]), who('wall', 'crate', 500, 380))]);
    const w = new World(p).play(1.4);
    expect(me(w).onGround).toBe(true);
    expect(w.box(me(w)).b).toBeCloseTo(252, 0);
    w.play(1);
    expect(me(w).x).toBeCloseTo(150, 0);
    hold(w, 'right');
    w.play(6);
    expect(w.box(me(w)).r).toBeLessThanOrEqual(453);
    expect(w.box(me(w)).b).toBeCloseTo(PLACES.valley.floor, 0);
  });
  it('endless copies and tight loops stay under control', () => {
    const w = new World(one([B('start'), B('forever', {}, { body: [B('copy', { who: 'me' })] })], [B('copied'), B('forever', {}, { body: [B('repeat', { n: 99 }, { body: [B('copy', { who: 'me' })] })] })]));
    const t = performance.now();
    w.play(3);
    expect(w.beings.length).toBeLessThanOrEqual(90);
    expect(performance.now() - t).toBeLessThan(4000);
  });
  it('every block runs without trouble, with its usual values', () => {
    for (const op of Object.keys(OPS) as Op[]) {
      const s = OPS[op] as { shape: string };
      const b = makeBlock(op);
      const p = one(s.shape === 'hat' ? [b, B('plus')] : s.shape === 'check' ? [B('start'), B('if', {}, { test: b })] : [B('start'), b]);
      new World(p, 0, 7).play(1.5, (w) => (hold(w, 'right', 'up'), w.tap(200, 200)));
    }
  });
});

const withSolution = (n: number): Project => {
  const l = LESSONS[n];
  const p = JSON.parse(JSON.stringify(l.project)) as Project;
  const a = p.levels[0].actors.find((x) => x.id === l.code)!;
  for (const want of l.solution) {
    a.stacks = a.stacks.filter((s) => !(s.blocks[0].op === want[0].op && JSON.stringify(s.blocks[0].args) === JSON.stringify(want[0].args)));
    a.stacks.push({ id: 'sol' + a.stacks.length, x: 0, y: 0, blocks: want.map(cloneBlock) });
  }
  return p;
};
/** Plays each lesson the way a child would, once its blocks are right. */
const DRIVE: Record<number, (w: World) => void> = {
  2: (w) => steer(w, 'finn', 640, 400),
  3: (w) => hold(w, 'right', ...(w.beings[0].x > 305 && w.beings[0].x < 340 ? (['up'] as Key[]) : [])),
  5: (w) => {
    const c = w.beings.find((b) => b.def.id === 'coin');
    if (c) steer(w, 'miso', c.x, c.y);
  },
  7: (w) => steer(w, 'nova', w.score ? 700 : w.time < 3 ? 700 : 90, 0),
  8: (w) => steer(w, 'nova', 600, 0, w.beings.find((b) => b.def.id === 'nova')!.x > 570 ? ['a'] : []),
  9: (w) => steer(w, 'ship', 110, w.time % 5 < 2.5 ? 180 : 300, w.time % 0.6 < 0.05 ? ['a'] : []),
};

describe('lessons', () => {
  it('there are ten, one for each stage', () => expect(LESSONS).toHaveLength(10));
  LESSONS.forEach((l, n) => {
    it(`${n + 1} ${l.title}: can be won with its solution, and not without building anything`, () => {
      const p = withSolution(n);
      const me = p.levels[0].actors.find((a) => a.id === l.code)!;
      for (const seed of [1, 2, 3]) {
        const w = new World(p, 0, seed).play(60, DRIVE[n]);
        expect(w.status, `seed ${seed}`).toBe('win');
        expect(l.nudge?.(w, me) ?? null).toBeNull();
      }
      const bare = new World(l.project, 0, 1).play(25, DRIVE[n]);
      expect(bare.status).not.toBe('win');
    });
    it(`${n + 1}: following the hints one by one builds the solution, with blocks from its box`, () => {
      let stacks = JSON.parse(JSON.stringify(l.project.levels[0].actors.find((a) => a.id === l.code)!.stacks)) as Stack[];
      const given = l.project.levels[0].actors.find((a) => a.id === l.code)!.stacks.map((s) => s.blocks);
      const box = new Map(l.ops.map((o) => (Array.isArray(o) ? o : [o, {}]) as [Op, Record<string, string | number>]));
      let left = 40;
      for (;;) {
        const h = nextHint(stacks, l.solution, given);
        if (h.kind === 'play') break;
        if (--left < 0) throw new Error('the hints go round in circles: ' + JSON.stringify(h));
        if (h.kind === 'set') {
          const b = findBlock(stacks, h.block)!;
          b.args![h.arg] = h.value;
        } else {
          expect(box.has(h.op), h.op).toBe(true);
          const blocks = [B(h.op, box.get(h.op))];
          if (h.to === 'board') stacks = drop(stacks, blocks, { kind: 'board', x: 0, y: 0 });
          else if ('slot' in h.to) stacks = drop(stacks, blocks, { kind: 'slot', block: h.to.block, slot: h.to.slot });
          else stacks = drop(stacks, blocks, { kind: 'list', ...h.to });
        }
      }
      expect(left).toBeLessThan(40);
      // and what the hints built really wins
      const p = JSON.parse(JSON.stringify(l.project)) as Project;
      p.levels[0].actors.find((a) => a.id === l.code)!.stacks = stacks;
      expect(new World(p, 0, 1).play(60, DRIVE[n]).status).toBe('win');
    });
  });
  it('the crab in lesson 4 leaves a child plenty of room to time the jump', () => {
    const p = withSolution(3);
    let good = 0;
    for (let t = 0; t < 0.8; t += 0.02) {
      const w = new World(p, 0, 1);
      w.press('right');
      let safe = true;
      w.play(3, (q) => {
        if (q.time > t && !q.held.has('up')) q.press('up');
        if (q.time > 0.4 && q.beings[0].x < 95) safe = false;
      });
      if (safe && w.status === 'win') good++;
    }
    expect(good * 0.02).toBeGreaterThan(0.35);
  });
  it('the door that opens without the key is caught', () => {
    const p = JSON.parse(JSON.stringify(LESSONS[7].project)) as Project;
    const door = p.levels[0].actors.find((a) => a.id === 'door')!;
    door.stacks[0].blocks.push(B('win'));
    const w = new World(p).play(10, (x) => steer(x, 'nova', 700, 0));
    expect(w.status).toBe('win');
    expect(LESSONS[7].nudge!(w, door)).toContain('without the key');
  });
});

describe('ready-made games', () => {
  const near = (w: World, id: string) => w.beings.filter((b) => b.def.id === id && !b.hidden);
  const BOTS: Record<string, () => (w: World) => void> = {
    'star-shower': () => (w) => {
      const s = near(w, 'star').sort((a, b) => b.y - a.y)[0];
      if (s) steer(w, 'basket', s.x, 0);
    },
    'shark-escape': () => (w) => {
      const g = near(w, 'gem')[0];
      if (g) steer(w, 'finn', g.x, g.y);
    },
    'key-quest': () => {
      const ways = [[[75, 75], [650, 60], [650, 420], [720, 420]], [[75, 455], [700, 455], [75, 455], [75, 60], [720, 60]]];
      let at = 0;
      let lvl = 0;
      let lives = 9;
      return (w) => {
        if (w.level !== lvl || w.lives !== lives) [lvl, at, lives] = [w.level, w.level === lvl && w.score > lvl ? (lvl ? 3 : 1) : 0, w.lives];
        const b = w.beings[0];
        const [x, y] = ways[w.level][Math.min(at, ways[w.level].length - 1)];
        if (Math.hypot(b.x - x, b.y - y) < 14) at++;
        steer(w, 'nova', x, y);
      };
    },
    'space-zap': () => (w) => {
      const s = near(w, 'ship')[0];
      const foe = (w.level ? near(w, 'boss') : near(w, 'bat')).sort((a, b) => a.x - b.x)[0];
      const danger = (w.level ? near(w, 'rock') : []).find((r) => r.x > s.x - 40 && r.x < s.x + 330 && Math.abs(r.y - s.y) < 75);
      const y = danger ? (danger.y > 250 ? danger.y - 110 : danger.y + 110) : foe?.y ?? 250;
      steer(w, 'ship', 120, y, w.time % 0.6 < 0.05 ? ['a'] : []);
    },
    'island-hop': () => {
      let keys: Key[] = [];
      return (w) => {
        const b = w.beings.find((q) => q.def.id === 'zippy')!;
        if (b.onGround || !keys.length) {
          if (w.level === 0) {
            const c = near(w, 'crab')[0];
            keys = Math.abs(c.x - b.x) < 95 ? ['right', 'up'] : ['right'];
          } else if (b.y > 330) keys = b.x > 130 && b.x < 260 ? ['right', 'up'] : b.x <= 130 ? ['right'] : ['left'];
          else if (b.y > 240) keys = ['right', 'up'];
          else if (b.y < 90 && b.x < 500) keys = ['left'];
          else if (b.x < 540) keys = b.x > 500 ? ['right', 'up'] : ['right'];
          else keys = b.y < 65 ? ['left', 'up'] : b.x < 600 ? ['right'] : [];
        }
        hold(w, ...keys);
      };
    },
  };
  for (const { project } of STARTERS) {
    it(`${project.name}: everyone it names is there, and it can be ${BOTS[project.id] ? 'won' : 'played'}`, () => {
      expect(clean(JSON.parse(JSON.stringify(project)))).toMatchObject({ name: project.name });
      for (const l of project.levels) {
        const ids = new Set([...l.actors.map((a) => a.id), 'any', 'me']);
        expect(ids.size).toBe(l.actors.length + 2);
        for (const b of levelBlocks(l)) if (b.args && 'who' in b.args) expect(ids.has(String(b.args.who)), `${b.op} ${b.args.who}`).toBe(true);
      }
      if (!BOTS[project.id]) {
        const w = new World(project).play(6, (x) => x.beings.forEach((b) => x.tap(b.x, b.y)));
        expect(w.status).toBe('play');
        return;
      }
      let wins = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const w = new World({ ...project, lives: 9 }, 0, seed).play(150, BOTS[project.id]());
        if (w.status === 'win') wins++;
      }
      expect(wins).toBeGreaterThanOrEqual(3);
    });
  }
});

describe('drawings', () => {
  const parser = new DOMParser();
  it('every character and background is a proper picture with nothing left to fill in', () => {
    for (const [id, svg] of [...Object.keys(ART).map((k) => [k, artSvg(k, '#4aa8f0')]), ...Object.keys(PLACES).map((k) => [k, placeSvg(k)])]) {
      expect(parser.parseFromString(svg, 'image/svg+xml').querySelector('parsererror'), id).toBeNull();
      expect(svg, id).not.toMatch(/\{[AB]\}|undefined|NaN|https?:\/\/(?!www\.w3\.org)/);
    }
  });
  it('standing characters stand on the ground', () => {
    const w = new World(game('g', 'G', [level('beach', who('me', 'miso', 200, ground('beach', 'miso'), { falls: true }))])).play(0.5);
    expect(w.beings[0].y).toBeCloseTo(ground('beach', 'miso'), 0);
  });
  it('the games kept here never name the products that inspired them', () => {
    expect(JSON.stringify([STARTERS, LESSONS.map((l) => [l.title, l.goal, l.learned]), OPS]) + projectBlocks(STARTERS[0].project).length).not.toMatch(/scratch/i);
  });
});
