/** Games children make, kept in this browser like the rest of the site's progress. Each game has its own entry. */
import { Actor, Block, MAX_LEVELS, OPS, Project, uid } from './model';
import { ART } from './art';
import { PLACES } from './places';
import { B, game, ground, level, who } from './kit';

const PREFIX = 'brainplay:coding:game:';

/** Checks a saved game and leaves out anything this version doesn't know, so an old or damaged save can't break the page. */
export function clean(raw: unknown): Project | null {
  const p = raw as Project;
  if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !Array.isArray(p.levels) || !p.levels.length) return null;
  const block = (b: Block | null | undefined): Block | null => {
    if (!b || !(b.op in OPS)) return null;
    const s = OPS[b.op] as (typeof OPS)[keyof typeof OPS] & { args?: Record<string, { def: string | number }>; slots?: string[]; trays?: { key: 'body' | 'other' }[] };
    const out: Block = { id: typeof b.id === 'string' ? b.id : uid(), op: b.op };
    if (s.args) out.args = Object.fromEntries(Object.entries(s.args).map(([k, a]) => [k, typeof b.args?.[k] === typeof a.def ? b.args![k] : a.def]));
    for (const k of (s.slots ?? []) as ('test' | 'a' | 'b')[]) out[k] = block(b[k]);
    for (const t of s.trays ?? []) out[t.key] = list(b[t.key]);
    return out;
  };
  const list = (l: Block[] | undefined): Block[] => (Array.isArray(l) ? l.map(block).filter((b): b is Block => !!b) : []);
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const actor = (a: Actor): Actor => ({
    id: String(a.id), name: String(a.name ?? ''), art: a.art in ART ? a.art : 'egg', color: typeof a.color === 'string' && /^#[0-9a-f]{6}$/i.test(a.color) ? a.color : undefined,
    x: num(a.x, 400), y: num(a.y, 250), size: Math.max(0.3, Math.min(4, num(a.size, 1))), flip: !!a.flip, falls: !!a.falls, solid: !!a.solid,
    stacks: (Array.isArray(a.stacks) ? a.stacks : []).map((s) => ({ id: String(s.id ?? uid()), x: num(s.x, 16), y: num(s.y, 16), blocks: list(s.blocks) })).filter((s) => s.blocks.length),
  });
  try {
    return {
      id: p.id, v: 1, name: String(p.name ?? 'My game').slice(0, 40), lives: Math.max(1, Math.min(9, num(p.lives, 3))), updated: num(p.updated, 0),
      levels: p.levels.slice(0, MAX_LEVELS).map((l) => ({ id: String(l.id ?? uid()), place: l.place in PLACES ? l.place : 'valley', actors: (Array.isArray(l.actors) ? l.actors : []).map(actor) })),
    };
  } catch {
    return null;
  }
}

export function listGames(): Project[] {
  const out: Project[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k?.startsWith(PREFIX)) continue;
      const p = loadGame(k.slice(PREFIX.length));
      if (p) out.push(p);
    }
  } catch {
    /* storage is off: there are no saved games */
  }
  return out.sort((a, b) => b.updated - a.updated);
}
export function loadGame(id: string): Project | null {
  try {
    const raw = localStorage.getItem(PREFIX + id);
    return raw ? clean(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
/** False when the browser wouldn't keep it (storage full or switched off). */
export function saveGame(p: Project): boolean {
  try {
    localStorage.setItem(PREFIX + p.id, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}
export function deleteGame(id: string) {
  try {
    localStorage.removeItem(PREFIX + id);
  } catch {
    /* nothing to remove */
  }
}

const freeName = (want: string) => {
  const taken = new Set(listGames().map((g) => g.name));
  if (!taken.has(want)) return want;
  for (let i = 2; ; i++) if (!taken.has(`${want} ${i}`)) return `${want} ${i}`;
};
/** A saved copy to change freely. */
export function keepCopy(p: Project, name = p.name): Project {
  const copy: Project = { ...(JSON.parse(JSON.stringify(p)) as Project), id: uid(), name: freeName(name), updated: Date.now() };
  saveGame(copy);
  return copy;
}
export function newGame(): Project {
  return keepCopy(game('new', 'My game', [level('valley', who('zippy', 'zippy', 200, ground('valley', 'zippy'), { falls: true }, [B('start')]))]));
}
