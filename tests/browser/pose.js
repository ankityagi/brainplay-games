// a drawn child swinging an arm, with the smear a real camera adds: many instants averaged over the exposure

const mj = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * k * (10 - 15 * k + 6 * k * k); };
const lerp = (a, b, k) => a + (b - a) * k;
/** raw camera points (not mirrored). side: +1 = hand on the right of the SCREEN. s: time since the swing began */
function pose(o, t) {
  const { hand = 1, kind = 'fore', T = 0.35, at = 0.6, W, H, u, cx = W / 2, cy = H * 0.42 } = o;
  // screen coordinates in torsos, shoulders at 0,0; sh = the hitting shoulder
  const sh = 0.36 * hand, dir = kind === 'fore' ? 1 : -1;
  const high = kind === 'smash'; const ready = { x: sh + 0.15 * hand, y: 0.55 };
  const back = kind === 'fore' ? { x: hand * 1.45, y: 0.1 } : { x: -hand * 0.75, y: 0.15 };
  const end = kind === 'fore' ? { x: -hand * 0.6, y: -0.25 } : { x: hand * 1.45, y: -0.25 };
  if (high) { back.x = hand * 0.55; back.y = -1.0; end.x = -hand * 0.1; end.y = 0.75; }
  const low = high ? 0 : kind === 'fore' ? 0.35 : 0.3;
  const wind = mj((t - at + 0.45) / 0.4), go = mj((t - at) / T), home = mj((t - at - T - 0.15) / 0.5);
  let p = { x: lerp(ready.x, back.x, wind), y: lerp(ready.y, back.y, wind) };
  p = { x: lerp(p.x, end.x, go), y: lerp(p.y, end.y, go) + Math.sin(Math.PI * go) * low };
  p = { x: lerp(p.x, ready.x, home), y: lerp(p.y, ready.y, home) };
  const turn = (kind === 'back' ? 1 : -1) * hand * (go * (1 - home)) * 0.12;
  const P = Array(17); const set = (i, x, y) => { P[i] = { x: W - (cx + (x + turn * 0.5) * u), y: cy + y * u }; };
  const S = { [-1]: { x: -0.36, y: 0 }, 1: { x: 0.36, y: 0 } };
  const elbow = (s, w, bend) => { const L1 = 0.62, L2 = 0.6; const dx = w.x - s.x, dy = w.y - s.y; let d = Math.hypot(dx, dy); const D = Math.min(d, L1 + L2 - 0.01); const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * Math.max(D, 0.05))))); const b = Math.atan2(dy, dx) + bend * a; return { x: s.x + Math.cos(b) * L1, y: s.y + Math.sin(b) * L1 }; };
  const lim = (s, w) => { const d = Math.hypot(w.x - s.x, w.y - s.y), m = 1.2; return d > m ? { x: s.x + (w.x - s.x) * m / d, y: s.y + (w.y - s.y) * m / d } : w; };
  const w1 = lim(S[hand], p), e1 = elbow(S[hand], w1, hand);
  const w2 = { x: -hand * 0.62, y: 0.6 }, e2 = elbow(S[-hand], w2, -hand);
  const L = hand < 0; // mirrored screen: the child's left hand is on the left of the screen; COCO 'left' points = child's left
  const I = (lh) => (lh ? [5, 7, 9] : [6, 8, 10]);
  const [a1, b1, c1] = I(L), [a2, b2, c2] = I(!L);
  set(a1, S[hand].x, 0); set(b1, e1.x, e1.y); set(c1, w1.x, w1.y); set(a2, S[-hand].x, 0); set(b2, e2.x, e2.y); set(c2, w2.x, w2.y);
  set(0, 0, -0.62); set(1, -.09, -.7); set(2, .09, -.7); set(3, -.2, -.66); set(4, .2, -.66);
  set(11, -0.24, 1); set(12, 0.24, 1); set(13, -0.3, 1.75); set(14, 0.3, 1.75); set(15, -0.34, 2.45); set(16, 0.34, 2.45);
  return P;
}
const wristOf = (o) => (o.hand < 0 ? 9 : 10);
