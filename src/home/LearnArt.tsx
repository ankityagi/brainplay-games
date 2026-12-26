import { ReactNode } from 'react';
import { GameId } from '../lib/types';
import { LAND } from './land';

/* Small moving pictures for the Learn cards. The movement is in home.css (classes starting la-). */
const INK = '#2b1636';
const CREAM = '#fff4d8';
const display = { fontFamily: 'Lilita One, sans-serif' };

function Frame({ bg, children }: { bg: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 320 200" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="320" height="200" fill={bg} />
      {children}
    </svg>
  );
}

function Tile({ x, y, fill, text, className, size = 58 }: { x: number; y: number; fill: string; text: string; className?: string; size?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={className}>
        <rect x={-size / 2} y={-size / 2 + 6} width={size} height={size} rx="14" fill={INK} />
        <rect x={-size / 2} y={-size / 2} width={size} height={size} rx="14" fill={fill} stroke={INK} strokeWidth="4" />
        <text y={size * 0.24} textAnchor="middle" fontSize={size * 0.68} fill={INK} style={display}>
          {text}
        </text>
      </g>
    </g>
  );
}

export function MathArt() {
  return (
    <Frame bg="#2f8fe8">
      <g fill="#fff" opacity=".16" fontSize="40" style={display}>
        <text x="16" y="46">+</text>
        <text x="272" y="52">÷</text>
        <text x="24" y="186">×</text>
        <text x="280" y="184">−</text>
        <text x="150" y="190">=</text>
      </g>
      <Tile x={58} y={100} fill="#ffd23f" text="7" className="la-hop" />
      <text x="106" y="114" textAnchor="middle" fontSize="38" fill={CREAM} style={display}>×</text>
      <Tile x={154} y={100} fill="#ff9ecb" text="8" className="la-hop la-d1" />
      <text x="202" y="114" textAnchor="middle" fontSize="38" fill={CREAM} style={display}>=</text>
      <g transform="translate(260 100)">
        <g className="la-pulse">
          <rect x="-38" y="-30" width="76" height="68" rx="16" fill={INK} />
          <rect x="-38" y="-36" width="76" height="68" rx="16" fill={CREAM} stroke={INK} strokeWidth="4" />
          <text y="14" textAnchor="middle" fontSize="44" fill="#e8502f" className="la-ask" style={display}>?</text>
          <text y="14" textAnchor="middle" fontSize="42" fill="#1c8a4a" className="la-answer" style={display}>56</text>
        </g>
      </g>
    </Frame>
  );
}

export function GeographyArt() {
  return (
    <Frame bg="#173a7a">
      <g fill={CREAM}>
        {[[30, 40, 2], [70, 150, 2.6], [96, 60, 1.6], [262, 40, 2.6], [292, 120, 2], [240, 170, 1.8], [40, 100, 1.5]].map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} className={x % 4 ? 'la-twinkle' : 'la-twinkle la-d2'} />
        ))}
      </g>
      <clipPath id="la-globe">
        <circle cx="160" cy="102" r="74" />
      </clipPath>
      <circle cx="160" cy="102" r="78" fill={INK} />
      <g clipPath="url(#la-globe)">
        <rect x="80" y="22" width="160" height="160" fill="#3fb8ec" />
        <g transform="translate(86 22) scale(1 1)">
          <g className="la-spin-map">
            <path d={LAND} fill="#7bdc6a" stroke="#2f9e55" strokeWidth="1.5" />
            <path d={LAND} fill="#7bdc6a" stroke="#2f9e55" strokeWidth="1.5" transform="translate(320 0)" />
          </g>
        </g>
        <circle cx="188" cy="128" r="104" fill="none" stroke="#0b1f5a" strokeWidth="58" opacity=".28" />
        <ellipse cx="132" cy="66" rx="22" ry="13" fill="#fff" opacity=".35" transform="rotate(-32 132 66)" />
      </g>
      <g className="la-hop">
        <path d="M160 92C146 74 143 66 143 58A17 17 0 0 1 177 58C177 66 174 74 160 92Z" fill="#ff5c4d" stroke={INK} strokeWidth="4" />
        <circle cx="160" cy="58" r="6.5" fill={CREAM} />
      </g>
    </Frame>
  );
}

export function MapArt() {
  return (
    <Frame bg="#56c8e8">
      <g stroke="#fff" strokeOpacity=".28" strokeWidth="1.5" fill="none">
        <path d="M0 60H320M0 100H320M0 140H320M64 0V200M128 0V200M192 0V200M256 0V200" />
      </g>
      <g transform="translate(0 22)">
        <path d={LAND} fill={INK} transform="translate(0 4)" opacity=".35" />
        <path d={LAND} fill="#ffe08a" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      </g>
      <g className="la-pin">
        <circle r="13" cy="1" fill="none" stroke="#ff5c4d" strokeWidth="4" className="la-ring" />
        <g className="la-hop">
          <path d="M0 0C-14 -18 -17 -26 -17 -34A17 17 0 0 1 17 -34C17 -26 14 -18 0 0Z" fill="#ff5c4d" stroke={INK} strokeWidth="4" />
          <circle cy="-34" r="6.5" fill={CREAM} />
        </g>
      </g>
    </Frame>
  );
}

export function LogicArt() {
  const shapes: [number, string][] = [
    [44, 'o'],
    [102, 't'],
    [160, 'o'],
    [218, 't'],
  ];
  const draw = (k: string) =>
    k === 'o' ? (
      <circle r="21" fill="#ff7a5c" stroke={INK} strokeWidth="4" />
    ) : (
      <path d="M0 -23L24 19H-24Z" fill="#19a99c" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
    );
  return (
    <Frame bg="#ffbf3d">
      <path d="M0 138H320V200H0Z" fill="#f29a1f" />
      <path d="M0 138H320" stroke={INK} strokeWidth="4" />
      {shapes.map(([x, k], i) => (
        <g key={x} transform={`translate(${x} 106)`}>
          <g className={`la-wave la-w${i}`}>{draw(k)}</g>
        </g>
      ))}
      <g transform="translate(276 106)">
        <rect x="-27" y="-27" width="54" height="54" rx="14" fill="none" stroke={INK} strokeWidth="4" strokeDasharray="9 7" />
        <text y="15" textAnchor="middle" fontSize="42" fill={INK} className="la-ask" style={display}>?</text>
        <g className="la-answer">{draw('o')}</g>
      </g>
    </Frame>
  );
}

export function CodingArt() {
  const Block = ({ y, w, fill, label, x = 22, top }: { y: number; w: number; fill: string; label: string; x?: number; top?: boolean }) => (
    <g transform={`translate(${x} ${y})`} stroke={INK} strokeWidth="4">
      <path d="M16 36V41A5 5 0 0 0 21 46H35A5 5 0 0 0 40 41V36Z" fill={fill} strokeLinejoin="round" />
      <rect width={w} height="38" rx={top ? 18 : 10} fill={fill} />
      <circle cx="21" cy="19" r="10" fill={CREAM} strokeWidth="3" />
      <text x="38" y="26" fontSize="18" fill={INK} stroke="none" style={display}>{label}</text>
    </g>
  );
  return (
    <Frame bg="#7a3fc4">
      <Block y={110} w={146} fill="#c3b0ff" label="You win!" />
      <Block y={74} w={124} fill="#7cc8ff" label="Jump 3" />
      <Block y={38} w={158} fill="#ffd23f" label="When I start" top />
      <path d="M190 164H306" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <path className="la-twinkle" d="M286 44L292 58L307 59L295 69L299 84L286 76L273 84L277 69L265 59L280 58Z" fill="#ffd23f" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <g transform="translate(216 160)">
        <g className="la-jumps">
          <rect x="-20" y="-42" width="40" height="34" rx="11" fill="#56c8e8" stroke={INK} strokeWidth="4" />
          <circle cx="-7" cy="-27" r="4" fill={INK} />
          <circle cx="8" cy="-27" r="4" fill={INK} />
          <path d="M-10 -8V0M10 -8V0M0 -42V-52" stroke={INK} strokeWidth="5" strokeLinecap="round" />
          <circle cy="-55" r="5" fill="#ff7a5c" stroke={INK} strokeWidth="3" />
        </g>
      </g>
    </Frame>
  );
}

export function SudokuArt() {
  const cells = ['1', '', '3', '4', '4', '3', '', '1', '', '4', '1', '3', '3', '1', '4', ''];
  const solved: Record<number, string> = { 1: '2', 6: '2', 8: '2', 15: '2' };
  return (
    <Frame bg="#8a63e8">
      <rect x="82" y="26" width="156" height="156" rx="14" fill={INK} />
      <rect x="82" y="20" width="156" height="156" rx="14" fill={CREAM} stroke={INK} strokeWidth="4" />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={84 + (i % 2) * 76} y={22 + Math.floor(i / 2) * 76} width="76" height="76" fill={i === 0 || i === 3 ? '#ffe08a' : CREAM} rx="10" />
      ))}
      <path d="M122 22V174M198 22V174M84 60H236M84 136H236" stroke={INK} strokeOpacity=".35" strokeWidth="2" />
      <path d="M160 22V174M84 98H236" stroke={INK} strokeWidth="4" />
      {cells.map((c, i) => (
        <text
          key={i}
          x={103 + (i % 4) * 38}
          y={52 + Math.floor(i / 4) * 38}
          textAnchor="middle"
          fontSize="27"
          fill={c ? INK : '#e8502f'}
          className={c ? undefined : `la-fill la-f${Object.keys(solved).indexOf(String(i))}`}
          style={display}
        >
          {c || solved[i]}
        </text>
      ))}
    </Frame>
  );
}

export const LEARN_ART: Partial<Record<GameId, () => JSX.Element>> = {
  math: MathArt,
  geography: GeographyArt,
  map: MapArt,
  logic: LogicArt,
  coding: CodingArt,
  sudoku: SudokuArt,
};
