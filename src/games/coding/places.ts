/** The backgrounds, drawn for a stage of 800 × 500. `floor` is where characters that fall come to rest. */
export interface Place {
  name: string;
  floor: number;
  svg: string;
}
const INK = '#2b1636';
const grad = (id: string, a: string, b: string) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const sky = (a: string, b: string) => `<defs>${grad('s', a, b)}</defs><rect width="800" height="500" fill="url(#s)"/>`;
const puff = (x: number, y: number, k: number, o = 0.9) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0 40C-24 40 -26 8 0 10C2 -16 40 -18 48 2C70 -10 96 8 88 26C108 28 104 42 90 40Z" fill="#fff" opacity="${o}"/>`;
const line = (d: string, w = 4) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round"/>`;
const at = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
/** The same scattered numbers every time. */
const r = (i: number, m: number) => ((i * 7919 + 104729) * (i + 3)) % m;

/** Scattered like stars, but always in the same spots. */
const sc = (i: number, k: number, m: number) => Math.round((Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) * m);

export const PLACES: Record<string, Place> = {
  valley: {
    name: 'Dino valley', floor: 430,
    svg: `${sky('#5cc8ee', '#c9f3ea')}<circle cx="680" cy="84" r="44" fill="#fff1a8"/>${puff(90, 60, 1)}${puff(420, 96, 0.8, 0.8)}
      <path d="M0 330C80 250 150 300 210 270L280 180L330 180L400 280C500 250 560 320 640 260C700 220 760 260 800 250V500H0Z" fill="#8fd8b4"/><path d="M280 180H330L322 194C312 188 300 200 290 190Z" fill="#ff8a5c"/><path d="M296 176C286 150 306 140 300 118C326 130 322 156 316 176Z" fill="#fff" opacity=".7"/>
      <path d="M0 380C120 320 220 372 340 350C480 322 600 380 800 330V500H0Z" fill="#6cc77c"/>${at(5, (i) => `<g transform="translate(${70 + i * 170} ${372 - (i % 2) * 16})"><path d="M-5 40C-2 20 -4 4 0 -20C6 4 6 20 8 40Z" fill="#a8703f"/><path d="M0 -18C-22 -34 -38 -22 -42 -8C-28 -16 -14 -14 0 -16C14 -30 34 -28 42 -10C28 -16 14 -14 0 -16C-8 -38 6 -48 18 -46C10 -38 6 -28 0 -18Z" fill="#3c9b5a"/></g>`)}
      <path d="M0 430H800V500H0Z" fill="#58b84f"/><path d="M0 430H800" stroke="${INK}" stroke-width="5"/>${at(22, (i) => `<path d="M${i * 38 + 8} 446l5 -10l5 10" fill="none" stroke="#3b8f3c" stroke-width="4" stroke-linecap="round"/>`)}<path d="M0 470H800V500H0Z" fill="#a8703f"/>`,
  },
  forest: {
    name: 'Forest', floor: 436,
    svg: `${sky('#a6e8c5', '#eefbd0')}${at(9, (i) => `<path d="M${i * 96 - 20} 440V${120 + r(i, 60)}h26V440Z" fill="#8cc79a"/><ellipse cx="${i * 96 - 7}" cy="${120 + r(i, 60)}" rx="70" ry="66" fill="#8ed3a0"/>`)}
      ${at(6, (i) => `<g transform="translate(${i * 156 + 10} 0)"><path d="M-16 440C-8 340 -10 240 -14 190H20C14 260 16 350 26 440Z" fill="#9a6338"/><path d="M-8 300q8 6 4 40M10 250q-6 30 0 50" stroke="#7d4f2a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M0 60C50 50 90 90 84 130C110 160 80 214 40 206C20 224 -20 224 -36 206C-80 212 -104 160 -80 130C-88 86 -48 52 0 60Z" fill="${i % 2 ? '#3fa35a' : '#4db868'}"/><path d="M-50 124Q-36 96 -8 100M20 150q24 -10 38 8" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" opacity=".28"/></g>`)}
      <path d="M0 436H800V500H0Z" fill="#6abf4f"/><path d="M0 436H800" stroke="${INK}" stroke-width="5"/>${at(9, (i) => `<g transform="translate(${50 + i * 90} ${470 - (i % 2) * 6})"><path d="M-4 0V-12H5V0Z" fill="#fff4d8"/><path d="M-13 -11C-12 -26 13 -26 14 -11Z" fill="${['#ff5c4d', '#ffd23f', '#a57bf0'][i % 3]}" stroke="${INK}" stroke-width="3"/></g>`)}`,
  },
  beach: {
    name: 'Beach', floor: 440,
    svg: `${sky('#4cc3f2', '#d3f5ff')}<circle cx="120" cy="90" r="50" fill="#ffe066"/>${puff(300, 60, 1.1)}${puff(600, 110, 0.8, 0.8)}<path d="M0 270H800V420H0Z" fill="#2b9ed6"/>${at(12, (i) => `<path d="M${(i * 137) % 780} ${290 + ((i * 53) % 90)}q14 -9 28 0q14 9 28 0" fill="none" stroke="#bdeaff" stroke-width="5" stroke-linecap="round" opacity=".7"/>`)}
      <path d="M560 270C580 236 620 226 660 236C690 244 716 256 730 270Z" fill="#5cbf6a"/><path d="M0 400C140 376 280 420 420 396C560 372 680 408 800 388V500H0Z" fill="#fff"/><path d="M0 408C140 386 280 430 420 406C560 382 680 418 800 398V500H0Z" fill="#ffe2a0"/><path d="M0 440H800V500H0Z" fill="#ffd27d"/>${at(16, (i) => `<circle cx="${(i * 97 + 30) % 800}" cy="${456 + (i % 3) * 13}" r="4" fill="#e8b05c"/>`)}
      <path d="M700 440C704 380 690 330 660 290" fill="none" stroke="#a8703f" stroke-width="18" stroke-linecap="round"/><path d="M660 290C610 260 580 280 566 310C600 294 630 296 660 292C640 250 660 220 690 214C680 240 678 262 664 288C700 250 744 262 756 296C724 282 700 286 662 292Z" fill="#3fa35a" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`,
  },
  sea: {
    name: 'Under the sea', floor: 452,
    svg: `${sky('#2fa9dd', '#0f4f8f')}${at(5, (i) => `<path d="M${60 + i * 170} 0L${10 + i * 170} 500H${90 + i * 170}L${110 + i * 170} 0Z" fill="#fff" opacity=".07"/>`)}<path d="M0 400C110 340 180 400 290 372C400 340 520 408 640 370C710 348 760 372 800 360V500H0Z" fill="#17639f"/>
      ${at(16, (i) => `<circle cx="${(i * 149 + 40) % 800}" cy="${(i * 83 + 30) % 380}" r="${5 + (i % 4) * 3}" fill="none" stroke="#cdf2ff" stroke-width="3" opacity=".6"/>`)}${at(8, (i) => `<path d="M${40 + i * 104} 460C${20 + i * 104} 420 ${64 + i * 104} 400 ${40 + i * 104} ${350 - (i % 3) * 20}" fill="none" stroke="${i % 2 ? '#38b48b' : '#5fd08a'}" stroke-width="12" stroke-linecap="round"/>`)}
      <path d="M0 452C200 440 500 462 800 448V500H0Z" fill="#ffd99a"/><path d="M0 452C200 440 500 462 800 448" fill="none" stroke="${INK}" stroke-width="4"/>${at(4, (i) => `<g transform="translate(${130 + i * 190} 462)" stroke="${INK}" stroke-width="3.500" stroke-linejoin="round"><path d="M0 0C-26 -10 -30 -46 -22 -56C-14 -50 -14 -36 -8 -30C-8 -50 -4 -66 4 -70C12 -62 10 -44 10 -30C18 -36 18 -48 26 -52C34 -40 28 -10 0 0Z" fill="${['#ff7fa8', '#ff9a3d', '#a57bf0', '#ff5c4d'][i]}"/></g>`)}`,
  },
  space: {
    name: 'Space', floor: 500,
    svg: `${sky('#150b3a', '#3a1a6e')}${at(70, (i) => `<circle cx="${sc(i, 7, 800)}" cy="${sc(i, 8, 500)}" r="${1 + (i % 3) * 0.9}" fill="#fff" opacity="${0.45 + (i % 4) * 0.15}"/>`)}<ellipse cx="420" cy="260" rx="380" ry="90" fill="#7a4fd0" opacity=".25" transform="rotate(-18 420 260)"/>
      <circle cx="650" cy="110" r="56" fill="#ff9a5c"/><path d="M596 100C620 90 680 116 704 104M600 128C630 118 670 140 698 130" stroke="#e8703a" stroke-width="8" fill="none" stroke-linecap="round"/><ellipse cx="650" cy="112" rx="92" ry="18" fill="none" stroke="#ffe0a0" stroke-width="8" transform="rotate(-14 650 112)"/><circle cx="110" cy="400" r="36" fill="#62dbe2"/><circle cx="98" cy="390" r="8" fill="#3fb0c0"/><circle cx="122" cy="412" r="11" fill="#3fb0c0"/><circle cx="230" cy="90" r="16" fill="#ff9ecb"/>`,
  },
  moon: {
    name: 'Moon', floor: 424,
    svg: `${sky('#0d1035', '#33306e')}${at(50, (i) => `<circle cx="${sc(i, 1, 800)}" cy="${sc(i, 2, 340)}" r="${1 + (i % 3) * 0.8}" fill="#fff" opacity=".8"/>`)}<circle cx="150" cy="110" r="58" fill="#3f9be0"/><path d="M112 84C130 70 150 84 146 100C130 116 116 110 106 120C94 110 98 94 112 84ZM170 116C190 108 206 120 200 136C186 156 168 146 160 134C158 124 162 120 170 116Z" fill="#6fd07a"/>
      <path d="M0 380C120 330 240 380 360 352C500 322 640 380 800 340V500H0Z" fill="#8a8aa8"/><path d="M0 424C200 414 560 432 800 420V500H0Z" fill="#c6c6d8"/><path d="M0 424C200 414 560 432 800 420" fill="none" stroke="${INK}" stroke-width="5"/>${[[110, 462, 44], [330, 470, 30], [560, 458, 52], [730, 474, 30]].map(([x, y, w]) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${w * 0.24}" fill="#a3a3bb"/><path d="M${x - w} ${y}A${w} ${w * 0.24} 0 0 1 ${x + w} ${y}" fill="none" stroke="#7e7e9c" stroke-width="5"/>`).join('')}`,
  },
  cave: {
    name: 'Crystal cave', floor: 438,
    svg: `${sky('#2a1650', '#5a2f8f')}<ellipse cx="400" cy="270" rx="330" ry="190" fill="#7d4cc0" opacity=".45"/><path d="M0 0H800V70L760 120L720 60L650 150L600 70L520 110L470 50L390 120L330 60L250 150L200 66L130 124L80 60L30 130L0 80Z" fill="#1c0f38"/><path d="M0 0V500H60C30 400 70 300 40 200C60 120 20 60 0 0ZM800 0V500H740C770 400 736 300 762 200C742 120 780 60 800 0Z" fill="#1c0f38"/>
      ${[[110, 440, 1, '#62dbe2'], [230, 440, 0.7, '#ff9ecb'], [590, 440, 0.8, '#ffd23f'], [690, 440, 1.1, '#8fe066']].map(([x, y, k, c]) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="${INK}" stroke-width="4" stroke-linejoin="round"><path d="M-34 0L-40 -46L-24 -70L-10 -44L-12 0Z" fill="${c}"/><path d="M-14 0L-16 -80L4 -116L22 -78L18 0Z" fill="${c}"/><path d="M14 0L18 -40L34 -60L46 -36L40 0Z" fill="${c}"/><path d="M4 -112V0" stroke="#fff" opacity=".6"/></g>`).join('')}
      <path d="M0 438H800V500H0Z" fill="#3c2166"/><path d="M0 438H800" stroke="${INK}" stroke-width="5"/>${at(14, (i) => `<path d="M${i * 60 + 10} ${462 + (i % 3) * 10}h24" stroke="#5b378f" stroke-width="6" stroke-linecap="round"/>`)}`,
  },
  castle: {
    name: 'Castle', floor: 436,
    svg: `${sky('#ffb27a', '#ffe9c0')}<circle cx="640" cy="130" r="46" fill="#fff4c8"/>${puff(60, 70, 0.9, 0.7)}<path d="M0 360C160 300 280 360 420 330C560 300 680 350 800 320V500H0Z" fill="#e0905c"/>
      <g stroke="${INK}" stroke-width="4" stroke-linejoin="round"><path d="M240 440V210H262V190H284V210H306V190H328V210H350V240H450V210H472V190H494V210H516V190H538V210H560V440Z" fill="#c9b6d8"/><path d="M236 190L294 110L352 190ZM448 190L506 110L564 190Z" fill="#8a63e8"/><path d="M400 240V150" /><path d="M402 152C420 140 436 166 456 154V184C436 194 420 172 402 184Z" fill="#ff5c4d"/><path d="M360 440V350C360 300 440 300 440 350V440Z" fill="#6b4630"/></g><path d="M282 260h26v40h-26ZM492 260h26v40h-26Z" fill="#3b2450"/><path d="M380 330V438M400 316V438M420 330V438" stroke="${INK}" stroke-width="4"/>${at(10, (i) => `<path d="M${250 + ((i * 71) % 90) + (i % 2) * 200} ${320 + ((i * 37) % 100)}h18" stroke="#a48fb8" stroke-width="5" stroke-linecap="round"/>`)}
      <path d="M0 436H800V500H0Z" fill="#8fc45a"/><path d="M0 436H800" stroke="${INK}" stroke-width="5"/><path d="M340 438H460L520 500H280Z" fill="#e8cf9c"/>`,
  },
  city: {
    name: 'City at night', floor: 430,
    svg: `${sky('#1a2358', '#6a4a9c')}<circle cx="660" cy="80" r="36" fill="#fff4c8"/><circle cx="676" cy="72" r="30" fill="#2b2d68"/>${at(30, (i) => `<circle cx="${sc(i, 5, 800)}" cy="${sc(i, 6, 180)}" r="1.800" fill="#fff" opacity=".8"/>`)}
      ${at(9, (i) => `<rect x="${i * 92 - 10}" y="${190 + r(i, 90)}" width="78" height="300" fill="#352a68"/>`)}${at(7, (i) => { const x = i * 122 - 16; const y = 210 + r(i + 4, 110); return `<rect x="${x}" y="${y}" width="98" height="260" fill="${['#4b3a8c', '#5a3f94', '#3f3a86'][i % 3]}" stroke="${INK}" stroke-width="4"/>` + at(12, (j) => (r(i * 12 + j, 5) < 3 ? `<rect x="${x + 14 + (j % 3) * 27}" y="${y + 18 + Math.floor(j / 3) * 40}" width="16" height="22" rx="3" fill="#ffd977"/>` : `<rect x="${x + 14 + (j % 3) * 27}" y="${y + 18 + Math.floor(j / 3) * 40}" width="16" height="22" rx="3" fill="#2c2360"/>`)); })}
      <path d="M0 430H800V500H0Z" fill="#4a4560"/><path d="M0 430H800" stroke="${INK}" stroke-width="5"/>${at(9, (i) => `<path d="M${i * 96 + 10} 468h48" stroke="#ffd23f" stroke-width="7" stroke-linecap="round"/>`)}`,
  },
  snow: {
    name: 'Snowy hills', floor: 432,
    svg: `${sky('#86c8f2', '#eefaff')}<path d="M40 380L200 150L330 340L460 190L640 380Z" fill="#a9c9e6"/><path d="M200 150L156 214L182 206L204 226L226 202L248 220ZM460 190L418 240L446 232L466 250L486 232L508 246Z" fill="#fff"/><path d="M0 390C160 320 300 390 440 360C600 326 700 380 800 350V500H0Z" fill="#dff1fb"/>
      ${at(6, (i) => `<g transform="translate(${60 + i * 140} ${392 - (i % 2) * 14})" stroke="${INK}" stroke-width="4" stroke-linejoin="round"><path d="M-6 44V24H6V44Z" fill="#a8703f"/><path d="M0 -60L22 -26H12L30 4H16L36 30H-36L-16 4H-30L-12 -26H-22Z" fill="#3f9b78"/><path d="M0 -60L12 -42C4 -36 -4 -44 -12 -42Z" fill="#fff" stroke="none"/></g>`)}<path d="M0 432H800V500H0Z" fill="#fff"/><path d="M0 432H800" stroke="${INK}" stroke-width="5"/>${at(26, (i) => `<circle cx="${sc(i, 3, 800)}" cy="${sc(i, 4, 400)}" r="${3 + (i % 3)}" fill="#fff"/>`)}${at(8, (i) => `<path d="M${i * 104 + 20} ${460 + (i % 2) * 16}q20 -8 40 0" stroke="#cfe6f3" stroke-width="6" fill="none" stroke-linecap="round"/>`)}`,
  },
  candy: {
    name: 'Candy land', floor: 434,
    svg: `${sky('#ffc3e1', '#fff3d6')}${puff(110, 70, 1.1)}${puff(560, 60, 1.2)}<path d="M0 350C130 280 250 360 380 320C520 280 660 350 800 300V500H0Z" fill="#ffa0cd"/><path d="M0 392C130 340 270 404 420 366C560 336 680 390 800 356V500H0Z" fill="#ffd0a0"/>
      ${[[90, 250, '#ff5c4d'], [330, 280, '#4aa8f0'], [560, 240, '#8a63e8'], [726, 276, '#3fb870']].map(([x, y, c]) => `<path d="M${x} 440V${y}" stroke="${INK}" stroke-width="14"/><path d="M${x} 440V${y}" stroke="#fff" stroke-width="7"/><circle cx="${x}" cy="${y}" r="42" fill="${c}" stroke="${INK}" stroke-width="5"/><path d="M${x} ${y}m0 0c10 -10 22 4 12 16c-14 14 -38 2 -34 -20c4 -24 36 -30 50 -10" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`).join('')}
      <path d="M0 434H800V500H0Z" fill="#fff"/><path d="M0 434H800" stroke="${INK}" stroke-width="5"/><path d="M0 452C40 480 60 440 100 456C140 484 170 440 210 456C250 484 280 440 320 456C360 484 390 440 430 456C470 484 500 440 540 456C580 484 610 440 650 456C690 484 720 440 800 460V500H0Z" fill="#ff9ecb"/>${at(20, (i) => `<path d="M${(i * 83 + 20) % 790} ${474 + (i % 3) * 8}l8 5" stroke="${['#fff', '#ffd23f', '#62dbe2'][i % 3]}" stroke-width="5" stroke-linecap="round"/>`)}`,
  },
  pitch: {
    name: 'Sports field', floor: 440,
    svg: `${sky('#62c4f0', '#dff6ff')}${puff(500, 50, 1)}<path d="M0 190H800V320H0Z" fill="#54608c"/>${at(140, (i) => `<circle cx="${(i % 35) * 23 + 10 + (Math.floor(i / 35) % 2) * 10}" cy="${208 + Math.floor(i / 35) * 26}" r="8" fill="${['#ffd23f', '#ff7a5c', '#fff4d8', '#7fd8ff', '#8fe066'][r(i, 5)]}"/>`)}<path d="M0 304H800V346H0Z" fill="#fff" stroke="${INK}" stroke-width="4"/>${at(5, (i) => `<path d="M${30 + i * 160} 325h100" stroke="${['#ff5c4d', '#19a99c', '#8a63e8'][i % 3]}" stroke-width="14" stroke-linecap="round"/>`)}
      <path d="M0 346H800V500H0Z" fill="#5cc25a"/>${at(5, (i) => `<path d="M${i * 180 - 30} 346h90l-40 154h-110Z" fill="#6fd068"/>`)}<path d="M0 440H800" stroke="#fff" stroke-width="6"/>${line('M0 346H800')}`,
  },
  paper: {
    name: 'Drawing paper', floor: 460,
    svg: `<rect width="800" height="500" fill="#fffaf0"/>${at(17, (i) => `<path d="M${i * 50} 0V500" stroke="#cfe3f0" stroke-width="2"/>`)}${at(11, (i) => `<path d="M0 ${i * 50}H800" stroke="#cfe3f0" stroke-width="2"/>`)}<path d="M0 460H800" stroke="#ff9aa6" stroke-width="5"/>`,
  },
};

export const floorOf = (id: string): number => (PLACES[id] ?? PLACES.valley).floor;
export const placeSvg = (id: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="1600" height="1000">${(PLACES[id] ?? PLACES.valley).svg.replace(/\s*\n\s*/g, '')}</svg>`;
const URLS = new Map<string, string>();
export function placeUrl(id: string): string {
  let u = URLS.get(id);
  if (!u) URLS.set(id, (u = 'data:image/svg+xml,' + encodeURIComponent(placeSvg(id))));
  return u;
}
