import { Link } from 'react-router-dom';
import { RexHead } from '../home/Rex';

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 text-center px-4">
      <svg viewBox="-60 -100 170 140" className="w-56" aria-hidden="true">
        <RexHead />
      </svg>
      <h1 className="font-display text-4xl">We couldn&apos;t find that page</h1>
      <Link to="/" className="bp-btn">
        ← Back to all games
      </Link>
    </div>
  );
}
