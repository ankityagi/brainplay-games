/** All the sounds, made on the spot with Web Audio so there is nothing to download. */
let ctx: AudioContext | null = null;
let out: GainNode | null = null;
const MUTE = 'brainplay:coding:quiet';
let quiet = (() => {
  try {
    return localStorage.getItem(MUTE) === '1';
  } catch {
    return false;
  }
})();

export const isQuiet = () => quiet;
export function setQuiet(q: boolean) {
  quiet = q;
  try {
    localStorage.setItem(MUTE, q ? '1' : '0');
  } catch {
    /* it just won't be remembered */
  }
  if (q && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

/** Browsers only allow sound after a tap, so this is called from taps and key presses. */
export function wake() {
  if (quiet) return;
  try {
    if (!ctx) {
      const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!A) return;
      ctx = new A();
      out = ctx.createGain();
      out.gain.value = 0.5;
      out.connect(ctx.destination);
    }
    if (ctx.state !== 'running') void ctx.resume();
  } catch {
    ctx = null;
  }
}

interface Note {
  /** Pitch at the start and, if it slides, at the end. */
  f: number;
  to?: number;
  at?: number;
  len: number;
  type?: OscillatorType;
  vol?: number;
}
function tone({ f, to, at = 0, len, type = 'sine', vol = 0.4 }: Note) {
  if (!ctx || !out) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + len + 0.02);
}
function hiss(len: number, from: number, to: number, vol = 0.4, at = 0) {
  if (!ctx || !out) return;
  const t = ctx.currentTime + at;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + len);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(out);
  s.start(t);
}

const last = new Map<string, number>();
const PLAY: Record<string, () => void> = {
  pop: () => tone({ f: 340, to: 900, len: 0.09, vol: 0.5 }),
  coin: () => { tone({ f: 988, len: 0.08, type: 'square', vol: 0.16 }); tone({ f: 1319, at: 0.07, len: 0.28, type: 'square', vol: 0.16 }); },
  boing: () => { tone({ f: 170, to: 520, len: 0.16, type: 'triangle' }); tone({ f: 520, to: 210, at: 0.14, len: 0.22, type: 'triangle' }); },
  yay: () => [523, 659, 784, 1047].forEach((f, i) => tone({ f, at: i * 0.09, len: 0.26, type: 'triangle', vol: 0.34 })),
  uhoh: () => { tone({ f: 392, len: 0.18, type: 'triangle' }); tone({ f: 277, at: 0.22, len: 0.32, type: 'triangle' }); },
  zap: () => tone({ f: 1500, to: 160, len: 0.2, type: 'sawtooth', vol: 0.18 }),
  roar: () => { tone({ f: 150, to: 58, len: 0.75, type: 'sawtooth', vol: 0.4 }); tone({ f: 97, to: 46, len: 0.8, type: 'square', vol: 0.16 }); hiss(0.7, 900, 160, 0.4); },
  splash: () => { hiss(0.4, 5200, 420, 0.5); tone({ f: 620, to: 180, at: 0.05, len: 0.18, vol: 0.2 }); },
  drum: () => { tone({ f: 160, to: 50, len: 0.24, vol: 0.8 }); hiss(0.09, 3000, 700, 0.25); },
  magic: () => [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone({ f, at: i * 0.055, len: 0.34, vol: 0.16 })),
  boom: () => { hiss(0.65, 1800, 60, 0.9); tone({ f: 110, to: 32, len: 0.55, vol: 0.8 }); },
  tune: () => [[523, 0], [523, 0.2], [784, 0.4], [659, 0.6], [523, 0.8], [784, 1], [1047, 1.2]].forEach(([f, at]) => tone({ f, at, len: 0.22, type: 'triangle', vol: 0.3 })),
  // used by the site, not on the list of sounds
  hop: () => tone({ f: 260, to: 540, len: 0.13, type: 'triangle', vol: 0.22 }),
  snap: () => { tone({ f: 620, to: 880, len: 0.05, type: 'triangle', vol: 0.3 }); hiss(0.03, 6000, 2000, 0.18); },
  lift: () => tone({ f: 480, to: 620, len: 0.05, type: 'triangle', vol: 0.16 }),
  hurt: () => tone({ f: 330, to: 130, len: 0.28, type: 'square', vol: 0.16 }),
};

export function play(name: string) {
  if (quiet || !ctx || ctx.state !== 'running') return;
  // a loop that asks for the same sound every step would only buzz
  const now = performance.now();
  if (now - (last.get(name) ?? -1e9) < 70) return;
  last.set(name, now);
  try {
    PLAY[name]?.();
  } catch {
    /* a missing sound should never stop a game */
  }
}

export const canRead = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
/** Reads words aloud with the device's own voice, for children who don't read yet. */
export function readAloud(words: string) {
  if (!canRead()) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(words);
    u.lang = 'en-US';
    u.rate = 0.92;
    u.pitch = 1.1;
    window.speechSynthesis.speak(u);
  } catch {
    /* no voice on this device */
  }
}
