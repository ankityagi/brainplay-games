import { formatTime, isFreeNow } from '../lib/playgate';
import { useGate } from '../lib/useGate';

/** Small pill with the play time left, for Play games. */
export default function TimeLeft() {
  const gate = useGate();
  if (!gate.enabled) return null;
  const free = isFreeNow(gate);
  const low = !free && gate.bankSeconds <= 120;
  return (
    <div
      className={`bp-chip tabular-nums ${free ? 'bp-chip-free' : low ? 'bp-chip-low' : ''}`}
      aria-live="polite"
    >
      {free ? 'Free play' : `⏱ ${formatTime(gate.bankSeconds)} left`}
    </div>
  );
}
