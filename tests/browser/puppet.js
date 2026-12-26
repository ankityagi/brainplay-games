const mj = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * k * (10 - 15 * k + 6 * k * k); };
const lerp = (a, b, k) => a + (b - a) * k;
/** where a hand is at time t. hits: [{t, x, y}] sorted; T = how long the way down takes, A = how high it lifts */
function handAt(hits, t, rest, { T = 0.2, A = 0.6 } = {}) {
  let i = hits.findIndex((h) => h.t > t); if (i < 0) i = hits.length; const next = hits[i], prev = hits[i - 1];
  const land = (h) => ({ x: h.x, y: h.y }), up = (h) => ({ x: h.x, y: h.y - A * (h.a || 1) });
  const from = prev ? land(prev) : rest;
  if (!next) { const k = mj((t - prev.t - 0.02) / 0.5); return { x: lerp(from.x, rest.x, k), y: lerp(from.y, rest.y, k) }; }
  const gap = prev ? next.t - prev.t : 9, down = Math.min(T, gap * 0.45), liftT = Math.min(0.3, gap - down);
  const top = up(next); if (gap < 0.35) top.y = lerp(next.y, top.y, Math.max(.45, gap / 0.35));
  const go = next.t - down;
  if (t < go) { const k = mj((t - (go - liftT)) / liftT); return { x: lerp(from.x, top.x, k), y: lerp(from.y, top.y, k) }; }
  // the way down is quickest near the end and stops short, as a hand does on an unseen drum
  const k = (t - go) / down; const s = mj(k * 0.8) / mj(0.8); return { x: lerp(top.x, next.x, mj(k)), y: lerp(top.y, next.y, s) };
}
function drumPose(o, t) {
  const { W, H, u, cx = W / 2, cy = H * 0.4, L = [], R = [] } = o, P = Array(17), set = (i, x, y) => { P[i] = { x: W - (cx + x * u), y: cy + (y + bob) * u }; };
  const bob = 0.02 * Math.sin(t * 5);
  for (const [s, hits, i] of [[-1, L, [5, 7, 9]], [1, R, [6, 8, 10]]]) {
    const sh = { x: 0.36 * s, y: 0 }; let w = handAt(hits, t, { x: 0.5 * s, y: 0.75 }, o); // hand centre; wrist is a bit short of it
    const d = Math.hypot(w.x - sh.x, w.y - sh.y), m = 1.25; if (d > m) w = { x: sh.x + (w.x - sh.x) * m / d, y: sh.y + (w.y - sh.y) * m / d };
    // the elbow hangs beside the body when it can (the forearm then points at the camera and looks short), else it bends the nearest way
    const L1 = 0.6, L2 = 0.62, E0 = { x: 0.54 * s, y: 0.55 }; let el = E0;
    if (Math.hypot(E0.x - w.x, E0.y - w.y) > L2) { const D = Math.max(0.2, Math.min(Math.hypot(w.x - sh.x, w.y - sh.y), L1 + L2 - 0.01)), a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D)))), b0 = Math.atan2(w.y - sh.y, w.x - sh.x); el = [b0 + a, b0 - a].map((q) => ({ x: sh.x + Math.cos(q) * L1, y: Math.sin(q) * L1 })).sort((p, q) => Math.hypot(p.x - E0.x, p.y - E0.y) - Math.hypot(q.x - E0.x, q.y - E0.y))[0]; }
    set(i[0], sh.x, 0); set(i[1], el.x, el.y); set(i[2], w.x, w.y);
  }
  set(0, 0, -0.62); set(1, -.09, -.7); set(2, .09, -.7); set(3, -.2, -.66); set(4, .2, -.66); set(11, -0.24, 1); set(12, 0.24, 1); set(13, -0.27, 1.75); set(14, 0.27, 1.75); set(15, -0.3, 2.45); set(16, 0.3, 2.45); return P;
}
{
const Stomp = (() => {
const mj = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * k * (10 - 15 * k + 6 * k * k); }, lerp = (a, b, k) => a + (b - a) * k;
/** plan: gives every note a foot: the nearer one, no crossing. */
function plan(notes, xs, stand = 0.3) { const F = { L: [{ t: -9, x: -stand }], R: [{ t: -9, x: stand }] }; for (const n of notes) { const x = xs[n.key], l = F.L.at(-1), r = F.R.at(-1); let f = Math.abs(l.x - x) + (n.t - l.t < .45 ? 1 : 0) <= Math.abs(r.x - x) + (n.t - r.t < .45 ? 1 : 0) ? 'L' : 'R'; if (f === 'L' && x > r.x - .1) f = Math.abs(r.x - x) < .3 ? 'R' : f; if (f === 'R' && x < l.x + .1) f = Math.abs(l.x - x) < .3 ? 'L' : f; F[f].push({ t: n.t, x, id: n.id }); /* the other foot comes along so the child does not do the splits */ const o = f === 'L' ? 'R' : 'L', q = F[o].at(-1); const want = f === 'L' ? x + .62 : x - .62; if (Math.abs(q.x - want) > .75) F[o].push({ t: n.t + .26, x: want, soft: true }); } return F; }
function foot(list, t, { T = 0.22, A = 0.32 } = {}) { let i = list.findIndex((h) => h.t > t); if (i < 0) i = list.length; const p = list[i - 1], n = list[i]; if (!n) return { x: p.x, y: 0 }; const gap = n.t - p.t, up = Math.min(0.26, gap * .45), down = Math.min(T, gap * .4), a = n.soft ? .1 : A, go = n.t - down; if (t < go - up) return { x: p.x, y: 0 }; if (t < go) { const k = mj((t - go + up) / up); return { x: lerp(p.x, n.x, k), y: -a * k }; } const k = (t - go) / down; return { x: n.x, y: -a * (1 - mj(k * .85) / mj(.85)) }; }
function pose(o, t) { const { W, u, cx, floor, F } = o, P = Array(17), set = (i, x, y) => { P[i] = { x: W - (cx + x * u), y: floor + y * u }; }; const l = foot(F.L, t, o), r = foot(F.R, t, o), mid = lerp((l.x + r.x) / 2, 0, .1), lift = Math.max(-l.y, -r.y), hipY = -1.5 + .04 * lift, sy = hipY - 1; 
  set(5, mid - .36, sy); set(6, mid + .36, sy); set(7, mid - .55, sy + .5); set(8, mid + .55, sy + .5); set(9, mid - .6, sy + .85); set(10, mid + .6, sy + .85); set(0, mid, sy - .62); set(1, mid - .09, sy - .7); set(2, mid + .09, sy - .7); set(3, mid - .2, sy - .66); set(4, mid + .2, sy - .66);
  for (const [f, s, h, k, a] of [[l, -1, 11, 13, 15], [r, 1, 12, 14, 16]]) { const hx = mid + s * .22, ay = f.y; set(h, hx, hipY); const kx = (hx + f.x) / 2 + s * .12 * (-f.y) * 3, ky = (hipY + ay) / 2 - (-f.y) * .25; set(k, kx, ky); set(a, f.x, ay - .06); } return P; }
return { plan, pose }; })(); window.__Stomp = Stomp; }
// test only: drawn players in front of a pretend camera, who play the song that is on
(() => {
  // this machine draws in software: the game's own drawing is held to a few pictures a second, so the tracker gets its share
  window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 110);
  const E = window.DrumEngine, DS = window.DrumStrokes, K = Object.fromEntries(DS.KIT.map((d) => [d.id, d])), TALL = innerHeight > innerWidth, cv = document.createElement('canvas'), VW = cv.width = TALL ? 480 : 640, VH = cv.height = TALL ? 640 : 480, x = cv.getContext('2d', { willReadFrequently: true });
  const pup = window.__pup = { s: null, k: null, mode: 'play', band: false, side: 1, u: TALL ? 78 : 82, log: [], up: '', t: 0, at: 0, L: [], R: [] };
  const make = E.createState; E.createState = (c, o) => { const s = make(c, o); pup.t = -1.2; pup.at = performance.now(); if (c.keys) { pup.k = s; pup.F = window.__Stomp.plan(c.notes.map((n) => ({ t: n.t, key: +n.lane[1], id: n.id })), [0, 1, 2, 3].map(DS.keyX)); return s; } pup.s = s; const h = c.notes.map((n) => ({ t: n.t + (Math.random() - .5) * .06, x: K[n.lane].x * .86, y: K[n.lane].y - .08 })); pup.L = h.filter((q) => q.x < 0); pup.R = h.filter((q) => q.x > 0); return s; };
  const tick = E.tick; E.tick = (s, t, b) => { pup.t = t; pup.at = performance.now(); return tick(s, t, b); };
  const drain = E.drain; E.drain = (s) => { const e = drain(s); pup.log.push(...e.map((q) => ({ ...q, keys: !!s.chart.keys }))); return e; };
  const shown = (id) => !document.getElementById(id).hidden; const bg = document.createElement('canvas'); bg.width = VW; bg.height = VH; room(bg.getContext('2d'), VW, VH);
  const raise = (p, up, u) => { for (const [c, side, d] of [['L', 9, 1], ['R', 10, -1]]) if (up.includes(c)) { const sh = p[side - 4]; p[side - 2] = { x: sh.x + d * .16 * u, y: sh.y - .55 * u }; p[side] = { x: sh.x + d * .16 * u, y: sh.y - 1.12 * u }; } return p; };
  function draw() {
    const s = pup.s, on = s && !s.over && shown('pauseBtn'), t = on ? pup.t + (performance.now() - pup.at) / 1000 : 0, up = shown('check') ? pup.up : shown('done') ? (performance.now() - (pup.doneAt ||= performance.now()) > 3200 ? pup.pick || '' : '') : (pup.doneAt = 0, ''), u = pup.u;
    x.drawImage(bg, 0, 0); if (pup.mode === 'gone') return; const rest = (q) => [{ t: 99999, x: q, y: .75 }];
    const o = { W: VW, H: VH, u, cx: pup.band ? VW * (pup.side ? .25 : .75) : VW / 2, cy: pup.band ? VH * .92 - 2.62 * u : VH * .4, L: on && pup.L.length ? pup.L : rest(-.6), R: on && pup.R.length ? pup.R : rest(.6), T: .2, A: .6 }; person(x, raise(drumPose(o, t), up, u), u);
    if (pup.band) { const F = on && pup.F ? pup.F : { L: [{ t: -9, x: -.3 }], R: [{ t: -9, x: .3 }] }; person(x, raise(window.__Stomp.pose({ W: VW, u, cx: VW * (pup.side ? .75 : .25), floor: VH * .92, F, A: .32 }, t), up, u), u, { shirt: '#b5503f' }); }
  }
  setInterval(draw, 40); draw();
  const md = navigator.mediaDevices || {}; if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: md });
  const fake = async (c) => { pup.asked = JSON.stringify(c); if (pup.deny) throw new DOMException('no', pup.deny); pup.stream = cv.captureStream(30); return pup.stream; }; for (const o of [window.MediaDevices && MediaDevices.prototype, md]) if (o) try { Object.defineProperty(o, 'getUserMedia', { value: fake, configurable: true, writable: true }); } catch (e) { console.log(e.message); }
  // how loud it gets
  const con = AudioNode.prototype.connect; pup.loud = []; AudioNode.prototype.connect = function (d, ...a) { if (d === this.context.destination) { const an = this.context.createAnalyser(); an.fftSize = 8192; con.call(this, an); const buf = new Float32Array(8192); setInterval(() => { an.getFloatTimeDomainData(buf); let m = 0, q = 0; for (const v of buf) { m = Math.max(m, Math.abs(v)); q += v * v; } pup.loud.push([+m.toFixed(3), +Math.sqrt(q / 8192).toFixed(3), !document.getElementById('pauseBtn').hidden && pup.t > 6 && pup.s && !pup.s.chart.warm]); }, 170); } return con.call(this, d, ...a); };
})();
