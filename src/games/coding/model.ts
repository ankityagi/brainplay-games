/** What a game made in Code Quest is made of, and the list of every block. No drawing and no React here. */

export type Cat = 'start' | 'move' | 'show' | 'logic' | 'check' | 'game';
/** hat: begins a stack. step: goes in the middle. cap: nothing can follow it. check: a question that plugs into a slot. */
export type Shape = 'hat' | 'step' | 'cap' | 'check';
export type ArgKind = 'num' | 'who' | 'key' | 'bell' | 'spot' | 'speed' | 'steer' | 'cmp' | 'text' | 'sound' | 'art';
export type ArgValue = number | string;

export interface ArgSpec {
  kind: ArgKind;
  def: ArgValue;
  min?: number;
  max?: number;
}

export interface OpSpec {
  cat: Cat;
  shape: Shape;
  /** The words on the block. {n} is a value to tap and change, {test} a slot for a question. */
  words: string;
  /** Read aloud when a child asks what the block does. */
  help: string;
  /** Shown before "All blocks" is switched on. */
  easy?: boolean;
  args?: Record<string, ArgSpec>;
  slots?: SlotKey[];
  trays?: { key: TrayKey; label?: string }[];
}

export type SlotKey = 'test' | 'a' | 'b';
export type TrayKey = 'body' | 'other';

const steps = (def = 1): Record<string, ArgSpec> => ({ n: { kind: 'num', def, min: 1, max: 20 } });
const who: ArgSpec = { kind: 'who', def: '' };
const key: ArgSpec = { kind: 'key', def: 'right' };
const bell: ArgSpec = { kind: 'bell', def: 'red' };
const cmp: ArgSpec = { kind: 'cmp', def: 'atleast' };

const spec = <T extends Record<string, OpSpec>>(t: T) => t;

export const OPS = spec({
  // --- Start: what sets a stack going
  start: { cat: 'start', shape: 'hat', easy: true, words: 'When the game starts', help: 'The blocks under this one run as soon as the game starts.' },
  tap: { cat: 'start', shape: 'hat', easy: true, words: 'When I am tapped', help: 'Runs when the player taps or clicks this character.' },
  key: { cat: 'start', shape: 'hat', easy: true, words: 'When {key} is pressed', args: { key }, help: 'Runs when the player presses this button, and keeps going while they hold it.' },
  touch: { cat: 'start', shape: 'hat', easy: true, words: 'When I touch {who}', args: { who }, help: 'Runs each time this character bumps into the other one.' },
  hear: { cat: 'start', shape: 'hat', words: 'When I hear {bell}', args: { bell }, help: 'Runs when any character rings the bell of this color.' },
  reach: { cat: 'start', shape: 'hat', words: 'When the score gets to {n}', args: { n: { kind: 'num', def: 5, min: 1, max: 999 } }, help: 'Runs once, when the score reaches this number.' },
  copied: { cat: 'start', shape: 'hat', words: 'When I am a new copy', help: 'Runs on every new copy of this character, as soon as it is made.' },

  // --- Move
  right: { cat: 'move', shape: 'step', easy: true, words: 'Go right {n}', args: steps(), help: 'Walk to the right this many steps.' },
  left: { cat: 'move', shape: 'step', easy: true, words: 'Go left {n}', args: steps(), help: 'Walk to the left this many steps.' },
  up: { cat: 'move', shape: 'step', easy: true, words: 'Go up {n}', args: steps(), help: 'Move up this many steps.' },
  down: { cat: 'move', shape: 'step', easy: true, words: 'Go down {n}', args: steps(), help: 'Move down this many steps.' },
  jump: { cat: 'move', shape: 'step', easy: true, words: 'Jump {n}', args: { n: { kind: 'num', def: 2, min: 1, max: 8 } }, help: 'Jump this many steps high and land again.' },
  steer: { cat: 'move', shape: 'step', easy: true, words: 'Arrows move me {how}', args: { how: { kind: 'steer', def: 'all' } }, help: 'From now on the player drives this character with the arrows. If it can fall, up makes it jump.' },
  speed: { cat: 'move', shape: 'step', easy: true, words: 'My speed is {speed}', args: { speed: { kind: 'speed', def: 'fast' } }, help: 'Makes this character slower or faster from now on.' },
  ahead: { cat: 'move', shape: 'step', words: 'Go ahead {n}', args: steps(), help: 'Walk the way this character is facing.' },
  turn: { cat: 'move', shape: 'step', words: 'Turn around', help: 'Face the other way.' },
  toward: { cat: 'move', shape: 'step', words: 'Chase {who} {n}', args: { who, n: { kind: 'num', def: 1, min: 1, max: 20 } }, help: 'Go this many steps straight toward the other character.' },
  goto: { cat: 'move', shape: 'step', words: 'Hop to {spot}', args: { spot: { kind: 'spot', def: 'home' } }, help: 'Be at another place right away: the starting spot, a surprise spot, or where someone is.' },

  // --- Looks and sounds
  say: { cat: 'show', shape: 'step', easy: true, words: 'Say {text}', args: { text: { kind: 'text', def: 'Hi!' } }, help: 'Shows these words in a bubble for a moment.' },
  sound: { cat: 'show', shape: 'step', easy: true, words: 'Play {sound}', args: { sound: { kind: 'sound', def: 'pop' } }, help: 'Plays a sound.' },
  hide: { cat: 'show', shape: 'step', easy: true, words: 'Hide', help: 'Nobody can see or touch this character until it shows again.' },
  show: { cat: 'show', shape: 'step', easy: true, words: 'Show', help: 'Makes a hidden character come back.' },
  grow: { cat: 'show', shape: 'step', easy: true, words: 'Grow', help: 'Gets a bit bigger.' },
  shrink: { cat: 'show', shape: 'step', easy: true, words: 'Shrink', help: 'Gets a bit smaller.' },
  spin: { cat: 'show', shape: 'step', words: 'Spin {n}', args: { n: { kind: 'num', def: 1, min: 1, max: 20 } }, help: 'Spins all the way around this many times.' },
  look: { cat: 'show', shape: 'step', words: 'Turn into {art}', args: { art: { kind: 'art', def: 'egg' } }, help: 'Changes what this character looks like.' },

  // --- Logic
  repeat: { cat: 'logic', shape: 'step', easy: true, words: 'Repeat {n}', args: { n: { kind: 'num', def: 3, min: 1, max: 99 } }, trays: [{ key: 'body' }], help: 'Does the blocks inside again and again, this many times.' },
  forever: { cat: 'logic', shape: 'cap', easy: true, words: 'Forever', trays: [{ key: 'body' }], help: 'Does the blocks inside over and over until the game ends.' },
  wait: { cat: 'logic', shape: 'step', easy: true, words: 'Wait {n} sec', args: { n: { kind: 'num', def: 1, min: 0.5, max: 60 } }, help: 'Waits this many seconds, then goes on.' },
  if: { cat: 'logic', shape: 'step', easy: true, words: 'If {test}', slots: ['test'], trays: [{ key: 'body' }], help: 'Checks the question in the slot. If the answer is yes, it does the blocks inside. If not, it skips them.' },
  ifelse: { cat: 'logic', shape: 'step', easy: true, words: 'If {test}', slots: ['test'], trays: [{ key: 'body' }, { key: 'other', label: 'Or else' }], help: 'If the answer is yes, it does the top blocks. If the answer is no, it does the bottom ones.' },
  until: { cat: 'logic', shape: 'step', words: 'Repeat until {test}', slots: ['test'], trays: [{ key: 'body' }], help: 'Does the blocks inside again and again until the answer to the question is yes.' },
  waituntil: { cat: 'logic', shape: 'step', words: 'Wait until {test}', slots: ['test'], help: 'Waits here until the answer to the question is yes.' },
  stop: { cat: 'logic', shape: 'cap', words: 'Stop me', help: 'Stops everything this character is doing.' },

  // --- Questions: these plug into the slots of If, Repeat until, Wait until, And, Or and Not
  touching: { cat: 'check', shape: 'check', easy: true, words: 'touching {who}?', args: { who }, help: 'Yes while this character is touching the other one.' },
  edge: { cat: 'check', shape: 'check', easy: true, words: 'at the edge?', help: 'Yes when this character is at the edge of the screen.' },
  held: { cat: 'check', shape: 'check', easy: true, words: '{key} held?', args: { key }, help: 'Yes while the player is holding this button.' },
  score: { cat: 'check', shape: 'check', easy: true, words: 'score {cmp} {n}?', args: { cmp, n: { kind: 'num', def: 5, min: 0, max: 999 } }, help: 'Checks the score.' },
  lives: { cat: 'check', shape: 'check', words: 'lives {cmp} {n}?', args: { cmp: { kind: 'cmp', def: 'exactly' }, n: { kind: 'num', def: 1, min: 0, max: 99 } }, help: 'Checks how many lives are left.' },
  clock: { cat: 'check', shape: 'check', words: 'clock {cmp} {n}?', args: { cmp, n: { kind: 'num', def: 20, min: 1, max: 999 } }, help: 'Checks how many seconds the game has been going.' },
  near: { cat: 'check', shape: 'check', words: '{who} within {n}?', args: { who, n: { kind: 'num', def: 3, min: 1, max: 20 } }, help: 'Yes when the other character is this many steps away or closer.' },
  chance: { cat: 'check', shape: 'check', words: 'lucky, 1 in {n}?', args: { n: { kind: 'num', def: 2, min: 1, max: 100 } }, help: 'Like rolling a dice. 1 in 2 is yes about half the time.' },
  not: { cat: 'check', shape: 'check', words: 'not {a}', slots: ['a'], help: 'Flips the answer. Yes turns into no, and no turns into yes.' },
  and: { cat: 'check', shape: 'check', words: '{a} and {b}', slots: ['a', 'b'], help: 'Yes only when both answers are yes.' },
  or: { cat: 'check', shape: 'check', words: '{a} or {b}', slots: ['a', 'b'], help: 'Yes when at least one of the answers is yes.' },

  // --- Game rules
  plus: { cat: 'game', shape: 'step', easy: true, words: 'Score + {n}', args: { n: { kind: 'num', def: 1, min: 1, max: 999 } }, help: 'Adds points to the score.' },
  minus: { cat: 'game', shape: 'step', words: 'Score − {n}', args: { n: { kind: 'num', def: 1, min: 1, max: 999 } }, help: 'Takes points away. The score never goes below zero.' },
  hurt: { cat: 'game', shape: 'step', easy: true, words: 'Lose a life', help: 'Takes one heart away. The game is over when no hearts are left.' },
  heal: { cat: 'game', shape: 'step', words: 'Get a life', help: 'Gives the player one more heart.' },
  copy: { cat: 'game', shape: 'step', words: 'Copy {who} here', args: { who: { kind: 'who', def: 'me' } }, help: 'Makes a new copy of a character right where this one is. Good for shooting and for lots of baddies.' },
  ring: { cat: 'game', shape: 'step', words: 'Ring {bell}', args: { bell }, help: 'Rings a bell. Every character that listens for this color hears it.' },
  remove: { cat: 'game', shape: 'cap', easy: true, words: 'Remove me', help: 'Takes this character out of the game.' },
  next: { cat: 'game', shape: 'cap', words: 'Next level', help: 'Goes to the next level. After the last level, the player wins.' },
  win: { cat: 'game', shape: 'cap', easy: true, words: 'You win!', help: 'The player wins and the game stops.' },
  lose: { cat: 'game', shape: 'cap', easy: true, words: 'Game over', help: 'The player loses and the game stops.' },
});

export type Op = keyof typeof OPS;
export const opSpec = (op: Op): OpSpec => OPS[op];

export const CATS: { id: Cat; name: string }[] = [
  { id: 'start', name: 'Start' },
  { id: 'move', name: 'Move' },
  { id: 'show', name: 'Show' },
  { id: 'logic', name: 'Logic' },
  { id: 'check', name: 'Ask' },
  { id: 'game', name: 'Game' },
];

export interface Block {
  id: string;
  op: Op;
  args?: Record<string, ArgValue>;
  test?: Block | null;
  a?: Block | null;
  b?: Block | null;
  body?: Block[];
  other?: Block[];
}

/** Blocks joined together, somewhere on the building board. */
export interface Stack {
  id: string;
  x: number;
  y: number;
  blocks: Block[];
}

export interface Actor {
  id: string;
  name: string;
  art: string;
  /** One of COLORS, or nothing for the character's own color. */
  color?: string;
  /** The middle of the character, on a stage of STAGE_W × STAGE_H. */
  x: number;
  y: number;
  size: number;
  /** Facing left. */
  flip?: boolean;
  /** Falls down until it lands on something. */
  falls?: boolean;
  /** Others can't walk through it. */
  solid?: boolean;
  stacks: Stack[];
}

export interface Level {
  id: string;
  place: string;
  actors: Actor[];
}

export interface Project {
  id: string;
  v: 1;
  name: string;
  lives: number;
  levels: Level[];
  updated: number;
}

export const STAGE_W = 800;
export const STAGE_H = 500;
export const STEP = 50;
export const MAX_LEVELS = 8;
export const MAX_ACTORS = 24;

export type Key = 'left' | 'right' | 'up' | 'down' | 'a';
export const KEYS: Key[] = ['left', 'up', 'down', 'right', 'a'];
export const BELLS = ['red', 'blue', 'green', 'yellow', 'purple'];
export const SPEEDS: Record<string, number> = { slow: 110, normal: 210, fast: 380, turbo: 620 };
export const CMPS: Record<string, string> = { atleast: 'at least', exactly: 'exactly', under: 'less than' };
export const STEERS: Record<string, string> = { all: 'every way', sides: 'side to side' };
export const SPOTS: Record<string, string> = {
  home: 'my start',
  random: 'a surprise spot',
  top: 'somewhere on top',
  bottom: 'somewhere low',
  rightside: 'the right side',
  leftside: 'the left side',
};
export const SOUNDS = ['pop', 'coin', 'boing', 'yay', 'uhoh', 'zap', 'roar', 'splash', 'drum', 'magic', 'boom', 'tune'];
export const SOUND_NAMES: Record<string, string> = {
  pop: 'pop', coin: 'coin', boing: 'boing', yay: 'hooray', uhoh: 'uh-oh', zap: 'zap', roar: 'roar', splash: 'splash', drum: 'drum', magic: 'magic', boom: 'boom', tune: 'a tune',
};

let seq = 0;
/** Short ids that stay different between visits. */
export const uid = (): string => `${Date.now().toString(36).slice(-5)}${(seq = (seq + 1) % 46656).toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;

/** A fresh block with its usual values. `args` replaces some of them. */
export function makeBlock(op: Op, args: Record<string, ArgValue> = {}): Block {
  const s = opSpec(op);
  const block: Block = { id: uid(), op };
  if (s.args) block.args = Object.fromEntries(Object.entries(s.args).map(([k, a]) => [k, args[k] ?? a.def]));
  for (const slot of s.slots ?? []) block[slot] = null;
  for (const t of s.trays ?? []) block[t.key] = [];
  return block;
}

/** Every block inside this one, itself first. */
export function* walk(blocks: (Block | null | undefined)[]): Generator<Block> {
  for (const b of blocks) {
    if (!b) continue;
    yield b;
    yield* walk([b.test, b.a, b.b]);
    if (b.body) yield* walk(b.body);
    if (b.other) yield* walk(b.other);
  }
}
export const actorBlocks = (a: Actor): Block[] => a.stacks.flatMap((s) => [...walk(s.blocks)]);
export const levelBlocks = (l: Level): Block[] => l.actors.flatMap(actorBlocks);
export const projectBlocks = (p: Project): Block[] => p.levels.flatMap(levelBlocks);

/** Splits the words of a block into plain words, values and slots, in order. */
export type Part = { text: string } | { arg: string; spec: ArgSpec } | { slot: SlotKey };
export function parts(op: Op): Part[] {
  const s = opSpec(op);
  return s.words
    .split(/(\{\w+\})/)
    .filter(Boolean)
    .map((t) => {
      const k = t.match(/^\{(\w+)\}$/)?.[1];
      if (!k) return { text: t.trim() };
      if (s.args?.[k]) return { arg: k, spec: s.args[k] };
      return { slot: k as SlotKey };
    })
    .filter((p) => !('text' in p) || p.text);
}
