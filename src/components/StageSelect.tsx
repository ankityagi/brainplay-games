import { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { GameId, GameProgress, TOTAL_STAGES } from '../lib/types';
import Stars from './Stars';

interface StageSelectProps {
  gameId: GameId;
  progress: GameProgress;
}

const INK = '#2b1636';

/** One stage is one dino egg: asleep while locked, wobbling when it's next, hatched once passed. */
function Egg({ state }: { state: 'locked' | 'next' | 'done' }) {
  const shell = state === 'locked' ? '#2c5b66' : '#fff4d8';
  const spot = state === 'locked' ? '#1c444f' : 'var(--tint)';
  return (
    <svg viewBox="0 0 120 130" className="bp-egg" aria-hidden="true">
      <ellipse cx="60" cy="120" rx="42" ry="7" fill="#000" opacity=".25" />
      {state === 'done' ? (
        <>
          <g className="bp-hatch">
            <path d="M36 74C30 44 44 24 62 24C84 24 94 42 88 74Z" fill="#19a99c" stroke={INK} strokeWidth="5" />
            <path d="M42 34L34 26M54 25L51 14M68 25L71 14" stroke="#ffd23f" strokeWidth="7" strokeLinecap="round" />
            <circle cx="52" cy="47" r="8" fill="#fff" stroke={INK} strokeWidth="4" />
            <circle cx="76" cy="47" r="8" fill="#fff" stroke={INK} strokeWidth="4" />
            <circle cx="54" cy="48" r="3.4" fill={INK} />
            <circle cx="74" cy="48" r="3.4" fill={INK} />
            <path d="M54 62Q64 70 75 62" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
          </g>
          <path d="M16 72L28 82L40 68L52 82L64 68L76 82L88 68L104 74C106 100 88 120 60 120C32 120 14 100 16 72Z" fill={shell} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <path d="M60 12C84 12 104 50 104 78C104 104 86 120 60 120C34 120 16 104 16 78C16 50 36 12 60 12Z" fill={shell} stroke={INK} strokeWidth="5" />
          <circle cx="38" cy="48" r="8" fill={spot} />
          <circle cx="82" cy="42" r="6" fill={spot} />
          <circle cx="90" cy="70" r="6" fill={spot} />
          <circle cx="28" cy="78" r="5" fill={spot} />
          {state === 'next' && <path d="M44 26C36 34 32 42 30 50" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />}
        </>
      )}
    </svg>
  );
}

export default function StageSelect({ gameId, progress }: StageSelectProps) {
  const stages = Array.from({ length: TOTAL_STAGES }, (_, i) => i + 1);
  return (
    <div className="bp-trail">
      {stages.map((stage) => {
        const unlocked = stage <= progress.unlockedStage;
        const record = progress.stages[stage];
        const place = { '--i': stage - 1 } as CSSProperties;
        return unlocked ? (
          <Link key={stage} to={`/${gameId}/stage/${stage}`} className={`bp-stop ${record ? '' : 'is-next'}`} style={place}>
            <Egg state={record ? 'done' : 'next'} />
            <span className="bp-stop-n">{stage}</span>
            {record ? <Stars count={record.stars} /> : <span className="bp-stop-new">Play!</span>}
          </Link>
        ) : (
          <div key={stage} className="bp-stop is-locked" style={place} aria-disabled aria-label={`Stage ${stage}, locked`}>
            <Egg state="locked" />
            <span className="bp-stop-n">{stage}</span>
            <span className="bp-stop-lock">🔒</span>
          </div>
        );
      })}
    </div>
  );
}
