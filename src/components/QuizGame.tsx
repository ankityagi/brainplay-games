import { ReactNode, useEffect, useMemo, useState } from 'react';
import { PASS_THRESHOLD, passedFraction, starsForFraction } from '../lib/scoring';

export interface QuizQuestion {
  prompt: ReactNode;
  choices: string[];
  correctIndex: number;
}

interface QuizGameProps {
  questions: QuizQuestion[];
  timePerQuestion?: number;
  onFinish: (result: { passed: boolean; stars: 0 | 1 | 2 | 3; score: number }) => void;
  scoreSuffix?: string;
}

type Feedback = 'correct' | 'wrong' | 'timeout' | null;

export default function QuizGame({ questions, timePerQuestion, onFinish, scoreSuffix = '' }: QuizGameProps) {
  const [index, setIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [timeLeft, setTimeLeft] = useState(timePerQuestion ?? 0);

  const question = questions[index];
  const isLast = index === questions.length - 1;

  const advance = (wasCorrect: boolean) => {
    setTimeout(() => {
      if (isLast) {
        const finalCorrect = correctCount + (wasCorrect ? 1 : 0);
        const fraction = finalCorrect / questions.length;
        onFinish({
          passed: passedFraction(fraction),
          stars: starsForFraction(fraction),
          score: finalCorrect,
        });
      } else {
        setIndex((i) => i + 1);
        setSelected(null);
        setFeedback(null);
        setTimeLeft(timePerQuestion ?? 0);
      }
    }, 550);
  };

  function choose(choiceIndex: number) {
    if (selected !== null) return;
    const correct = choiceIndex === question.correctIndex;
    setSelected(choiceIndex);
    setFeedback(correct ? 'correct' : 'wrong');
    if (correct) setCorrectCount((c) => c + 1);
    advance(correct);
  }

  useEffect(() => {
    if (!timePerQuestion || selected !== null) return;
    if (timeLeft <= 0) {
      setSelected(-1);
      setFeedback('timeout');
      advance(false);
      return;
    }
    const t = setTimeout(() => setTimeLeft((v) => v - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, selected, timePerQuestion]);

  const progressPct = useMemo(() => (index / questions.length) * 100, [index, questions.length]);

  return (
    <div className="flex-1 flex flex-col max-w-5xl mx-auto w-full px-4 sm:px-8 py-6 gap-6">
      <div>
        <div className="h-5 rounded-full border-4 border-ink bg-slate-900 overflow-hidden">
          <div className="bp-fillbar h-full transition-all duration-500" style={{ width: `${progressPct}%` }} />
        </div>
        <div className="flex justify-between text-base font-bold text-slate-300 mt-2">
          <span>
            Question {index + 1} / {questions.length}
          </span>
          <span>
            {correctCount} correct{scoreSuffix}
          </span>
        </div>
      </div>

      {timePerQuestion ? (
        <div className="self-end bp-chip tabular-nums">⏱ {timeLeft}s</div>
      ) : null}

      <div className="flex-1 flex flex-col items-center justify-center gap-10 text-center">
        <div key={index} className="bp-pop text-4xl sm:text-6xl font-display">{question.prompt}</div>
        <div className="grid grid-cols-2 gap-5 w-full max-w-3xl">
          {question.choices.map((choice, i) => {
            let style = `bp-answer-${i % 4}`;
            if (selected !== null) {
              if (i === question.correctIndex) {
                style = 'bg-emerald-600 text-white is-right';
              } else if (i === selected) {
                style = 'bg-rose-600 text-white bp-shake';
              } else {
                style = 'bg-slate-800 text-slate-400';
              }
            }
            return (
              <button
                key={i}
                onClick={() => choose(i)}
                disabled={selected !== null}
                className={`bp-answer ${style}`}
              >
                {choice}
              </button>
            );
          })}
        </div>
        {feedback === 'timeout' && <p className="bp-pop text-rose-300 text-xl font-bold">Time&apos;s up!</p>}
      </div>
      <p className="text-center text-base text-slate-400">Pass with {Math.round(PASS_THRESHOLD * 100)}%+ correct</p>
    </div>
  );
}
