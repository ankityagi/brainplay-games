import { ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import GameCard from '../home/GameCard';
import CameraNeeds from '../home/CameraNeeds';
import { Crystals, Edge, Fossil, MoveAlong, Worm } from '../home/Layers';
import Scene from '../home/Scene';
import '../home/home.css';
import { GAMES } from '../lib/games';
import { calm, useSeen } from '../lib/motion';
import { GameMeta, Shelf as ShelfId } from '../lib/types';
import PlayTimeBar from './PlayTimeBar';

/** Where the page was when a game was opened, so coming back lands on the same shelf. */
let leftAt = 0;

const on = (shelf: ShelfId) => GAMES.filter((g) => g.shelf === shelf);

function cardSize(shelf: ShelfId, i: number, count: number): 'large' | 'wide' | 'normal' {
  // a lone camera game gets a large card, with what it needs beside it
  if (shelf === 'camera' && count === 1) return 'large';
  if (shelf !== 'big') return 'normal';
  if (i === 0) return 'large';
  // wide cards at the end fill the last row of four
  const wide = (4 - ((count - 1) % 4)) % 4;
  return i >= count - wide ? 'wide' : 'normal';
}

interface ShelfProps {
  id: ShelfId;
  title: string;
  note: string;
  games: GameMeta[];
  art: ReactNode;
  quiet: boolean;
  /** Shown in the grid after the cards. */
  children?: ReactNode;
}

function Shelf({ id, title, note, games, art, quiet, children }: ShelfProps) {
  // the first shelf is always partly in view, so it doesn't wait for a scroll
  const [ref, seen] = useSeen<HTMLDivElement>(quiet || id === 'camera');
  return (
    <section id={`shelf-${id}`} className={`bp-shelf bp-shelf-${id}`} aria-labelledby={`h-${id}`}>
      <div className="bp-shelf-head">
        <div>
          <h2 id={`h-${id}`}>{title}</h2>
          <p>{note}</p>
        </div>
        {art}
      </div>
      <div ref={ref} data-count={games.length} className={`bp-grid bp-grid-${id} ${seen ? 'is-seen' : ''} ${quiet ? 'is-quiet' : ''}`}>
        {games.map((g, i) => (
          <GameCard key={g.id} game={g} index={i} size={cardSize(id, i, games.length)} />
        ))}
        {children}
      </div>
    </section>
  );
}

function jump(id: ShelfId) {
  // to the top of the shelf's layer, so the play-time box above Big games is in view too
  document.getElementById(`shelf-${id}`)?.parentElement?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
}

export default function HomePage() {
  const back = useRef(leftAt).current;
  // coming back from a game: straight to where you were, without the entrance
  const quiet = back > 0;
  useLayoutEffect(() => {
    if (back > 0) window.scrollTo(0, back);
  }, [back]);
  useEffect(() => {
    const keep = () => {
      leftAt = window.scrollY;
    };
    window.addEventListener('scroll', keep, { passive: true });
    return () => window.removeEventListener('scroll', keep);
  }, []);

  return (
    <div className="bp-home">
      <Scene quiet={quiet}>
        <nav className="bp-jump" aria-label="Jump to">
          <button type="button" onClick={() => jump('camera')} style={{ background: '#a5e36b' }}>
            Camera games
          </button>
          <button type="button" onClick={() => jump('big')} style={{ background: '#ff8a6b' }}>
            Big games
          </button>
          <button type="button" onClick={() => jump('learn')} style={{ background: '#62dbe2' }}>
            Learn
          </button>
          <button type="button" onClick={() => jump('classic')} style={{ background: '#cdbcff' }}>
            Classics
          </button>
        </nav>
      </Scene>
      <main>
        <div className="bp-lawn">
          <Shelf id="camera" title="Camera games" note="Get up and play with your whole body. Always free, no coins needed." games={on('camera')} art={<MoveAlong />} quiet={quiet}>
            <CameraNeeds />
          </Shelf>
        </div>
        <div className="bp-ground">
          <Edge fill="#bf5a30" lip="#8ed45a" />
          <div className="bp-counter">
            <PlayTimeBar />
          </div>
          <Shelf id="big" title="Big games" note="Our newest and biggest. They use play time." games={on('big')} art={<Worm />} quiet={quiet} />
        </div>
        <div className="bp-cave">
          <Edge fill="#173f6b" lip="#6fe3e6" />
          <Shelf id="learn" title="Learn" note="Always free, as long as you like." games={on('learn')} art={<Crystals />} quiet={quiet} />
        </div>
        <div className="bp-dig">
          <Edge fill="#3a2347" lip="#8a6a9c" />
          <Shelf id="classic" title="Classics" note="Dug up from our early days. Play games use play time." games={on('classic')} art={<Fossil />} quiet={quiet} />
        </div>
      </main>
      <footer className="bp-rock">
        <Edge fill="#1d1026" lip="#ff7a3d" />
        <div className="bp-rock-in">
          {on('grownups').map((g) => (
            <Link key={g.id} to={`/${g.id}`} className="bp-locked">
              <span aria-hidden="true">🔒</span>
              <span>
                <b>{g.title}</b> Grown-ups only
              </span>
            </Link>
          ))}
          <p>
            Progress is saved in this browser only. <Link to="/parent">Parent</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
