import { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { calm } from '../../lib/motion';
import { ART, artUrl } from './art';
import { BlockList, BlockView, CAT_COLOR, Cast } from './BlockView';
import { Icon } from './icons';
import { Hint, Lesson, nextHint } from './lessons';
import { Actor, ArgValue, Block, CATS, Cat, MAX_ACTORS, MAX_LEVELS, OPS, Op, Project, SlotKey, Stack, TrayKey, makeBlock, opSpec, uid } from './model';
import { floorOf, placeUrl } from './places';
import { ActorSheet, ArgPicker, ArtGrid, LevelSheet, Sheet } from './Pickers';
import Player from './Player';
import { Drop, ListRef, cloneBlock, drop, findBlock, freeSpot, isCap, isCheck, isHat, mapWho, setArg, settle, stackHeight, take, tidy } from './program';
import { canRead, play, readAloud, wake } from './sound';
import { World } from './world';

const ALL_KEY = 'brainplay:coding:all-blocks';
const readAll = () => {
  try {
    return localStorage.getItem(ALL_KEY) === '1';
  } catch {
    return false;
  }
};

/** A block's words without its values, to name it in a hint. */
const nameOf = (op: Op) => opSpec(op).words.replace(/\{\w+\}/g, '…').replace(/[…?\s]+$/, '').replace(/^…\s*/, '').replace(/…(\s*…)+/g, '…');
/** The words of a block as someone would say them. */
const spoken = (op: Op) => opSpec(op).words.replace(/\{(\w+)\}/g, (_, k) => ({ n: 'a number', who: 'someone', test: 'a question', a: 'a question', b: 'a question', key: 'a button', cmp: 'compared with' })[k as string] ?? '').replace(/\s+/g, ' ').trim();

interface Lift {
  blocks: Block[];
  /** The stacks without the lifted blocks. */
  rest: Stack[];
  isNew: boolean;
  /** From the finger to the top left corner of the blocks. */
  dx: number;
  dy: number;
}
type Target = { drop: Drop; mark: DOMRect } | { trash: true } | { give: string } | null;

interface StudioProps {
  project: Project;
  /** `merge` joins small changes, like typing a number, into one undo step. */
  onChange: (p: Project, merge?: string) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onFull?: (level: number) => void;
  lesson?: Lesson;
  /** The lesson's game was won. Return words to show when something is still missing. */
  onWon?: (w: World, project: Project) => string | null;
  onHint?: () => void;
}

export default function Studio({ project, onChange, onUndo, onRedo, onFull, lesson, onWon, onHint }: StudioProps) {
  const [levelNo, setLevelNo] = useState(0);
  const levelAt = Math.min(levelNo, project.levels.length - 1);
  const level = project.levels[levelAt];
  const [actorId, setActorId] = useState(lesson?.code ?? level.actors[0]?.id ?? '');
  const actor = level.actors.find((a) => a.id === actorId) ?? level.actors[0];
  const stacks = useMemo(() => actor?.stacks ?? [], [actor]);
  const [cat, setCat] = useState<Cat>('start');
  const [all, setAll] = useState(readAll);
  const [chosen, setChosen] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ block: string; arg: string } | null>(null);
  const [about, setAbout] = useState<Op | null>(null);
  const [sheet, setSheet] = useState<'actor' | 'add' | 'level' | null>(null);
  const [run, setRun] = useState(0);
  const [playLevel, setPlayLevel] = useState(0);
  const [lift, setLift] = useState<Lift | null>(null);
  const [mark, setMark] = useState<{ box: DOMRect; slot: boolean } | null>(null);
  const [over, setOver] = useState<'trash' | string | null>(null);
  const [say, setSay] = useState<string | null>(null);

  const root = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLDivElement>(null);
  const shelf = useRef<HTMLDivElement>(null);
  const running = run > 0;

  // ---------- changing the game
  const withActor = useCallback(
    (id: string, fn: (a: Actor) => Actor, merge?: string) =>
      onChange({ ...project, levels: project.levels.map((l, i) => (i === levelAt ? { ...l, actors: l.actors.map((a) => (a.id === id ? fn(a) : a)) } : l)) }, merge),
    [project, levelAt, onChange],
  );
  const setStacks = (s: Stack[], merge?: string) => actor && withActor(actor.id, (a) => ({ ...a, stacks: s }), merge);
  const withLevel = (fn: (l: Project['levels'][number]) => Project['levels'][number], merge?: string) => onChange({ ...project, levels: project.levels.map((l, i) => (i === levelAt ? fn(l) : l)) }, merge);

  /** A new block, pointing at someone who is really there. */
  const fresh = useCallback(
    (op: Op, args: Record<string, ArgValue> = {}) => {
      const b = makeBlock(op, args);
      const spec = opSpec(op).args;
      const others = level.actors.filter((a) => a.id !== actor?.id);
      for (const [k, s] of Object.entries(spec ?? {})) {
        if (s.kind !== 'who' || b.args![k] !== '') continue;
        b.args![k] = (others.find((a) => !a.solid) ?? others[0])?.id ?? '';
      }
      return b;
    },
    [level, actor],
  );

  // ---------- the block box
  const items = useMemo<{ op: Op; block: Block }[]>(() => {
    if (lesson) return lesson.ops.map((o) => (Array.isArray(o) ? { op: o[0], block: fresh(o[0], o[1]) } : { op: o, block: fresh(o) }));
    return (Object.keys(OPS) as Op[]).filter((op) => opSpec(op).cat === cat && (all || opSpec(op).easy)).map((op) => ({ op, block: fresh(op) }));
  }, [lesson, cat, all, fresh]);

  /** Adds a block without dragging: after the chosen block, into its empty slot, or under the last stack. */
  const addByTap = (op: Op) => {
    const item = items.find((i) => i.op === op);
    if (!actor || !item) return;
    const block = cloneBlock(item.block);
    const c = chosen ? findBlock(stacks, chosen) : null;
    let next: Stack[] | null = null;
    if (isCheck(block)) {
      const seek = (b: Block): Drop | null => {
        for (const k of ['test', 'a', 'b'] as SlotKey[]) {
          if (!(k in b)) continue;
          if (!b[k]) return { kind: 'slot', block: b.id, slot: k };
          const d = seek(b[k]!);
          if (d) return d;
        }
        return null;
      };
      const all2 = c ? [c] : stacks.flatMap((s) => s.blocks);
      const to = all2.map(seek).find(Boolean);
      if (to) next = drop(stacks, [block], to);
    } else if (!isHat(block)) {
      if (c && opSpec(c.op).trays && !c.body!.length) next = drop(stacks, [block], { kind: 'list', list: { block: c.id, tray: 'body' }, index: 0 });
      else if (c && !isCheck(c) && !isCap(c)) {
        const where = placeOf(stacks, c.id);
        if (where) next = drop(stacks, [block], { kind: 'list', list: where.list, index: where.index + 1 });
      } else if (!c) {
        const last = [...stacks].reverse().find((s) => !isCheck(s.blocks[0]) && !isCap(s.blocks[s.blocks.length - 1]));
        if (last) next = drop(stacks, [block], { kind: 'list', list: { stack: last.id }, index: last.blocks.length });
      }
    }
    play('snap');
    setStacks(settle(next ?? drop(stacks, [block], { kind: 'board', ...freeSpot(stacks) })));
    setChosen(block.id);
  };

  // ---------- dragging
  const press = useRef<{ x: number; y: number; id: number; from: { block?: string; op?: Op }; el: HTMLElement; ox: number; oy: number; scroll?: { x: number; y: number } } | null>(null);
  const liftRef = useRef<Lift | null>(null);
  const target = useRef<Target>(null);
  const finger = useRef({ x: 0, y: 0 });
  /** The last touch was a drag, so the click that may follow it means nothing. */
  const dragged = useRef(false);

  const findTarget = (x: number, y: number, l: Lift): Target => {
    const inside = (r: DOMRect | undefined, pad = 0) => !!r && x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
    if (inside(box.current?.getBoundingClientRect())) return { trash: true };
    if (!lesson) {
      for (const t of root.current?.querySelectorAll<HTMLElement>('[data-actor]') ?? []) if (t.dataset.actor !== actor?.id && inside(t.getBoundingClientRect(), 4)) return { give: t.dataset.actor! };
    }
    const b = board.current;
    const r = b?.getBoundingClientRect();
    if (!b || !inside(r)) return null;
    const left = x + l.dx;
    const top = y + l.dy;
    let best: { d: number; drop: Drop; mark: DOMRect } | null = null;
    const offer = (d: number, to: Drop, m: DOMRect) => {
      if (!best || d < best.d) best = { d, drop: to, mark: m };
    };
    if (isCheck(l.blocks[0])) {
      for (const s of b.querySelectorAll<HTMLElement>('[data-slot]')) {
        const q = s.getBoundingClientRect();
        const d = Math.min(Math.hypot((left - q.left) * 0.6, top - q.top), inside(q, 6) ? q.width * 0.05 : Infinity);
        const [block, slot] = s.dataset.slot!.split(':');
        if (d < 62) offer(d + (s.classList.contains('is-full') ? 12 : 0), { kind: 'slot', block, slot: slot as SlotKey }, q);
      }
    } else {
      const hat = isHat(l.blocks[0]);
      for (const el of b.querySelectorAll<HTMLElement>('[data-list]')) {
        const [id, tray] = el.dataset.list!.split(':');
        const isStack = id === 'stack';
        const list: ListRef = isStack ? { stack: tray } : { block: id, tray: tray as TrayKey };
        const now = isStack ? l.rest.find((s) => s.id === tray)?.blocks : findBlock(l.rest, id)?.[tray as TrayKey];
        if (!now || (now[0] && isCheck(now[0]))) continue;
        const kids = [...el.children] as HTMLElement[];
        const area = el.getBoundingClientRect();
        if (hat) {
          // a start block only fits on top of a loose stack
          if (isStack && now[0] && !isHat(now[0])) offer(Math.hypot((left - area.left) * 0.5, top + 46 - area.top), { kind: 'list', list, index: 0 }, new DOMRect(area.left, area.top - 6, 150, 8));
          continue;
        }
        const trayBox = isStack ? null : el.parentElement!.getBoundingClientRect();
        const bonus = trayBox && x >= trayBox.left && x <= trayBox.right && y >= trayBox.top && y <= trayBox.bottom ? 22 : 0;
        for (let i = 0; i <= now.length; i++) {
          if (i === 0 && isHat(now[0])) continue;
          if (i === now.length && isCap(now[i - 1])) continue;
          const k = kids[i]?.getBoundingClientRect();
          const gy = k ? k.top : now.length ? kids[now.length - 1].getBoundingClientRect().bottom : area.top;
          const d = Math.hypot((left - area.left) * 0.45, top - gy) - bonus;
          if (d < 64) offer(d, { kind: 'list', list, index: i }, new DOMRect(area.left, gy - 5, Math.max(120, (kids[Math.max(0, i - 1)]?.getBoundingClientRect().width ?? 120)), 9));
        }
      }
      if (best && (best as { d: number }).d > 64) best = null;
    }
    if (best) return best;
    return { drop: { kind: 'board', x: left - r!.left + b.scrollLeft, y: top - r!.top + b.scrollTop }, mark: new DOMRect() };
  };

  const track = (x: number, y: number) => {
    const l = liftRef.current;
    if (!l) return;
    finger.current = { x, y };
    if (ghost.current) ghost.current.style.transform = `translate(${x + l.dx}px, ${y + l.dy}px)`;
    const t = findTarget(x, y, l);
    target.current = t;
    setOver(t && 'trash' in t ? 'trash' : t && 'give' in t ? t.give : null);
    setMark(t && 'drop' in t && t.drop.kind !== 'board' ? { box: t.mark, slot: t.drop.kind === 'slot' } : null);
  };

  const beginLift = (e: ReactPointerEvent) => {
    const p = press.current!;
    let l: Lift | null = null;
    if (p.from.op) {
      const item = items.find((i) => i.op === p.from.op);
      if (item) l = { blocks: [cloneBlock(item.block)], rest: stacks, isNew: true, dx: p.ox, dy: p.oy };
    } else if (p.from.block) {
      const t = take(stacks, p.from.block);
      if (t.taken.length) l = { blocks: t.taken, rest: t.stacks, isNew: false, dx: p.ox, dy: p.oy };
    }
    if (!l) return;
    // the page keeps the pointer, because the block under the finger is about to leave the board
    root.current?.setPointerCapture?.(p.id);
    liftRef.current = l;
    setLift(l);
    setChosen(null);
    setAbout(null);
    play('lift');
    track(e.clientX, e.clientY);
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    wake();
    dragged.current = false;
    if (press.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const t = e.target as HTMLElement;
    const op = t.closest<HTMLElement>('[data-new]');
    const block = t.closest<HTMLElement>('[data-b]');
    if (!op && !block) {
      if (board.current?.contains(t)) setChosen(null);
      return;
    }
    if (running) stop();
    const el = (op?.querySelector<HTMLElement>('.cq-b') ?? block)!;
    const r = el.getBoundingClientRect();
    press.current = { x: e.clientX, y: e.clientY, ox: r.left - e.clientX, oy: r.top - e.clientY, id: e.pointerId, from: op ? { op: op.dataset.new as Op } : { block: block!.dataset.b }, el };
  };
  const onMove = (e: ReactPointerEvent) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    if (liftRef.current) {
      track(e.clientX, e.clientY);
      return;
    }
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    if (Math.hypot(dx, dy) < 7) return;
    // a finger sliding along a full block box scrolls it; pulling a block out toward the board lifts it
    const el = shelf.current;
    if (p.from.op && el && e.pointerType === 'touch') {
      const row = getComputedStyle(el).flexDirection === 'row';
      const room = row ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
      const [along, out] = row ? [dx, dy] : [dy, dx];
      if (room > 4 && (p.scroll ? Math.abs(out) < 34 : Math.abs(along) > Math.abs(out) * 1.3)) {
        const was = p.scroll ?? { x: p.x, y: p.y };
        el.scrollBy(row ? was.x - e.clientX : 0, row ? 0 : was.y - e.clientY);
        p.scroll = { x: e.clientX, y: e.clientY };
        return;
      }
    }
    beginLift(e);
  };
  const letGo = () => {
    press.current = null;
    liftRef.current = null;
    target.current = null;
    setLift(null);
    setMark(null);
    setOver(null);
  };
  const onUp = (e: ReactPointerEvent) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    const l = liftRef.current;
    if (!l) {
      press.current = null;
      dragged.current = !!p.scroll;
      return;
    }
    dragged.current = true;
    track(e.clientX, e.clientY);
    const t = target.current;
    if (t && 'trash' in t) {
      if (!l.isNew) {
        setStacks(l.rest);
        play('pop');
      }
    } else if (t && 'give' in t) {
      withActor(t.give, (a) => ({ ...a, stacks: drop(a.stacks, l.blocks.map(cloneBlock), { kind: 'board', ...freeSpot(a.stacks) }) }));
      play('coin');
    } else if (t) {
      setStacks(settle(drop(l.rest, l.blocks, t.drop)));
      play(t.drop.kind === 'board' ? 'lift' : 'snap');
    }
    letGo();
  };

  // While a block is dragged, the browser must not read the finger as a scroll or a swipe: it would take
  // the drag away, or swallow the next tap. React's own touch listeners can't say no to that.
  useEffect(() => {
    const r = root.current;
    const mine = (e: TouchEvent) => press.current && e.cancelable && e.preventDefault();
    r?.addEventListener('touchmove', mine, { passive: false });
    return () => r?.removeEventListener('touchmove', mine);
  }, []);

  // while a block is held near the edge of the board, the board scrolls along
  useEffect(() => {
    if (!lift) return;
    const timer = window.setInterval(() => {
      const b = board.current;
      const r = b?.getBoundingClientRect();
      const { x, y } = finger.current;
      if (!b || !r || x < r.left || x > r.right || y < r.top || y > r.bottom) return;
      const by = (v: number, lo: number, hi: number) => (v < lo + 36 ? -9 : v > hi - 36 ? 9 : 0);
      const [sx, sy] = [by(x, r.left, r.right), by(y, r.top, r.bottom)];
      if (sx || sy) {
        const was = [b.scrollLeft, b.scrollTop];
        b.scrollBy(sx, sy);
        if (was[0] !== b.scrollLeft || was[1] !== b.scrollTop) track(x, y);
      }
    }, 30);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lift]);

  const openArg = (ref: string) => {
    const [block, arg] = ref.split(':');
    setAsking({ block, arg });
  };
  const askedBlock = asking && findBlock(stacks, asking.block);

  // ---------- keys
  const remove = (id: string) => {
    setStacks(take(stacks, id, true).stacks);
    setChosen(null);
    play('pop');
  };
  const duplicate = (id: string) => {
    const b = findBlock(stacks, id);
    if (!b) return;
    const copy = cloneBlock(b);
    const where = placeOf(stacks, id);
    setStacks(isCheck(b) || isHat(b) || isCap(b) || !where ? drop(stacks, [copy], { kind: 'board', ...freeSpot(stacks) }) : drop(stacks, [copy], { kind: 'list', list: where.list, index: where.index + 1 }));
    setChosen(copy.id);
    play('snap');
  };
  const onKey = (e: ReactKeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (t.tagName === 'INPUT') return;
    const z = e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey);
    if (z) {
      e.preventDefault();
      (e.shiftKey ? onRedo : onUndo)?.();
      return;
    }
    if (running) return;
    const block = t.closest<HTMLElement>('[data-b]');
    if (block && t === block && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      setChosen(block.dataset.b!);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && chosen) {
      e.preventDefault();
      remove(chosen);
    }
  };

  // ---------- playing
  const stop = useCallback(() => {
    setRun(0);
    setPlayLevel(0);
  }, []);
  const start = () => {
    wake();
    setSay(null);
    setChosen(null);
    setAsking(null);
    setPlayLevel(levelAt);
    setRun((r) => r + 1);
    (document.activeElement as HTMLElement | null)?.blur?.();
  };
  const light = useCallback((ids: Set<string>) => {
    board.current?.querySelectorAll<HTMLElement>('[data-b]').forEach((b) => b.classList.toggle('is-lit', ids.has(b.dataset.b!)));
  }, []);
  const ended = (w: World) => {
    if (!lesson) return;
    if (w.status === 'win') {
      const more = onWon?.(w, project) ?? null;
      if (more) {
        play('coin');
        setSay(more);
      }
    } else {
      play('uhoh');
      setSay('Oh no, no hearts left! Press Play to try again.');
    }
  };

  /** The stacks the lesson came with, which hints should leave as they are. */
  const given = useMemo(() => lesson?.project.levels[0].actors.find((a) => a.id === lesson.code)?.stacks.map((s) => s.blocks) ?? [], [lesson]);
  // ---------- hints: a hand that shows where the next block goes
  const [hint, setHint] = useState<Hint | null>(null);
  const showHint = () => {
    if (!lesson) return;
    if (running) stop();
    onHint?.();
    const h = nextHint(stacks, lesson.solution, given);
    setHint(h);
    const words =
      h.kind === 'play'
        ? 'Your blocks are ready. Press Play!'
        : h.kind === 'set'
          ? 'Tap the glowing part of the block and change it.'
          : h.to !== 'board' && 'slot' in h.to
            ? `Drag "${nameOf(h.op)}" into the slot with the question mark.`
            : `Drag "${nameOf(h.op)}" to the glowing ${h.to === 'board' ? 'spot' : 'line'}.`;
    setSay(words);
  };
  useEffect(() => {
    if (!hint) return;
    const r = root.current!;
    const lit: HTMLElement[] = [];
    let from: DOMRect | null = null;
    let to: DOMRect | null = null;
    const glow = (el: HTMLElement | null) => {
      if (!el) return null;
      el.classList.add('is-hinted');
      lit.push(el);
      el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      return el.getBoundingClientRect();
    };
    if (hint.kind === 'play') to = glow(r.querySelector('.cq-go'));
    else if (hint.kind === 'set') to = glow(r.querySelector(`[data-arg="${hint.block}:${hint.arg}"]`));
    else {
      from = glow(r.querySelector(`[data-new="${hint.op}"] .cq-b`));
      if (hint.to === 'board') {
        const b = board.current!.getBoundingClientRect();
        const free = freeSpot(stacks);
        to = new DOMRect(b.left + free.x, b.top + Math.min(b.height - 80, free.y - board.current!.scrollTop), 90, 40);
        setMark({ box: to, slot: false });
      } else if ('slot' in hint.to) to = glow(r.querySelector(`[data-slot="${hint.to.block}:${hint.to.slot}"]`));
      else {
        const { list, index } = hint.to;
        const el = r.querySelector<HTMLElement>(`[data-list="${'stack' in list ? `stack:${list.stack}` : `${list.block}:${list.tray}`}"]`);
        const a = el?.getBoundingClientRect();
        if (a && el) {
          const y = index < el.children.length ? el.children[index].getBoundingClientRect().top : el.children.length ? el.lastElementChild!.getBoundingClientRect().bottom : a.top;
          to = new DOMRect(a.left, y - 5, 130, 9);
          setMark({ box: to, slot: false });
        }
      }
    }
    const h = hand.current;
    let anim: Animation | undefined;
    if (h && to && !calm() && h.animate) {
      const end = `translate(${to.left + Math.min(to.width / 2, 40)}px, ${to.top + 6}px)`;
      const begin = from ? `translate(${from.left + 40}px, ${from.top + 16}px)` : end;
      anim = h.animate(
        from
          ? [{ transform: begin, opacity: 0 }, { transform: begin, opacity: 1, offset: 0.12 }, { transform: end, opacity: 1, offset: 0.7 }, { transform: end, opacity: 1, offset: 0.88 }, { transform: end, opacity: 0 }]
          : [{ transform: `${end} scale(1.25)`, opacity: 1 }, { transform: `${end} scale(.9)`, opacity: 1 }, { transform: `${end} scale(1.25)`, opacity: 1 }],
        { duration: from ? 2100 : 800, iterations: from ? 3 : 6, easing: 'ease-in-out' },
      );
    }
    const done = window.setTimeout(() => setHint(null), 6600);
    return () => {
      window.clearTimeout(done);
      anim?.cancel();
      lit.forEach((el) => el.classList.remove('is-hinted'));
      setMark(null);
    };
    // it points at the blocks as they are when asked
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hint]);
  // a hint is over as soon as something is touched
  useEffect(() => setHint(null), [project, run, lift]);
  useEffect(() => setSay(null), [project]);

  // ---------- characters and levels
  const addActor = (art: string) => {
    const a = ART[art];
    const id = uid();
    const names = new Set(level.actors.map((x) => x.name));
    let name = a.name;
    for (let i = 2; names.has(name); i++) name = `${a.name} ${i}`;
    const ground = floorOf(level.place);
    const falls = a.kind === 'hero' && !['space', 'sea', 'paper'].includes(level.place);
    const n = level.actors.length;
    const actorNew: Actor = {
      id, name, art, size: 1, x: 150 + ((n * 170) % 560), y: falls ? ground - ((a.box[3] - 50) * a.w) / 100 : 130 + ((n * 90) % 230), falls, solid: a.solid,
      stacks: a.kind === 'block' ? [] : [{ id: uid(), x: 16, y: 16, blocks: [makeBlock('start')] }],
    };
    withLevel((l) => ({ ...l, actors: [...l.actors, actorNew] }));
    setActorId(id);
    setSheet(null);
    play('pop');
  };
  const copyActor = () => {
    if (!actor || level.actors.length >= MAX_ACTORS) return;
    const id = uid();
    const names = new Set(level.actors.map((x) => x.name));
    const base = actor.name.replace(/ \d+$/, '');
    let name = base;
    for (let i = 2; names.has(name); i++) name = `${base} ${i}`;
    withLevel((l) => ({ ...l, actors: [...l.actors, { ...actor, id, name, x: Math.min(760, actor.x + 60), stacks: actor.stacks.map((s) => ({ ...s, id: uid(), blocks: s.blocks.map(cloneBlock) })) }] }));
    setActorId(id);
    play('pop');
  };
  const deleteActor = () => {
    if (!actor) return;
    withLevel((l) => ({ ...l, actors: l.actors.filter((a) => a.id !== actor.id).map((a) => ({ ...a, stacks: a.stacks.map((s) => ({ ...s, blocks: mapWho(s.blocks, (w) => (w === actor.id ? '' : w)) })) })) }));
    setSheet(null);
    setChosen(null);
    play('pop');
  };
  const addLevel = (copy: boolean) => {
    const next = copy ? { ...(JSON.parse(JSON.stringify(level)) as typeof level), id: uid() } : { id: uid(), place: level.place === 'valley' ? 'forest' : 'valley', actors: actor ? [JSON.parse(JSON.stringify(level.actors[0])) as Actor] : [] };
    const lv = [...project.levels];
    lv.splice(levelAt + 1, 0, next);
    onChange({ ...project, levels: lv });
    setLevelNo(levelAt + 1);
    setSheet(null);
    play('pop');
  };
  const deleteLevel = () => {
    onChange({ ...project, levels: project.levels.filter((_, i) => i !== levelAt) });
    setLevelNo(Math.max(0, levelAt - 1));
    setSheet(null);
  };

  const view = lift ? lift.rest : stacks;
  const wide = view.reduce((m, s) => Math.max(m, s.x), 0) + 330;
  const tall = view.reduce((m, s) => Math.max(m, s.y + stackHeight(s.blocks)), 0) + 140;
  const chosenBlock = chosen ? findBlock(stacks, chosen) : null;
  const told = about ?? chosenBlock?.op ?? null;
  const showCat = (c: Cat) => {
    setCat(c);
    setAbout(null);
    shelf.current?.scrollTo?.(0, 0);
  };

  return (
    <Cast.Provider value={level.actors}>
      <div ref={root} className={`cq ${lesson ? 'is-lesson' : ''} ${lift ? 'is-lifting' : ''} ${running ? 'is-playing' : ''}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={letGo} onKeyDown={onKey}
        onClick={(e) => {
          // Taps are answered here and not when the finger lifts: a window opened that early would get this
          // very click on whatever lies under the finger.
          if (dragged.current) {
            dragged.current = false;
            return;
          }
          const t = e.target as HTMLElement;
          const arg = t.closest<HTMLElement>('[data-arg]');
          const op = t.closest<HTMLElement>('[data-new]');
          const block = t.closest<HTMLElement>('[data-b]');
          if (op) {
            setAbout(op.dataset.new as Op);
            play('pop');
          } else if (block) {
            setAbout(null);
            if (arg) openArg(arg.dataset.arg!);
            else setChosen(block.dataset.b!);
          }
        }}
      >
        {/* the block box */}
        <section ref={box} className={`cq-box-panel ${over === 'trash' ? 'is-over' : ''}`} aria-label="Block box">
          {!lesson && (
            <nav className="cq-cats" aria-label="Kinds of blocks">
              {CATS.map((c) => (
                <button key={c.id} type="button" className={cat === c.id ? 'is-on' : ''} style={{ background: CAT_COLOR[c.id] }} onClick={() => showCat(c.id)} aria-pressed={cat === c.id}>
                  <Icon name={{ start: 'start', move: 'right', show: 'say', logic: 'ifelse', check: 'touching', game: 'win' }[c.id]} />
                  {c.name}
                </button>
              ))}
              <button type="button" className={`cq-all ${all ? 'is-on' : ''}`} aria-pressed={all} onClick={() => { try { localStorage.setItem(ALL_KEY, all ? '0' : '1'); } catch { /* not remembered */ } setAll(!all); setAbout(null); }}>
                <Icon name={all ? 'check' : 'add'} size={18} />
                All blocks
              </button>
            </nav>
          )}
          <div ref={shelf} className="cq-shelf">
            {items.map((i) => (
              <button key={i.op} type="button" className={`cq-new ${about === i.op ? 'is-on' : ''}`} data-new={i.op} aria-label={`${spoken(i.op)}. ${opSpec(i.op).help}`}>
                <BlockView block={i.block} still />
              </button>
            ))}
          </div>
          {lift && (
            <div className="cq-bin">
              <Icon name="trash" size={44} />
              {lift.isNew ? 'Put back' : 'Throw away'}
            </div>
          )}
        </section>

        {/* the building board */}
        <section className="cq-middle" aria-label="Building board">
          {lesson && (
            <div className="cq-goal">
              <p>{say ?? lesson.goal}</p>
              {canRead() && <button type="button" className="cq-round" onClick={() => readAloud(say ?? lesson.goal)} aria-label="Read it to me"><Icon name="sound" /></button>}
              <button type="button" className="cq-small" onClick={showHint}><Icon name="hint" size={20} /> Help</button>
            </div>
          )}
          <div ref={board} className="cq-board">
            <div className="cq-sheetspace" style={{ minWidth: wide, minHeight: tall }}>
              {view.map((s) => (
                <div key={s.id} className={`cq-stack ${isHat(s.blocks[0]) ? '' : 'is-loose'}`} style={{ left: s.x, top: s.y }}>
                  <BlockList blocks={s.blocks} listId={`stack:${s.id}`} chosen={chosen} />
                </div>
              ))}
              {!view.length && !lift && (
                <p className="cq-empty">{actor ? `Drag blocks here to tell ${actor.name} what to do.` : 'Add a character first.'}</p>
              )}
            </div>
          </div>
          {told && !lift && (
            <div className="cq-about">
              <span className="cq-dot" style={{ background: CAT_COLOR[opSpec(told).cat] }}><Icon name={told} /></span>
              <p>{opSpec(told).help}</p>
              {canRead() && <button type="button" className="cq-round" onClick={() => readAloud(opSpec(told).help)} aria-label="Read it to me"><Icon name="sound" /></button>}
              {about ? (
                <button type="button" className="cq-small is-go" onClick={() => addByTap(about)}><Icon name="add" size={20} /> Add</button>
              ) : (
                <>
                  <button type="button" className="cq-round" onClick={() => duplicate(chosen!)} aria-label="Copy this block"><Icon name="copy" /></button>
                  <button type="button" className="cq-round is-red" onClick={() => remove(chosen!)} aria-label="Delete this block"><Icon name="trash" /></button>
                </>
              )}
            </div>
          )}
          {!lesson && stacks.length > 1 && !told && !lift && (
            <button type="button" className="cq-small cq-tidy" onClick={() => { setStacks(tidy(stacks, Math.max(360, (board.current?.clientHeight ?? 600) - 20))); board.current?.scrollTo?.(0, 0); }}><Icon name="tidy" size={18} /> Tidy up</button>
          )}
        </section>

        {/* the stage, the characters and the levels */}
        <section className="cq-right" aria-label="Your game">
          <Player
            project={project}
            level={running ? playLevel : levelAt}
            run={run}
            chosen={actor?.id}
            onChoose={lesson ? undefined : (id) => { setActorId(id); setChosen(null); }}
            onPlace={lesson ? undefined : (id, x, y) => withActor(id, (a) => ({ ...a, x, y }), `place:${id}`)}
            onRunning={light}
            onEnd={ended}
            onAgain={start}
            ownEnding={!!lesson}
          />
          <div className="cq-controls">
            {running ? (
              <button type="button" className="bp-btn cq-go is-stop" onClick={stop}><Icon name="halt" size={26} /> Stop</button>
            ) : (
              <button type="button" className="bp-btn bp-btn-go cq-go" onClick={start}><Icon name="play" size={26} /> Play</button>
            )}
            {onFull && <button type="button" className="bp-btn bp-btn-quiet cq-full" onClick={() => { wake(); stop(); onFull(0); }} aria-label="Play on the full screen"><Icon name="full" size={26} /></button>}
          </div>
          {lesson && actor && (
            <div className="cq-you">
              <img src={artUrl(actor.art, actor.color)} alt="" width={52} height={52} />
              <span>You are coding <b>{actor.name}</b></span>
            </div>
          )}
          {!lesson && (
            <>
              <div className="cq-strip" aria-label="Characters">
                {level.actors.map((a) => (
                  <button key={a.id} type="button" data-actor={a.id} className={`${a.id === actor?.id ? 'is-on' : ''} ${over === a.id ? 'is-over' : ''}`} aria-pressed={a.id === actor?.id}
                    onClick={() => { if (a.id === actor?.id) setSheet('actor'); else { setActorId(a.id); setChosen(null); setAbout(null); board.current?.scrollTo?.(0, 0); } }}>
                    <img src={artUrl(a.art, a.color)} alt="" width={50} height={50} draggable={false} />
                    <small>{a.name}</small>
                    {a.id === actor?.id && <i><Icon name="pencil" size={14} /></i>}
                  </button>
                ))}
                {level.actors.length < MAX_ACTORS && (
                  <button type="button" className="is-add" onClick={() => setSheet('add')}><Icon name="add" size={30} /><small>Add</small></button>
                )}
              </div>
              <div className="cq-strip cq-levels" aria-label="Levels">
                {project.levels.map((l, i) => (
                  <button key={l.id} type="button" className={i === levelAt ? 'is-on' : ''} aria-pressed={i === levelAt} onClick={() => { if (running) stop(); if (i === levelAt) setSheet('level'); else { setLevelNo(i); setActorId(project.levels[i].actors.find((a) => a.id === actorId)?.id ?? project.levels[i].actors[0]?.id ?? ''); setChosen(null); } }}>
                    <img src={placeUrl(l.place)} alt="" width={74} height={46} draggable={false} />
                    <small>Level {i + 1}</small>
                    {i === levelAt && <i><Icon name="pencil" size={14} /></i>}
                  </button>
                ))}
                {project.levels.length < MAX_LEVELS && (
                  <button type="button" className="is-add" onClick={() => { if (running) stop(); addLevel(false); }}><Icon name="add" size={24} /><small>Level</small></button>
                )}
              </div>
            </>
          )}
        </section>

        {mark && <div className={`cq-mark ${mark.slot ? 'is-slot' : ''}`} style={{ left: mark.box.left, top: mark.box.top, width: mark.box.width, height: mark.box.height }} />}
        {lift && (
          <div ref={ghost} className="cq-ghost" style={{ transform: `translate(${finger.current.x + lift.dx}px, ${finger.current.y + lift.dy}px)` }}>
            <BlockList blocks={lift.blocks} listId="" still />
          </div>
        )}
        <div ref={hand} className="cq-hand" aria-hidden="true">
          <svg viewBox="0 0 48 56" width="48" height="56"><path d="M14 30V9A5 5 0 0 1 24 9V24L38 28C43 30 43 34 42 38L39 52H18L6 38C3 33 9 29 14 34" fill="#fff4d8" stroke="#2b1636" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" /></svg>
        </div>

        {asking && askedBlock && (
          <ArgPicker
            op={askedBlock.op}
            spec={opSpec(askedBlock.op).args![asking.arg]}
            value={askedBlock.args![asking.arg]}
            cast={level.actors}
            me={actor!.id}
            onChange={(v) => setStacks(setArg(stacks, asking.block, asking.arg, v), `arg:${asking.block}:${asking.arg}`)}
            onClose={() => setAsking(null)}
          />
        )}
        {sheet === 'add' && <Sheet title="Who joins the game?" wide onClose={() => setSheet(null)}><ArtGrid onPick={addActor} /></Sheet>}
        {sheet === 'actor' && actor && <ActorSheet actor={actor} onChange={(part) => withActor(actor.id, (a) => ({ ...a, ...part }), `look:${actor.id}:${Object.keys(part)[0]}`)} onCopy={copyActor} onDelete={deleteActor} onClose={() => setSheet(null)} />}
        {sheet === 'level' && (
          <LevelSheet level={level} count={project.levels.length} lives={project.lives} onPlace={(place) => withLevel((l) => ({ ...l, place }), 'place')} onLives={(lives) => onChange({ ...project, lives }, 'lives')} onCopy={() => addLevel(true)} onDelete={deleteLevel} onClose={() => setSheet(null)} />
        )}
      </div>
    </Cast.Provider>
  );
}

/** Which list a block is in, and where. */
function placeOf(stacks: Stack[], id: string): { list: ListRef; index: number } | null {
  const look = (blocks: Block[], list: ListRef): { list: ListRef; index: number } | null => {
    const i = blocks.findIndex((b) => b.id === id);
    if (i >= 0) return { list, index: i };
    for (const b of blocks) for (const t of ['body', 'other'] as TrayKey[]) {
      const r = b[t] && look(b[t]!, { block: b.id, tray: t });
      if (r) return r;
    }
    return null;
  };
  for (const s of stacks) {
    const r = look(s.blocks, { stack: s.id });
    if (r) return r;
  }
  return null;
}
