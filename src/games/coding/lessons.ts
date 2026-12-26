/**
 * The ten lessons. Each one is a small game with one part missing. The child builds that part, plays it,
 * and wins. `solution` is one way to build it: the hints lead there, but any build that wins counts.
 */
import { B, game, ground, level, who } from './kit';
import { Actor, ArgValue, Block, Op, Project, Stack, TrayKey, SlotKey, actorBlocks, opSpec } from './model';
import { ListRef } from './program';
import { World } from './world';

export interface Lesson {
  title: string;
  /** What to do, in a sentence a first grader can follow. Also read aloud. */
  goal: string;
  /** The new idea, shown after winning. */
  learned: string;
  project: Project;
  /** Whose blocks the child builds. */
  code: string;
  ops: (Op | [Op, Record<string, ArgValue>])[];
  solution: Block[][];
  /** Won without the new idea? Says what to try. Nothing means the lesson is done. */
  nudge?: (w: World, me: Actor) => string | null;
}

const has = (me: Actor, op: Op) => actorBlocks(me).some((b) => b.op === op);
const goalStar = (x: number, y: number, hero: string, art = 'star') => who('goal', art, x, y, {}, [B('touch', { who: hero }), B('sound', { sound: 'yay' }), B('win')]);

const V = 'valley';
export const LESSONS: Lesson[] = [
  {
    title: 'First steps',
    goal: 'Help Zippy walk to the star. Snap Go right under the start block, then tap its number.',
    learned: 'Blocks run from top to bottom when the game starts.',
    code: 'zippy',
    project: game('lesson-1', 'Zippy finds a star', [level(V, who('zippy', 'zippy', 125, ground(V, 'zippy'), { falls: true }, [B('start')]), goalStar(425, ground(V, 'star'), 'zippy'))]),
    ops: ['right', 'left', 'jump'],
    solution: [[B('start'), B('right', { n: 5 })]],
  },
  {
    title: 'One after another',
    goal: 'Fly Buzz over the crates to the apple. Go up, then right, then down.',
    learned: 'The order of the blocks matters. Each one waits for the one above it.',
    code: 'buzz',
    project: game('lesson-2', 'Buzz gets lunch', [level(V, who('buzz', 'buzz', 125, 380, {}, [B('start')]), who('c1', 'crate', 400, 380), who('c2', 'crate', 400, 280), goalStar(675, 390, 'buzz', 'apple'))]),
    ops: ['up', 'down', 'right', 'left'],
    solution: [[B('start'), B('up', { n: 4 }), B('right', { n: 11 }), B('down', { n: 4 })]],
  },
  {
    title: 'You drive',
    goal: 'Make the down arrow work too. Then drive Finn to the gem.',
    learned: 'A key block waits for the player. That is how you make a game you can steer.',
    code: 'finn',
    project: game('lesson-3', 'Finn finds treasure', [level('sea', who('finn', 'finn', 100, 100, {}, [B('key', { key: 'right' }), B('right', { n: 1 })], [B('key', { key: 'down' })]), goalStar(640, 400, 'finn', 'gem'))]),
    ops: ['down', 'up', 'left', 'right', ['key', { key: 'up' }]],
    solution: [[B('key', { key: 'right' }), B('right', { n: 1 })], [B('key', { key: 'down' }), B('down', { n: 1 })]],
  },
  {
    title: 'Jump!',
    goal: 'Make Zippy jump when you press the up arrow. Hop over the crab and get to the flag.',
    learned: 'Now you know how to make a running and jumping game.',
    code: 'zippy',
    project: game('lesson-4', 'Crab hop', [
      level('beach', who('zippy', 'zippy', 90, ground('beach', 'zippy'), { falls: true }, [B('key', { key: 'right' }), B('right', { n: 1 })], [B('key', { key: 'left' }), B('left', { n: 1 })], [B('touch', { who: 'crab' }), B('sound', { sound: 'uhoh' }), B('goto', { spot: 'home' })]),
        who('crab', 'snap', 400, ground('beach', 'snap', 0.65), { size: 0.65 }), goalStar(690, ground('beach', 'flag'), 'zippy', 'flag')),
    ]),
    ops: [['key', { key: 'a' }], ['jump', { n: 3 }], 'sound'],
    solution: [[B('key', { key: 'up' }), B('jump', { n: 3 })]],
  },
  {
    title: 'Again and again',
    goal: 'Hoppy climbs one stair with Go up and Go right. Put them in Repeat to climb them all.',
    learned: 'Repeat does the same blocks again, so you don\'t have to build them over and over.',
    code: 'hoppy',
    project: game('lesson-5', 'Hoppy climbs the stairs', [
      level('castle', who('hoppy', 'hoppy', 175, ground('castle', 'hoppy', 0.6), { size: 0.6 }, [B('start')]), ...[0, 1, 2, 3, 4].map((i) => who(`s${i}`, 'bricks', 225 + i * 50, 411 - i * 50, {})), goalStar(425, 128, 'hoppy')),
    ]),
    ops: [['repeat', { n: 2 }], 'up', 'right'],
    solution: [[B('start'), B('repeat', { n: 5 }, { body: [B('up', { n: 1 }), B('right', { n: 1 })] })]],
    nudge: (_, me) => (has(me, 'repeat') ? null : 'You made it! Now try it with a Repeat block. It needs far fewer blocks.'),
  },
  {
    title: 'When we touch',
    goal: 'You are building the coin. When it touches Miso, add 1 to the score, then remove the coin.',
    learned: 'Touch blocks make things happen when characters meet. Copies follow the same blocks.',
    code: 'coin',
    project: game('lesson-6', 'Miso\'s coin hunt', [
      level('forest', who('miso', 'miso', 400, 390, { size: 0.9 }, [B('start'), B('speed', { speed: 'fast' }), B('steer', { how: 'all' })], [B('reach', { n: 5 }), B('sound', { sound: 'yay' }), B('win')]),
        who('coin', 'coin', 400, 120, {}, [B('start'), B('repeat', { n: 4 }, { body: [B('copy', { who: 'me' })] })], [B('copied'), B('goto', { spot: 'random' })])),
    ]),
    ops: ['touch', 'plus', ['sound', { sound: 'coin' }], 'remove'],
    solution: [[B('touch', { who: 'miso' }), B('plus', { n: 1 }), B('remove')]],
  },
  {
    title: 'What if?',
    goal: 'Wisp gets stuck at the edge. Inside Forever, add If with the question at the edge? and put Turn around in it.',
    learned: 'If asks a question. The blocks inside only run when the answer is yes.',
    code: 'wisp',
    project: game('lesson-7', 'Wisp flies home', [
      level('city', who('wisp', 'wisp', 500, 230, {}, [B('start'), B('speed', { speed: 'fast' }), B('forever', {}, { body: [B('ahead', { n: 1 })] })]), goalStar(90, 230, 'wisp')),
    ]),
    ops: ['if', 'edge', 'turn', 'jump'],
    solution: [[B('start'), B('speed', { speed: 'fast' }), B('forever', {}, { body: [B('ahead', { n: 1 }), B('if', {}, { test: B('edge'), body: [B('turn')] })] })]],
    nudge: (_, me) => (has(me, 'if') ? null : 'Wisp made it! Now try it with an If block, so Wisp can turn around every time.'),
  },
  {
    title: 'Or else',
    goal: 'You are building the door. If the score is at least 1, you win. Or else, the door says find the key.',
    learned: 'If with Or else picks one way or the other, so something always happens.',
    code: 'door',
    project: game('lesson-8', 'The locked door', [
      level('castle', who('nova', 'nova', 520, ground('castle', 'nova'), { falls: true }, [B('start'), B('speed', { speed: 'fast' }), B('steer', { how: 'sides' })]),
        who('door', 'door', 700, ground('castle', 'door'), {}, [B('touch', { who: 'nova' })]), who('key', 'key', 90, 400, {}, [B('touch', { who: 'nova' }), B('plus', { n: 1 }), B('sound', { sound: 'coin' }), B('remove')])),
    ]),
    ops: ['ifelse', ['score', { n: 1 }], 'win', ['say', { text: 'Find the key!' }]],
    solution: [[B('touch', { who: 'nova' }), B('ifelse', {}, { test: B('score', { cmp: 'atleast', n: 1 }), body: [B('win')], other: [B('say', { text: 'Find the key!' })] })]],
    nudge: (w, me) => (w.score < 1 ? 'The door opened without the key! Put You win! inside If score at least 1.' : has(me, 'ifelse') ? null : 'It works! Now use the If block with Or else, so the door can talk when there is no key.'),
  },
  {
    title: 'This and that',
    goal: 'Blaze takes off only when Nova is touching it and you hold the A button. Build it with And.',
    learned: 'And needs two yes answers. Or needs one. Not flips the answer.',
    code: 'blaze',
    project: game('lesson-9', 'Ready for takeoff', [
      level('moon', who('blaze', 'rocket', 600, ground('moon', 'rocket', 1.3), { size: 1.3 }, [B('start')]),
        who('nova', 'nova', 110, ground('moon', 'nova'), { falls: true }, [B('start'), B('steer', { how: 'sides' })], [B('hear', { bell: 'blue' }), B('hide')]), goalStar(600, 50, 'blaze')),
    ]),
    ops: ['waituntil', 'and', ['touching', { who: 'nova' }], ['held', { key: 'a' }], ['up', { n: 1 }], 'or', 'not'],
    solution: [[B('start'), B('waituntil', {}, { test: B('and', {}, { a: B('touching', { who: 'nova' }), b: B('held', { key: 'a' }) }) }), B('up', { n: 8 })]],
    nudge: (w, me) => {
      const and = actorBlocks(me).find((b) => b.op === 'and');
      if (!and?.a || !and.b) return 'Blaze took off! Now make it wait until Nova is touching it and A is held.';
      const nova = w.beings.find((b) => b.def.id === 'nova');
      return nova && Math.abs(nova.x - 600) > 160 ? 'Blaze left without Nova! Check both questions in the And block.' : null;
    },
  },
  {
    title: 'Beat the boss',
    goal: 'Two jobs for the saucer. When A is pressed, copy a Fireball here. When it touches a Rock, lose a life.',
    learned: 'You know all the big ideas now. Time to make your own game!',
    code: 'ship',
    project: game('lesson-10', 'Dragon battle', [
      level('space', who('ship', 'saucer', 110, 250, {}, [B('start'), B('speed', { speed: 'fast' }), B('steer', { how: 'all' })]),
        who('fire', 'spark', 400, 30, {}, [B('start'), B('hide')], [B('copied'), B('speed', { speed: 'turbo' }), B('until', {}, { test: B('or', {}, { a: B('edge'), b: B('touching', { who: 'boss' }) }), body: [B('ahead', { n: 1 })] }), B('remove')]),
        who('boss', 'sparky', 660, 230, { size: 2, flip: true, color: '#ff5c4d' }, [B('start'), B('forever', {}, { body: [B('up', { n: 2 }), B('copy', { who: 'rock' }), B('down', { n: 4 }), B('copy', { who: 'rock' }), B('up', { n: 2 })] })], [B('touch', { who: 'fire' }), B('plus', { n: 1 }), B('sound', { sound: 'roar' })], [B('reach', { n: 5 }), B('sound', { sound: 'boom' }), B('win')]),
        who('rock', 'rock', 400, 40, {}, [B('start'), B('hide')], [B('copied'), B('left', { n: 1 }), B('until', {}, { test: B('edge'), body: [B('left', { n: 1 })] }), B('remove')])),
    ]),
    ops: [['key', { key: 'a' }], ['copy', { who: 'fire' }], ['sound', { sound: 'zap' }], ['touch', { who: 'rock' }], 'hurt', 'wait'],
    solution: [[B('key', { key: 'a' }), B('copy', { who: 'fire' })], [B('touch', { who: 'rock' }), B('hurt')]],
    nudge: (_, me) => (has(me, 'hurt') ? null : 'You beat the dragon! One more job: when the saucer touches a Rock, lose a life.'),
  },
];

/** The next thing to do to get closer to the solution. */
export type Hint =
  | { kind: 'add'; op: Op; to: { list: ListRef; index: number } | { block: string; slot: SlotKey } | 'board' }
  | { kind: 'set'; block: string; arg: string; value: ArgValue }
  | { kind: 'play' };

const LOOSE_ARGS = new Set(['text', 'sound']);
/** `given` are the stacks the lesson started with: they are not the child's to rebuild. */
export function nextHint(stacks: Stack[], solution: Block[][], given: Block[][] = []): Hint {
  const argHint = (c: Block, s: Block): Hint | null => {
    for (const [k, v] of Object.entries(s.args ?? {})) if (!LOOSE_ARGS.has(opSpec(s.op).args![k].kind) && c.args?.[k] !== v) return { kind: 'set', block: c.id, arg: k, value: v };
    return null;
  };
  const inside = (c: Block, s: Block): Hint | null => {
    const a = argHint(c, s);
    if (a) return a;
    for (const slot of ['test', 'a', 'b'] as SlotKey[]) {
      const want = s[slot];
      if (!want) continue;
      const got = c[slot];
      if (!got || got.op !== want.op) return { kind: 'add', op: want.op, to: { block: c.id, slot } };
      const h = inside(got, want);
      if (h) return h;
    }
    for (const tray of ['body', 'other'] as TrayKey[]) {
      const want = s[tray];
      if (!want) continue;
      const h = lists(c[tray] ?? [], want, { block: c.id, tray });
      if (h) return h;
    }
    return null;
  };
  const lists = (cur: Block[], want: Block[], list: ListRef): Hint | null => {
    for (let i = 0; i < want.length; i++) {
      if (cur[i]?.op !== want[i].op) return { kind: 'add', op: want[i].op, to: { list, index: i } };
      const h = inside(cur[i], want[i]);
      if (h) return h;
    }
    return null;
  };
  const used = new Set<string>();
  const pairs = solution.map((want) => {
    const same = stacks.filter((s) => !used.has(s.id) && s.blocks[0]?.op === want[0].op);
    const best = same.find((s) => !argHint(s.blocks[0], want[0])) ?? same.find((s) => ![...solution, ...given].some((o) => o[0].op === s.blocks[0].op && !argHint(s.blocks[0], o[0])));
    if (best) used.add(best.id);
    return { want, best };
  });
  for (const { want, best } of pairs) {
    if (!best) return { kind: 'add', op: want[0].op, to: 'board' };
    const h = lists(best.blocks, want, { stack: best.id });
    if (h) return h;
  }
  return { kind: 'play' };
}
