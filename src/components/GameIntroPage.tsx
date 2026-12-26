import { useParams } from 'react-router-dom';
import { Suspense, lazy, useMemo, useState } from 'react';
import { LEARN_ART } from '../home/LearnArt';
import { getGameMeta, usesPlayTime } from '../lib/games';
import { getProgress } from '../lib/progress';
import { GameId } from '../lib/types';
import GameShell from './GameShell';
import StageSelect from './StageSelect';
import NotFound from './NotFound';
import EmbeddedGame from './EmbeddedGame';
import PlayGate from './PlayGate';
import '../home/home.css';

const MyGames = lazy(() => import('../games/coding/CodeHome').then((m) => ({ default: m.MyGames })));
const ReadyGames = lazy(() => import('../games/coding/CodeHome').then((m) => ({ default: m.ReadyGames })));

export default function GameIntroPage() {
  const { gameId } = useParams<{ gameId: string }>();
  const game = getGameMeta(gameId ?? '');
  const [progress] = useState(() => getProgress((gameId ?? '') as GameId));
  const stars = useMemo(() => Object.values(progress.stages).reduce((s, r) => s + r.stars, 0), [progress]);

  if (!game) return <NotFound />;

  if (game.embedSrc) {
    const frame = <EmbeddedGame title={game.title} src={game.embedSrc} />;
    // a grown-ups' game brings its own lock, which play time can't open; a free one has none
    return <GameShell game={game}>{usesPlayTime(game) ? <PlayGate>{frame}</PlayGate> : frame}</GameShell>;
  }

  const Art = LEARN_ART[game.id];
  return (
    <GameShell game={game}>
      <div className="bp-stages">
        <div className="bp-stages-head">
          <div className="bp-stages-pic">
            {Art ? <Art /> : <img src={`/cards/${game.id}.webp`} alt="" width={800} height={500} />}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-4xl leading-none sm:text-6xl">{game.title}</h1>
            <p className="mt-2 text-lg font-bold sm:text-xl">{game.tagline}</p>
            <p className="bp-stages-stars">
              {stars > 0 ? (
                <>
                  <span aria-hidden="true">★</span> {stars} / 30 stars earned
                </>
              ) : (
                game.id === 'coding' ? 'Start with lesson 1, or make a game right away' : 'Play stage 1 to get started'
              )}
            </p>
          </div>
        </div>
        {game.id === 'coding' ? (
          <Suspense fallback={null}>
            <MyGames />
            <h2 className="cq-lessons-title">Learn the blocks</h2>
            <StageSelect gameId={game.id} progress={progress} />
            <ReadyGames />
          </Suspense>
        ) : (
          <StageSelect gameId={game.id} progress={progress} />
        )}
      </div>
    </GameShell>
  );
}
