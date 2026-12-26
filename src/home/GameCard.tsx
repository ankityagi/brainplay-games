import { CSSProperties, useState } from 'react';
import { Link } from 'react-router-dom';
import { useClip } from '../lib/motion';
import { totalStarsEarned } from '../lib/progress';
import { GameMeta } from '../lib/types';
import { LEARN_ART } from './LearnArt';

interface GameCardProps {
  game: GameMeta;
  /** Place in its shelf: sets when it pops in, and with `size` how big it is drawn. */
  index: number;
  size?: 'large' | 'wide' | 'normal';
}

export default function GameCard({ game, index, size = 'normal' }: GameCardProps) {
  const stars = totalStarsEarned(game.id);
  const Art = LEARN_ART[game.id];
  const clip = useClip<HTMLAnchorElement>(game.pictures === 'live', size === 'large');
  const [ready, setReady] = useState(false);
  return (
    <Link
      ref={clip.ref}
      to={`/${game.id}`}
      className={`bp-card bp-card-${size}`}
      style={{ '--tint': game.tint, '--i': index } as CSSProperties}
      {...clip.handlers}
    >
      <div className="bp-pic">
        {game.pictures && <img src={`/cards/${game.id}.webp`} alt="" width={800} height={500} loading={index < 5 && (game.shelf === 'camera' || game.shelf === 'big') ? 'eager' : 'lazy'} decoding="async" />}
        {clip.playing && (
          <img src={`/cards/${game.id}-live.webp`} alt="" className="bp-live" data-ready={ready} onLoad={() => setReady(true)} decoding="async" />
        )}
        {Art && <Art />}
        <span className="bp-shine" aria-hidden="true" />
      </div>
      {game.sticker && <span className="bp-sticker">{game.sticker}</span>}
      <div className="bp-plate">
        <h3>{game.title}</h3>
        <p>{game.tagline}</p>
        <div className="bp-facts">
          <span>{game.levelsLabel ?? '10 stages'}</span>
          {stars > 0 && (
            <span className="bp-stars" aria-label={`${stars} stars earned`}>
              ★ {stars}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
