import { ReactNode, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { isFreeNow, isLocked, spendSeconds } from '../lib/playgate';
import { useGate } from '../lib/useGate';
import CodeEntry from './CodeEntry';
import Coin from './Coin';

const LEARN_SITES = [
  { name: "Viraj's Math Quest", href: 'https://viraj.ankityagi.online/#coins' },
  { name: "Vihaan's Quest", href: 'https://vihaan.ankityagi.online/#coins' },
];

/**
 * Wraps a Play game. With no play time left it shows the code box instead of the game;
 * otherwise it shows the game and takes a second off the play time for every second the
 * game is on screen. Works offline.
 */
export default function PlayGate({ children }: { children: ReactNode }) {
  const gate = useGate();
  const locked = isLocked(gate);
  const free = isFreeNow(gate);

  useEffect(() => {
    if (locked || free) return;
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') spendSeconds(1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [locked, free]);

  if (!locked) return <>{children}</>;
  return <GateScreen />;
}

export function GateScreen() {
  return (
    <div className="flex-1 flex items-center justify-center px-4 py-10">
      <div className="bp-panel bp-pop max-w-lg w-full flex flex-col items-center gap-4 text-center">
        <Coin size={104} />
        <h1 className="font-display text-4xl">Play time needed</h1>
        <p className="text-lg text-ink/85">
          Earn coins on your learning site, trade them for a code, and type it here. Learn games and camera games are always free.
        </p>
        <CodeEntry autoFocus />
        <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-base">
          {LEARN_SITES.map((s) => (
            <a key={s.href} href={s.href} className="py-1 font-extrabold text-sky-800 underline underline-offset-4 hover:text-sky-950">
              {s.name} →
            </a>
          ))}
        </div>
        <Link to="/parent" className="px-2 py-1 text-sm font-bold text-ink/70 hover:text-ink">
          Parent
        </Link>
      </div>
    </div>
  );
}
