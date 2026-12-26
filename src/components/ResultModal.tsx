import { RexHead } from '../home/Rex';
import Confetti from './Confetti';
import { StageResult } from '../lib/types';
import Stars from './Stars';

interface ResultModalProps {
  passed: boolean;
  stars: 0 | 1 | 2 | 3;
  score: number;
  scoreLabel?: string;
  note?: StageResult['note'];
  extra?: StageResult['extra'];
  isLastStage: boolean;
  onRetry: () => void;
  onNextStage: () => void;
  onStageSelect: () => void;
}

export default function ResultModal({
  passed,
  stars,
  score,
  scoreLabel = 'Score',
  note,
  extra,
  isLastStage,
  onRetry,
  onNextStage,
  onStageSelect,
}: ResultModalProps) {
  return (
    <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center p-4 z-50">
      {passed && <Confetti pieces={isLastStage ? 160 : 40 + stars * 25} />}
      <div className="bp-panel bp-pop max-w-md w-full text-center">
        <svg viewBox="-60 -100 170 135" className={`mx-auto w-44 ${passed ? 'bp-cheer' : ''}`} aria-hidden="true">
          <RexHead />
        </svg>
        <h2 className="mb-1 font-display text-4xl">
          {passed ? (isLastStage ? 'All stages complete!' : 'Stage complete!') : 'Not quite'}
        </h2>
        <p className="mb-3 text-lg text-ink/85">
          {note ?? (
            <>
              {scoreLabel}: <span className="font-extrabold text-ink">{score}</span>
            </>
          )}
        </p>
        {passed && (
          <div className="mb-4">
            <Stars count={stars} size="lg" />
          </div>
        )}
        <div className="mt-4 flex flex-col gap-4 pb-1">
          {passed && !isLastStage && (
            <button
              onClick={onNextStage}
              className="bp-btn bp-btn-go"
            >
              Next stage →
            </button>
          )}
          {!passed && (
            <button
              onClick={onRetry}
              className="bp-btn bp-btn-go"
            >
              Try again
            </button>
          )}
          {extra && (
            <button onClick={extra.onClick} className="bp-btn">
              {extra.label}
            </button>
          )}
          <button
            onClick={onStageSelect}
            className="bp-btn bp-btn-quiet"
          >
            All stages
          </button>
        </div>
      </div>
    </div>
  );
}
