import { useRef } from 'react';

interface EmbeddedGameProps {
  title: string;
  src: string;
}

/**
 * Full-height frame for a standalone game page that runs its own levels and controls.
 * The frame takes keyboard focus once loaded so arrow keys reach the game straight away.
 * public/controller.js finds it by data-game-frame to play it with a game controller.
 */
export default function EmbeddedGame({ title, src }: EmbeddedGameProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  return (
    <div className="flex-1 w-full min-h-0 relative overflow-hidden bg-slate-950">
      <iframe
        ref={frameRef}
        title={title}
        src={src}
        data-game-frame
        className="absolute left-0 top-0 w-full h-full border-0 bg-slate-950"
        allow="autoplay; fullscreen; gamepad"
        onLoad={() => frameRef.current?.focus()}
      />
    </div>
  );
}
