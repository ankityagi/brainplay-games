import { CSSProperties, ReactNode, useEffect, useRef, useState } from 'react';
import { calm, useOnScreen } from '../lib/motion';
import { RexKart } from './Rex';

const INK = '#2b1636';
const TITLE = 'BrainPlay';

function Cloud({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 160 70" className={`bp-cloud ${className}`}>
      <path d="M30 62A22 22 0 0 1 30 20A34 34 0 0 1 90 14A24 24 0 0 1 130 28A18 18 0 0 1 132 62Z" fill="#fff" />
      <path d="M30 62A22 22 0 0 1 12 48H148A18 18 0 0 1 132 62Z" fill="#cfeee9" />
    </svg>
  );
}

function Volcano({ lit }: { lit: boolean }) {
  return (
    <svg viewBox="0 0 420 330" className={`bp-volcano ${lit ? 'is-lit' : ''}`}>
      <g className="bp-smoke" fill="#fff4d8">
        <circle cx="206" cy="92" r="17" />
        <circle cx="214" cy="92" r="22" />
        <circle cx="202" cy="92" r="14" />
      </g>
      <g className="bp-lava-bits">
        {[-70, -44, -20, 6, 30, 58, 78].map((x, i) => (
          <circle key={x} cx="208" cy="100" r={i % 2 ? 9 : 6} fill={i % 3 ? '#ff7a3d' : '#ffd23f'} style={{ '--x': `${x}px`, '--y': `${-70 - ((i * 37) % 60)}px` } as CSSProperties} />
        ))}
      </g>
      <path d="M8 330C96 280 128 190 158 104C176 92 240 92 258 104C288 190 330 280 412 330Z" fill="#7a4a86" />
      <path d="M258 104C288 190 330 280 412 330H250C262 250 244 170 222 98C238 98 252 100 258 104Z" fill="#623a72" />
      <path d="M158 104C176 92 240 92 258 104C252 118 164 118 158 104Z" fill={INK} />
      <path className="bp-lava" d="M168 108C190 116 226 116 248 108C254 128 250 150 242 168C236 180 230 158 224 150C218 144 214 206 206 216C198 224 198 158 190 150C184 146 184 176 176 172C166 164 164 128 168 108Z" fill="#ff7a3d" />
      <path d="M180 112C198 117 220 117 238 112C240 122 238 134 234 142C228 134 218 132 212 140C208 150 206 160 204 164C200 152 198 138 190 134C184 132 180 124 180 112Z" fill="#ffd23f" />
    </svg>
  );
}

/** The top of the home page: Zippy's kart rolls through a dino valley. Tap the volcano, the sun or Zippy. */
export default function Scene({ quiet, children }: { quiet: boolean; children: ReactNode }) {
  const [ref, on] = useOnScreen<HTMLElement>();
  const [lit, setLit] = useState(false);
  const [spin, setSpin] = useState(false);
  const [hop, setHop] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  const play = (set: (v: boolean) => void, ms: number) => () => {
    set(true);
    timers.current.push(window.setTimeout(() => set(false), ms));
  };

  // the hills lean a little with the mouse, and sink as you scroll down
  useEffect(() => {
    const el = ref.current;
    if (!el || !on || calm()) return;
    let raf = 0;
    let mx = 0;
    const paint = () => {
      raf = 0;
      el.style.setProperty('--mx', mx.toFixed(3));
      el.style.setProperty('--sy', String(Math.min(700, Math.round(window.scrollY))));
    };
    const ask = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      mx = (e.clientX / window.innerWidth) * 2 - 1;
      ask();
    };
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('scroll', ask);
      window.removeEventListener('pointermove', move);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [on, ref]);

  return (
    <header ref={ref} className={`bp-scene ${on ? '' : 'is-resting'} ${quiet ? 'is-quiet' : ''}`}>
      <div className="bp-sun" aria-hidden="true" onPointerDown={play(setSpin, 1400)}>
        <svg viewBox="0 0 200 200" className={spin ? 'is-spun' : ''}>
          <g className="bp-rays">
            {Array.from({ length: 12 }, (_, i) => (
              <path key={i} d="M92 26L100 2L108 26Z" transform={`rotate(${i * 30} 100 100)`} fill="#ffe58a" stroke="#ffe58a" strokeWidth="4" strokeLinejoin="round" />
            ))}
          </g>
          <circle cx="100" cy="100" r="62" fill="#ffd23f" />
          <circle cx="100" cy="100" r="50" fill="#ffdf6e" />
        </svg>
      </div>
      <div aria-hidden="true">
        <Cloud className="bp-c1" />
        <Cloud className="bp-c2" />
        <Cloud className="bp-c3" />
        <div className="bp-volcano-box" onPointerDown={play(setLit, 1700)}>
          <Volcano lit={lit} />
        </div>
        <div className="bp-lean bp-lean1">
          <div className="bp-strip bp-far" />
        </div>
        <div className="bp-lean bp-lean2">
          <div className="bp-strip bp-near" />
        </div>
        <div className="bp-road">
          <div className="bp-strip bp-dashes" />
        </div>
      </div>
      <div className="bp-title">
        <h1 aria-label={TITLE}>
          {TITLE.split('').map((c, i) => (
            <span key={i} aria-hidden="true" style={{ '--i': i } as CSSProperties}>
              {c}
            </span>
          ))}
        </h1>
        <p>Race, battle, build and think. Every game gets trickier as you go!</p>
        {children}
      </div>
      <div className="bp-kart" aria-hidden="true" onPointerDown={play(setHop, 900)}>
        <div className="bp-puffs">
          <i />
          <i />
          <i />
        </div>
        <div className={hop ? 'bp-hop is-hopping' : 'bp-hop'}>
          <RexKart />
          <span className="bp-rawr">Rawr!</span>
        </div>
      </div>
      <div className="bp-ball" aria-hidden="true">
        <svg viewBox="0 0 80 80">
          <g className="bp-ball-spin">
            <circle cx="40" cy="40" r="35" fill="#ff8f2e" stroke={INK} strokeWidth="5" />
            <path d="M5 40H75M40 5V75M15 15C32 30 32 50 15 65M65 15C48 30 48 50 65 65" fill="none" stroke={INK} strokeWidth="4" />
          </g>
        </svg>
      </div>
      <div className="bp-strip bp-grass" aria-hidden="true" />
    </header>
  );
}
