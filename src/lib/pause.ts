import { useEffect, useState } from 'react';

/**
 * The controller menu (public/controller.js) marks the page as paused while it is open.
 * Game loops check isPaused() each frame; countdowns use the hook so they stop and pick up again.
 */
export function isPaused(): boolean {
  return document.documentElement.dataset.bpPaused === '1';
}

export function usePaused(): boolean {
  const [paused, setPaused] = useState(isPaused);
  useEffect(() => {
    const sync = () => setPaused(isPaused());
    sync();
    window.addEventListener('brainplay:pause', sync);
    return () => window.removeEventListener('brainplay:pause', sync);
  }, []);
  return paused;
}
