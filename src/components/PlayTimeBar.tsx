import { formatTime, isFreeNow } from '../lib/playgate';
import { useGate } from '../lib/useGate';
import CodeEntry from './CodeEntry';
import Coin from './Coin';

/** Home-page counter: play time left for Play games, and the box for a new code. */
export default function PlayTimeBar() {
  const gate = useGate();
  if (!gate.enabled) return null;
  const free = isFreeNow(gate);
  return (
    <section className="bp-panel bp-time" aria-labelledby="h-time">
      <Coin />
      <div className="min-w-0 flex-1">
        <h2 id="h-time" className="text-base font-extrabold text-ink/75">
          Play time
        </h2>
        <p key={free ? 'free' : gate.bankSeconds > 0 ? 'some' : 'none'} className="bp-pop font-display text-4xl leading-none tabular-nums text-ink">
          {free ? 'Free play' : gate.bankSeconds > 0 ? `${formatTime(gate.bankSeconds)} left` : 'None yet'}
        </p>
        <p className="mt-2 max-w-md text-ink/80">
          {free ? 'Every game is open right now.' : 'Earn coins on your learning site, trade them for a code, and type it here.'}
        </p>
      </div>
      {!free && <CodeEntry />}
    </section>
  );
}
