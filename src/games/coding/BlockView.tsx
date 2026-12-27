import { CSSProperties, Fragment, createContext, useContext } from 'react';
import { artUrl } from './art';
import { Icon } from './icons';
import { Actor, ArgSpec, ArgValue, BELLS, Block, CMPS, Cat, SOUND_NAMES, SPOTS, STEERS, SlotKey, opSpec, parts } from './model';

export const CAT_COLOR: Record<Cat, string> = { start: '#ffd23f', move: '#7cc8ff', show: '#ff9ecb', logic: '#ffa95c', check: '#8fe066', game: '#c3b0ff' };
export const BELL_COLOR: Record<string, string> = { red: '#ff5c4d', blue: '#4aa8f0', green: '#5fce54', yellow: '#ffd23f', purple: '#a57bf0' };
const list = (o: string[]) => o;
export const BELL_LIST = list(BELLS);

/** The characters of this level, so a block can show the picture of who it means. */
export const Cast = createContext<Actor[]>([]);

export function ArgFace({ spec, value }: { spec: ArgSpec; value: ArgValue }) {
  const cast = useContext(Cast);
  const v = String(value);
  const person = (id: string) => {
    const a = cast.find((x) => x.id === id);
    return a ? <img src={artUrl(a.art, a.color)} alt={a.name} width={30} height={30} draggable={false} /> : <b className="cq-missing">?</b>;
  };
  switch (spec.kind) {
    case 'who': return v === 'me' ? <>me</> : v === 'any' ? <>anyone</> : person(v);
    case 'spot': return v.startsWith('@') ? person(v.slice(1)) : <>{SPOTS[v] ?? '?'}</>;
    case 'key': return <span className="cq-keycap" aria-label={v}>{v === 'a' ? 'A' : <Icon name={v} size={18} />}</span>;
    case 'bell': return <span className="cq-bell" style={{ background: BELL_COLOR[v] }} aria-label={`the ${v} bell`}><Icon name="hear" size={19} /></span>;
    case 'cmp': return <>{CMPS[v] ?? v}</>;
    case 'steer': return <>{STEERS[v] ?? v}</>;
    case 'sound': return <>{SOUND_NAMES[v] ?? v}</>;
    case 'art': return <img src={artUrl(v)} alt={v} width={30} height={30} draggable={false} />;
    case 'text': return <>“{v || '…'}”</>;
    default: return <>{v}</>;
  }
}

interface BlockProps {
  block: Block;
  /** Only a picture of a block: in the block box, in hints, or under the finger. */
  still?: boolean;
  chosen?: string | null;
  z?: number;
}

export function BlockView({ block, still, chosen, z }: BlockProps) {
  const s = opSpec(block.op);
  const check = s.shape === 'check';
  const slot = (k: SlotKey) => (
    <span className={`cq-slot ${block[k] ? 'is-full' : ''}`} {...(still ? {} : { 'data-slot': `${block.id}:${k}` })}>
      {block[k] ? <BlockView block={block[k]!} still={still} chosen={chosen} /> : <span aria-label="empty slot for a question">?</span>}
    </span>
  );
  const face = (
    <span className="cq-face">
      <span className="cq-dot">
        <Icon name={block.op} size={check ? 18 : 22} />
      </span>
      {parts(block.op).map((p, i) =>
        'text' in p ? (
          <span key={i}>{p.text}</span>
        ) : 'arg' in p ? (
          still ? (
            <span key={i} className={`cq-arg cq-arg-${p.spec.kind}`}><ArgFace spec={p.spec} value={block.args![p.arg]} /></span>
          ) : (
            <button key={i} type="button" className={`cq-arg cq-arg-${p.spec.kind}`} data-arg={`${block.id}:${p.arg}`} aria-label={`Change ${String(block.args![p.arg])}`}>
              <ArgFace spec={p.spec} value={block.args![p.arg]} />
            </button>
          )
        ) : (
          <Fragment key={i}>{slot(p.slot)}</Fragment>
        ),
      )}
    </span>
  );
  return (
    <div
      className={`cq-b cq-${s.shape} ${s.trays ? 'cq-box' : ''} ${block.op === 'and' || block.op === 'or' ? 'cq-pair' : ''} ${chosen === block.id ? 'is-chosen' : ''}`}
      style={{ '--c': CAT_COLOR[s.cat], zIndex: z } as CSSProperties}
      {...(still ? {} : { 'data-b': block.id, tabIndex: 0, role: 'group', 'aria-label': s.words.replace(/\{\w+\}\s*/g, '').trim() })}
    >
      {face}
      {s.trays?.map((t) => (
        <Fragment key={t.key}>
          {t.label && <span className="cq-else">{t.label}</span>}
          <div className="cq-tray">
            <BlockList blocks={block[t.key]!} listId={`${block.id}:${t.key}`} still={still} chosen={chosen} />
          </div>
        </Fragment>
      ))}
    </div>
  );
}

export function BlockList({ blocks, listId, still, chosen }: { blocks: Block[]; listId: string; still?: boolean; chosen?: string | null }) {
  return (
    <div className="cq-list" {...(still ? {} : { 'data-list': listId })}>
      {blocks.map((b, i) => (
        <BlockView key={b.id} block={b} still={still} chosen={chosen} z={blocks.length - i} />
      ))}
    </div>
  );
}
