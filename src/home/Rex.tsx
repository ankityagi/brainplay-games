/** Zippy, the site's own dinosaur, and Zippy's kart. Drawn here so parts can move on their own. */
const INK = '#2b1636';
const SKIN = '#19a99c';
const DARK = '#0f8278';
const BELLY = '#ffe9b0';

function Wheel({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="bp-wheel">
        <circle r="25" fill={INK} />
        <circle r="13" fill="#fff4d8" />
        <path d="M0 -13V13M-13 0H13" stroke="#ff7a5c" strokeWidth="6" />
        <circle r="5" fill={INK} />
        <path d="M-19 -9A21 21 0 0 1 -9 -19M19 9A21 21 0 0 1 9 19" stroke="#7a6688" strokeWidth="4" fill="none" strokeLinecap="round" />
      </g>
    </g>
  );
}

/** Head facing right, with a racing helmet. `x`,`y` is the neck. */
export function RexHead() {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M-26 -8L-44 -16L-31 -26L-48 -40L-28 -46" fill="#ffd23f" stroke={INK} strokeWidth="5" />
      <path
        d="M-30 14C-40 -20 -34 -66 6 -70C30 -72 40 -58 46 -46C70 -48 94 -42 96 -20C98 2 78 14 52 13C40 13 30 18 26 28Z"
        fill={SKIN}
        stroke={INK}
        strokeWidth="5"
      />
      <path d="M26 28C30 18 40 13 52 13C78 14 98 2 96 -20C92 -8 74 -2 50 -3C34 -4 16 4 8 20Z" fill={BELLY} />
      <path d="M96 -20C98 2 78 14 52 13C40 13 30 18 26 28" fill="none" stroke={INK} strokeWidth="5" />
      <path d="M92 -12C76 -2 58 -4 40 -5" fill="none" stroke={INK} strokeWidth="4.5" />
      <path d="M62 -5L66 5L72 -5ZM78 -8L81 1L87 -11Z" fill="#fff" stroke={INK} strokeWidth="3" />
      <circle cx="84" cy="-31" r="3.6" fill={INK} />
      <path d="M-34 -30C-38 -70 -8 -90 18 -84C36 -80 46 -66 48 -50C24 -58 -8 -54 -34 -30Z" fill="#ff7a5c" stroke={INK} strokeWidth="5" />
      <path d="M-14 -72C-2 -64 6 -58 10 -54L24 -55C20 -66 12 -78 4 -85C-2 -84 -10 -79 -14 -72Z" fill="#fff4d8" />
      <g className="bp-blink">
        <ellipse cx="30" cy="-38" rx="12.5" ry="14" fill="#fff" stroke={INK} strokeWidth="4.5" />
        <circle cx="34" cy="-37" r="6.5" fill={INK} />
        <circle cx="36.5" cy="-40" r="2.3" fill="#fff" />
      </g>
      <circle cx="50" cy="-16" r="4" fill="#ff9ecb" opacity=".8" />
    </g>
  );
}

export function RexKart() {
  return (
    <svg viewBox="0 0 300 220" className="bp-kart-svg" aria-hidden="true">
      <g className="bp-tail">
        <path d="M78 134C40 128 18 104 12 70C36 86 56 92 88 96Z" fill={SKIN} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
        <path d="M30 98L38 84M50 114L56 96" stroke={DARK} strokeWidth="6" strokeLinecap="round" />
      </g>
      <path d="M84 150C72 104 92 78 122 78C152 78 164 104 160 150Z" fill={SKIN} stroke={INK} strokeWidth="5" />
      <path d="M128 150C124 122 132 104 148 98C162 112 162 134 160 150Z" fill={BELLY} />
      <g transform="translate(130 96)">
        <g className="bp-head">
          <RexHead />
        </g>
      </g>
      <path d="M194 148L186 118" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      <path d="M172 112Q188 108 199 126" stroke={INK} strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M130 120C146 134 166 130 184 120" stroke={INK} strokeWidth="19" fill="none" strokeLinecap="round" />
      <path d="M130 120C146 134 166 130 184 120" stroke={SKIN} strokeWidth="10" fill="none" strokeLinecap="round" />
      <path
        d="M40 180C34 150 44 134 62 134H84C96 134 98 148 112 150H176C190 134 214 134 240 146C264 156 278 166 280 182C280 190 274 192 266 192H52C44 192 41 188 40 180Z"
        fill="#ffd23f"
        stroke={INK}
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path d="M43 176H279C279 188 274 190 266 190H52C46 190 43 186 43 176Z" fill="#ff9a3d" />
      <circle cx="146" cy="168" r="16" fill="#fff4d8" stroke={INK} strokeWidth="4" />
      <path d="M142 162L148 158V178" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M44 150L22 146V160L42 162" fill="#b5a2bf" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <circle cx="262" cy="166" r="7" fill="#fff4d8" stroke={INK} strokeWidth="4" />
      <Wheel x={84} y={190} />
      <Wheel x={226} y={190} />
    </svg>
  );
}
