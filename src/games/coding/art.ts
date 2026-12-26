/**
 * The characters and things a game can use, drawn here as small SVG pictures that face right.
 * {A} is the main color and {B} its darker side, so a child can repaint a character.
 */
export type ArtKind = 'hero' | 'creature' | 'ride' | 'thing' | 'block';

export interface Art {
  name: string;
  kind: ArtKind;
  /** Width on the stage at size 1. The picture is square. */
  w: number;
  /** The body inside the 100 × 100 picture: left, top, right, bottom. */
  box: [number, number, number, number];
  color: string;
  svg: string;
  /** Starts out as something others can stand on and bump into. */
  solid?: boolean;
}

const INK = '#2b1636';
/** Colors to repaint a character with. */
export const COLORS = ['#19a99c', '#7ddc5a', '#ffd23f', '#ff9a3d', '#ff5c4d', '#ff9ecb', '#a57bf0', '#4aa8f0', '#b98a5e', '#f3f0ea', '#6b5a78'];

const S = `stroke="${INK}" stroke-linejoin="round" stroke-linecap="round"`;
const eye = (x: number, y: number, r = 6, look = 1.8) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="3"/><circle cx="${x + look}" cy="${y}" r="${r * 0.52}" fill="${INK}"/><circle cx="${x + look + r * 0.2}" cy="${y - r * 0.22}" r="${r * 0.19}" fill="#fff"/>`;
const dot = (x: number, y: number, r = 3.4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${x + r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.32}" fill="#fff"/>`;
const smile = (x: number, y: number, w = 10) => `<path d="M${x - w / 2} ${y}Q${x} ${y + w * 0.55} ${x + w / 2} ${y}" fill="none" ${S} stroke-width="3"/>`;
const blush = (x: number, y: number) => `<ellipse cx="${x}" cy="${y}" rx="4.4" ry="2.8" fill="#ff7fa8" opacity=".6"/>`;

export const ART: Record<string, Art> = {
  zippy: {
    name: 'Zippy', kind: 'hero', w: 100, box: [22, 8, 80, 96], color: '#19a99c',
    svg: `<path d="M34 74C18 74 7 64 4 48C14 56 24 58 34 56Z" fill="{A}" ${S}/><path d="M34 88V94H46V86M56 86V94H69V88" fill="{B}" ${S}/>
      <path d="M28 70C26 54 36 46 48 46C62 46 68 56 66 72C65 84 58 90 47 90C36 90 29 84 28 70Z" fill="{A}" ${S}/><path d="M46 88C42 76 46 60 58 52C66 58 66 84 54 89Z" fill="#ffe9b0"/>
      <path d="M31 28L20 24L28 17L20 8L34 9" fill="#ffd23f" ${S}/><path d="M34 50C24 36 28 10 50 8C62 7 66 14 69 20C82 19 93 23 93 34C93 45 82 50 68 50C58 52 44 56 34 50Z" fill="{A}" ${S}/>
      <path d="M91 38C83 42 74 42 64 41C56 41 48 46 46 51C54 53 60 51 68 50C80 50 91 47 91 38Z" fill="#ffe9b0"/><path d="M92 38C83 43 74 42 63 41" fill="none" ${S} stroke-width="3"/><path d="M74 42L76 47L79 42ZM83 41L85 45L88 40Z" fill="#fff" stroke="${INK}" stroke-width="1.6"/>
      ${eye(57, 26, 8, 2.4)}<circle cx="85" cy="28" r="2" fill="${INK}"/>${blush(70, 35)}<path d="M58 62Q68 60 72 66" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><path d="M58 62Q68 60 72 66" fill="none" stroke="{A}" stroke-width="4.5" stroke-linecap="round"/>`,
  },
  miso: {
    name: 'Miso', kind: 'hero', w: 92, box: [20, 12, 82, 95], color: '#ff9a3d',
    svg: `<path d="M26 80C10 78 6 62 14 52" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M26 80C10 78 6 62 14 52" fill="none" stroke="{A}" stroke-width="6" stroke-linecap="round"/>
      <path d="M32 92V84M44 93V84M58 93V84M69 92V84" ${S} stroke-width="11"/><path d="M26 74C24 58 36 52 50 52C66 52 76 60 74 76C73 87 64 90 50 90C36 90 27 87 26 74Z" fill="{A}" ${S}/><path d="M40 89C38 76 44 66 54 66C64 66 68 78 64 88Z" fill="#fff4d8"/>
      <path d="M25 34L22 9L42 20ZM80 34L84 9L64 20Z" fill="{A}" ${S}/><path d="M28 27L27 16L36 22ZM78 27L79 16L70 22Z" fill="#ff9ecb"/><path d="M20 40C20 24 34 17 53 17C72 17 86 24 86 40C86 56 72 62 53 62C34 62 20 56 20 40Z" fill="{A}" ${S}/>
      <path d="M46 18L49 28M54 17L55 29M62 18L61 28" stroke="{B}" stroke-width="4.5" stroke-linecap="round"/><ellipse cx="57" cy="50" rx="13" ry="9" fill="#fff4d8"/>${eye(41, 39, 7.5)}${eye(70, 39, 7.5)}
      <path d="M52 45H62L57 50Z" fill="#ff7fa8" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M57 50V53M50 53Q54 57 57 53Q60 57 64 53" fill="none" ${S} stroke-width="2.6"/><path d="M28 48L14 45M28 53L15 56M82 48L95 45M82 53L94 56" ${S} stroke-width="2.4"/>`,
  },
  nova: {
    name: 'Nova', kind: 'hero', w: 92, box: [24, 5, 78, 96], color: '#a57bf0',
    svg: `<rect x="18" y="54" width="20" height="28" rx="8" fill="#8fa3b8" ${S}/><path d="M38 78V94H49V80M54 80V94H66V78" fill="#fff" ${S}/><path d="M38 94H50M54 94H67" ${S} stroke-width="6"/>
      <path d="M32 62C32 54 40 50 51 50C63 50 70 54 70 63V80C70 84 66 86 51 86C36 86 32 84 32 80Z" fill="#fff" ${S}/><path d="M33 68H69V77H33Z" fill="{A}"/><circle cx="46" cy="72.500" r="2.600" fill="#ffd23f"/><circle cx="55" cy="72.500" r="2.600" fill="#ff5c4d"/>
      <path d="M66 62Q78 64 80 54" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M66 62Q78 64 80 54" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><circle cx="80" cy="53" r="5" fill="{A}" ${S} stroke-width="3"/>
      <circle cx="51" cy="30" r="25" fill="#fff" ${S}/><path d="M33 31C33 19 42 14 54 14C67 14 73 21 73 31C73 42 66 47 53 47C40 47 33 42 33 31Z" fill="#7b4a2c" ${S} stroke-width="3"/>
      <path d="M38 34C38 26 44 24 50 25C58 26 66 22 70 24C73 38 66 45 54 45C44 45 38 42 38 34Z" fill="#c98a5b"/>${dot(50, 33)}${dot(64, 33)}${smile(57.5, 38, 9)}${blush(45, 39)}${blush(69, 38)}<path d="M40 20Q46 16 53 17" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/>`,
  },
  bolt: {
    name: 'Bolt', kind: 'hero', w: 90, box: [22, 10, 78, 95], color: '#4aa8f0',
    svg: `<path d="M50 20V9" ${S}/><circle cx="50" cy="8" r="5.500" fill="#ff5c4d" ${S} stroke-width="3"/><path d="M38 84V92M62 84V92" ${S} stroke-width="8"/><path d="M29 95C29 89 34 88 39 88C45 88 47 91 47 95ZM54 95C54 89 58 88 63 88C69 88 72 91 72 95Z" fill="{B}" ${S}/>
      <path d="M26 62Q14 64 15 76M74 62Q86 64 85 74" fill="none" ${S} stroke-width="6"/><circle cx="15" cy="78" r="5.500" fill="#ffd23f" ${S} stroke-width="3"/><circle cx="85" cy="76" r="5.500" fill="#ffd23f" ${S} stroke-width="3"/>
      <rect x="27" y="54" width="46" height="32" rx="9" fill="{A}" ${S}/><path d="M50 60L44 71H50L47 80L58 68H52L55 60Z" fill="#ffd23f" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/>
      <rect x="20" y="20" width="60" height="37" rx="13" fill="{A}" ${S}/><rect x="28" y="27" width="46" height="23" rx="9" fill="#12323d" ${S} stroke-width="3"/><path d="M38 34V41M62 34V41" stroke="#7df5e6" stroke-width="6" stroke-linecap="round"/><path d="M46 43Q50 46 54 43" fill="none" stroke="#7df5e6" stroke-width="3" stroke-linecap="round"/><path d="M20 34H15V44H20M80 34H85V44H80" fill="{B}" ${S} stroke-width="3"/>`,
  },
  hoppy: {
    name: 'Hoppy', kind: 'hero', w: 92, box: [24, 20, 78, 95], color: '#f3f0ea',
    svg: `<circle cx="22" cy="78" r="8" fill="#fff" ${S}/><path d="M38 36C28 22 26 4 36 3C46 3 49 20 49 34ZM58 34C58 18 64 3 73 5C82 8 77 25 66 38Z" fill="{A}" ${S}/><path d="M39 28C35 20 34 10 37 10C41 10 43 20 43 28ZM63 28C64 20 68 11 71 12C74 14 71 23 67 29Z" fill="#ff9ecb"/>
      <path d="M26 78C24 62 36 58 48 58C62 58 72 64 70 78C69 88 62 92 48 92C34 92 27 90 26 78Z" fill="{A}" ${S}/><path d="M30 95C30 87 38 85 44 87C49 89 50 95 50 95ZM54 95C54 87 62 85 68 87C73 89 74 95 74 95Z" fill="{A}" ${S}/><path d="M42 72C42 66 47 64 52 64C58 64 62 68 61 75C60 81 56 83 51 83C45 83 42 79 42 72Z" fill="#fff"/>
      <path d="M26 46C26 34 38 29 53 29C68 29 80 35 80 47C80 59 68 65 53 65C38 65 26 59 26 46Z" fill="{A}" ${S}/>${dot(45, 45, 4.600)}${dot(66, 45, 4.600)}<path d="M53 50H60L56.500 54Z" fill="#ff7fa8" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/><path d="M52 57H61V63Q56.500 66 52 63Z" fill="#fff" stroke="${INK}" stroke-width="2.200"/><path d="M56.500 57V64" stroke="${INK}" stroke-width="1.800"/>${blush(37, 54)}${blush(73, 54)}`,
  },
  sparky: {
    name: 'Sparky', kind: 'hero', w: 104, box: [24, 14, 84, 94], color: '#7ddc5a',
    svg: `<path d="M32 78C16 82 6 72 6 60L1 62L6 49L14 59L10 60C12 68 22 70 32 66Z" fill="{A}" ${S}/><path d="M36 56C30 36 16 30 4 32C10 38 8 42 10 48C16 46 18 50 20 56C26 54 30 56 36 62Z" fill="#ff9a3d" ${S}/>
      <path d="M36 86V93H48V86M56 86V93H69V84" fill="{B}" ${S}/><path d="M30 72C28 58 38 50 50 50C64 50 70 60 68 74C66 86 58 89 48 89C38 89 31 84 30 72Z" fill="{A}" ${S}/><path d="M50 88C44 76 48 62 60 56C70 64 66 84 56 88Z" fill="#fff2b8"/><path d="M52 66H63M50 74H65M51 81H62" stroke="#e0b65a" stroke-width="2.500" stroke-linecap="round"/>
      <path d="M44 20L36 6L52 13M60 14L62 2L70 15" fill="#ffd23f" ${S}/><path d="M38 48C30 34 36 13 56 13C68 13 72 20 74 26C86 24 95 29 95 38C95 48 86 52 74 52C62 54 46 56 38 48Z" fill="{A}" ${S}/>${eye(60, 29, 7.500, 2.200)}<circle cx="88" cy="33" r="2.200" fill="${INK}"/><path d="M92 42C84 46 76 45 68 43" fill="none" ${S} stroke-width="3"/><path d="M83 45L85 50L88 44Z" fill="#fff" stroke="${INK}" stroke-width="1.800"/>${blush(68, 38)}`,
  },
  pup: {
    name: 'Biscuit', kind: 'hero', w: 92, box: [16, 16, 84, 95], color: '#b98a5e',
    svg: `<path d="M20 64C10 58 8 48 12 42" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M20 64C10 58 8 48 12 42" fill="none" stroke="{A}" stroke-width="6" stroke-linecap="round"/><path d="M26 80V93H37V82M58 82V93H70V80" fill="{A}" ${S}/>
      <path d="M18 66C18 56 28 54 44 54C62 54 74 58 74 70C74 82 64 86 46 86C28 86 18 80 18 66Z" fill="{A}" ${S}/><path d="M50 60H76V67Q63 73 50 66Z" fill="#ff5c4d" ${S} stroke-width="3"/><circle cx="64" cy="71" r="4.500" fill="#ffd23f" ${S} stroke-width="2.600"/>
      <path d="M42 40C40 24 50 16 63 16C78 16 86 25 87 36C96 38 96 52 84 55C76 60 58 62 50 56C45 52 43 47 42 40Z" fill="{A}" ${S}/><path d="M46 24C34 22 30 36 34 50C36 56 46 54 47 46C48 38 50 30 52 25Z" fill="{B}" ${S}/><path d="M68 44C76 38 90 40 91 46C90 54 78 57 70 54C66 52 65 47 68 44Z" fill="#fff4d8"/>
      ${eye(65, 33, 6.500)}<ellipse cx="88" cy="41" rx="5" ry="4" fill="${INK}"/><path d="M88 45C87 52 80 53 76 50" fill="none" ${S} stroke-width="2.800"/><path d="M79 52C79 59 86 59 85 51Z" fill="#ff7fa8" stroke="${INK}" stroke-width="2.200"/>`,
  },
  gloop: {
    name: 'Gloop', kind: 'creature', w: 84, box: [12, 34, 88, 93], color: '#a9e96b',
    svg: `<path d="M8 90C4 70 16 60 20 48C26 32 40 26 52 28C68 30 74 42 80 54C86 64 96 74 92 90C88 95 78 91 70 93C60 95 54 91 46 93C36 95 14 96 8 90Z" fill="{A}" ${S}/><path d="M30 42C34 36 40 34 45 35" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".75"/><circle cx="24" cy="76" r="5" fill="#fff" opacity=".4"/><circle cx="78" cy="80" r="4" fill="#fff" opacity=".4"/>
      ${eye(42, 56, 9, 2)}${eye(65, 56, 9, 2)}<path d="M32 45L46 49M75 45L61 49" ${S} stroke-width="3.600"/><path d="M42 74Q54 84 67 74" fill="${INK}" ${S} stroke-width="3"/><path d="M48 76L51 80L54 77ZM56 77L59 80L62 76Z" fill="#fff"/>`,
  },
  wisp: {
    name: 'Wisp', kind: 'creature', w: 88, box: [16, 10, 84, 92], color: '#f3f0ea',
    svg: `<path d="M16 86C14 64 14 40 22 26C32 8 68 8 78 26C86 40 86 64 84 86C80 94 73 86 68 87C62 88 62 95 55 94C49 93 49 87 43 87C37 87 36 95 30 94C24 93 22 92 16 86Z" fill="{A}" ${S}/><path d="M28 34C32 24 40 20 48 20" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none"/>
      <ellipse cx="44" cy="42" rx="6" ry="9" fill="${INK}"/><ellipse cx="68" cy="42" rx="6" ry="9" fill="${INK}"/><circle cx="46" cy="38" r="2.400" fill="#fff"/><circle cx="70" cy="38" r="2.400" fill="#fff"/><path d="M48 58Q56 54 64 58Q66 70 56 70Q46 70 48 58Z" fill="${INK}"/><path d="M51 66Q56 62 61 66Q59 70 56 70Q53 70 51 66Z" fill="#ff7fa8"/>${blush(35, 54)}${blush(76, 54)}`,
  },
  buzz: {
    name: 'Buzz', kind: 'creature', w: 76, box: [14, 26, 90, 86], color: '#ffd23f',
    svg: `<path d="M42 36C26 24 26 4 40 5C52 6 54 24 50 36ZM52 36C48 18 58 4 69 9C79 15 70 30 60 38Z" fill="#d8f4ff" ${S} fill-opacity=".9"/><path d="M14 58L2 54L13 66Z" fill="${INK}" ${S}/><path d="M12 60C12 44 26 34 48 34C74 34 92 42 92 60C92 78 74 86 48 86C26 86 12 76 12 60Z" fill="{A}" ${S}/>
      <path d="M28 40C22 52 22 70 29 81L40 85C32 72 32 50 39 35ZM50 34C44 48 44 72 51 86L61 85C55 70 55 50 61 35Z" fill="${INK}"/><path d="M74 38Q76 26 86 24M82 42Q88 32 95 33" fill="none" ${S} stroke-width="3"/><circle cx="87" cy="24" r="3.500" fill="${INK}"/><circle cx="96" cy="33" r="3.500" fill="${INK}"/>${eye(76, 54, 7)}<path d="M74 70Q81 74 87 67" fill="none" ${S} stroke-width="3"/>${blush(69, 67)}`,
  },
  snap: {
    name: 'Snap', kind: 'creature', w: 92, box: [12, 38, 88, 92], color: '#ff5c4d',
    svg: `<path d="M24 78L12 90M32 84L24 95M76 78L88 90M68 84L76 95" ${S} stroke-width="6"/><path d="M22 60Q8 56 12 42M78 60Q92 56 88 42" fill="none" ${S} stroke-width="8"/><path d="M14 44C2 40 2 22 14 18C12 26 16 28 18 30C20 24 24 20 28 22C32 32 26 44 14 44Z" fill="{A}" ${S}/><path d="M86 44C98 40 98 22 86 18C88 26 84 28 82 30C80 24 76 20 72 22C68 32 74 44 86 44Z" fill="{A}" ${S}/>
      <path d="M40 48V36M60 48V36" ${S} stroke-width="5"/><path d="M16 68C16 52 30 46 50 46C70 46 84 52 84 68C84 82 70 88 50 88C30 88 16 82 16 68Z" fill="{A}" ${S}/><path d="M26 60C32 54 40 52 46 52" stroke="#fff" stroke-width="4.500" stroke-linecap="round" fill="none" opacity=".6"/>${eye(40, 32, 8, 1)}${eye(60, 32, 8, 1)}<path d="M38 70Q50 80 62 70" fill="none" ${S} stroke-width="3.500"/>${blush(30, 72)}${blush(70, 72)}`,
  },
  flap: {
    name: 'Flap', kind: 'creature', w: 92, box: [22, 24, 78, 82], color: '#6b5a78',
    svg: `<path d="M34 50C24 30 10 28 1 34C8 40 6 48 8 56C14 52 18 56 20 64C26 58 32 60 38 66ZM66 50C76 30 90 28 99 34C92 40 94 48 92 56C86 52 82 56 80 64C74 58 68 60 62 66Z" fill="{B}" ${S}/><path d="M34 34L32 14L46 26ZM66 34L68 14L54 26Z" fill="{A}" ${S}/><path d="M28 50C28 34 38 26 50 26C62 26 72 34 72 50C72 68 62 80 50 80C38 80 28 68 28 50Z" fill="{A}" ${S}/>
      <path d="M38 62C38 56 44 54 50 54C56 54 62 56 62 62C62 70 57 75 50 75C43 75 38 70 38 62Z" fill="#cbb8dc"/>${eye(41, 44, 7.500, 1.400)}${eye(60, 44, 7.500, 1.400)}<path d="M43 59Q50 64 57 59" fill="none" ${S} stroke-width="2.800"/><path d="M45 60L47 65L49 61ZM51 61L53 65L55 60Z" fill="#fff" stroke="${INK}" stroke-width="1.400"/>`,
  },
  finn: {
    name: 'Finn', kind: 'creature', w: 80, box: [12, 26, 92, 78], color: '#ff9a3d',
    svg: `<path d="M22 52L3 32C1 46 1 58 4 72Z" fill="{B}" ${S}/><path d="M44 28C50 14 64 12 72 16C68 22 68 28 68 32Z" fill="{B}" ${S}/><path d="M16 52C26 32 44 26 60 26C80 26 94 38 95 51C94 66 80 78 60 78C44 78 26 72 16 52Z" fill="{A}" ${S}/><path d="M38 31C32 44 32 60 38 73L48 77C42 62 42 42 48 27Z" fill="#fff4d8"/>${eye(75, 45, 8, 2.200)}<path d="M82 63Q88 64 92 59" fill="none" ${S} stroke-width="3"/><path d="M54 54C62 52 66 58 62 66C56 66 52 60 54 54Z" fill="{B}" ${S} stroke-width="3"/>${blush(70, 60)}`,
  },
  chomper: {
    name: 'Chomper', kind: 'creature', w: 124, box: [8, 30, 94, 74], color: '#4aa8f0',
    svg: `<path d="M20 52L2 28C0 42 6 50 8 54C6 60 2 66 3 78Z" fill="{A}" ${S}/><path d="M42 34C44 20 54 12 62 12C60 20 62 28 66 34Z" fill="{A}" ${S}/><path d="M14 54C28 36 46 30 64 30C84 30 97 42 98 50C94 56 90 57 86 58C88 66 78 74 62 75C42 76 26 68 14 54Z" fill="{A}" ${S}/><path d="M22 60C40 66 60 64 74 58C78 64 82 60 88 60C86 68 76 73 62 73C44 74 32 68 22 60Z" fill="#f4fbff"/>
      <path d="M70 58C78 60 88 58 96 51C94 57 90 59 86 60C86 66 80 68 76 66Z" fill="#8e2438" ${S} stroke-width="3"/><path d="M75 59L77 63L80 59L83 63L86 58L89 61L91 56" fill="#fff" stroke="${INK}" stroke-width="1.400"/>${eye(77, 45, 5.500)}<path d="M70 38L82 40" ${S} stroke-width="3"/><path d="M52 46V56M46 47V56M58 46V55" stroke="{B}" stroke-width="3" stroke-linecap="round"/><path d="M44 68C44 80 36 84 30 84C32 78 32 72 34 68Z" fill="{B}" ${S}/>`,
  },
  spike: {
    name: 'Prickles', kind: 'creature', w: 86, box: [14, 34, 90, 92], color: '#6b5a78',
    svg: `<path d="M8 84L6 70L14 66L10 54L20 52L20 38L32 40L38 26L48 34L60 24L64 38L74 40L70 84Z" fill="{A}" ${S}/><path d="M24 62L30 54M38 52L44 44M34 72L40 64M52 56L58 48" stroke="{B}" stroke-width="4" stroke-linecap="round"/><path d="M54 60C60 48 76 48 82 58C86 64 96 66 95 73C94 80 86 86 70 87H50C46 78 48 68 54 60Z" fill="#f0c89a" ${S}/><path d="M26 86V93H38V86M60 87V93H72V86" fill="#d99f68" ${S}/>${dot(74, 66, 4)}<circle cx="94" cy="71" r="4.500" fill="${INK}"/><path d="M78 78Q83 79 86 76" fill="none" ${S} stroke-width="2.800"/>${blush(68, 75)}`,
  },
  car: {
    name: 'Zoomer', kind: 'ride', w: 104, box: [4, 36, 96, 88], color: '#ff5c4d',
    svg: `<path d="M26 50C30 34 36 28 50 28C66 28 72 36 78 50Z" fill="#bdeaff" ${S}/><path d="M51 29V50" ${S}/><path d="M5 74V60C5 52 14 50 26 49H78C90 51 96 56 96 66V74C96 78 94 79 90 79H11C7 79 5 78 5 74Z" fill="{A}" ${S}/><path d="M6 66H95" stroke="#fff" stroke-width="5" opacity=".75"/><circle cx="91" cy="60" r="4.500" fill="#ffd23f" ${S} stroke-width="3"/><path d="M52 58H60" ${S} stroke-width="3"/>
      <circle cx="27" cy="79" r="12" fill="${INK}"/><circle cx="27" cy="79" r="5.500" fill="#fff4d8"/><circle cx="74" cy="79" r="12" fill="${INK}"/><circle cx="74" cy="79" r="5.500" fill="#fff4d8"/>`,
  },
  rocket: {
    name: 'Blaze', kind: 'ride', w: 84, box: [24, 6, 76, 88], color: '#ff5c4d',
    svg: `<path d="M40 82C38 92 46 94 50 99C54 94 62 92 60 82Z" fill="#ffd23f" ${S}/><path d="M34 58C20 62 16 74 18 88C26 80 32 78 38 78ZM66 58C80 62 84 74 82 88C74 80 68 78 62 78Z" fill="{A}" ${S}/><path d="M50 3C66 16 70 38 68 58C67 70 64 78 62 82H38C36 78 33 70 32 58C30 38 34 16 50 3Z" fill="#fff" ${S}/><path d="M50 3C58 10 62 18 65 27H35C38 18 42 10 50 3Z" fill="{A}" ${S}/><circle cx="50" cy="44" r="10" fill="#7fd8ff" ${S}/><path d="M44 43Q46 38 51 38" stroke="#fff" stroke-width="3.500" fill="none" stroke-linecap="round"/><path d="M40 72H60" ${S}/>`,
  },
  saucer: {
    name: 'Saucer', kind: 'ride', w: 96, box: [6, 24, 94, 76], color: '#a57bf0',
    svg: `<path d="M30 46C30 28 38 18 50 18C62 18 70 28 70 46Z" fill="#c8f7e6" ${S}/><path d="M41 46C39 36 43 30 50 30C57 30 61 36 59 46Z" fill="#7ddc5a" ${S} stroke-width="3"/><circle cx="46" cy="38" r="3" fill="${INK}"/><circle cx="54" cy="38" r="3" fill="${INK}"/><path d="M4 56C4 48 24 43 50 43C76 43 96 48 96 56C96 66 76 74 50 74C24 74 4 66 4 56Z" fill="{A}" ${S}/><path d="M34 73C38 80 62 80 66 73" fill="{B}" ${S}/><circle cx="22" cy="58" r="4.500" fill="#ffd23f" ${S} stroke-width="2.600"/><circle cx="41" cy="62" r="4.500" fill="#ff9ecb" ${S} stroke-width="2.600"/><circle cx="60" cy="62" r="4.500" fill="#ffd23f" ${S} stroke-width="2.600"/><circle cx="78" cy="58" r="4.500" fill="#ff9ecb" ${S} stroke-width="2.600"/>`,
  },
  star: {
    name: 'Star', kind: 'thing', w: 62, box: [10, 10, 90, 88], color: '#ffd23f',
    svg: `<path d="M50 5L63 34L95 37L71 58L79 90L50 73L21 90L29 58L5 37L37 34Z" fill="{A}" ${S} stroke-width="5"/><path d="M34 40L46 38L50 27" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>${dot(42, 52, 4)}${dot(59, 52, 4)}${smile(50.5, 60, 11)}`,
  },
  coin: {
    name: 'Coin', kind: 'thing', w: 52, box: [10, 10, 90, 90], color: '#ffc21a',
    svg: `<circle cx="50" cy="50" r="42" fill="{A}" ${S} stroke-width="5"/><circle cx="50" cy="50" r="29" fill="none" stroke="{B}" stroke-width="5"/><path d="M50 32L55 44L68 45L58 54L61 67L50 60L39 67L42 54L32 45L45 44Z" fill="#fff4b8" stroke="{B}" stroke-width="3" stroke-linejoin="round"/><path d="M21 38Q26 26 36 20" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" opacity=".8"/>`,
  },
  gem: {
    name: 'Gem', kind: 'thing', w: 58, box: [10, 16, 90, 88], color: '#4aa8f0',
    svg: `<path d="M26 16H74L94 42L50 92L6 42Z" fill="{A}" ${S} stroke-width="5"/><path d="M6 42H94M26 16L36 42L50 92L64 42L74 16M36 42L50 16L64 42" fill="none" ${S} stroke-width="3" opacity=".55"/><path d="M26 16L36 42H6ZM50 16L64 42H36Z" fill="#fff" opacity=".45"/>`,
  },
  heart: {
    name: 'Heart', kind: 'thing', w: 56, box: [8, 14, 92, 88], color: '#ff5c4d',
    svg: `<path d="M50 90C20 68 6 52 6 34C6 20 16 12 28 12C38 12 46 18 50 28C54 18 62 12 72 12C84 12 94 20 94 34C94 52 80 68 50 90Z" fill="{A}" ${S} stroke-width="5"/><path d="M20 38C19 29 24 24 31 23" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" opacity=".85"/>`,
  },
  apple: {
    name: 'Apple', kind: 'thing', w: 58, box: [12, 26, 88, 94], color: '#ff5c4d',
    svg: `<path d="M50 32C50 20 54 12 62 6" fill="none" ${S} stroke-width="6"/><path d="M56 18C64 6 80 8 86 14C80 26 66 28 56 18Z" fill="#7ddc5a" ${S}/><path d="M50 32C40 24 12 24 10 54C9 76 26 95 38 95C44 95 46 92 50 92C54 92 56 95 62 95C74 95 91 76 90 54C88 24 60 24 50 32Z" fill="{A}" ${S} stroke-width="5"/><path d="M22 56C22 46 26 40 33 38" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" opacity=".8"/>`,
  },
  key: {
    name: 'Key', kind: 'thing', w: 62, box: [6, 26, 94, 74], color: '#ffd23f',
    svg: `<path d="M48 44H92C95 44 96 46 96 49V54H90V68H80V56H72V64H62V56H48Z" fill="{A}" ${S}/><circle cx="28" cy="50" r="23" fill="{A}" ${S}/><circle cx="25" cy="50" r="9" fill="#fff4d8" ${S} stroke-width="3.500"/><path d="M13 42Q17 34 26 33" stroke="#fff" stroke-width="4.500" fill="none" stroke-linecap="round" opacity=".8"/>`,
  },
  door: {
    name: 'Door', kind: 'thing', w: 104, box: [20, 8, 80, 96], color: '#b98a5e',
    svg: `<path d="M14 96V40C14 18 30 5 50 5C70 5 86 18 86 40V96Z" fill="#8fa3b8" ${S}/><path d="M24 96V42C24 26 35 16 50 16C65 16 76 26 76 42V96Z" fill="{A}" ${S}/><path d="M41 18V95M59 18V95" stroke="{B}" stroke-width="3.500"/><path d="M25 48H75M25 78H75" stroke="${INK}" stroke-width="6" opacity=".75"/><circle cx="67" cy="63" r="5" fill="#ffd23f" ${S} stroke-width="3"/><path d="M8 96H92" ${S} stroke-width="6"/>`,
  },
  flag: {
    name: 'Flag', kind: 'thing', w: 96, box: [26, 6, 70, 96], color: '#ff5c4d',
    svg: `<path d="M30 94V8" ${S} stroke-width="9"/><path d="M30 92V9" stroke="#fff4d8" stroke-width="3" stroke-linecap="round"/><path d="M34 12C48 4 60 22 88 12C84 24 84 34 88 46C62 56 50 38 34 46Z" fill="{A}" ${S}/><path d="M58 20L61 27L69 28L63 33L65 40L58 36L51 40L53 33L47 28L55 27Z" fill="#ffd23f" stroke="${INK}" stroke-width="2.400" stroke-linejoin="round"/><circle cx="30" cy="7" r="5" fill="#ffd23f" ${S} stroke-width="3"/><path d="M14 95H48" ${S} stroke-width="8"/>`,
  },
  egg: {
    name: 'Egg', kind: 'thing', w: 62, box: [16, 6, 84, 94], color: '#fff4d8',
    svg: `<path d="M50 5C68 5 86 36 86 60C86 82 70 95 50 95C30 95 14 82 14 60C14 36 32 5 50 5Z" fill="{A}" ${S} stroke-width="5"/><circle cx="36" cy="42" r="8" fill="#19a99c"/><circle cx="66" cy="56" r="10" fill="#19a99c"/><circle cx="40" cy="72" r="6.500" fill="#19a99c"/><circle cx="58" cy="30" r="5" fill="#19a99c"/><path d="M25 56C25 44 30 32 36 25" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".9"/>`,
  },
  ball: {
    name: 'Ball', kind: 'thing', w: 56, box: [8, 8, 92, 92], color: '#ff5c4d',
    svg: `<circle cx="50" cy="50" r="43" fill="#fff" ${S} stroke-width="5"/><path d="M50 50L22 19A43 43 0 0 1 68 11ZM50 50L92 42A43 43 0 0 1 77 83ZM50 50L38 91A43 43 0 0 1 8 58Z" fill="{A}" ${S} stroke-width="3.500"/><circle cx="50" cy="50" r="8" fill="#ffd23f" ${S} stroke-width="3.500"/>`,
  },
  spark: {
    name: 'Fireball', kind: 'thing', w: 44, box: [14, 16, 92, 84], color: '#ff9a3d',
    svg: `<path d="M94 50C94 72 78 86 58 86C36 86 26 74 4 78C12 70 12 64 8 58C16 58 18 52 14 44C22 46 24 38 20 28C36 34 42 14 60 14C80 14 94 30 94 50Z" fill="#ff5c4d" ${S} stroke-width="5"/><path d="M84 51C84 66 73 76 60 76C46 76 38 68 28 66C36 60 32 52 34 44C44 44 48 26 62 26C76 26 84 38 84 51Z" fill="{A}"/><circle cx="66" cy="51" r="12" fill="#fff2a8"/>`,
  },
  rock: {
    name: 'Rock', kind: 'thing', w: 68, box: [10, 16, 90, 90], color: '#8d8298',
    svg: `<path d="M18 38L38 12L66 14L88 34L94 62L78 90L36 92L8 72Z" fill="{A}" ${S} stroke-width="5"/><path d="M38 12L46 36L18 38M46 36L72 42L88 34M72 42L70 66L94 62M70 66L36 92M46 36L34 62L8 72" fill="none" stroke="{B}" stroke-width="4" stroke-linejoin="round"/><path d="M42 20L62 21" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".5"/>`,
  },
  basket: {
    name: 'Basket', kind: 'thing', w: 104, box: [8, 40, 92, 90], color: '#d99f68',
    svg: `<path d="M18 46C18 8 82 8 82 46" fill="none" stroke="${INK}" stroke-width="11"/><path d="M18 46C18 8 82 8 82 46" fill="none" stroke="{A}" stroke-width="4"/><path d="M10 50H90L80 90C79 93 76 94 72 94H28C24 94 21 93 20 90Z" fill="{A}" ${S}/><path d="M28 54L34 92M44 54L46 92M58 54L56 92M73 54L67 92M15 66H85M18 79H82" stroke="{B}" stroke-width="4"/><rect x="5" y="42" width="90" height="13" rx="6.500" fill="{A}" ${S}/>`,
  },
  bomb: {
    name: 'Fizzer', kind: 'thing', w: 60, box: [12, 22, 82, 94], color: '#4a4258',
    svg: `<path d="M64 26C70 12 80 12 86 18" fill="none" ${S} stroke-width="5"/><path d="M88 6L90 14L98 14L92 20L95 28L87 23L80 28L82 19L76 14L85 13Z" fill="#ffd23f" stroke="#ff5c4d" stroke-width="3" stroke-linejoin="round"/><path d="M54 22L70 30L66 40L50 32Z" fill="{B}" ${S}/><circle cx="46" cy="60" r="35" fill="{A}" ${S} stroke-width="5"/><path d="M22 52Q26 38 38 34" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" opacity=".7"/><path d="M34 56L42 64M42 56L34 64M54 56L62 64M62 56L54 64" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M40 77Q48 71 57 77" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  },
  tree: {
    name: 'Tree', kind: 'thing', w: 130, box: [34, 20, 66, 97], color: '#4fbf5e',
    svg: `<path d="M42 96C45 80 44 66 42 56H58C56 66 55 80 59 96Z" fill="#a8703f" ${S}/><path d="M50 4C64 2 74 12 74 22C88 24 94 36 88 48C84 60 68 64 58 58C48 66 34 64 28 58C12 58 6 44 13 33C14 22 24 18 30 18C32 9 40 4 50 4Z" fill="{A}" ${S}/><path d="M28 34Q34 26 42 28M58 22Q66 20 70 28" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".45"/><circle cx="36" cy="46" r="5" fill="#ff5c4d" ${S} stroke-width="2.600"/><circle cx="68" cy="44" r="5" fill="#ff5c4d" ${S} stroke-width="2.600"/><circle cx="54" cy="38" r="5" fill="#ff5c4d" ${S} stroke-width="2.600"/>`,
  },
  cloud: {
    name: 'Cloud', kind: 'thing', w: 120, box: [8, 28, 92, 78], color: '#ffffff',
    svg: `<path d="M24 78C8 78 2 66 6 56C9 47 18 45 23 47C24 32 36 24 49 27C56 17 76 18 80 36C92 36 98 46 97 57C96 70 88 78 76 78Z" fill="{A}" ${S}/><path d="M34 44Q40 34 50 37" stroke="#bfe0f2" stroke-width="5" fill="none" stroke-linecap="round"/>${dot(48, 56)}${dot(64, 56)}${smile(56, 63, 9)}${blush(41, 63)}${blush(71, 63)}`,
  },
  crate: {
    name: 'Crate', kind: 'block', w: 100, box: [2, 2, 98, 98], color: '#e0a45e', solid: true,
    svg: `<rect x="4" y="4" width="92" height="92" rx="9" fill="{A}" ${S} stroke-width="5"/><path d="M20 20H80V80H20Z" fill="{B}" ${S} stroke-width="3.500"/><path d="M20 80L80 20" stroke="${INK}" stroke-width="17"/><path d="M20 80L80 20" stroke="{A}" stroke-width="10"/><circle cx="12" cy="12" r="2.600" fill="${INK}"/><circle cx="88" cy="12" r="2.600" fill="${INK}"/><circle cx="12" cy="88" r="2.600" fill="${INK}"/><circle cx="88" cy="88" r="2.600" fill="${INK}"/>`,
  },
  log: {
    name: 'Log', kind: 'block', w: 150, box: [2, 35, 98, 65], color: '#b57a45', solid: true,
    svg: `<rect x="3" y="36" width="94" height="28" rx="13" fill="{A}" stroke="${INK}" stroke-width="3"/><path d="M20 45H48M56 45H66M30 54H40M48 54H76" stroke="{B}" stroke-width="3" stroke-linecap="round"/><ellipse cx="88" cy="50" rx="8" ry="12.500" fill="#f0cf9a" stroke="${INK}" stroke-width="3"/><ellipse cx="88" cy="50" rx="3.500" ry="6" fill="none" stroke="{B}" stroke-width="2"/><path d="M8 38C16 33 30 40 40 36C50 33 60 39 72 36" fill="none" stroke="#7ddc5a" stroke-width="5" stroke-linecap="round"/>`,
  },
  bricks: {
    name: 'Wall', kind: 'block', w: 50, box: [0, 0, 100, 100], color: '#e8775a', solid: true,
    svg: `<rect x="2.500" y="2.500" width="95" height="95" rx="8" fill="{A}" stroke="${INK}" stroke-width="6"/><path d="M4 35H96M4 66H96M50 5V35M28 35V66M74 35V66M50 66V96" stroke="${INK}" stroke-width="5"/><path d="M12 14H38M60 14H84M38 45H62M12 76H38" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".4"/>`,
  },
  grass: {
    name: 'Island', kind: 'block', w: 200, box: [2, 36, 98, 66], color: '#7ddc5a', solid: true,
    svg: `<path d="M4 46C14 72 30 72 38 78C46 84 54 84 62 76C72 72 88 70 96 46Z" fill="#a8703f" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/><path d="M30 62L34 68M52 66L56 74M70 60L66 66" stroke="#7d4f2a" stroke-width="2.500" stroke-linecap="round"/><path d="M3 46C2 38 8 37 14 37H86C92 37 98 38 97 46C94 53 88 48 84 52C80 56 76 48 70 51C64 56 60 48 54 52C48 57 44 48 38 52C32 55 28 48 22 52C16 55 6 53 3 46Z" fill="{A}" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/><path d="M14 42H34M44 42H52" stroke="#fff" stroke-width="2.500" stroke-linecap="round" opacity=".6"/>`,
  },
};

export const ART_GROUPS: { name: string; kinds: ArtKind[] }[] = [
  { name: 'Heroes', kinds: ['hero', 'ride'] },
  { name: 'Creatures', kinds: ['creature'] },
  { name: 'Things', kinds: ['thing'] },
  { name: 'To stand on', kinds: ['block'] },
];

const SIZE_CACHE = new Map<string, [number, number, number, number]>();
/** Edges of the body, measured from the middle of the picture, in stage pixels. */
export function artBox(id: string, size: number, dir: 1 | -1 = 1): [number, number, number, number] {
  const k = `${id}|${size}|${dir}`;
  let v = SIZE_CACHE.get(k);
  if (!v) {
    const a = ART[id] ?? ART.egg;
    const f = (a.w * size) / 100;
    const [l, t, r, b] = a.box;
    v = dir === 1 ? [(l - 50) * f, (t - 50) * f, (r - 50) * f, (b - 50) * f] : [(50 - r) * f, (t - 50) * f, (50 - l) * f, (b - 50) * f];
    if (SIZE_CACHE.size > 4000) SIZE_CACHE.clear();
    SIZE_CACHE.set(k, v);
  }
  return v;
}

export function darker(hex: string, by = 0.24): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v * (1 - by) + [43, 22, 54][i] * by));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

export function artSvg(id: string, color?: string): string {
  const a = ART[id] ?? ART.egg;
  const main = color ?? a.color;
  const body = a.svg.split('{A}').join(main).split('{B}').join(darker(main)).replace(/\s*\n\s*/g, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="320" height="320"><g stroke-width="4">${body}</g></svg>`;
}
const URLS = new Map<string, string>();
/** The picture as an address an <img> can show. */
export function artUrl(id: string, color?: string): string {
  const k = `${id}|${color ?? ''}`;
  let u = URLS.get(k);
  if (!u) URLS.set(k, (u = 'data:image/svg+xml,' + encodeURIComponent(artSvg(id, color))));
  return u;
}
