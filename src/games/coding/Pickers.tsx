import { ReactNode, useEffect, useRef, useState } from 'react';
import { ART, ART_GROUPS, COLORS, artUrl } from './art';
import { ArgFace, BELL_LIST } from './BlockView';
import { Icon } from './icons';
import { Actor, ArgSpec, ArgValue, Block, CMPS, KEYS, Level, MAX_LEVELS, Op, SOUNDS, SPEEDS, SPOTS, STEERS } from './model';
import { PLACES, placeUrl } from './places';
import { play } from './sound';

/** A window over the page. Escape or a tap beside it closes it. */
export function Sheet({ title, onClose, children, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    if (!box.current?.contains(document.activeElement)) box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>('button, input')].filter((x) => !(x as HTMLButtonElement).disabled);
      const [a, z] = [all[0], all[all.length - 1]];
      if (e.shiftKey && (document.activeElement === a || document.activeElement === box.current)) {
        e.preventDefault();
        z?.focus();
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault();
        a?.focus();
      }
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      before?.focus?.();
    };
  }, []);
  return (
    <div className="cq-shade" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className={`cq-sheet bp-panel bp-pop ${wide ? 'is-wide' : ''}`} role="dialog" aria-modal="true" tabIndex={-1}>
        <div className="cq-sheet-top">
          <h2>{title}</h2>
          <button type="button" className="cq-round" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Num({ spec, value, onChange }: { spec: ArgSpec; value: number; onChange: (v: number) => void }) {
  const [typed, setTyped] = useState('');
  const min = spec.min ?? 0;
  const max = spec.max ?? 99;
  const half = min === 0.5;
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  const digit = (d: string) => {
    const t = (typed + d).replace(/^0+(?=\d)/, '').slice(0, 3);
    const v = Math.min(max, Number(t));
    setTyped(String(v));
    if (v >= min) onChange(v);
  };
  const nudge = (by: number) => {
    setTyped('');
    set(value + by);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) digit(e.key);
      else if (e.key === 'ArrowUp') nudge(1);
      else if (e.key === 'ArrowDown') nudge(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <div className="cq-num">
      <div className="cq-num-row">
        <button type="button" className="bp-btn" onClick={() => nudge(half && value <= 1 ? -0.5 : -1)} disabled={value <= min} aria-label="One less">−</button>
        <output>{value}</output>
        <button type="button" className="bp-btn" onClick={() => nudge(half && value < 1 ? 0.5 : 1)} disabled={value >= max} aria-label="One more">+</button>
      </div>
      <div className="cq-digits">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => (
          <button key={d} type="button" onClick={() => digit(d)}>{d}</button>
        ))}
      </div>
    </div>
  );
}

interface ArgPickerProps {
  op: Op;
  spec: ArgSpec;
  value: ArgValue;
  cast: Actor[];
  me: string;
  onChange: (v: ArgValue) => void;
  onClose: () => void;
}
const TITLES: Record<string, string> = {
  num: 'How many?', who: 'Who?', key: 'Which button?', bell: 'Which bell?', spot: 'Where to?', speed: 'How fast?', steer: 'Which way?', cmp: 'Compare how?', text: 'Say what?', sound: 'Which sound?', art: 'Turn into what?',
};
/** Changes one value on a block. Choosing closes it, except for numbers, words and sounds. */
export function ArgPicker({ op, spec, value, cast, me, onChange, onClose }: ArgPickerProps) {
  const pick = (v: ArgValue, stay = false) => {
    onChange(v);
    if (!stay) onClose();
  };
  const others = cast.filter((a) => a.id !== me);
  const option = (v: string, words?: string, stay = false) => (
    <button key={v} type="button" className={`cq-opt ${String(value) === v ? 'is-on' : ''}`} onClick={() => pick(v, stay)} aria-pressed={String(value) === v}>
      <span className={`cq-arg-${spec.kind}`}><ArgFace spec={spec} value={v} /></span>
      {words && <small>{words}</small>}
    </button>
  );
  let body: ReactNode;
  if (spec.kind === 'num') body = <Num spec={spec} value={Number(value)} onChange={(v) => pick(v, true)} />;
  else if (spec.kind === 'text')
    body = (
      <form onSubmit={(e) => { e.preventDefault(); onClose(); }}>
        <input className="bp-field w-full text-xl font-bold" autoFocus maxLength={60} value={String(value)} onChange={(e) => pick(e.target.value, true)} aria-label="Words to say" />
        <div className="cq-opts mt-4">
          {['Hi!', 'Follow me!', 'Ouch!', 'Yum!', 'Oh no!', '😀', '😮', '😢', '❤️', '⭐'].map((t) => (
            <button key={t} type="button" className="cq-opt is-word" onClick={() => pick(t, true)}>{t}</button>
          ))}
        </div>
      </form>
    );
  else if (spec.kind === 'who') {
    const extra = op === 'copy' ? ['me'] : op === 'touch' || op === 'touching' ? ['any'] : [];
    body = (
      <>
        <div className="cq-opts">{[...extra.map((v) => option(v)), ...others.map((a) => option(a.id, a.name))]}</div>
        {!others.length && !extra.length && <p className="font-bold">Add another character first, then pick it here.</p>}
      </>
    );
  } else if (spec.kind === 'spot') body = <div className="cq-opts">{[...Object.keys(SPOTS).map((v) => option(v)), ...others.map((a) => option('@' + a.id, a.name))]}</div>;
  else if (spec.kind === 'sound')
    body = (
      <div className="cq-opts">
        {SOUNDS.map((s) => (
          <button key={s} type="button" className={`cq-opt is-word ${value === s ? 'is-on' : ''}`} onClick={() => { play(s); pick(s, true); }} aria-pressed={value === s}>
            <Icon name="sound" /> <ArgFace spec={spec} value={s} />
          </button>
        ))}
      </div>
    );
  else if (spec.kind === 'art') body = <ArtGrid onPick={(a) => pick(a)} />;
  else {
    const all = { key: KEYS as string[], bell: BELL_LIST, speed: Object.keys(SPEEDS), steer: Object.keys(STEERS), cmp: Object.keys(CMPS) }[spec.kind as 'key'];
    body = <div className="cq-opts">{all.map((v) => option(v))}</div>;
  }
  return (
    <Sheet title={spec.kind === 'num' && op === 'wait' ? 'How many seconds?' : TITLES[spec.kind]} onClose={onClose} wide={spec.kind === 'art'}>
      {body}
      {['num', 'text', 'sound'].includes(spec.kind) && (
        <button type="button" className="bp-btn bp-btn-go mt-5 w-full" onClick={onClose}>Done</button>
      )}
    </Sheet>
  );
}

export function ArtGrid({ onPick }: { onPick: (art: string) => void }) {
  return (
    <div className="cq-artgrid">
      {ART_GROUPS.map((g) => (
        <section key={g.name}>
          <h3>{g.name}</h3>
          <div>
            {Object.entries(ART).filter(([, a]) => g.kinds.includes(a.kind)).map(([id, a]) => (
              <button key={id} type="button" onClick={() => onPick(id)}>
                <img src={artUrl(id)} alt="" width={72} height={72} draggable={false} />
                <small>{a.name}</small>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

interface ActorSheetProps {
  actor: Actor;
  onChange: (part: Partial<Actor>) => void;
  onCopy: () => void;
  onDelete: () => void;
  onClose: () => void;
}
export function ActorSheet({ actor, onChange, onCopy, onDelete, onClose }: ActorSheetProps) {
  const [arting, setArting] = useState(false);
  const toggle = (k: 'falls' | 'solid', name: string, help: string) => (
    <button type="button" className={`cq-toggle ${actor[k] ? 'is-on' : ''}`} role="switch" aria-checked={!!actor[k]} onClick={() => onChange({ [k]: !actor[k] })}>
      <i aria-hidden="true" />
      <span><b>{name}</b><small>{help}</small></span>
    </button>
  );
  if (arting) return <Sheet title="Pick a new look" wide onClose={() => setArting(false)}><ArtGrid onPick={(art) => { onChange({ art, color: undefined }); setArting(false); }} /></Sheet>;
  return (
    <Sheet title="Character" onClose={onClose}>
      <div className="cq-actor-top">
        <button type="button" className="cq-actor-pic" onClick={() => setArting(true)} aria-label="Change how it looks">
          <img src={artUrl(actor.art, actor.color)} alt="" width={96} height={96} style={{ transform: actor.flip ? 'scaleX(-1)' : undefined }} />
          <span><Icon name="pencil" size={18} /></span>
        </button>
        <div className="min-w-0 flex-1">
          <input className="bp-field w-full text-lg font-extrabold" value={actor.name} maxLength={16} onChange={(e) => onChange({ name: e.target.value })} aria-label="Name" />
          <div className="cq-colors">
            <button type="button" className={!actor.color ? 'is-on' : ''} style={{ background: ART[actor.art]?.color }} onClick={() => onChange({ color: undefined })} aria-label="Its own color" />
            {COLORS.map((c) => <button key={c} type="button" className={actor.color === c ? 'is-on' : ''} style={{ background: c }} onClick={() => onChange({ color: c })} aria-label={`Color ${c}`} />)}
          </div>
        </div>
      </div>
      <div className="cq-row">
        <span className="font-extrabold">Size</span>
        <button type="button" className="cq-round" onClick={() => onChange({ size: Math.max(0.4, +(actor.size - 0.2).toFixed(1)) })} aria-label="Smaller">−</button>
        <output className="font-display text-xl">{Math.round(actor.size * 100)}%</output>
        <button type="button" className="cq-round" onClick={() => onChange({ size: Math.min(3, +(actor.size + 0.2).toFixed(1)) })} aria-label="Bigger">+</button>
        <button type="button" className="cq-small" onClick={() => onChange({ flip: !actor.flip })}><Icon name="flip" size={20} /> Face {actor.flip ? 'right' : 'left'}</button>
      </div>
      {toggle('falls', 'Falls down', 'It lands on the ground, and Jump works like in real life.')}
      {toggle('solid', 'Solid', 'Others bump into it and can stand on it.')}
      <div className="cq-row mt-4">
        <button type="button" className="cq-small" onClick={onCopy}><Icon name="copy" size={20} /> Make another</button>
        <button type="button" className="cq-small is-red" onClick={onDelete}><Icon name="trash" size={20} /> Delete</button>
        <button type="button" className="bp-btn bp-btn-go ml-auto" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}

interface LevelSheetProps {
  level: Level;
  count: number;
  lives: number;
  onPlace: (place: string) => void;
  onLives: (n: number) => void;
  onCopy: () => void;
  onDelete: () => void;
  onClose: () => void;
}
export function LevelSheet({ level, count, lives, onPlace, onLives, onCopy, onDelete, onClose }: LevelSheetProps) {
  return (
    <Sheet title="Background" onClose={onClose} wide>
      <div className="cq-places">
        {Object.entries(PLACES).map(([id, p]) => (
          <button key={id} type="button" className={level.place === id ? 'is-on' : ''} onClick={() => onPlace(id)} aria-pressed={level.place === id}>
            <img src={placeUrl(id)} alt="" width={160} height={100} />
            <small>{p.name}</small>
          </button>
        ))}
      </div>
      <div className="cq-row mt-4">
        <span className="font-extrabold">Hearts at the start</span>
        <button type="button" className="cq-round" onClick={() => onLives(Math.max(1, lives - 1))} aria-label="One heart less">−</button>
        <output className="font-display text-xl">{lives}</output>
        <button type="button" className="cq-round" onClick={() => onLives(Math.min(9, lives + 1))} aria-label="One heart more">+</button>
      </div>
      <div className="cq-row mt-4">
        <button type="button" className="cq-small" onClick={onCopy} disabled={count >= MAX_LEVELS}><Icon name="copy" size={20} /> Copy this level</button>
        <button type="button" className="cq-small is-red" onClick={onDelete} disabled={count < 2}><Icon name="trash" size={20} /> Delete this level</button>
        <button type="button" className="bp-btn bp-btn-go ml-auto" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}
export type { Block };
