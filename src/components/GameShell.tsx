import { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { usesPlayTime } from '../lib/games';
import { GameMeta } from '../lib/types';
import TimeLeft from './TimeLeft';

interface GameShellProps {
  game: GameMeta;
  stage?: number;
  totalStages?: number;
  children: ReactNode;
}

export default function GameShell({ game, stage, totalStages = 10, children }: GameShellProps) {
  return (
    <div className="h-dvh flex flex-col overflow-hidden" style={{ '--tint': game.tint } as CSSProperties}>
      <header className="bp-bar">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/" className="bp-bar-home" aria-label="Back to all games">
            ← Home
          </Link>
          <Link to={`/${game.id}`} className="flex min-w-0 items-center gap-2 font-display text-xl sm:text-2xl">
            <span className="text-xl leading-none">{game.emoji}</span>
            <span className="truncate">{game.title}</span>
          </Link>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {usesPlayTime(game) && <TimeLeft />}
          {stage ? (
            <div className="bp-chip">
              Stage {stage} / {totalStages}
            </div>
          ) : null}
        </div>
      </header>
      <main className="bp-play flex-1 min-h-0 flex flex-col overflow-y-auto">{children}</main>
    </div>
  );
}
