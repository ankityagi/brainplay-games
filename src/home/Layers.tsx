import { CSSProperties } from 'react';

/* Decoration for the layers of the home page. */
const INK = '#2b1636';

/** Zippy jumping along with a camera game, on a tablet propped on a stump. */
export function MoveAlong() {
  return (
    <svg viewBox="0 0 242 160" className="bp-along" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="68" cy="146" rx="62" ry="10" fill="#0f4a28" opacity=".5" />
      <ellipse cx="187" cy="146" rx="42" ry="9" fill="#0f4a28" opacity=".5" />
      <path d="M22 146C30 138 32 122 31 112H105C104 122 106 138 114 146C96 152 40 152 22 146Z" fill="#a8643a" stroke={INK} strokeWidth="5" />
      <ellipse cx="68" cy="112" rx="37" ry="9" fill="#ffd9a0" stroke={INK} strokeWidth="5" />
      <g transform="rotate(-5 68 60)">
        <rect x="10" y="22" width="116" height="84" rx="12" fill={INK} />
        <rect x="19" y="31" width="98" height="66" rx="5" fill="#27a7cb" />
        <circle cx="68" cy="26.5" r="2.2" fill="#8ed45a" />
        {[[36, 50, 9, '#ff9ecb'], [99, 46, 11, '#ffd23f'], [94, 80, 7, '#a5e36b']].map(([x, y, r, c], i) => (
          <circle key={i} className="bp-fizz" style={{ '--i': i } as CSSProperties} cx={x} cy={y} r={r} fill={c as string} stroke="#fff" strokeWidth="3" />
        ))}
        <circle cx="66" cy="58" r="9" fill="#fff4d8" />
        <path d="M66 68V82M66 72L50 60M66 72L82 60M66 82L57 94M66 82L75 94" stroke="#fff4d8" strokeWidth="6" fill="none" />
      </g>
      <g transform="translate(11 0)">
        <g className="bp-jack">
          {[1, -1].map((s) => (
            <g key={s} transform={`translate(176 0) scale(${s} 1)`}>
              <path d="M11 116L18 141H30" fill="none" stroke={INK} strokeWidth="17" />
              <path d="M11 116L18 141H30" fill="none" stroke="#19a99c" strokeWidth="8" />
              <g className="bp-jack-arm">
                <path d="M20 92L42 70" stroke={INK} strokeWidth="17" />
                <path d="M20 92L42 70" stroke="#19a99c" strokeWidth="8" />
              </g>
            </g>
          ))}
          <path d="M148 104C148 80 158 74 176 74C194 74 204 80 204 104C204 122 194 130 176 130C158 130 148 122 148 104Z" fill="#19a99c" stroke={INK} strokeWidth="5" />
          <ellipse cx="176" cy="108" rx="16" ry="17" fill="#ffe9b0" />
          <path d="M165 27L176 10L187 27Z" fill="#ffd23f" stroke={INK} strokeWidth="5" />
          <path d="M142 54C142 34 156 24 176 24C196 24 210 34 210 54C210 76 196 84 176 84C156 84 142 76 142 54Z" fill="#19a99c" stroke={INK} strokeWidth="5" />
          <path d="M150 62C160 54 192 54 202 62C200 76 190 81 176 81C162 81 152 76 150 62Z" fill="#ffe9b0" />
          <path d="M160 66Q176 80 192 66" fill="none" stroke={INK} strokeWidth="4.5" />
          {[163, 189].map((x) => (
            <g key={x}>
              <circle cx={x} cy="46" r="9" fill="#fff" stroke={INK} strokeWidth="4" />
              <circle cx={x - 2} cy="47" r="4" fill={INK} />
            </g>
          ))}
        </g>
      </g>
    </svg>
  );
}

/** A worm looking out of the soil. */
export function Worm() {
  return (
    <svg viewBox="0 0 150 90" className="bp-worm" aria-hidden="true">
      <clipPath id="bp-worm-hole">
        <path d="M0 0H150V74H0Z" />
      </clipPath>
      <ellipse cx="78" cy="76" rx="54" ry="12" fill="#5c2415" />
      <g clipPath="url(#bp-worm-hole)">
        <g className="bp-worm-body">
          <path d="M62 100V48A17 17 0 0 1 96 48V100Z" fill="#ff9ecb" stroke={INK} strokeWidth="4" />
          <path d="M62 66H96M62 80H96" stroke="#e8709f" strokeWidth="5" />
          <circle cx="73" cy="46" r="5" fill="#fff" stroke={INK} strokeWidth="3" />
          <circle cx="87" cy="46" r="5" fill="#fff" stroke={INK} strokeWidth="3" />
          <circle cx="74.5" cy="46" r="2" fill={INK} />
          <circle cx="88.5" cy="46" r="2" fill={INK} />
          <path d="M75 56Q80 60 85 56" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
      <path d="M24 76Q78 98 132 76" fill="none" stroke="#7d3420" strokeWidth="8" strokeLinecap="round" />
    </svg>
  );
}

export function Crystals() {
  const c: [number, number, number, number, string, string][] = [
    [40, 0, -16, 0.8, '#5fe0e6', '#a9f5f2'],
    [84, 0, -4, 1.25, '#b18cff', '#d9c7ff'],
    [128, 0, 10, 0.95, '#ff8fc4', '#ffc7e2'],
    [166, 0, 20, 0.62, '#5fe0e6', '#a9f5f2'],
  ];
  return (
    <svg viewBox="0 0 210 130" className="bp-crystals" aria-hidden="true">
      {c.map(([x, , a, s, dark, light], i) => (
        <g key={x} transform={`translate(${x} 128) rotate(${a}) scale(${s})`} style={{ '--i': i } as CSSProperties} className="bp-crystal">
          <path d="M-20 0V-62L0 -92L20 -62V0Z" fill={dark} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
          <path d="M-20 0V-62L0 -92V0Z" fill={light} />
          <path d="M-20 -62L0 -54L20 -62M0 -54V0" stroke={INK} strokeOpacity=".35" strokeWidth="3" fill="none" />
        </g>
      ))}
      {[[24, 22], [112, 10], [186, 40]].map(([x, y], i) => (
        <path key={x} className="bp-glint" style={{ '--i': i } as CSSProperties} d={`M${x} ${y - 11}L${x + 3} ${y - 3}L${x + 11} ${y}L${x + 3} ${y + 3}L${x} ${y + 11}L${x - 3} ${y + 3}L${x - 11} ${y}L${x - 3} ${y - 3}Z`} fill="#fff" />
      ))}
    </svg>
  );
}

/** A long-necked dinosaur's bones, still in the rock. */
export function Fossil() {
  const bez = (t: number, p: [number, number][]) => {
    const u = 1 - t;
    const at = (k: 0 | 1) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k];
    return [at(0), at(1)] as const;
  };
  const spine: [number, number][] = [[24, 168], [150, 190], [170, 60], [330, 98]];
  const neck: [number, number][] = [[330, 98], [400, 112], [398, 40], [470, 34]];
  const dots = [
    ...Array.from({ length: 22 }, (_, i) => ({ p: bez(i / 21, spine), r: 3.5 + 6 * Math.sin((i / 21) * Math.PI * 0.72) })),
    ...Array.from({ length: 11 }, (_, i) => ({ p: bez((i + 1) / 11, neck), r: 8 - i * 0.35 })),
  ];
  return (
    <svg viewBox="0 0 540 220" className="bp-fossil" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path key={i} d={`M${218 + i * 20} ${92 - i * 0.5}C${204 + i * 20} ${120} ${208 + i * 20} ${146 - i * 2} ${224 + i * 19} ${158 - Math.abs(i - 2) * 5}`} />
        ))}
        <path d="M196 98L184 150L196 208M186 208H208M316 102L318 152L306 208M296 208H320M338 104L352 150L344 208M334 208H356M176 108L160 152L166 208M156 208H178" strokeWidth="11" />
      </g>
      <g fill="currentColor">
        {dots.map(({ p, r }, i) => (
          <circle key={i} cx={p[0]} cy={p[1]} r={r} />
        ))}
        <path d="M462 20C478 8 500 12 514 26C526 32 530 42 522 48C504 54 478 54 464 46Z" />
      </g>
      <circle cx="488" cy="28" r="5.5" fill="var(--rock)" />
      <path d="M494 44L524 42" stroke="var(--rock)" strokeWidth="3.5" />
    </svg>
  );
}

/** The wavy edge between two layers; `fill` is the layer below. */
export function Edge({ fill, lip }: { fill: string; lip?: string }) {
  const d = 'M0 34C90 8 170 60 300 40C420 22 480 4 620 26C760 48 830 58 960 36C1080 16 1160 20 1280 42C1360 54 1400 46 1440 34V80H0Z';
  return (
    <svg viewBox="0 0 1440 70" preserveAspectRatio="none" className="bp-edge" aria-hidden="true">
      {lip && <path d={d} fill={lip} transform="translate(0 -9)" />}
      <path d={d} fill={fill} />
    </svg>
  );
}
