import { PointerEvent as ReactPointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Confetti from '../../components/Confetti';
import { calm } from '../../lib/motion';
import { Bit, bitsFrom, drawWorld, moveBits, whenPictures } from './draw';
import { Icon } from './icons';
import { Key, Project, STAGE_H, STAGE_W, projectBlocks } from './model';
import { play, wake } from './sound';
import { DT, World } from './world';

const KEY_OF: Record<string, Key> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', ' ': 'a', Enter: 'a',
  a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down',
};

/** Which buttons a game listens to. */
export function keysUsed(p: Project): Set<Key> {
  const s = new Set<Key>();
  for (const l of p.levels) for (const a of l.actors) for (const st of a.stacks) {
    if (st.blocks[0]?.op === 'key') s.add(st.blocks[0].args!.key as Key);
  }
  for (const b of projectBlocks(p)) if (b.op === 'held') s.add(b.args!.key as Key);
  for (const l of p.levels) for (const a of l.actors) for (const st of a.stacks) for (const b of st.blocks) {
    if (b.op !== 'steer') continue;
    s.add('left').add('right');
    if (a.falls || b.args!.how === 'all') s.add('up');
    if (!a.falls && b.args!.how === 'all') s.add('down');
  }
  return s;
}
const touchScreen = () => typeof window !== 'undefined' && !!window.matchMedia?.('(any-pointer: coarse)').matches;

/** The buttons on the screen: arrows on the left, A on the right. */
function Pad({ keys, press, release, full }: { keys: Set<Key>; press: (k: Key) => void; release: (k: Key) => void; full?: boolean }) {
  const btn = (k: Key) =>
    keys.has(k) && (
      <button
        type="button"
        className={`cq-pad-${k}`}
        aria-label={k === 'a' ? 'A button' : `${k} button`}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          press(k);
        }}
        onPointerUp={() => release(k)}
        onPointerCancel={() => release(k)}
        onLostPointerCapture={() => release(k)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {k === 'a' ? 'A' : <Icon name={k} size={full ? 40 : 28} />}
      </button>
    );
  if (!keys.size) return null;
  return (
    <div className={`cq-pad ${full ? 'is-full' : ''} ${keys.has('up') || keys.has('down') ? '' : 'is-flat'}`}>
      <div className="cq-pad-arrows">
        {btn('left')}
        {btn('up')}
        {btn('down')}
        {btn('right')}
      </div>
      {btn('a')}
    </div>
  );
}

interface PlayerProps {
  project: Project;
  level: number;
  /** Goes up each time Play is pressed; 0 while building. */
  run: number;
  full?: boolean;
  chosen?: string;
  onChoose?: (id: string) => void;
  onPlace?: (id: string, x: number, y: number) => void;
  onEnd?: (w: World) => void;
  onAgain?: () => void;
  onLevel?: (n: number) => void;
  /** Told which blocks of the chosen character are running, to light them up. */
  onRunning?: (ids: Set<string>) => void;
  /** The page shows its own ending (lessons). */
  ownEnding?: boolean;
}

export default function Player({ project, level, run, full, chosen, onChoose, onPlace, onEnd, onAgain, onLevel, onRunning, ownEnding }: PlayerProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const [hud, setHud] = useState({ score: 0, lives: 3, time: 0, level: 0, status: 'play' as World['status'] });
  const cb = useRef({ onEnd, onRunning, onLevel, chosen });
  cb.current = { onEnd, onRunning, onLevel, chosen };
  const running = run > 0;

  const ops = useMemo(() => new Set(projectBlocks(project).map((b) => b.op)), [project]);
  const keys = useMemo(() => keysUsed(project), [project]);
  const scale = () => {
    const c = canvas.current!;
    const w = c.clientWidth || STAGE_W;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.min(Math.round(w * dpr), 1600);
    if (c.width !== px) {
      c.width = px;
      c.height = Math.round((px * STAGE_H) / STAGE_W);
    }
    return px / STAGE_W;
  };

  // building: a still picture of the level, drawn again when something changes
  useEffect(() => {
    if (running) return;
    const w = new World(project, Math.min(level, project.levels.length - 1), 1);
    world.current = w;
    const g = canvas.current?.getContext('2d');
    if (!g) return;
    const draw = () => drawWorld(g, w, scale(), { building: true, chosen, grid: true });
    draw();
    const off = whenPictures(draw);
    window.addEventListener('resize', draw);
    return () => {
      off();
      window.removeEventListener('resize', draw);
    };
  }, [project, level, running, chosen]);

  // playing
  useEffect(() => {
    if (!running) return;
    const w = new World(project, level);
    world.current = w;
    const g = canvas.current?.getContext('2d');
    if (!g) return;
    const bits: Bit[] = [];
    const still = calm();
    let last = performance.now();
    let owed = 0;
    let frame = 0;
    let raf = 0;
    let ended = false;
    let shown = '';
    let lit = '';
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      owed += dt;
      while (owed >= DT) {
        owed -= DT;
        w.step();
        for (const h of w.out.splice(0)) {
          if (h.kind === 'sound') play(h.name);
          else {
            if (h.kind === 'hurt') play('hurt');
            if (!still) bitsFrom(h, bits);
          }
        }
      }
      moveBits(bits, dt);
      drawWorld(g, w, scale(), { bits, calm: still });
      const now2 = `${w.score}|${w.lives}|${Math.floor(w.time)}|${w.level}|${w.status}`;
      if (now2 !== shown) {
        if (Number(shown.split('|')[3] ?? level) !== w.level) cb.current.onLevel?.(w.level);
        shown = now2;
        setHud({ score: w.score, lives: Math.max(0, w.lives), time: Math.floor(w.time), level: w.level, status: w.status });
      }
      if (frame++ % 4 === 0 && cb.current.onRunning && cb.current.chosen) {
        const ids = w.running(cb.current.chosen);
        const k = [...ids].join();
        if (k !== lit) {
          lit = k;
          cb.current.onRunning(ids);
        }
      }
      if (w.status !== 'play' && !ended) {
        ended = true;
        if (!ownEnding) play(w.status === 'win' ? 'yay' : 'uhoh');
        cb.current.onEnd?.(w);
      }
    };
    raf = requestAnimationFrame(loop);
    const typing = (e: KeyboardEvent) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '');
    const down = (e: KeyboardEvent) => {
      const k = KEY_OF[e.key];
      if (!k || typing(e) || e.metaKey || e.ctrlKey || e.altKey || w.status !== 'play') return;
      e.preventDefault();
      if (!e.repeat) {
        wake();
        w.press(k);
      }
    };
    const up = (e: KeyboardEvent) => KEY_OF[e.key] && w.release(KEY_OF[e.key]);
    const away = () => w.releaseAll();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', away);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', away);
      cb.current.onRunning?.(new Set());
    };
    // a running game keeps the blocks it started with
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  const at = (e: ReactPointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * STAGE_W, y: ((e.clientY - r.top) / r.height) * STAGE_H };
  };
  const grab = useRef<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    wake();
    const p = at(e);
    const w = world.current;
    if (!w) return;
    if (running) {
      w.tap(p.x, p.y);
      return;
    }
    if (!onChoose) return;
    const over = [...w.beings].reverse().filter((b) => {
      const q = w.box(b);
      return p.x > q.l - 12 && p.x < q.r + 12 && p.y > q.t - 12 && p.y < q.b + 12;
    });
    const b = over.find((x) => x.def.id === chosen) ?? over[0];
    if (!b) return;
    onChoose(b.def.id);
    if (!onPlace) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { id: b.def.id, dx: b.x - p.x, dy: b.y - p.y, moved: false };
  };
  const move = (e: ReactPointerEvent) => {
    const g = grab.current;
    if (!g || !onPlace) return;
    const p = at(e);
    g.moved = true;
    onPlace(g.id, Math.round(Math.max(0, Math.min(STAGE_W, p.x + g.dx))), Math.round(Math.max(0, Math.min(STAGE_H, p.y + g.dy))));
  };
  const press = useCallback((k: Key) => {
    wake();
    world.current?.press(k);
  }, []);
  const release = useCallback((k: Key) => world.current?.release(k), []);

  const over = running && hud.status !== 'play' && !ownEnding;
  return (
    <div className={`cq-player ${full ? 'is-full' : ''}`}>
      <div className="cq-fit">
      <div className="cq-screen">
        <canvas
          ref={canvas}
          width={STAGE_W}
          height={STAGE_H}
          className={onPlace && !running ? 'is-placing' : running ? 'is-running' : ''}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => (grab.current = null)}
          onPointerCancel={() => (grab.current = null)}
          aria-label={running ? 'The game' : 'The stage. Drag a character to place it.'}
          role="img"
        />
        {running && (
          <div className="cq-hud">
            {(ops.has('plus') || ops.has('minus') || ops.has('score')) && (
              <span aria-label={`Score ${hud.score}`}>
                <b className="cq-hud-star">★</b> {hud.score}
              </span>
            )}
            {(ops.has('hurt') || ops.has('lives')) && (
              <span className="cq-hud-hearts" aria-label={`${hud.lives} lives`}>
                {hud.lives > 5 ? `♥ ${hud.lives}` : '♥'.repeat(hud.lives)}
              </span>
            )}
            {ops.has('clock') && <span>{hud.time}s</span>}
            {project.levels.length > 1 && <span>Level {hud.level + 1}</span>}
          </div>
        )}
        {over && (
          <div className="cq-over">
            {hud.status === 'win' && full && <Confetti pieces={120} />}
            <div className="bp-pop">
              <p>{hud.status === 'win' ? 'You win!' : 'Game over'}</p>
              {onAgain && (
                <button type="button" className="bp-btn bp-btn-go" onClick={onAgain}>
                  Play again
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      </div>
      {running && (!full || touchScreen()) && <Pad keys={keys} press={press} release={release} full={full} />}
    </div>
  );
}

/** A small still picture of a game's first level. */
export function Thumb({ project, level = 0 }: { project: Project; level?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g) return;
    const w = new World(project, level, 1);
    const draw = () => drawWorld(g, w, 480 / STAGE_W, { building: true });
    draw();
    return whenPictures(draw);
  }, [project, level]);
  return <canvas ref={ref} width={480} height={300} className="cq-thumb" aria-hidden="true" />;
}
