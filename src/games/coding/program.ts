/** Taking blocks apart and joining them. Every function returns new stacks and leaves the old ones alone, so undo is easy. */
import { Block, SlotKey, Stack, TrayKey, opSpec, uid } from './model';

/** A list of blocks: a whole stack, or a tray inside a block. */
export type ListRef = { stack: string } | { block: string; tray: TrayKey };
export type Drop =
  | { kind: 'list'; list: ListRef; index: number }
  | { kind: 'slot'; block: string; slot: SlotKey }
  | { kind: 'board'; x: number; y: number };

const SLOTS: SlotKey[] = ['test', 'a', 'b'];
const TRAYS: TrayKey[] = ['body', 'other'];

export const isCheck = (b: Block) => opSpec(b.op).shape === 'check';
export const isHat = (b: Block | undefined) => !!b && opSpec(b.op).shape === 'hat';
export const isCap = (b: Block | undefined) => !!b && opSpec(b.op).shape === 'cap';

/** Rebuilds a block with `fn` applied to each of its trays and slots. */
function mapInside(b: Block, list: (l: Block[], ref: ListRef) => Block[], slot: (c: Block, k: SlotKey) => Block | null): Block {
  let out = b;
  for (const k of SLOTS) {
    const c = b[k];
    if (!c) continue;
    const n = slot(c, k);
    if (n !== c) out = { ...out, [k]: n };
  }
  for (const k of TRAYS) {
    const l = b[k];
    if (!l) continue;
    const n = list(l, { block: b.id, tray: k });
    if (n !== l) out = { ...out, [k]: n };
  }
  return out;
}

export function findBlock(stacks: Stack[], id: string): Block | null {
  const look = (b: Block | null | undefined): Block | null => {
    if (!b) return null;
    if (b.id === id) return b;
    for (const k of SLOTS) {
      const r = look(b[k]);
      if (r) return r;
    }
    for (const k of TRAYS) for (const c of b[k] ?? []) {
      const r = look(c);
      if (r) return r;
    }
    return null;
  };
  for (const s of stacks) for (const b of s.blocks) {
    const r = look(b);
    if (r) return r;
  }
  return null;
}

/** Takes a block off the board, with everything joined below it unless `alone`. */
export function take(stacks: Stack[], id: string, alone = false): { stacks: Stack[]; taken: Block[] } {
  let taken: Block[] = [];
  const inList = (l: Block[]): Block[] => {
    const i = l.findIndex((b) => b.id === id);
    if (i >= 0) {
      taken = alone ? [l[i]] : l.slice(i);
      return alone ? [...l.slice(0, i), ...l.slice(i + 1)] : l.slice(0, i);
    }
    let changed = false;
    const out = l.map((b) => {
      const n = mapInside(b, inList, inSlot);
      if (n !== b) changed = true;
      return n;
    });
    return changed ? out : l;
  };
  const inSlot = (c: Block): Block | null => {
    if (c.id === id) {
      taken = [c];
      return null;
    }
    return mapInside(c, inList, inSlot);
  };
  const next = stacks.map((s) => {
    const blocks = inList(s.blocks);
    return blocks === s.blocks ? s : { ...s, blocks };
  });
  return { stacks: next.filter((s) => s.blocks.length > 0), taken };
}

/** Joins blocks on at a place. A question already in a slot, or blocks that can't follow, come loose beside it. */
export function drop(stacks: Stack[], blocks: Block[], to: Drop): Stack[] {
  if (!blocks.length) return stacks;
  if (to.kind === 'board') return [...stacks, { id: uid(), x: Math.max(0, Math.round(to.x)), y: Math.max(0, Math.round(to.y)), blocks }];
  let loose: Block[] = [];
  let near: Stack | null = null;
  const same = (a: ListRef, b: ListRef) => ('stack' in a ? 'stack' in b && a.stack === b.stack : 'block' in b && a.block === b.block && a.tray === b.tray);
  const inList = (l: Block[], ref: ListRef): Block[] => {
    if (to.kind === 'list' && same(ref, to.list)) {
      const head = l.slice(0, to.index);
      const tail = l.slice(to.index);
      if (tail.length && isCap(blocks[blocks.length - 1])) {
        loose = tail;
        return [...head, ...blocks];
      }
      return [...head, ...blocks, ...tail];
    }
    let changed = false;
    const out = l.map((b) => {
      const n = inBlock(b);
      if (n !== b) changed = true;
      return n;
    });
    return changed ? out : l;
  };
  const inBlock = (b: Block): Block => {
    if (to.kind === 'slot' && b.id === to.block) {
      const old = b[to.slot];
      if (old) loose = [old];
      return { ...b, [to.slot]: blocks[0] };
    }
    return mapInside(b, inList, inBlock);
  };
  const next = stacks.map((s) => {
    const n = inList(s.blocks, { stack: s.id });
    if (n === s.blocks) return s;
    near = { ...s, blocks: n };
    return near;
  });
  if (loose.length && near) next.push({ id: uid(), x: (near as Stack).x + 260, y: (near as Stack).y + 30, blocks: loose });
  return next;
}

export function setArg(stacks: Stack[], id: string, key: string, value: string | number): Stack[] {
  const inBlock = (b: Block): Block => (b.id === id ? { ...b, args: { ...b.args, [key]: value } } : mapInside(b, inList, inBlock));
  const inList = (l: Block[]): Block[] => {
    let changed = false;
    const out = l.map((b) => {
      const n = inBlock(b);
      if (n !== b) changed = true;
      return n;
    });
    return changed ? out : l;
  };
  return stacks.map((s) => {
    const n = inList(s.blocks);
    return n === s.blocks ? s : { ...s, blocks: n };
  });
}

/** The same blocks with new ids. */
export function cloneBlock(b: Block): Block {
  const out: Block = { ...b, id: uid(), args: b.args && { ...b.args } };
  for (const k of SLOTS) if (b[k]) out[k] = cloneBlock(b[k]!);
  for (const k of TRAYS) if (b[k]) out[k] = b[k]!.map(cloneBlock);
  return out;
}

/** Points every "who" value at someone else (used when a character is deleted or copied). */
export function mapWho(blocks: Block[], fn: (who: string) => string): Block[] {
  return blocks.map((b) => {
    const out: Block = { ...b };
    const s = opSpec(b.op);
    if (b.args) out.args = Object.fromEntries(Object.entries(b.args).map(([k, v]) => [k, s.args?.[k]?.kind === 'who' || (s.args?.[k]?.kind === 'spot' && String(v).startsWith('@')) ? (String(v).startsWith('@') ? '@' + fn(String(v).slice(1)) : fn(String(v))) : v]));
    for (const k of SLOTS) if (b[k]) out[k] = mapWho([b[k]!], fn)[0];
    for (const k of TRAYS) if (b[k]) out[k] = mapWho(b[k]!, fn);
    return out;
  });
}

/** Rough height of a stack on screen, for laying stacks out without measuring. */
export function stackHeight(blocks: Block[]): number {
  return blocks.reduce((h, b) => {
    let me = isCheck(b) ? 48 : 52;
    for (const k of TRAYS) if (b[k]) me += Math.max(46, stackHeight(b[k]!)) + (k === 'other' ? 38 : 14);
    return h + me;
  }, 0);
}

/** Moves stacks down where they would lie on top of each other, for instance after one has grown. */
export function settle(stacks: Stack[]): Stack[] {
  const done: Stack[] = [];
  let changed = false;
  for (const s of [...stacks].sort((a, b) => a.y - b.y)) {
    let y = s.y;
    for (const o of done) {
      const low = o.y + stackHeight(o.blocks) + 12;
      if (Math.abs(o.x - s.x) < 210 && y < low && y + stackHeight(s.blocks) > o.y) y = low;
    }
    if (y !== s.y) changed = true;
    done.push(y === s.y ? s : { ...s, y });
  }
  if (!changed) return stacks;
  return stacks.map((s) => done.find((d) => d.id === s.id)!);
}

/** Puts the stacks in tidy columns, top to bottom. */
export function tidy(stacks: Stack[], height = 620, colW = 270): Stack[] {
  let x = 16;
  let y = 16;
  const order = [...stacks].sort((a, b) => Number(isHat(b.blocks[0])) - Number(isHat(a.blocks[0])) || a.x - b.x || a.y - b.y);
  return order.map((s) => {
    const h = stackHeight(s.blocks);
    if (y > 16 && y + h > height) {
      x += colW;
      y = 16;
    }
    const out = { ...s, x, y };
    y += h + 28;
    return out;
  });
}

/** A clear spot for a new stack: under the lowest one in the first column. */
export function freeSpot(stacks: Stack[]): { x: number; y: number } {
  const low = stacks.filter((s) => s.x < 200).reduce((m, s) => Math.max(m, s.y + stackHeight(s.blocks) + 28), 16);
  return { x: 16, y: low };
}
