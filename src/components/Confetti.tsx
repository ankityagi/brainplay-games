import { useEffect, useRef } from 'react';
import { calm } from '../lib/motion';

const COLORS = ['#ffd23f', '#ff7a5c', '#8fe066', '#62dbe2', '#ff9ecb', '#c3b0ff', '#fff4d8'];

/** One burst of confetti from both sides, then nothing. Skipped when the device asks for less movement. */
export default function Confetti({ pieces = 90 }: { pieces?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const c = calm() ? null : cv?.getContext('2d');
    if (!cv || !c) return;
    const w = (cv.width = window.innerWidth);
    const h = (cv.height = window.innerHeight);
    const bits = Array.from({ length: pieces }, (_, i) => {
      const left = i % 2 === 0;
      return {
        x: left ? -10 : w + 10,
        y: h * (0.55 + Math.random() * 0.25),
        vx: (left ? 1 : -1) * (0.25 + Math.random() * 0.75) * Math.min(w, 1400) * 0.75,
        vy: -(0.55 + Math.random() * 0.75) * h,
        s: 9 + Math.random() * 10,
        a: Math.random() * 6,
        va: Math.random() * 12 - 6,
        color: COLORS[i % COLORS.length],
        round: i % 4 === 0,
      };
    });
    let raf = 0;
    let last = performance.now();
    let age = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      age += dt;
      c.clearRect(0, 0, w, h);
      for (const b of bits) {
        b.vx *= 1 - 1.1 * dt;
        b.vy += 1.15 * h * dt;
        b.vy = Math.min(b.vy, h * 0.42);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.a += b.va * dt;
        c.save();
        c.translate(b.x, b.y);
        c.rotate(b.a);
        c.scale(1, Math.cos(b.a * 1.7));
        c.fillStyle = b.color;
        if (b.round) {
          c.beginPath();
          c.arc(0, 0, b.s / 2, 0, 7);
          c.fill();
        } else c.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * 0.66);
        c.restore();
      }
      if (age < 4.5) raf = requestAnimationFrame(frame);
      else c.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [pieces]);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 h-full w-full" aria-hidden="true" />;
}
