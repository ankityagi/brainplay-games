/** Draws a running (or waiting) game on a canvas. */
import { ART, artUrl } from './art';
import { placeUrl } from './places';
import { STAGE_H, STAGE_W } from './model';
import { Being, Happening, World } from './world';

const INK = '#2b1636';
type Pic = { img: HTMLImageElement; flat: HTMLCanvasElement | null };
const PICS = new Map<string, Pic>();
let onLoad: Set<() => void> = new Set();

/** SVG pictures are flattened once: drawing them as they are is slow on a tablet. */
function pic(key: string, url: () => string, w: number, h: number): HTMLCanvasElement | null {
  let p = PICS.get(key);
  if (!p) {
    const img = new Image();
    p = { img, flat: null };
    PICS.set(key, p);
    const mine = p;
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d')?.drawImage(img, 0, 0, w, h);
      mine.flat = c;
      onLoad.forEach((f) => f());
    };
    img.src = url();
  }
  return p.flat;
}
/** Calls back whenever a picture has arrived, so a still stage can be drawn again. */
export function whenPictures(f: () => void): () => void {
  onLoad = new Set(onLoad).add(f);
  return () => {
    onLoad = new Set([...onLoad].filter((x) => x !== f));
  };
}
const sprite = (art: string, color?: string) => pic(`a|${art}|${color ?? ''}`, () => artUrl(art, color), 320, 320);
const scenery = (place: string) => pic(`p|${place}`, () => placeUrl(place), 1600, 1000);

export interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  r: number;
  color: string;
}
export function bitsFrom(h: Happening, bits: Bit[]) {
  if (h.kind === 'sound' || bits.length > 160) return;
  const [n, colors] = h.kind === 'puff' ? [9, ['#fff', '#fff4d8', '#e8dff2']] : h.kind === 'hurt' ? [8, ['#ff5c4d', '#ff9ecb']] : [7, ['#ffd23f', '#fff4b8', '#ff9a3d']];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random();
    const v = 60 + Math.random() * 130;
    bits.push({ x: h.x, y: h.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 1, r: 4 + Math.random() * 6, color: colors[i % colors.length] });
  }
}

const LAYER: Record<string, number> = { block: 0, thing: 1, creature: 2, ride: 3, hero: 4 };
const layer = (b: Being) => LAYER[ART[b.art]?.kind ?? 'thing'] + (b.art === 'cloud' || b.art === 'tree' || b.art === 'door' ? -0.5 : 0);

function bubble(g: CanvasRenderingContext2D, b: Being, top: number) {
  g.font = '800 21px Nunito, sans-serif';
  const words = b.say.split(' ');
  const lines: string[] = [''];
  for (const w of words) {
    const next = (lines[lines.length - 1] + ' ' + w).trim();
    if (g.measureText(next).width > 220 && lines[lines.length - 1]) lines.push(w);
    else lines[lines.length - 1] = next;
  }
  const w = Math.max(...lines.map((l) => g.measureText(l).width), 26) + 32;
  const h = lines.length * 25 + 20;
  const x = Math.max(6, Math.min(STAGE_W - w - 6, b.x - w / 2));
  const y = Math.max(6, top - h - 16);
  const tip = Math.max(x + 22, Math.min(x + w - 22, b.x));
  g.beginPath();
  g.moveTo(x + 16, y);
  g.lineTo(x + w - 16, y);
  g.quadraticCurveTo(x + w, y, x + w, y + 16);
  g.lineTo(x + w, y + h - 16);
  g.quadraticCurveTo(x + w, y + h, x + w - 16, y + h);
  g.lineTo(tip + 10, y + h);
  g.lineTo(tip, y + h + 13);
  g.lineTo(tip - 10, y + h);
  g.lineTo(x + 16, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - 16);
  g.lineTo(x, y + 16);
  g.quadraticCurveTo(x, y, x + 16, y);
  g.closePath();
  g.fillStyle = '#fff';
  g.fill();
  g.lineWidth = 3.5;
  g.strokeStyle = INK;
  g.lineJoin = 'round';
  g.stroke();
  g.fillStyle = INK;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, x + w / 2, y + 10 + 13 + i * 25));
}

export interface Extras {
  bits?: Bit[];
  /** Building, not playing: hidden characters show faintly and the chosen one has a ring. */
  chosen?: string;
  building?: boolean;
  grid?: boolean;
  calm?: boolean;
}

export function drawWorld(g: CanvasRenderingContext2D, w: World, scale: number, x: Extras = {}) {
  g.setTransform(scale, 0, 0, scale, 0, 0);
  const back = scenery(w.here.place);
  if (back) g.drawImage(back, 0, 0, STAGE_W, STAGE_H);
  else {
    g.fillStyle = '#9fdcef';
    g.fillRect(0, 0, STAGE_W, STAGE_H);
  }
  if (x.grid) {
    g.strokeStyle = 'rgba(43,22,54,.16)';
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 50; i < STAGE_W; i += 50) {
      g.moveTo(i, 0);
      g.lineTo(i, STAGE_H);
    }
    for (let i = 50; i < STAGE_H; i += 50) {
      g.moveTo(0, i);
      g.lineTo(STAGE_W, i);
    }
    g.stroke();
  }
  const order = w.beings.map((b, i) => ({ b, i })).sort((p, q) => layer(p.b) - layer(q.b) || p.i - q.i);
  for (const { b } of order) {
    if (b.hidden || b.gone) continue;
    if (b.blink > 0 && Math.floor(b.blink * 14) % 2) continue;
    const s = sprite(b.art, b.art === b.def.art ? b.def.color : undefined);
    const size = (ART[b.art] ?? ART.egg).w * b.size;
    const p = w.box(b);
    const alive = !x.building && !x.calm;
    const still = b.solid || !alive;
    // a little life: a bob while walking, a stretch in the air, a slow breath when standing
    const step = Math.sin(b.walk / 13);
    const moving = Math.abs(b.dx) > 0.2;
    const kind = ART[b.art]?.kind;
    const bob = still || kind === 'ride' ? 0 : moving ? -Math.abs(step) * 4 : 0;
    const tilt = still || kind === 'thing' ? 0 : moving ? step * 0.05 : 0;
    const float = !still && !b.falls && kind === 'thing' && !b.solid && Math.abs(b.dy) < 0.1 && !moving && size < 90 ? Math.sin(w.time * 3 + b.uid) * 2.5 : 0;
    const air = !still && b.falls && !b.onGround ? Math.max(-0.08, Math.min(0.1, -b.vy / 6000)) : still || kind === 'thing' || kind === 'ride' ? 0 : Math.sin(w.time * 3.4 + b.uid) * 0.014;
    const isNew = b.copy && alive ? Math.min(1, (w.time - b.born) / 0.14 + 0.35) : 1;
    if (b.falls && b.onGround && !x.building) {
      g.fillStyle = 'rgba(20,8,30,.2)';
      g.beginPath();
      g.ellipse((p.l + p.r) / 2, p.b + 1, (p.r - p.l) * 0.5, 5, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.save();
    // stretch from the feet up
    const feet = p.b - b.y;
    g.translate(b.x, b.y + bob + float);
    if (b.angle) g.rotate(b.angle);
    else if (tilt) g.rotate(tilt);
    g.translate(0, feet);
    g.scale(b.dir * isNew * (1 - air), isNew * (1 + air));
    g.translate(0, -feet);
    if (s) g.drawImage(s, -size / 2, -size / 2, size, size);
    g.restore();
    if (x.building && x.chosen === b.def.id) {
      g.strokeStyle = '#fff';
      g.lineWidth = 7;
      g.setLineDash([]);
      g.strokeRect(p.l - 7, p.t - 7, p.r - p.l + 14, p.b - p.t + 14);
      g.strokeStyle = '#d1500f';
      g.lineWidth = 4;
      g.setLineDash([10, 7]);
      g.strokeRect(p.l - 7, p.t - 7, p.r - p.l + 14, p.b - p.t + 14);
      g.setLineDash([]);
    }
  }
  if (x.bits) {
    for (const b of x.bits) {
      g.globalAlpha = Math.max(0, b.life);
      g.fillStyle = b.color;
      g.beginPath();
      g.arc(b.x, b.y, b.r * (0.4 + b.life * 0.6), 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  for (const b of w.beings) if (b.say && !b.hidden && !b.gone) bubble(g, b, w.box(b).t);
}
export function moveBits(bits: Bit[], dt: number) {
  for (const b of bits) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vy += 320 * dt;
    b.life -= dt * 1.9;
  }
  for (let i = bits.length - 1; i >= 0; i--) if (bits[i].life <= 0) bits.splice(i, 1);
}
