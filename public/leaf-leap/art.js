/*
 * Leaf Leap drawing: tile pictures, scenery for the four worlds, Pip, the bugs, pickups, effects and the top bar.
 * Uses the page's shared values (ctx, L, S, THEMES, E, reduceMotion) from game.js, which loads after this file.
 */
'use strict';

/* ---------- Small helpers ---------- */
const hash = (c, r) => { let h = Math.imul(c | 0, 374761393) ^ Math.imul(r | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function rr(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function dot(c, x, y, r, color) { c.fillStyle = color; c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2); c.fill(); }
function oval(c, x, y, rx, ry, rot, color) { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, Math.PI * 2); c.fill(); }
function lin(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; }
function rad(c, x, y, r0, r1, stops) { const g = c.createRadialGradient(x, y, Math.max(0, r0), x, y, Math.max(0.1, r1)); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; }
function star(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.closePath();
  c.fill();
}
const GEM_PTS = [[0, -1], [0.75, -0.35], [0.55, 0.55], [0, 1], [-0.55, 0.55], [-0.75, -0.35]];

function burst(x, y, n, colors, speed, size, life, up, kind) {
  if (S.particles.length > 500) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8);
    S.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (up || 0), g: kind === 'spark' || kind === 'star' ? 2 : 12,
      life: life * (0.6 + Math.random() * 0.6), max: life, size: size * (0.6 + Math.random() * 0.7),
      color: colors[i % colors.length], kind: kind || 'dot', rot: Math.random() * 6, spin: (Math.random() - 0.5) * 10,
    });
  }
}
function popup(x, y, text, color, big) { S.popups.push({ x, y, text, color: color || '#ffffff', life: big ? 1.4 : 0.9, max: big ? 1.4 : 0.9, big: !!big }); }

/* ---------- Tile pictures, drawn once per world and tile size ---------- */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
const Tiles = {
  cache: {},
  get(theme) {
    const key = theme + ':' + L.T + ':' + DPR;
    if (!this.cache[key]) this.cache[key] = this.build(theme);
    return this.cache[key];
  },
  build(theme) {
    const th = THEMES[theme], P = L.T * DPR;
    const out = { top: [], fill: [] };
    for (let v = 0; v < 4; v++) {
      // ground with its grass cap; the picture is taller so grass blades can stick up
      const cv = makeCanvas(P, P * 1.4), c = cv.getContext('2d');
      const o = P * 0.4;
      c.fillStyle = th.dirt;
      c.fillRect(0, o, P, P);
      this.pebbles(c, th, o, P, v + 11);
      if (theme === 'ember') this.cracks(c, o, P, v);
      c.fillStyle = th.topDark;
      c.fillRect(0, o, P, P * 0.34);
      for (let k = 0; k < 4; k++) dot(c, P * (0.12 + k * 0.26), o + P * 0.33, P * 0.12, th.topDark);
      c.fillStyle = lin(c, 0, o, 0, o + P * 0.3, [th.topLight, th.top]);
      c.fillRect(0, o, P, P * 0.26);
      for (let k = 0; k < 4; k++) dot(c, P * (0.12 + k * 0.26), o + P * 0.26, P * 0.11, th.top);
      if (theme === 'meadow' || theme === 'cave') {
        c.fillStyle = theme === 'cave' ? th.topLight : th.top;
        for (let k = 0; k < 7; k++) {
          const bx = P * (0.05 + k * 0.14) + ((hash(k, v) % 7) - 3) * P * 0.01, bh = P * (0.08 + (hash(v, k) % 5) * 0.035);
          c.beginPath(); c.moveTo(bx, o + P * 0.05); c.lineTo(bx + P * 0.04, o - bh); c.lineTo(bx + P * 0.08, o + P * 0.05); c.fill();
        }
      }
      if (theme === 'clouds') for (let k = 0; k < 5; k++) dot(c, P * (0.1 + k * 0.2), o + P * 0.02, P * 0.12, '#ffffff');
      if (theme === 'ember') { c.fillStyle = 'rgba(255,140,60,0.35)'; c.fillRect(0, o, P, P * 0.05); }
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(0, o, P, P * 0.04);
      out.top.push(cv);
      const fv = makeCanvas(P, P), f = fv.getContext('2d');
      f.fillStyle = th.dirt;
      f.fillRect(0, 0, P, P);
      this.pebbles(f, th, 0, P, v + 31);
      if (theme === 'ember') this.cracks(f, 0, P, v + 4);
      out.fill.push(fv);
    }
    // solid block
    {
      const cv = makeCanvas(P, P), c = cv.getContext('2d'), m = P * 0.04;
      rr(c, m, m, P - 2 * m, P - 2 * m, P * 0.16);
      c.fillStyle = th.blockDark; c.fill();
      rr(c, m, m, P - 2 * m, P * 0.86, P * 0.16);
      c.fillStyle = lin(c, 0, 0, P, P, [th.blockLight, th.block, th.block]); c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = P * 0.035;
      if (theme === 'cave') {
        c.beginPath(); c.moveTo(P * 0.5, m); c.lineTo(P * 0.3, P * 0.45); c.lineTo(P * 0.5, P * 0.85); c.lineTo(P * 0.72, P * 0.45); c.closePath(); c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.moveTo(P * 0.5, m * 2); c.lineTo(P * 0.36, P * 0.42); c.lineTo(P * 0.5, P * 0.42); c.fill();
      } else if (theme === 'clouds') {
        c.beginPath(); c.arc(P * 0.5, P * 0.45, P * 0.2, 0, Math.PI * 1.6); c.stroke();
        dot(c, P * 0.5, P * 0.45, P * 0.06, 'rgba(255,255,255,0.7)');
      } else {
        c.beginPath(); c.moveTo(P * 0.15, P * 0.5); c.lineTo(P * 0.85, P * 0.5); c.moveTo(P * 0.5, P * 0.12); c.lineTo(P * 0.5, P * 0.5); c.moveTo(P * 0.3, P * 0.5); c.lineTo(P * 0.3, P * 0.85); c.stroke();
        if (theme === 'ember') { c.strokeStyle = 'rgba(255,140,50,0.7)'; c.lineWidth = P * 0.03; c.beginPath(); c.moveTo(P * 0.62, P * 0.55); c.lineTo(P * 0.75, P * 0.8); c.stroke(); }
      }
      rr(c, P * 0.14, P * 0.1, P * 0.4, P * 0.1, P * 0.05); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fill();
      if (theme === 'meadow') { c.fillStyle = th.blockTop; rr(c, m, m, P - 2 * m, P * 0.18, P * 0.09); c.fill(); for (let k = 0; k < 3; k++) dot(c, P * (0.2 + k * 0.3), P * 0.2, P * 0.08, th.blockTop); }
      out.block = cv;
    }
    // crumbly block
    {
      const cv = makeCanvas(P, P), c = cv.getContext('2d'), m = P * 0.04;
      rr(c, m, m, P - 2 * m, P - 2 * m, P * 0.1); c.fillStyle = th.crumbleDark; c.fill();
      rr(c, m, m, P - 2 * m, P * 0.84, P * 0.1); c.fillStyle = lin(c, 0, 0, 0, P, ['#fff3d0', th.crumble]); c.fill();
      c.strokeStyle = th.crumbleDark; c.lineWidth = P * 0.05; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(P * 0.28, P * 0.1); c.lineTo(P * 0.44, P * 0.38); c.lineTo(P * 0.34, P * 0.66);
      c.moveTo(P * 0.44, P * 0.38); c.lineTo(P * 0.74, P * 0.48); c.lineTo(P * 0.8, P * 0.72);
      c.stroke();
      for (let k = 0; k < 4; k++) dot(c, P * (0.15 + (hash(k, 3) % 70) / 100), P * (0.2 + (hash(3, k) % 60) / 100), P * 0.03, th.crumbleDark);
      out.crumble = cv;
    }
    // cloud platform
    {
      const cv = makeCanvas(P * 1.1, P * 0.8), c = cv.getContext('2d');
      const puffs = [[0.2, 0.42, 0.26], [0.5, 0.32, 0.3], [0.82, 0.42, 0.26]];
      for (const [x, y, r] of puffs) dot(c, P * x + P * 0.05, P * y + P * 0.1, P * r, th.cloudShade);
      for (const [x, y, r] of puffs) dot(c, P * x + P * 0.05, P * y + P * 0.04, P * r * 0.95, th.cloud);
      dot(c, P * 0.42, P * 0.26, P * 0.1, 'rgba(255,255,255,0.9)');
      c.fillStyle = 'rgba(110,140,210,0.35)';
      rr(c, P * 0.1, P * 0.6, P * 0.9, P * 0.08, P * 0.04); c.fill();
      out.cloud = cv;
    }
    // thorns
    {
      const cv = makeCanvas(P, P), c = cv.getContext('2d');
      for (let k = 0; k < 4; k++) {
        const bx = P * (0.02 + k * 0.24), w = P * 0.26, tip = P * (0.3 + (k % 2) * 0.14);
        c.fillStyle = lin(c, bx, 0, bx + w, 0, [th.thorn, th.thornLight, th.thorn]);
        c.beginPath(); c.moveTo(bx, P); c.quadraticCurveTo(bx + w * 0.3, P * 0.7, bx + w * 0.5, tip); c.quadraticCurveTo(bx + w * 0.7, P * 0.7, bx + w, P); c.fill();
        dot(c, bx + w * 0.5, tip + P * 0.04, P * 0.035, th.thornTip);
      }
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, P * 0.9, P, P * 0.1);
      out.thorn = cv;
    }
    return out;
  },
  pebbles(c, th, o, P, seed) {
    for (let k = 0; k < 5; k++) {
      const h = hash(seed, k);
      const x = P * (0.1 + (h % 80) / 100), y = o + P * (0.42 + ((h >> 8) % 50) / 100), r = P * (0.04 + ((h >> 4) % 4) * 0.015);
      oval(c, x, y, r * 1.4, r, 0, th.dirtLine);
      oval(c, x - r * 0.3, y - r * 0.3, r * 0.6, r * 0.4, 0, 'rgba(255,255,255,0.18)');
    }
  },
  cracks(c, o, P, v) {
    c.strokeStyle = 'rgba(255,120,40,0.75)'; c.lineWidth = P * 0.03;
    c.beginPath();
    const x = P * (0.2 + (v % 3) * 0.25);
    c.moveTo(x, o + P * 0.4); c.lineTo(x + P * 0.12, o + P * 0.6); c.lineTo(x + P * 0.05, o + P * 0.85);
    c.stroke();
  },
};

/* ---------- Little things that sit on the ground (grass, flowers, crystals, rocks) ---------- */
function buildDeco(lv) {
  const out = [];
  for (let c = 0; c < lv.w; c++) {
    for (let r = 1; r < E.ROWS; r++) {
      if (lv.tiles[r][c] !== '#' || lv.tiles[r - 1][c] !== '.') continue;
      const h = hash(c, r * 7 + 3) % 100;
      const x = c + 0.5 + ((hash(c, r) % 40) - 20) / 100, y = r;
      let k = '';
      if (lv.theme === 'meadow') k = h < 22 ? 'tuft' : h < 34 ? 'flower' : h < 40 ? 'rock' : h < 47 ? 'bush' : '';
      else if (lv.theme === 'cave') k = h < 18 ? 'crystal' : h < 28 ? 'glowsprout' : h < 36 ? 'rock' : '';
      else if (lv.theme === 'clouds') k = h < 14 ? 'sparkflower' : h < 22 ? 'puffball' : '';
      else k = h < 18 ? 'rock' : h < 26 ? 'vent' : h < 32 ? 'deadtree' : '';
      if (k) out.push({ k, x, y, v: h });
      break;
    }
  }
  return out;
}

function drawDeco(s, back) {
  const T = L.T, th = THEMES[s.lv.theme], minX = S.cam - 2, maxX = S.cam + L.W / T + 2;
  for (const d of S.deco) {
    if (d.x < minX || d.x > maxX) continue;
    const isBack = d.k === 'bush' || d.k === 'deadtree';
    if (isBack !== back) continue;
    const x = d.x * T, y = d.y * T + T * 0.04, sw = Math.sin(S.t * 2 + d.x) * T * 0.03;
    if (d.k === 'tuft') {
      ctx.fillStyle = th.topDark;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(x + i * T * 0.1 - T * 0.04, y); ctx.quadraticCurveTo(x + i * T * 0.14 + sw, y - T * 0.2, x + i * T * 0.16 + sw, y - T * 0.3); ctx.lineTo(x + i * T * 0.1 + T * 0.04, y); ctx.fill(); }
    } else if (d.k === 'flower') {
      // small and soft, and never sun-seed yellow, so they don't look like something to collect
      const col = ['rgba(255,170,205,0.7)', 'rgba(190,215,255,0.7)', 'rgba(255,255,255,0.7)'][d.v % 3];
      ctx.strokeStyle = th.topDark; ctx.lineWidth = Math.max(1.5, T * 0.04);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sw, y - T * 0.2, x + sw, y - T * 0.36); ctx.stroke();
      for (let i = 0; i < 5; i++) { const a = i * 1.257; dot(ctx, x + sw + Math.cos(a) * T * 0.06, y - T * 0.3 + Math.sin(a) * T * 0.06, T * 0.045, col); }
      dot(ctx, x + sw, y - T * 0.3, T * 0.035, 'rgba(255,255,255,0.8)');
    } else if (d.k === 'rock') {
      oval(ctx, x, y - T * 0.08, T * 0.2, T * 0.12, 0, th.dirtDark);
      oval(ctx, x - T * 0.05, y - T * 0.12, T * 0.1, T * 0.05, 0, 'rgba(255,255,255,0.2)');
    } else if (d.k === 'bush') {
      const r = T * (0.38 + (d.v % 3) * 0.08);
      dot(ctx, x - r * 0.7, y - r * 0.5, r * 0.75, th.midDark);
      dot(ctx, x + r * 0.7, y - r * 0.5, r * 0.75, th.midDark);
      dot(ctx, x, y - r * 0.8, r, th.near);
      dot(ctx, x - r * 0.3, y - r * 1.1, r * 0.35, 'rgba(255,255,255,0.18)');
    } else if (d.k === 'crystal') {
      const glow = 0.5 + 0.3 * Math.sin(S.t * 2 + d.x);
      dot(ctx, x, y - T * 0.2, T * 0.35, 'rgba(120,240,255,' + (0.12 * glow).toFixed(3) + ')');
      ctx.fillStyle = 'rgba(150,245,255,0.9)';
      ctx.beginPath(); ctx.moveTo(x - T * 0.12, y); ctx.lineTo(x - T * 0.05, y - T * 0.42); ctx.lineTo(x + T * 0.04, y); ctx.fill();
      ctx.fillStyle = 'rgba(200,170,255,0.9)';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + T * 0.1, y - T * 0.3); ctx.lineTo(x + T * 0.17, y); ctx.fill();
    } else if (d.k === 'glowsprout') {
      ctx.strokeStyle = '#7d6fc8'; ctx.lineWidth = Math.max(1.5, T * 0.04);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sw * 2, y - T * 0.25, x + sw, y - T * 0.42); ctx.stroke();
      const g = 0.6 + 0.4 * Math.sin(S.t * 3 + d.x * 2);
      dot(ctx, x + sw, y - T * 0.45, T * 0.2, 'rgba(160,255,200,' + (0.18 * g).toFixed(3) + ')');
      dot(ctx, x + sw, y - T * 0.45, T * 0.07, '#b8ffd8');
    } else if (d.k === 'sparkflower') {
      ctx.globalAlpha = 0.55;
      star(ctx, x, y - T * 0.16, T * 0.11, ['#ff9ccb', '#c9b8ff', '#a7c4ff'][d.v % 3]);
      ctx.globalAlpha = 1;
    } else if (d.k === 'puffball') {
      dot(ctx, x, y - T * 0.15, T * 0.16, '#ffffff');
      dot(ctx, x + T * 0.14, y - T * 0.1, T * 0.11, '#f3f0ff');
    } else if (d.k === 'vent') {
      oval(ctx, x, y - T * 0.04, T * 0.18, T * 0.08, 0, '#1a0f0f');
      oval(ctx, x, y - T * 0.04, T * 0.1, T * 0.04, 0, 'rgba(255,140,40,' + (0.5 + 0.4 * Math.sin(S.t * 4 + d.x)).toFixed(2) + ')');
      if (!reduceMotion && Math.random() < 0.03 && S.particles.length < 400) S.particles.push({ x: d.x, y: d.y - 0.1, vx: (Math.random() - 0.5) * 0.3, vy: -1.2, g: -0.3, life: 1.6, max: 1.6, size: 0.12, color: 'rgba(90,70,70,0.5)', kind: 'smoke', rot: 0, spin: 0 });
    } else if (d.k === 'deadtree') {
      ctx.strokeStyle = th.trunk; ctx.lineCap = 'round'; ctx.lineWidth = T * 0.12;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - T * 1.3); ctx.moveTo(x, y - T * 0.8); ctx.lineTo(x + T * 0.4, y - T * 1.15); ctx.moveTo(x, y - T * 1.05); ctx.lineTo(x - T * 0.35, y - T * 1.4); ctx.stroke();
    }
  }
}

/* ---------- Sky and far-away scenery ---------- */
function ridgeY(off, x, base, amp, freq, seed) {
  const u = x + off;
  return base + Math.sin(u * freq + seed) * amp + Math.sin(u * freq * 2.7 + seed * 2) * amp * 0.35 + Math.sin(u * freq * 6.1) * amp * 0.08;
}
function ridge(off, base, amp, freq, color, seed) {
  const { W, H } = L;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W + 10; x += 10) ctx.lineTo(x, ridgeY(off, x, base, amp, freq, seed));
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}
function peaks(off, base, h, step, color, cap) {
  const { W } = L;
  for (let x = -((off % step) + step) - step; x < W + step * 2; x += step) {
    const k = Math.floor((x + off) / step), hh = h * (0.7 + (hash(k, 77) % 40) / 100), w = step * (0.9 + (hash(k, 78) % 30) / 100);
    const px = x + (hash(k, 79) % 40) - 20;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(px - w * 0.6, base); ctx.lineTo(px, base - hh); ctx.lineTo(px + w * 0.6, base); ctx.fill();
    if (cap) {
      ctx.fillStyle = cap;
      ctx.beginPath(); ctx.moveTo(px - w * 0.15, base - hh * 0.75); ctx.lineTo(px, base - hh); ctx.lineTo(px + w * 0.15, base - hh * 0.75); ctx.lineTo(px + w * 0.05, base - hh * 0.7); ctx.lineTo(px - w * 0.04, base - hh * 0.78); ctx.fill();
    }
  }
}
function puffCloud(x, y, r, col, shade) {
  const parts = [[-1, 0.15, 0.7], [-0.4, -0.25, 0.95], [0.4, -0.15, 0.85], [1, 0.2, 0.6]];
  if (shade) for (const [dx, dy, k] of parts) dot(ctx, x + dx * r, y + dy * r + r * 0.18, r * k, shade);
  for (const [dx, dy, k] of parts) dot(ctx, x + dx * r, y + dy * r, r * k, col);
  ctx.fillStyle = col;
  ctx.fillRect(x - r * 1.1, y, r * 2.2, r * 0.55);
}
const wrapX = (x, span) => ((x % span) + span) % span;

function drawBackground(theme) {
  const th = THEMES[theme], { W, H, T, oy } = L, camPx = S.cam * T;
  ctx.fillStyle = lin(ctx, 0, 0, 0, H, th.sky);
  ctx.fillRect(0, 0, W, H);
  const groundY = oy + 12 * T;
  if (theme === 'meadow') {
    const sx = W * 0.8, sy = oy + T * 2.4;
    if (!reduceMotion) {
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(S.t * 0.05);
      ctx.fillStyle = 'rgba(255,250,200,0.08)';
      for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(T * 7, -T * 0.6); ctx.lineTo(T * 7, T * 0.6); ctx.fill(); }
      ctx.restore();
    }
    ctx.fillStyle = rad(ctx, sx, sy, T * 0.4, T * 2.2, ['rgba(255,245,180,0.9)', 'rgba(255,245,180,0)']);
    ctx.fillRect(sx - T * 2.2, sy - T * 2.2, T * 4.4, T * 4.4);
    dot(ctx, sx, sy, T * 0.95, '#fff6b8');
    for (let i = 0; i < 6; i++) {
      const cx = wrapX(i * 337 - camPx * 0.08 + S.t * 7, W + 500) - 250;
      puffCloud(cx, oy + T * (1.2 + (i % 3) * 1.1), T * (0.5 + (i % 2) * 0.25), 'rgba(255,255,255,0.95)', 'rgba(190,220,245,0.9)');
    }
    peaks(camPx * 0.1, groundY - T * 2.5, T * 6, 300, th.far, th.farCap);
    ctx.fillStyle = lin(ctx, 0, groundY - T * 6, 0, groundY - T * 2, ['rgba(220,245,255,0)', th.haze]);
    ctx.fillRect(0, groundY - T * 6, W, T * 6);
    ridge(camPx * 0.25, groundY - T * 3.2, T * 0.8, 0.006, th.mid, 1);
    // round trees standing on the middle hills
    const off = camPx * 0.25;
    for (let x = -wrapX(off, 140) - 140; x < W + 140; x += 140) {
      const k = Math.round((x + off) / 140);
      if (hash(k, 5) % 3 === 0) continue;
      const base = ridgeY(off, x, groundY - T * 3.2, T * 0.8, 0.006, 1) + T * 0.25;
      const r = T * (0.45 + (hash(k, 6) % 3) * 0.12);
      ctx.fillStyle = th.trunk; ctx.fillRect(x - T * 0.06, base - r * 1.2, T * 0.12, r * 1.2);
      dot(ctx, x, base - r * 1.6, r, th.tree);
      dot(ctx, x - r * 0.3, base - r * 1.9, r * 0.35, 'rgba(255,255,255,0.15)');
    }
    ridge(camPx * 0.45 + 300, groundY - T * 1.6, T * 0.6, 0.011, th.midDark, 3);
    // butterflies
    if (!reduceMotion) for (let i = 0; i < 4; i++) {
      const bx = wrapX(i * 290 + S.t * 30 - camPx * 0.6, W + 200) - 100, by = groundY - T * (1.5 + (i % 2)) + Math.sin(S.t * 2 + i) * T * 0.6;
      const fl = Math.abs(Math.sin(S.t * 14 + i));
      const col = ['#ff9ccb', '#ffe34d', '#8fc6ff', '#ffffff'][i];
      oval(ctx, bx - T * 0.08, by, T * 0.1 * fl + 1, T * 0.08, 0, col);
      oval(ctx, bx + T * 0.08, by, T * 0.1 * fl + 1, T * 0.08, 0, col);
    }
  } else if (theme === 'cave') {
    ctx.fillStyle = th.far;
    const off = camPx * 0.2;
    for (let x = -wrapX(off, 80) - 80; x < W + 80; x += 80) {
      const k = Math.round((x + off) / 80), len = T * (1.4 + (hash(k, 3) % 6) * 0.45);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 40, len); ctx.lineTo(x + 80, 0); ctx.fill();
    }
    if (!reduceMotion) {
      for (let i = 0; i < 3; i++) {
        const x = wrapX(i * 420 - camPx * 0.15, W + 400) - 200;
        ctx.fillStyle = 'rgba(160,140,255,' + (0.05 + 0.03 * Math.sin(S.t + i)).toFixed(3) + ')';
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + T * 2, 0); ctx.lineTo(x + T * 5, groundY); ctx.lineTo(x + T * 1.5, groundY); ctx.fill();
      }
    }
    ridge(camPx * 0.3, groundY - T * 3.6, T * 1.3, 0.009, th.mid, 2);
    const off2 = camPx * 0.45;
    for (let x = -wrapX(off2, 150) - 150; x < W + 150; x += 150) {
      const k = Math.round((x + off2) / 150), h = T * (0.9 + (hash(k, 9) % 4) * 0.4);
      const cx = x + (hash(k, 5) % 60), by = groundY - T * 0.6;
      const glow = 0.45 + 0.25 * Math.sin(S.t * 2 + k);
      ctx.fillStyle = rad(ctx, cx + h * 0.3, by - h * 0.4, 0, h * 1.2, ['rgba(110,230,255,' + (0.35 * glow).toFixed(3) + ')', 'rgba(110,230,255,0)']);
      ctx.fillRect(cx - h, by - h * 1.6, h * 2.6, h * 2.2);
      ctx.fillStyle = 'rgba(120,230,255,' + (0.55 + 0.2 * glow).toFixed(2) + ')';
      ctx.beginPath(); ctx.moveTo(cx, by); ctx.lineTo(cx + h * 0.22, by - h); ctx.lineTo(cx + h * 0.44, by); ctx.fill();
      ctx.fillStyle = 'rgba(190,150,255,' + (0.5 + 0.2 * glow).toFixed(2) + ')';
      ctx.beginPath(); ctx.moveTo(cx + h * 0.32, by); ctx.lineTo(cx + h * 0.54, by - h * 0.65); ctx.lineTo(cx + h * 0.76, by); ctx.fill();
    }
    ridge(camPx * 0.55 + 200, groundY - T * 1.5, T * 0.5, 0.013, th.midDark, 4);
    for (let i = 0; i < 26; i++) {
      const x = wrapX(((hash(i, 1) % 1000) / 1000) * (W + 200) - camPx * 0.12, W + 200) - 100;
      const y = oy + ((hash(i, 2) % 1000) / 1000) * T * 11 + Math.sin(S.t * 0.8 + i) * 8;
      const a = 0.3 + 0.3 * Math.sin(S.t * 3 + i);
      dot(ctx, x, y, 4 + (i % 3), 'rgba(170,255,210,' + (a * 0.25).toFixed(3) + ')');
      dot(ctx, x, y, 1.5 + (i % 2), 'rgba(210,255,230,' + a.toFixed(2) + ')');
    }
  } else if (theme === 'clouds') {
    const sx = W * 0.25, sy = oy + T * 2.5;
    ctx.fillStyle = rad(ctx, sx, sy, T * 0.5, T * 4, ['rgba(255,250,220,0.9)', 'rgba(255,240,220,0)']);
    ctx.fillRect(sx - T * 4, sy - T * 4, T * 8, T * 8);
    ctx.save();
    ctx.globalAlpha = 0.22;
    const rc = ['#ff6b6b', '#ffb84d', '#ffe66b', '#7be37b', '#6bb8ff', '#a98bff'];
    for (let i = 0; i < rc.length; i++) {
      ctx.strokeStyle = rc[i]; ctx.lineWidth = T * 0.3;
      ctx.beginPath(); ctx.arc(W * 0.7 - camPx * 0.03, groundY + T * 2, T * (8 - i * 0.3), Math.PI, 0); ctx.stroke();
    }
    ctx.restore();
    const offI = camPx * 0.12;
    for (let x = -wrapX(offI, 420) - 420; x < W + 420; x += 420) {
      const k = Math.round((x + offI) / 420), y = oy + T * (3 + (hash(k, 4) % 3)) + Math.sin(S.t * 0.5 + k) * 6;
      ctx.fillStyle = '#b9a6e8';
      ctx.beginPath(); ctx.moveTo(x - T * 1.6, y); ctx.lineTo(x + T * 1.6, y); ctx.lineTo(x + T * 0.3, y + T * 1.4); ctx.lineTo(x - T * 0.4, y + T * 1.1); ctx.fill();
      ctx.fillStyle = '#ffffff'; rr(ctx, x - T * 1.7, y - T * 0.25, T * 3.4, T * 0.35, T * 0.17); ctx.fill();
      dot(ctx, x - T * 0.5, y - T * 0.6, T * 0.4, '#ff9ccb');
    }
    for (let layer = 0; layer < 2; layer++) {
      const sp = layer ? 0.4 : 0.18, base = groundY - T * (layer ? 1.2 : 3.6), step = layer ? 230 : 320;
      const off = camPx * sp + S.t * (layer ? 6 : 3);
      for (let x = -wrapX(off, step) - step; x < W + step; x += step) {
        const k = Math.round((x + off) / step), r = T * (1 + (hash(k, layer) % 4) * 0.25);
        puffCloud(x, base, r, layer ? '#fdf2fb' : '#f6dff0', layer ? '#ead9f2' : null);
      }
    }
  } else {
    ctx.fillStyle = rad(ctx, W * 0.7, groundY, T, T * 10, ['rgba(255,140,60,0.35)', 'rgba(255,140,60,0)']);
    ctx.fillRect(0, 0, W, H);
    const off = camPx * 0.15;
    for (let x = -wrapX(off, 560) - 560; x < W + 560; x += 560) {
      const k = Math.round((x + off) / 560), h = T * (5.5 + (hash(k, 4) % 3));
      const top = groundY - h;
      ctx.fillStyle = th.far;
      ctx.beginPath(); ctx.moveTo(x, groundY); ctx.lineTo(x + 230, top); ctx.lineTo(x + 280, top); ctx.lineTo(x + 510, groundY); ctx.fill();
      ctx.strokeStyle = 'rgba(255,110,40,0.7)'; ctx.lineWidth = T * 0.12;
      ctx.beginPath(); ctx.moveTo(x + 255, top); ctx.quadraticCurveTo(x + 300, top + h * 0.4, x + 330, groundY); ctx.stroke();
      ctx.fillStyle = rad(ctx, x + 255, top, 0, T * 1.4, ['rgba(255,170,60,0.8)', 'rgba(255,110,40,0)']);
      ctx.fillRect(x + 255 - T * 1.4, top - T * 1.4, T * 2.8, T * 2.8);
      if (!reduceMotion) for (let i = 0; i < 4; i++) {
        const tt = (S.t * 0.25 + i * 0.25 + k * 0.1) % 1;
        dot(ctx, x + 255 + Math.sin(tt * 6 + i) * T * 0.6, top - tt * T * 4, T * (0.4 + tt * 0.9), 'rgba(60,30,35,' + (0.35 * (1 - tt)).toFixed(3) + ')');
      }
    }
    ridge(camPx * 0.35, groundY - T * 2.2, T * 0.7, 0.01, th.mid, 5);
    ridge(camPx * 0.55 + 100, groundY - T * 1.1, T * 0.4, 0.016, th.midDark, 6);
    for (let i = 0; i < 34; i++) {
      const x = wrapX(((hash(i, 7) % 1000) / 1000) * (W + 100) - camPx * 0.3, W + 100) - 50;
      const y = H - ((S.t * (18 + (i % 5) * 9) + (hash(i, 8) % 1000)) % (H + 40));
      dot(ctx, x + Math.sin(S.t + i) * 10, y, 1.4 + (i % 3) * 0.8, 'rgba(255,' + (140 + (i % 4) * 25) + ',60,0.8)');
    }
  }
}

/* ---------- The stage itself ---------- */
function isGroundLike(ch) { return ch === '#' || ch === 'X' || ch === '='; }

function drawTiles(s) {
  const lv = s.lv, th = THEMES[lv.theme], { T, W } = L, pics = Tiles.get(lv.theme);
  const c0 = Math.max(0, Math.floor(S.cam) - 1), c1 = Math.min(lv.w - 1, Math.floor(S.cam + W / T) + 1);
  const at = (c, r) => (r < 0 || r >= E.ROWS || c < 0 || c >= lv.w ? '.' : lv.tiles[r][c]);
  // lava and water light up what is above them
  for (let r = 0; r < E.ROWS; r++) {
    let runStart = -1;
    for (let c = c0; c <= c1 + 1; c++) {
      const surf = c <= c1 && lv.tiles[r][c] === 'W' && at(c, r - 1) !== 'W';
      if (surf && runStart < 0) runStart = c;
      if (!surf && runStart >= 0) {
        const y = r * T + T * 0.35, ember = lv.theme === 'ember';
        ctx.fillStyle = lin(ctx, 0, y - T * 2.5, 0, y, [ember ? 'rgba(255,140,40,0)' : 'rgba(120,200,255,0)', ember ? 'rgba(255,140,40,0.32)' : 'rgba(120,200,255,0.12)']);
        ctx.fillRect(runStart * T, y - T * 2.5, (c - runStart) * T, T * 2.5);
        runStart = -1;
      }
    }
  }
  for (let r = 0; r < E.ROWS; r++) {
    for (let c = c0; c <= c1; c++) {
      const ch = lv.tiles[r][c];
      if (ch === '.') continue;
      const x = c * T, y = r * T, v = hash(c, r) % 4;
      if (ch === '#') {
        const open = !isGroundLike(at(c, r - 1));
        if (open) ctx.drawImage(pics.top[v], x, y - T * 0.4, T + 0.5, T * 1.4 + 0.5);
        else ctx.drawImage(pics.fill[v], x, y, T + 0.5, T + 0.5);
        const from = open ? T * 0.3 : 0;
        if (c > 0 && !isGroundLike(at(c - 1, r))) { ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x, y + from, T * 0.08, T - from); }
        if (c < lv.w - 1 && !isGroundLike(at(c + 1, r))) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x + T * 0.92, y + from, T * 0.08, T - from); }
        if (r < E.ROWS - 1 && !isGroundLike(at(c, r + 1))) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x, y + T * 0.9, T, T * 0.1); }
      } else if (ch === '=') {
        ctx.drawImage(pics.block, x, y, T, T);
      } else if (ch === 'X') {
        const k = s.crumble[c + ',' + r];
        if (k && k.gone) continue;
        const dx = k ? Math.sin(S.t * 60 + c) * T * 0.06 : 0;
        ctx.drawImage(pics.crumble, x + dx, y, T, T);
      } else if (ch === '-') {
        ctx.drawImage(pics.cloud, x - T * 0.05, y - T * 0.05, T * 1.1, T * 0.8);
      } else if (ch === '^') {
        ctx.drawImage(pics.thorn, x, y, T, T);
      } else if (ch === 'W') {
        const surface = at(c, r - 1) !== 'W';
        const top = surface ? y + T * 0.35 : y;
        const wave = (k) => top + Math.sin(S.t * 3 + (c * 8 + k) * 0.7) * T * 0.06;
        ctx.fillStyle = lin(ctx, 0, top, 0, y + T, th.liquid);
        ctx.beginPath();
        ctx.moveTo(x, y + T + 0.6);
        if (surface) for (let k = 0; k <= 8; k++) ctx.lineTo(x + (k / 8) * T, wave(k));
        else { ctx.lineTo(x, y); ctx.lineTo(x + T + 0.6, y); }
        ctx.lineTo(x + T + 0.6, y + T + 0.6);
        ctx.closePath();
        ctx.fill();
        if (surface) {
          ctx.strokeStyle = th.liquidTop; ctx.lineWidth = Math.max(1.5, T * 0.05);
          ctx.beginPath();
          for (let k = 0; k <= 8; k++) ctx.lineTo(x + (k / 8) * T, wave(k));
          ctx.stroke();
          const bt = (S.t * 0.8 + (hash(c, 9) % 100) / 100) % 1;
          dot(ctx, x + T * (0.2 + (hash(c, 4) % 60) / 100), top + T * 0.55 - bt * T * 0.5, T * 0.05 * (1 - bt), th.liquidTop);
          if (lv.theme === 'ember' && hash(c, Math.floor(S.t * 1.5)) % 7 === 0) dot(ctx, x + T * 0.5, top - T * ((S.t * 1.5) % 1) * 0.8, T * 0.07, '#ff9a3c');
        }
      }
    }
  }
}

function groundBelow(s, x, y) {
  const c = Math.floor(x);
  for (let r = Math.max(0, Math.floor(y)); r < E.ROWS; r++) {
    if (E.isSolid(s, c, r) || E.tileAt(s, c, r) === '-') return r;
  }
  return -1;
}
function shadow(s, x, y, w) {
  const r = groundBelow(s, x, y);
  if (r < 0) return;
  const d = r - y, T = L.T;
  if (d > 6) return;
  const k = 1 - d / 6;
  oval(ctx, x * T, r * T + T * 0.02, w * T * 0.5 * (0.5 + 0.5 * k), T * 0.09 * (0.5 + 0.5 * k), 0, 'rgba(0,0,0,' + (0.25 * k).toFixed(3) + ')');
}

function drawMovers(s) {
  const T = L.T, th = THEMES[s.lv.theme];
  for (const m of s.lv.movers) {
    const pos = E.moverPos(m, s.t), x = pos.x * T, y = pos.y * T, w = E.MOVER_W * T, h = E.MOVER_H * T;
    if (m.axis === 'y') {
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = Math.max(2, T * 0.05);
      ctx.setLineDash([T * 0.12, T * 0.1]);
      ctx.beginPath(); ctx.moveTo(x + w * 0.2, 0); ctx.lineTo(x + w * 0.2, y); ctx.moveTo(x + w * 0.8, 0); ctx.lineTo(x + w * 0.8, y); ctx.stroke();
      ctx.setLineDash([]);
    }
    rr(ctx, x + 3, y + 5, w, h, h * 0.45); ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fill();
    rr(ctx, x, y, w, h, h * 0.45); ctx.fillStyle = th.blockDark; ctx.fill();
    rr(ctx, x, y, w, h * 0.72, h * 0.4); ctx.fillStyle = lin(ctx, 0, y, 0, y + h * 0.72, [th.blockLight, th.block]); ctx.fill();
    for (const bx of [0.12, 0.88]) dot(ctx, x + w * bx, y + h * 0.38, h * 0.13, th.blockDark);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    const ax = x + w / 2, ay = y + h * 0.38, a = h * 0.22;
    for (const d of [-1, 1]) {
      ctx.beginPath();
      if (m.axis === 'x') { ctx.moveTo(ax + d * a * 3.4, ay); ctx.lineTo(ax + d * a * 1.6, ay - a); ctx.lineTo(ax + d * a * 1.6, ay + a); }
      else { const cx = ax + d * a * 2.4; ctx.moveTo(cx, ay + d * a); ctx.lineTo(cx - a, ay - d * a * 0.7); ctx.lineTo(cx + a, ay - d * a * 0.7); }
      ctx.fill();
    }
  }
}

function drawSprings(s) {
  const T = L.T;
  s.lv.springs.forEach((sp, i) => {
    const a = S.springAnim[i] || 0;
    const x = sp.x * T, base = (sp.y + 1) * T, squeeze = Math.sin(a * Math.PI) * 0.35;
    const top = base - T * (0.58 - squeeze * 0.4) - (a > 0 ? T * 0.15 * a : 0);
    ctx.strokeStyle = '#6f7a8c'; ctx.lineWidth = Math.max(2, T * 0.09); ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let k = 0; k <= 5; k++) ctx.lineTo(x + T * (k % 2 ? 0.78 : 0.22), base - (base - top) * (k / 5));
    ctx.stroke();
    ctx.strokeStyle = '#c3cad6'; ctx.lineWidth = Math.max(1, T * 0.03);
    ctx.stroke();
    rr(ctx, x + T * 0.1, base - T * 0.14, T * 0.8, T * 0.14, T * 0.06); ctx.fillStyle = '#4c5566'; ctx.fill();
    rr(ctx, x + T * 0.02, top - T * 0.2, T * 0.96, T * 0.24, T * 0.12); ctx.fillStyle = lin(ctx, 0, top - T * 0.2, 0, top + T * 0.04, ['#ff8a98', '#e0334f']); ctx.fill();
    rr(ctx, x + T * 0.14, top - T * 0.16, T * 0.4, T * 0.06, T * 0.03); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
  });
}

function itemRing(c, x, y, r, t, glow) {
  const pulse = 1 + 0.08 * Math.sin(t * 4 + x * 0.05);
  c.fillStyle = rad(c, x, y, r * 0.4, r * 1.7 * pulse, ['rgba(16,24,44,0.42)', 'rgba(16,24,44,0.28)', 'rgba(16,24,44,0)']);
  c.beginPath(); c.arc(x, y, r * 1.7 * pulse, 0, Math.PI * 2); c.fill();
  c.fillStyle = rad(c, x, y, r * 0.8, r * 2.3 * pulse, [glow, 'rgba(255,255,255,0)']);
  c.beginPath(); c.arc(x, y, r * 2.3 * pulse, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = Math.max(1.5, r * 0.13);
  c.beginPath(); c.arc(x, y, r * 1.35 * pulse, 0, Math.PI * 2); c.stroke();
}

function drawSeed(c, x, y, r, t, still) {
  const bob = still ? 0 : Math.sin(t * 3 + x) * r * 0.25;
  const sx = still ? 1 : 0.72 + 0.28 * Math.abs(Math.cos(t * 2.2 + x * 0.3));
  if (!still) itemRing(c, x, y + bob, r, t, 'rgba(255,226,90,0.55)');
  c.save();
  c.translate(x, y + bob);
  c.scale(sx, 1);
  c.fillStyle = lin(c, 0, -r, 0, r, ['#fff1a0', '#ffc928', '#e89a10']);
  c.beginPath();
  c.moveTo(0, -r);
  c.quadraticCurveTo(r * 0.95, 0, 0, r * 0.95);
  c.quadraticCurveTo(-r * 0.95, 0, 0, -r);
  c.fill();
  c.strokeStyle = '#7a4200'; c.lineWidth = Math.max(1.5, r * 0.16); c.stroke();
  oval(c, -r * 0.2, -r * 0.18, r * 0.16, r * 0.28, -0.3, 'rgba(255,255,255,0.75)');
  oval(c, r * 0.32, -r * 0.95, r * 0.34, r * 0.15, -0.6, '#5ccf4a');
  c.restore();
}

function drawGem(c, x, y, r, t, still) {
  const bob = still ? 0 : Math.sin(t * 2 + x) * r * 0.2, sx = still ? 1 : 0.7 + 0.3 * Math.abs(Math.cos(t * 1.6 + x));
  c.save();
  if (!still) {
    c.globalAlpha = 0.25 + 0.1 * Math.sin(t * 3);
    c.fillStyle = lin(c, 0, y - r * 8, 0, y, ['rgba(150,250,255,0)', 'rgba(150,250,255,0.5)']);
    c.fillRect(x - r * 0.45, y - r * 8, r * 0.9, r * 8);
    c.globalAlpha = 1;
  }
  if (!still) itemRing(c, x, y + bob, r, t, 'rgba(130,240,255,0.65)');
  c.translate(x, y + bob);
  c.scale(sx, 1);
  c.fillStyle = lin(c, -r, -r, r, r, ['#e9ffff', '#6ff0ff', '#2a7bff', '#7a4dff']);
  c.beginPath(); GEM_PTS.forEach(([px, py]) => c.lineTo(px * r, py * r)); c.closePath(); c.fill();
  c.strokeStyle = '#142a78'; c.lineWidth = Math.max(1.5, r * 0.14); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = Math.max(1, r * 0.06);
  c.beginPath(); c.moveTo(-0.75 * r, -0.35 * r); c.lineTo(0.75 * r, -0.35 * r); c.moveTo(0, -r); c.lineTo(-0.3 * r, -0.35 * r); c.lineTo(0, r); c.lineTo(0.3 * r, -0.35 * r); c.lineTo(0, -r); c.stroke();
  c.restore();
  if (!still && !reduceMotion && Math.sin(t * 5 + x * 3) > 0.95) star(c, x + r * 0.6, y + bob - r * 0.8, r * 0.35, '#ffffff');
}

function drawBerry(x, y, r, t) {
  const bob = Math.sin(t * 2.5 + x) * r * 0.2;
  itemRing(ctx, x, y + bob, r, t, 'rgba(255,110,130,0.55)');
  ctx.fillStyle = lin(ctx, 0, y + bob - r, 0, y + bob + r, ['#ff8a9c', '#e02b4b']);
  ctx.beginPath();
  ctx.moveTo(x, y + bob + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.3, y + bob - r * 0.1, x - r * 0.6, y + bob - r * 1.1, x, y + bob - r * 0.4);
  ctx.bezierCurveTo(x + r * 0.6, y + bob - r * 1.1, x + r * 1.3, y + bob - r * 0.1, x, y + bob + r * 0.9);
  ctx.fill();
  ctx.strokeStyle = '#6a0a1e'; ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.stroke();
  dot(ctx, x - r * 0.35, y + bob - r * 0.3, r * 0.18, 'rgba(255,255,255,0.7)');
  oval(ctx, x + r * 0.2, y + bob - r * 0.85, r * 0.35, r * 0.14, -0.5, '#3fa63a');
}

function drawPower(x, y, r, t) {
  const pulse = 1 + 0.1 * Math.sin(t * 6), by = y + Math.sin(t * 2.5) * r * 0.15;
  itemRing(ctx, x, by, r * 1.1, t, 'rgba(255,230,90,0.6)');
  ctx.save();
  ctx.translate(x, by);
  ctx.fillStyle = rad(ctx, 0, 0, 0, r * 2.6, ['rgba(255,230,90,0.6)', 'rgba(255,230,90,0)']);
  ctx.fillRect(-r * 2.6, -r * 2.6, r * 5.2, r * 5.2);
  ctx.rotate(t * 1.5);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    oval(ctx, r * 0.75 * pulse, 0, r * 0.56, r * 0.28, 0, '#8a4a00');
    oval(ctx, r * 0.75 * pulse, 0, r * 0.5, r * 0.22, 0, i % 2 ? '#ffb02e' : '#ffe34d');
  }
  ctx.restore();
  dot(ctx, x, by, r * 0.54, '#8a3a00');
  dot(ctx, x, by, r * 0.48, '#ff7a1f');
  dot(ctx, x - r * 0.12, by - r * 0.12, r * 0.18, '#ffd27a');
}

function drawPickups(s) {
  const T = L.T, lv = s.lv, minX = S.cam - 2, maxX = S.cam + L.W / T + 2;
  lv.seeds.forEach((sd, i) => { if (!s.seedsTaken[i] && sd.x > minX && sd.x < maxX) drawSeed(ctx, sd.x * T, sd.y * T, T * 0.31, S.t); });
  lv.gems.forEach((g, i) => { if (!s.gemsTaken[i] && g.x > minX && g.x < maxX) drawGem(ctx, g.x * T, g.y * T, T * 0.34, S.t); });
  lv.berries.forEach((b, i) => { if (!s.berriesTaken[i] && b.x > minX && b.x < maxX) drawBerry(b.x * T, b.y * T, T * 0.3, S.t); });
  lv.powers.forEach((p, i) => { if (!s.powersTaken[i] && p.x > minX && p.x < maxX) drawPower(p.x * T, p.y * T, T * 0.36, S.t); });
}

function drawFlower(cx, cy, r, open, colorA, colorB, t) {
  const n = 10;
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * 0.4 + layer * 0.31;
      const d = r * (0.4 + 0.6 * open) * (layer ? 0.55 : 0.75);
      const pr = r * (layer ? 0.34 : 0.46) * (0.5 + open * 0.5);
      ctx.fillStyle = layer ? colorB : colorA;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, pr, pr * 0.5, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  dot(ctx, cx, cy, r * 0.36, '#ffb02e');
  dot(ctx, cx, cy, r * 0.28, '#ffd23f');
  for (let i = 0; i < 6; i++) dot(ctx, cx + Math.cos(i) * r * 0.16, cy + Math.sin(i) * r * 0.16, r * 0.035, '#c47a00');
  dot(ctx, cx - r * 0.1, cy - r * 0.12, r * 0.08, '#fff3a8');
}

function drawCheckpoints(s) {
  const T = L.T;
  s.lv.checkpoints.forEach((cp, i) => {
    const reached = s.checkpoint >= i;
    const x = cp.x * T, base = cp.y * T, top = base - T * 1.6, sway = Math.sin(S.t * 2 + i) * T * 0.05;
    if (reached) { ctx.fillStyle = rad(ctx, x, top, 0, T * 1.2, ['rgba(255,170,220,0.5)', 'rgba(255,170,220,0)']); ctx.fillRect(x - T * 1.2, top - T * 1.2, T * 2.4, T * 2.4); }
    ctx.strokeStyle = '#2f8f3a'; ctx.lineWidth = Math.max(2, T * 0.1); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, base); ctx.quadraticCurveTo(x - T * 0.2, base - T * 0.8, x + sway, top); ctx.stroke();
    oval(ctx, x - T * 0.22, base - T * 0.55, T * 0.25, T * 0.1, 0.5, '#5ccf4a');
    oval(ctx, x + T * 0.2, base - T * 0.9, T * 0.22, T * 0.09, -0.5, '#5ccf4a');
    if (reached) drawFlower(x + sway, top, T * 0.5, 1, '#ff8fc7', '#ffc2e1', S.t * 0.5);
    else {
      oval(ctx, x + sway, top, T * 0.17, T * 0.28, 0, '#7ad66a');
      oval(ctx, x + sway, top - T * 0.2, T * 0.1, T * 0.1, 0, '#ff8fc7');
    }
  });
}

function drawGoal(s) {
  const T = L.T, g = s.lv.goal, x = (g.x + 0.5) * T, base = (g.y + 1) * T;
  const locked = E.bossAlive(s);
  const open = s.phase === 'won' ? Math.min(1, (S.ending ? S.ending.t : 0) * 1.5 + 0.35) : locked ? 0.05 : 0.4 + 0.08 * Math.sin(S.t * 2);
  const fy = base - T * 2.9;
  if (!locked) {
    ctx.save(); ctx.translate(x, fy); ctx.rotate(S.t * 0.3);
    ctx.fillStyle = 'rgba(255,240,170,' + (0.12 + open * 0.15).toFixed(3) + ')';
    for (let i = 0; i < 10; i++) { ctx.rotate(Math.PI / 5); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(T * 3.2, -T * 0.4); ctx.lineTo(T * 3.2, T * 0.4); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = rad(ctx, x, fy, 0, T * 2.2, ['rgba(255,230,140,0.55)', 'rgba(255,230,140,0)']);
    ctx.fillRect(x - T * 2.2, fy - T * 2.2, T * 4.4, T * 4.4);
  }
  ctx.strokeStyle = '#2f8f3a'; ctx.lineWidth = Math.max(3, T * 0.18); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, base); ctx.bezierCurveTo(x + T * 0.35, base - T, x - T * 0.35, base - T * 1.8, x, fy); ctx.stroke();
  ctx.strokeStyle = '#4fbf4a'; ctx.lineWidth = Math.max(1, T * 0.06);
  ctx.stroke();
  oval(ctx, x - T * 0.4, base - T * 0.9, T * 0.45, T * 0.17, 0.6, '#5ccf4a');
  oval(ctx, x + T * 0.4, base - T * 1.6, T * 0.45, T * 0.17, -0.6, '#5ccf4a');
  if (locked) {
    oval(ctx, x, fy, T * 0.5, T * 0.75, 0, '#3fa63a');
    ctx.strokeStyle = '#7a1f3d'; ctx.lineWidth = Math.max(2, T * 0.08);
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(x - T * 0.55, fy + i * T * 0.3); ctx.lineTo(x + T * 0.55, fy + i * T * 0.3 + T * 0.1); ctx.stroke(); }
    ctx.fillStyle = '#7a1f3d';
    for (let i = 0; i < 6; i++) { const tx = x - T * 0.5 + i * T * 0.2, ty = fy + ((i % 3) - 1) * T * 0.3; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + T * 0.06, ty - T * 0.14); ctx.lineTo(tx + T * 0.12, ty); ctx.fill(); }
  } else drawFlower(x, fy, T * 1.05, open, '#ff6fa8', '#ffb3d1', S.t * 0.3);
}

/* ---------- Bugs ---------- */
const BUG = { shell: ['#c69bff', '#8a4fd6', '#5a2aa0'], line: '#2a1150', spot: '#e6d2ff' };
const KING = { shell: ['#ff8aa6', '#d13f66', '#7a1f3d'], line: '#3a0a1c', spot: '#ffd0dc' };
function drawBug(e, T, scale, palette) {
  const sc = scale || 1, P = palette || BUG;
  const x = e.x * T, y = e.y * T, w = e.w * T, h = e.h * T, cx = x + w / 2;
  if (!e.alive) {
    const a = clamp(e.deadT / 0.5, 0, 1);
    if (a <= 0) return;
    ctx.globalAlpha = a;
    oval(ctx, cx, y + h * 0.88, w * 0.55, h * 0.13, 0, P.shell[1]);
    ctx.globalAlpha = 1;
    return;
  }
  const f = e.dir > 0 ? 1 : -1, step = Math.sin(S.t * 14 + e.ph) * T * 0.05 * sc;
  ctx.strokeStyle = P.line; ctx.lineWidth = Math.max(1.5, T * 0.06 * sc); ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const lx = x + w * (0.25 + k * 0.25), off = k % 2 ? step : -step;
    ctx.beginPath(); ctx.moveTo(lx, y + h * 0.7); ctx.lineTo(lx + off - T * 0.06 * sc, y + h); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(cx, y + h * 0.66, w / 2, h * 0.58, 0, Math.PI, 0); ctx.closePath();
  ctx.fillStyle = lin(ctx, 0, y, 0, y + h * 0.7, P.shell); ctx.fill();
  ctx.strokeStyle = P.line; ctx.lineWidth = Math.max(1.5, T * 0.05 * sc); ctx.stroke();
  rr(ctx, x - T * 0.02, y + h * 0.6, w + T * 0.04, h * 0.18, h * 0.09); ctx.fillStyle = P.shell[2]; ctx.fill(); ctx.stroke();
  oval(ctx, cx - w * 0.15, y + h * 0.25, w * 0.18, h * 0.1, -0.4, 'rgba(255,255,255,0.45)');
  dot(ctx, x + w * 0.3, y + h * 0.42, T * 0.07 * sc, P.spot);
  dot(ctx, x + w * 0.62, y + h * 0.3, T * 0.06 * sc, P.spot);
  ctx.beginPath(); ctx.moveTo(cx + f * w * 0.25, y + h * 0.2); ctx.quadraticCurveTo(cx + f * w * 0.4, y - h * 0.15, cx + f * w * 0.55, y - h * 0.05); ctx.stroke();
  dot(ctx, cx + f * w * 0.55, y - h * 0.05, T * 0.05 * sc, P.shell[1]);
  const ex = cx + f * w * 0.2, ey = y + h * 0.46, er = T * 0.11 * sc;
  for (const d of [-1, 1]) {
    dot(ctx, ex + d * er * 1.05, ey, er, '#ffffff');
    dot(ctx, ex + d * er * 1.05 + f * er * 0.3, ey + er * 0.15, er * 0.5, '#1d1030');
  }
  ctx.strokeStyle = '#1d1030'; ctx.lineWidth = Math.max(1.5, T * 0.05 * sc);
  ctx.beginPath();
  ctx.moveTo(ex - er * 2.1, ey - er * 1.5); ctx.lineTo(ex - er * 0.3, ey - er * 0.85);
  ctx.moveTo(ex + er * 2.1, ey - er * 1.5); ctx.lineTo(ex + er * 0.3, ey - er * 0.85);
  ctx.stroke();
}

function drawPuff(e, T) {
  const cx = (e.x + e.w / 2) * T, cy = (e.y + e.h / 2) * T;
  if (!e.alive) {
    const a = clamp(e.deadT / 0.5, 0, 1);
    if (a <= 0) return;
    ctx.globalAlpha = a;
    for (let k = 0; k < 6; k++) dot(ctx, cx + Math.cos(k) * T * 0.45 * (1.5 - a), cy + Math.sin(k * 2) * T * 0.35 * (1.5 - a), T * 0.15, '#cfd8ee');
    ctx.globalAlpha = 1;
    return;
  }
  const flap = Math.sin(S.t * 18 + e.ph) * 0.7;
  for (const side of [-1, 1]) {
    ctx.save(); ctx.translate(cx + side * T * 0.36, cy - T * 0.08); ctx.rotate(side * (0.3 + flap));
    oval(ctx, side * T * 0.18, 0, T * 0.28, T * 0.13, 0, '#ffffff');
    ctx.strokeStyle = '#8a98c2'; ctx.lineWidth = Math.max(1, T * 0.03); ctx.beginPath(); ctx.ellipse(side * T * 0.18, 0, T * 0.28, T * 0.13, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  const parts = [[-0.2, 0.08, 0.26], [0.2, 0.08, 0.26], [0, -0.1, 0.32]];
  for (const [dx, dy, r] of parts) dot(ctx, cx + dx * T, cy + dy * T, (r + 0.035) * T, '#6c7aa6');
  for (const [dx, dy, r] of parts) { ctx.fillStyle = rad(ctx, cx + dx * T - T * 0.08, cy + dy * T - T * 0.1, 0, r * T * 1.3, ['#ffffff', '#c3cdea', '#97a6d0']); ctx.beginPath(); ctx.arc(cx + dx * T, cy + dy * T, r * T, 0, Math.PI * 2); ctx.fill(); }
  for (const d of [-1, 1]) {
    dot(ctx, cx + d * T * 0.11, cy - T * 0.05, T * 0.09, '#ffffff');
    dot(ctx, cx + d * T * 0.11, cy - T * 0.03, T * 0.048, '#1d2440');
  }
  ctx.strokeStyle = '#1d2440'; ctx.lineWidth = Math.max(1.5, T * 0.04);
  ctx.beginPath();
  ctx.moveTo(cx - T * 0.22, cy - T * 0.2); ctx.lineTo(cx - T * 0.04, cy - T * 0.13);
  ctx.moveTo(cx + T * 0.22, cy - T * 0.2); ctx.lineTo(cx + T * 0.04, cy - T * 0.13);
  ctx.stroke();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath(); ctx.moveTo(cx - T * 0.06, cy + T * 0.06); ctx.lineTo(cx + T * 0.06, cy + T * 0.06); ctx.lineTo(cx, cy + T * 0.16); ctx.fill();
}

function drawBoss(e, T) {
  if (!e.alive) {
    const a = clamp(e.deadT / 1.2, 0, 1);
    if (a <= 0) return;
    ctx.globalAlpha = a;
    drawBug({ x: e.x, y: e.y + e.h * (1 - a) * 0.5, w: e.w, h: e.h * (0.5 + a * 0.5), alive: true, dir: e.dir, ph: 0 }, T, e.w / 0.9, KING);
    ctx.globalAlpha = 1;
    return;
  }
  if (e.hitT > 0 && Math.floor(e.hitT * 12) % 2 === 0) ctx.globalAlpha = 0.45;
  drawBug(e, T, e.w / 0.9, KING);
  const x = e.x * T, y = e.y * T, w = e.w * T;
  ctx.fillStyle = '#ffe9a8'; ctx.strokeStyle = KING.line; ctx.lineWidth = Math.max(1.5, T * 0.05);
  for (const d of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(x + w / 2 + d * w * 0.18, y + T * 0.2); ctx.quadraticCurveTo(x + w / 2 + d * w * 0.38, y - T * 0.2, x + w / 2 + d * w * 0.3, y - T * 0.45); ctx.quadraticCurveTo(x + w / 2 + d * w * 0.2, y - T * 0.1, x + w / 2 + d * w * 0.06, y + T * 0.25); ctx.fill(); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < e.maxHp; i++) {
    const hx = x + w / 2 + (i - (e.maxHp - 1) / 2) * T * 0.4, hy = y - T * 0.75;
    dot(ctx, hx, hy, T * 0.14, 'rgba(0,0,0,0.35)');
    dot(ctx, hx, hy, T * 0.1, i < e.hp ? '#ff4f6a' : 'rgba(255,255,255,0.25)');
  }
}

function drawEnemies(s) {
  const T = L.T, minX = S.cam - 3, maxX = S.cam + L.W / T + 3;
  for (const e of s.enemies) {
    if (e.x < minX || e.x > maxX) continue;
    if (e.alive) shadow(s, e.x + e.w / 2, e.y + e.h, e.w);
    if (e.kind === 'bug') drawBug(e, T);
    else if (e.kind === 'boss') drawBoss(e, T);
    else drawPuff(e, T);
  }
}

/* ---------- Pip: a round mint leaf sprite with a sprout on top and a red scarf ---------- */
function drawPip(s) {
  const p = s.p, T = L.T;
  if (s.phase === 'respawn' || p.x < -5) return;
  const blinkHurt = p.hurtT > 0 && Math.floor(p.hurtT * 10) % 2 === 0 && s.phase === 'play';
  const speed = Math.abs(p.vx) / E.PHYS.run;
  let sx = 1, sy = 1;
  if (!p.ground && !p.gliding) { const k = clamp(-p.vy / 25, -0.2, 0.25); sx = 1 - k; sy = 1 + k; }
  if (S.squash > 0) { sx += S.squash * 0.35; sy -= S.squash * 0.3; }
  const cx = (p.x + p.w / 2) * T, feet = (p.y + p.h) * T, r = T * 0.42;
  const runPh = S.t * 18;
  const bounce = p.ground ? Math.abs(Math.sin(runPh)) * speed * T * 0.06 : 0;
  const cy = feet - r * sy - T * 0.1 - bounce;
  const f = p.facing, won = s.phase === 'won';
  shadow(s, p.x + p.w / 2, p.y + p.h, 0.8);
  ctx.save();
  if (blinkHurt) ctx.globalAlpha = 0.35;
  const powered = s.powerT > 0;
  if (powered) {
    const hue = (S.t * 360) % 360;
    ctx.fillStyle = rad(ctx, cx, cy, r * 0.5, r * 2.2, ['hsla(' + hue + ',100%,70%,0.6)', 'hsla(' + ((hue + 60) % 360) + ',100%,70%,0)']);
    ctx.fillRect(cx - r * 2.2, cy - r * 2.2, r * 4.4, r * 4.4);
  }
  if (p.gliding) { ctx.translate(cx, cy); ctx.rotate(f * 0.08); ctx.translate(-cx, -cy); }
  // scarf, waving behind Pip
  const neckX = cx - f * r * 0.15, neckY = cy + r * 0.32;
  ctx.strokeStyle = '#d8344c'; ctx.lineCap = 'round';
  let px = neckX, py = neckY;
  for (let i = 1; i <= 6; i++) {
    const nx = neckX - f * i * T * (0.1 + speed * 0.06) - p.vx * i * T * 0.004;
    const ny = neckY + Math.sin(S.t * 11 - i * 0.9) * T * 0.035 * i * 0.6 + i * T * (0.03 - speed * 0.02) - p.vy * i * T * 0.006;
    ctx.lineWidth = Math.max(2, T * (0.16 - i * 0.015));
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(nx, ny); ctx.stroke();
    px = nx; py = ny;
  }
  // feet
  const legA = p.ground ? Math.sin(runPh) * speed : p.vy < 0 ? 0.6 : -0.4;
  for (const [d, ph] of [[-1, legA], [1, -legA]]) {
    const fx = cx + d * r * 0.36 + ph * T * 0.13, fy = feet - T * 0.07 - (p.ground ? Math.max(0, ph) * T * 0.06 : T * 0.04);
    oval(ctx, fx, fy, T * 0.16, T * 0.09, 0, '#1f7d5e');
    oval(ctx, fx - T * 0.03, fy - T * 0.02, T * 0.08, T * 0.035, 0, 'rgba(255,255,255,0.25)');
  }
  // arms
  const armUp = p.gliding || won;
  for (const d of [-1, 1]) {
    const swing = p.ground ? -Math.sin(runPh) * speed * d * 0.6 : 0;
    const ax = cx + d * r * sx * 0.95, ay = cy + r * 0.2 + (armUp ? -r * 0.7 : swing * T * 0.1);
    oval(ctx, ax, ay, T * 0.1, T * 0.16, d * (armUp ? -0.6 : 0.4) + swing, '#2fbf8c');
  }
  // body
  ctx.beginPath(); ctx.ellipse(cx, cy, r * sx, r * sy, 0, 0, Math.PI * 2);
  ctx.fillStyle = rad(ctx, cx - r * 0.35, cy - r * 0.45, r * 0.1, r * 1.3, powered ? ['#fffbd0', '#7ff0c4', '#20a57a'] : ['#b6ffe4', '#45d9a5', '#1f9e75']);
  ctx.fill();
  ctx.strokeStyle = '#0f5a45'; ctx.lineWidth = Math.max(1.5, T * 0.05); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(cx + f * r * 0.1, cy + r * sy * 0.32, r * sx * 0.55, r * sy * 0.45, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e8fff6'; ctx.fill();
  rr(ctx, cx - r * sx * 0.9, cy + r * sy * 0.14, r * sx * 1.8, r * 0.3, r * 0.15); ctx.fillStyle = lin(ctx, 0, cy, 0, cy + r * 0.45, ['#ff7a8a', '#e0334f']); ctx.fill();
  ctx.strokeStyle = '#8a1028'; ctx.lineWidth = Math.max(1, T * 0.03); ctx.stroke();
  // sprout: sways, or spins like a little propeller while gliding
  const hx = cx, hy = cy - r * sy + T * 0.02;
  ctx.strokeStyle = '#2f8f3a'; ctx.lineWidth = Math.max(2, T * 0.06);
  if (p.gliding) {
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx, hy - T * 0.26); ctx.stroke();
    const a = S.t * 26;
    for (const k of [0, Math.PI]) {
      const c = Math.cos(a + k);
      oval(ctx, hx + c * T * 0.24, hy - T * 0.3, Math.abs(c) * T * 0.26 + T * 0.03, T * 0.08, 0, c > 0 ? '#6fdc4f' : '#4fbf3f');
    }
    dot(ctx, hx, hy - T * 0.3, T * 0.05, '#2f8f3a');
  } else {
    const sway = Math.sin(S.t * 4) * 0.25 - p.vx * 0.03;
    const tx = hx + Math.sin(sway) * T * 0.22, ty = hy - T * 0.2;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(hx, hy - T * 0.1, tx, ty); ctx.stroke();
    oval(ctx, tx + T * 0.14, ty - T * 0.06, T * 0.19, T * 0.085, -0.5 + sway, '#6fdc4f');
    oval(ctx, tx - T * 0.12, ty - T * 0.02, T * 0.15, T * 0.07, 0.6 + sway, '#4fbf3f');
  }
  // face
  const ex = cx + f * r * 0.28, ey = cy - r * sy * 0.15;
  const blink = (S.t % 3.4) < 0.12;
  ctx.strokeStyle = '#0f2a3a'; ctx.lineWidth = Math.max(2, T * 0.05);
  if (won) {
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(ex + d * r * 0.27, ey + T * 0.02, T * 0.07, Math.PI, 0); ctx.stroke(); }
  } else if (p.hurtT > E.HURT_TIME - 0.4) {
    for (const d of [-1, 1]) { const qx = ex + d * r * 0.27; ctx.beginPath(); ctx.moveTo(qx - T * 0.06, ey - T * 0.06); ctx.lineTo(qx + T * 0.06, ey + T * 0.06); ctx.moveTo(qx + T * 0.06, ey - T * 0.06); ctx.lineTo(qx - T * 0.06, ey + T * 0.06); ctx.stroke(); }
  } else {
    for (const d of [-1, 1]) {
      const qx = ex + d * r * 0.27;
      if (blink) { ctx.strokeStyle = '#0f2a3a'; ctx.lineWidth = Math.max(2, T * 0.045); ctx.beginPath(); ctx.moveTo(qx - T * 0.07, ey); ctx.lineTo(qx + T * 0.07, ey); ctx.stroke(); continue; }
      oval(ctx, qx, ey, T * 0.095, T * 0.115, 0, '#ffffff');
      ctx.strokeStyle = 'rgba(15,42,58,0.4)'; ctx.lineWidth = Math.max(1, T * 0.02); ctx.beginPath(); ctx.ellipse(qx, ey, T * 0.095, T * 0.115, 0, 0, Math.PI * 2); ctx.stroke();
      const look = p.vy < -2 ? -0.03 : p.vy > 4 ? 0.03 : 0;
      dot(ctx, qx + f * T * 0.03, ey + T * 0.01 + look * T, T * 0.058, '#0f2a3a');
      dot(ctx, qx + f * T * 0.05, ey - T * 0.025 + look * T, T * 0.022, '#ffffff');
    }
  }
  dot(ctx, ex - r * 0.52, ey + T * 0.13, T * 0.065, 'rgba(255,120,150,0.5)');
  dot(ctx, ex + r * 0.52, ey + T * 0.13, T * 0.065, 'rgba(255,120,150,0.5)');
  ctx.strokeStyle = '#0f2a3a'; ctx.lineWidth = Math.max(1.5, T * 0.04);
  if (!p.ground && p.vy < -4 && !won) oval(ctx, ex, ey + T * 0.15, T * 0.045, T * 0.06, 0, '#0f2a3a');
  else { ctx.beginPath(); ctx.arc(ex, ey + T * 0.11, T * (won ? 0.09 : 0.06), 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
  ctx.restore();
  if (s.phase === 'play' && !reduceMotion) {
    if (powered && Math.random() < 0.5) burst(p.x + p.w / 2, p.y + p.h * 0.5, 1, ['#ffe34d', '#ff8fc7', '#8ff0ff'], 1.5, 0.08, 0.6, 0, 'spark');
    if (p.ground && speed > 0.8 && Math.random() < 0.25) burst(p.x + p.w / 2 - f * 0.2, p.y + p.h, 1, ['rgba(255,255,255,0.6)'], 0.8, 0.06, 0.35, 0.6);
  }
}

function drawFx(dt) {
  const T = L.T;
  for (let i = S.particles.length - 1; i >= 0; i--) {
    const q = S.particles[i];
    q.life -= dt;
    if (q.life <= 0) { S.particles.splice(i, 1); continue; }
    q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.spin * dt;
    const a = clamp(q.life / q.max, 0, 1);
    ctx.globalAlpha = a;
    if (q.kind === 'spark' || q.kind === 'star') star(ctx, q.x * T, q.y * T, q.size * T * 1.6, q.color);
    else if (q.kind === 'confetti') { ctx.save(); ctx.translate(q.x * T, q.y * T); ctx.rotate(q.rot); ctx.fillStyle = q.color; ctx.fillRect(-q.size * T, -q.size * T * 0.5, q.size * T * 2, q.size * T); ctx.restore(); }
    else if (q.kind === 'leaf') { ctx.save(); ctx.translate(q.x * T, q.y * T); ctx.rotate(q.rot); oval(ctx, 0, 0, q.size * T * 1.6, q.size * T * 0.7, 0, q.color); ctx.restore(); }
    else if (q.kind === 'smoke') dot(ctx, q.x * T, q.y * T, q.size * T * (2 - a), q.color);
    else dot(ctx, q.x * T, q.y * T, q.size * T, q.color);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = S.popups.length - 1; i >= 0; i--) {
    const q = S.popups[i];
    q.life -= dt;
    if (q.life <= 0) { S.popups.splice(i, 1); continue; }
    q.y -= dt * 1.1;
    const age = q.max - q.life, pop = age < 0.15 ? 0.6 + (age / 0.15) * 0.6 : 1.2 - Math.min(0.2, age - 0.15);
    ctx.globalAlpha = clamp(q.life / 0.4, 0, 1);
    ctx.font = '700 ' + Math.round(T * (q.big ? 0.7 : 0.45) * pop) + 'px Fredoka, system-ui, sans-serif';
    ctx.lineWidth = Math.max(3, T * 0.1); ctx.strokeStyle = 'rgba(10,30,48,0.75)'; ctx.lineJoin = 'round';
    ctx.strokeText(q.text, q.x * T, q.y * T);
    ctx.fillStyle = q.color;
    ctx.fillText(q.text, q.x * T, q.y * T);
  }
  ctx.globalAlpha = 1;
}

/* ---------- Top bar ---------- */
function drawHeart(x, y, r, full) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.6, y - r * 1.2, x, y - r * 0.4);
  ctx.bezierCurveTo(x + r * 0.6, y - r * 1.2, x + r * 1.4, y - r * 0.1, x, y + r * 0.9);
  ctx.fillStyle = full ? lin(ctx, 0, y - r, 0, y + r, ['#ff8a9c', '#e0284a']) : 'rgba(255,255,255,0.18)';
  ctx.fill();
  if (full) { ctx.strokeStyle = '#7a0a22'; ctx.lineWidth = Math.max(1, r * 0.12); ctx.stroke(); dot(ctx, x - r * 0.4, y - r * 0.35, r * 0.18, 'rgba(255,255,255,0.7)'); }
}

function drawHud(s) {
  const { W } = L, sz = clamp(Math.round(Math.min(W, L.H) / 22), 16, 28), x0 = 10, top = 10;
  const pw = sz * 12.4, ph = sz * 1.8;
  rr(ctx, x0, top, pw, ph, ph / 2); ctx.fillStyle = 'rgba(10,32,50,0.68)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1.5; ctx.stroke();
  const cy = top + ph / 2;
  for (let i = 0; i < E.HEARTS; i++) drawHeart(x0 + sz * (1 + i * 1.15), cy + sz * 0.05, sz * 0.48, i < s.hearts);
  drawSeed(ctx, x0 + sz * 4.75, cy, sz * 0.36, S.t, true);
  ctx.font = '700 ' + sz + 'px Fredoka, system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(s.seeds + '/' + s.lv.seeds.length, x0 + sz * 5.3, cy + 1);
  for (let i = 0; i < s.lv.gems.length; i++) {
    const gx = x0 + sz * (9.4 + i * 0.95);
    if (s.gemsTaken[i]) drawGem(ctx, gx, cy, sz * 0.36, 0, true);
    else { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); GEM_PTS.forEach(([a, b]) => ctx.lineTo(gx + a * sz * 0.36, cy + b * sz * 0.36)); ctx.closePath(); ctx.stroke(); }
  }
  // score, and how far it is to the Bloom Gate
  S.scoreShown += (s.score - S.scoreShown) * 0.2;
  if (Math.abs(s.score - S.scoreShown) < 1) S.scoreShown = s.score;
  const barW = clamp(W * 0.3, 120, 320), bx = W / 2 - barW / 2, by = top + ph + sz * 0.55;
  const showBar = W > 560;
  if (showBar) {
    const span = s.lv.goal.x + 0.5 - s.lv.start.x;
    rr(ctx, bx, by, barW, sz * 0.32, sz * 0.16); ctx.fillStyle = 'rgba(10,32,50,0.55)'; ctx.fill();
    const prog = clamp((s.p.x + s.p.w / 2 - s.lv.start.x) / span, 0, 1);
    rr(ctx, bx, by, Math.max(sz * 0.32, barW * prog), sz * 0.32, sz * 0.16); ctx.fillStyle = lin(ctx, bx, 0, bx + barW, 0, ['#5ccf4a', '#ffd23f', '#ff6fa8']); ctx.fill();
    for (const cp of s.lv.checkpoints) dot(ctx, bx + barW * clamp((cp.x - s.lv.start.x) / span, 0, 1), by + sz * 0.16, sz * 0.14, 'rgba(255,143,199,0.95)');
    dot(ctx, bx + barW, by + sz * 0.16, sz * 0.3, '#ff6fa8');
    dot(ctx, bx + barW, by + sz * 0.16, sz * 0.13, '#ffd23f');
    dot(ctx, bx + barW * prog, by + sz * 0.16, sz * 0.32, '#0f5a45');
    dot(ctx, bx + barW * prog, by + sz * 0.16, sz * 0.25, '#45d9a5');
    ctx.textAlign = 'center';
    ctx.font = '700 ' + Math.round(sz * 0.95) + 'px Fredoka, system-ui, sans-serif';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,32,50,0.7)'; ctx.lineJoin = 'round';
    const txt = String(Math.round(S.scoreShown)).padStart(6, '0');
    ctx.strokeText(txt, W / 2, top + ph / 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(txt, W / 2, top + ph / 2);
  }
  if (s.powerT > 0) {
    const px = x0 + sz * 1.1, py = top + ph + sz * 1.3;
    drawPower(px, py, sz * 0.4, S.t);
    ctx.strokeStyle = '#ffe34d'; ctx.lineWidth = sz * 0.14;
    ctx.beginPath(); ctx.arc(px, py, sz * 0.75, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (s.powerT / E.POWER_TIME)); ctx.stroke();
  }
  if (S.bannerT > 0) {
    const a = clamp(S.bannerT, 0, 1), def = E.LEVELS[s.level - 1];
    const slide = clamp((3.2 - S.bannerT) * 4, 0, 1);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    const bw = Math.min(W - 40, sz * 17), bxx = W / 2 - bw / 2, byy = top + ph + sz * (showBar ? 1.6 : 0.8) - (1 - slide) * sz;
    rr(ctx, bxx, byy, bw, sz * 3.2, sz * 0.9); ctx.fillStyle = 'rgba(10,32,50,0.78)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.font = '700 ' + Math.round(sz * 1.3) + 'px Fredoka, system-ui, sans-serif';
    ctx.fillText('Stage ' + s.level + ': ' + def.name, W / 2, byy + sz * 1.1);
    ctx.fillStyle = '#d4f1ff';
    ctx.font = '800 ' + Math.round(sz * 0.75) + 'px Nunito, system-ui, sans-serif';
    ctx.fillText(def.teach, W / 2, byy + sz * 2.35);
    ctx.globalAlpha = 1;
  }
}

/* A circle that opens on Pip when a stage starts and closes when it ends. */
function drawIris(s) {
  const { W, H, T, oy } = L;
  let k = S.iris;
  if (S.ending && S.ending.kind === 'won') k = Math.min(k, clamp(S.endTimer / 0.5, 0, 1));
  if (k >= 1) return;
  const px = (s.p.x + s.p.w / 2 - S.cam) * T, py = oy + (s.p.y + s.p.h / 2) * T;
  const r = Math.hypot(W, H) * k * k;
  ctx.fillStyle = '#0a1a28';
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.arc(px, py, Math.max(0.1, r), 0, Math.PI * 2, true);
  ctx.fill();
}

function drawVignette() {
  const { W, H } = L;
  ctx.fillStyle = rad(ctx, W / 2, H / 2, Math.min(W, H) * 0.45, Math.hypot(W, H) * 0.62, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.28)']);
  ctx.fillRect(0, 0, W, H);
}

// a soft wash over the far scenery so the play layer and the things to collect stand out
const BG_WASH = { meadow: 'rgba(206,228,238,0.5)', cave: 'rgba(20,14,42,0.45)', clouds: 'rgba(238,234,248,0.55)', ember: 'rgba(26,12,16,0.45)' };

function drawWorld(s, dt) {
  const { T, oy, H } = L;
  drawBackground(s.lv.theme);
  if (BG_WASH[s.lv.theme]) { ctx.fillStyle = BG_WASH[s.lv.theme]; ctx.fillRect(0, 0, L.W, H); }
  ctx.save();
  let shx = 0, shy = 0;
  if (S.shake > 0 && !reduceMotion) { shx = (Math.random() - 0.5) * T * 0.3 * S.shake * 3; shy = (Math.random() - 0.5) * T * 0.3 * S.shake * 3; }
  ctx.translate(Math.round(-S.cam * T + shx), Math.round(oy + shy));
  drawDeco(s, true);
  drawTiles(s);
  drawDeco(s, false);
  drawMovers(s);
  drawSprings(s);
  drawCheckpoints(s);
  drawGoal(s);
  drawPickups(s);
  drawEnemies(s);
  drawPip(s);
  drawFx(dt);
  ctx.restore();
  drawVignette();
  const below = oy + E.ROWS * T;
  if (below < H) {
    ctx.fillStyle = 'rgba(10,30,48,0.94)';
    ctx.fillRect(0, below, L.W, H - below);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, below, L.W, 2);
  }
}
