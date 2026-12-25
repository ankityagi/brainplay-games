import { CSSProperties } from 'react';

/* Decoration for the layers under the ground on the home page. */
const INK = '#2b1636';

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
