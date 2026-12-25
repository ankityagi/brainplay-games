import { useEffect, useRef, useState } from 'react';

const matches = (q: string) => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(q).matches;

/** The device asks for less movement: nothing loops, flies in or plays by itself. */
export const calm = () => matches('(prefers-reduced-motion: reduce)');
/** A mouse or trackpad is in use, so hovering means something. */
const canHover = () => matches('(hover: hover) and (pointer: fine)');

/** True once the element has been on screen. Always true where that can't be told, so nothing stays hidden. */
export function useSeen<T extends Element>(skip = false) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(() => skip || calm() || typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !ref.current) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setSeen(true), { rootMargin: '0px 0px -8% 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

/** True while any part of the element is on screen, to rest animations nobody can see. */
export function useOnScreen<T extends Element>() {
  const ref = useRef<T>(null);
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((e) => setOn(e[e.length - 1].isIntersecting));
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return [ref, on] as const;
}

/**
 * When a card's clip should play: with a mouse, while it's pointed at; with the keyboard, while it has
 * focus; on a touch screen, while the card is in the middle of the screen. `always` plays it whenever
 * it's in view. Never plays when the device asks for less movement.
 */
export function useClip<T extends HTMLElement>(has: boolean, always: boolean) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  const [pointed, setPointed] = useState(false);
  const watch = has && !calm() && (always || !canHover());
  useEffect(() => {
    if (!watch || !ref.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((e) => setInView(e[e.length - 1].isIntersecting), {
      rootMargin: always ? '0px' : '-28% 0px -28% 0px',
      threshold: 0.5,
    });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [watch, always]);
  const handlers =
    has && !calm()
      ? {
          onPointerEnter: () => canHover() && setPointed(true),
          onPointerLeave: () => setPointed(false),
          onFocus: () => setPointed(true),
          onBlur: () => setPointed(false),
        }
      : {};
  return { ref, playing: (watch && inView) || pointed, handlers };
}
