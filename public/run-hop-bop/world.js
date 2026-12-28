/* Run Hop Bop: the ten sceneries. Each place has a sky, three layers of far-away scenery (painted once, then
   moved at their own speeds) and its own ground. Far things are pale and soft, so what matters in front
   (the hero, bells, gaps, bad guys) stands out. */
(function (root) {
  'use strict';
  const A = root.BopArt, { TAU, hash, makeCanvas, dab, stroke, fade, glow, lerp } = A;

  const PLACES = {
    hills: { sky: ['#8fd6fb', '#c9efff', '#fff6dc'], sun: [0.78, 0.2, 0.9, '#fffbe0'], haze: '#dff3ee', far: '#a9d8c9', mid: '#8ccf9a', near: '#6fbe72', top: '#7fd14b', topDark: '#4f9e35', soil: ['#c98f58', '#8f5a3c'], pit: ['#7cc7e8', '#3d83b8'], dots: '#a8703f', style: 'soil' },
    beach: { sky: ['#4cc4ee', '#a8e8f5', '#fff3d2'], sun: [0.22, 0.17, 0.85, '#fffdf0'], haze: '#d6f3f2', far: '#8fd3d8', mid: '#6cc4cf', near: '#f0d9a0', top: '#ffe7a8', topDark: '#e8bf6d', soil: ['#f2c983', '#c8924f'], pit: ['#4fd0dc', '#1b87b0'], dots: '#d9a55f', style: 'soil' },
    wood: { sky: ['#ffcf8a', '#ffe4b0', '#fff4d8'], sun: [0.7, 0.24, 1.1, '#fffbe6'], haze: '#ffe2b4', far: '#eec08a', mid: '#dd9a5f', near: '#b96f45', top: '#e8a13a', topDark: '#b56a22', soil: ['#9b6243', '#643a30'], pit: ['#b47a53', '#5c3532'], dots: '#7c4b36', style: 'soil' },
    canyon: { sky: ['#ff9d6e', '#ffc58c', '#ffe9b8'], sun: [0.3, 0.3, 1.3, '#fff3c9'], haze: '#ffd3a0', far: '#f3a378', mid: '#de7f5b', near: '#c0603f', top: '#f0a35e', topDark: '#b9623a', soil: ['#d2744a', '#8e4034'], pit: ['#c56a4c', '#5c2a35'], dots: '#a9533a', style: 'strata' },
    snow: { sky: ['#8fb7ea', '#c8dcfa', '#ffe9ee'], sun: [0.75, 0.28, 1, '#fffaf5'], haze: '#e4eefc', far: '#b5cbee', mid: '#94b4e0', near: '#7ba3d0', top: '#ffffff', topDark: '#c4dcf4', soil: ['#8fb4de', '#5a7bb5'], pit: ['#7aa7dd', '#36558f'], dots: '#76a0d0', style: 'soil' },
    cave: { sky: ['#1d1a4a', '#2c2f6e', '#3f5b93'], sun: null, haze: '#35508a', far: '#2a2f6a', mid: '#2f3f7c', near: '#27306a', top: '#63d6c2', topDark: '#2f8d92', soil: ['#5a53a0', '#322c66'], pit: ['#1f5c7a', '#0d1f45'], dots: '#7a72c8', style: 'strata', dark: true },
    jungle: { sky: ['#5fc7b0', '#a6e5bd', '#eaf9c8'], sun: [0.55, 0.12, 1, '#fffde0'], haze: '#c6efc4', far: '#8fd4ae', mid: '#5fb38a', near: '#3d8f6d', top: '#5fcf5f', topDark: '#2f8c4c', soil: ['#7d6146', '#493b38'], pit: ['#46b09c', '#1f5f62'], dots: '#5f4a3a', style: 'soil' },
    roofs: { sky: ['#1c2358', '#3d3f8c', '#8f63a8'], sun: [0.76, 0.2, 0.85, '#fff6d0'], haze: '#6f5ba0', far: '#3c3f80', mid: '#31326c', near: '#28275a', top: '#e8736a', topDark: '#a33f55', soil: ['#6f5a94', '#43386d'], pit: ['#4a3a78', '#1c1840'], dots: '#8b75b0', style: 'house', dark: true },
    clouds: { sky: ['#8f9df0', '#e0b5ee', '#ffe0cf'], sun: [0.3, 0.34, 1.2, '#fff7dc'], haze: '#f5d3ea', far: '#c9b2ee', mid: '#dcbdf0', near: '#f0d0ee', top: '#ffffff', topDark: '#d9c4f2', soil: ['#f6e7fb', '#b99fe0'], pit: ['#e7bfe8', '#9f8fe0'], dots: '#d9c2f0', style: 'cloud' },
    ember: { sky: ['#2c1434', '#6d2340', '#e8643c'], sun: null, haze: '#8f3440', far: '#4d1f3f', mid: '#3d1a38', near: '#2c142e', top: '#8a6a78', topDark: '#4a3350', soil: ['#4c3548', '#241628'], pit: ['#ffb13d', '#e0452a'], dots: '#6b3b46', style: 'strata', dark: true },
  };

  /** A ridge that meets itself again after `w`. Answers the height at x. */
  function ridge(w, base, amp, seed, rough) {
    const parts = [];
    for (let i = 1; i <= (rough || 4); i++) { const k = i === 1 ? 1 : Math.round(1 + hash(seed, i) * i * 2.2); parts.push([k, (amp * (0.6 + 0.6 * hash(seed, i + 20))) / Math.sqrt(k), hash(seed, i + 40) * TAU]); }
    return (px) => { let y = base; for (const [k, a, f] of parts) y += Math.sin((px / w) * TAU * k + f) * a; return y; };
  }
  function fillRidge(x, w, h, at, color) { x.fillStyle = color; x.beginPath(); x.moveTo(0, h); for (let px = 0; px <= w; px += w / 160) x.lineTo(px, at(px)); x.lineTo(w, h); x.closePath(); x.fill(); }
  /** Puts n things along a layer. draw(px, i, r) is called again past both ends, so the layer meets itself. */
  function along(x, w, n, seed, draw) {
    for (let i = 0; i < n; i++) { const px = ((i + 0.15 + 0.7 * hash(seed, i)) / n) * w; for (const o of [-w, 0, w]) if (px + o > -w * 0.35 && px + o < w * 1.35) { x.save(); x.translate(px + o, 0); draw(px, i, (k) => hash(seed * 31 + i, k)); x.restore(); } }
  }
  const mixc = (a, b, k) => { const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); const u = p(a), v = p(b); return '#' + u.map((q, i) => Math.round(lerp(q, v[i], k)).toString(16).padStart(2, '0')).join(''); };

  // ---- things far away (unit: tiles; 0 is where they stand) --------------------------------------------
  function puff(x, r, c, shade) { if (shade) for (const [a, b, k] of [[-1, 0.1, 0.62], [-0.35, -0.3, 0.85], [0.45, -0.18, 0.75], [1.05, 0.14, 0.52]]) dab(x, a * r, b * r + r * 0.2, r * k, r * k * 0.8, shade); for (const [a, b, k] of [[-1, 0.1, 0.62], [-0.35, -0.3, 0.85], [0.45, -0.18, 0.75], [1.05, 0.14, 0.52]]) dab(x, a * r, b * r, r * k, r * k * 0.8, c); x.fillStyle = c; x.beginPath(); x.roundRect(-r * 1.6, 0, r * 3.2, r * 0.55, r * 0.27); x.fill(); }
  function roundTree(x, s, c, light, trunk) { x.fillStyle = trunk; x.beginPath(); x.roundRect(-0.09 * s, -1.0 * s, 0.18 * s, 1.1 * s, 0.05 * s); x.fill(); dab(x, 0, -1.55 * s, 0.72 * s, 0.75 * s, c); dab(x, -0.42 * s, -1.15 * s, 0.45 * s, 0.42 * s, c); dab(x, 0.45 * s, -1.2 * s, 0.46 * s, 0.44 * s, c); dab(x, -0.2 * s, -1.8 * s, 0.32 * s, 0.26 * s, light, -0.4); }
  function pine(x, s, c, snow) { x.fillStyle = mixc(c, '#3a2a4a', 0.35); x.fillRect(-0.07 * s, -0.4 * s, 0.14 * s, 0.45 * s); for (let i = 0; i < 4; i++) { const y = -0.25 - i * 0.52, w = 0.72 - i * 0.14; x.fillStyle = c; x.beginPath(); x.moveTo(-w * s, y * s); x.quadraticCurveTo(0, (y + 0.14) * s, w * s, y * s); x.lineTo(0, (y - 0.85) * s); x.fill(); if (snow) { x.fillStyle = snow; x.beginPath(); x.moveTo(-w * 0.55 * s, (y - 0.36) * s); x.quadraticCurveTo(-w * 0.2 * s, (y - 0.2) * s, 0.04 * s, (y - 0.33) * s); x.lineTo(0, (y - 0.85) * s); x.fill(); } } }
  function palm(x, s, c, lean) { stroke(x, [[0, 0], [lean * 0.3 * s, -1.2 * s], [lean * s, -2.1 * s]], 0.17 * s, mixc(c, '#8a5a3c', 0.55), true); for (let i = 0; i < 6; i++) { const a = -Math.PI * (0.02 + i * 0.19), px = lean * s, py = -2.1 * s; x.fillStyle = i % 2 ? c : mixc(c, '#ffffff', 0.14); x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * 0.7 * s, py + Math.sin(a) * 0.9 * s - 0.35 * s, px + Math.cos(a) * 1.35 * s, py + Math.sin(a) * 0.55 * s + 0.25 * s); x.quadraticCurveTo(px + Math.cos(a) * 0.6 * s, py + Math.sin(a) * 0.4 * s - 0.05 * s, px, py); x.fill(); } }
  function mesa(x, w, h, c, dark) { x.fillStyle = c; x.beginPath(); x.moveTo(-w * 0.62, 0.4); x.lineTo(-w * 0.45, -h * 0.55); x.lineTo(-w * 0.38, -h * 0.6); x.lineTo(-w * 0.34, -h); x.lineTo(w * 0.32, -h); x.lineTo(w * 0.37, -h * 0.55); x.lineTo(w * 0.47, -h * 0.5); x.lineTo(w * 0.65, 0.4); x.fill(); x.save(); x.clip(); x.fillStyle = dark; x.globalAlpha = 0.35; for (const q of [0.92, 0.7, 0.46, 0.2]) x.fillRect(-w, -h * q, w * 2, h * 0.07); x.fillRect(w * 0.12, -h, w, h * 2); x.restore(); }
  function crystal(x, s, c, light, lean) { x.save(); x.rotate(lean); x.fillStyle = c; x.beginPath(); x.moveTo(-0.22 * s, 0.1); x.lineTo(-0.26 * s, -0.8 * s); x.lineTo(0, -1.25 * s); x.lineTo(0.24 * s, -0.75 * s); x.lineTo(0.2 * s, 0.1); x.fill(); x.fillStyle = light; x.beginPath(); x.moveTo(-0.22 * s, 0.1); x.lineTo(-0.26 * s, -0.8 * s); x.lineTo(0, -1.25 * s); x.lineTo(-0.04 * s, -0.7 * s); x.lineTo(-0.02 * s, 0.1); x.fill(); x.restore(); }
  function house(x, w, h, c, r, k) { x.fillStyle = c; x.fillRect(-w / 2, -h, w, h + 3); x.fillStyle = mixc(c, '#ff8a7a', 0.22); x.beginPath(); if (k(1) < 0.55) { x.moveTo(-w * 0.6, -h + 0.02); x.lineTo(0, -h - w * 0.55); x.lineTo(w * 0.6, -h + 0.02); } else { x.rect(-w * 0.55, -h - 0.2, w * 1.1, 0.24); x.rect(w * 0.12, -h - 0.7, w * 0.2, 0.55); } x.fill(); const cols = Math.max(1, Math.floor(w / 0.62)); for (let a = 0; a < cols; a++) for (let b = 0; b < Math.floor(h / 0.75); b++) if (k(a * 9 + b + 5) < r) { x.fillStyle = k(a + b * 7) < 0.7 ? 'rgba(255,214,130,.75)' : 'rgba(255,170,120,.6)'; x.beginPath(); x.roundRect(-w / 2 + (a + 0.5) * (w / cols) - 0.12, -h + 0.32 + b * 0.75, 0.24, 0.34, 0.05); x.fill(); } }
  function tower(x, s, c, roof) { x.fillStyle = c; x.fillRect(-0.4 * s, -2 * s, 0.8 * s, 2.4 * s); x.fillRect(-0.52 * s, -2.15 * s, 1.04 * s, 0.24 * s); x.fillStyle = roof; x.beginPath(); x.moveTo(-0.56 * s, -2.12 * s); x.lineTo(0, -3.2 * s); x.lineTo(0.56 * s, -2.12 * s); x.fill(); x.fillStyle = 'rgba(110,80,170,.35)'; for (const q of [-1.6, -0.9]) { x.beginPath(); x.roundRect(-0.11 * s, q * s, 0.22 * s, 0.4 * s, 0.11 * s); x.fill(); } }

  /** Paints the three layers of a place. w: how wide a layer is before it meets itself, h: how tall, g: where the ground line is (tiles). */
  const LAYERS = {
    hills: [
      (x, w, h, g, P) => { along(x, w, 5, 3, (p, i, r) => { x.translate(0, g - 5.6 + r(1) * 1.8); puff(x, 0.55 + r(2) * 0.5, 'rgba(255,255,255,.92)', 'rgba(180,215,240,.7)'); }); fillRidge(x, w, h, ridge(w, g - 2.9, 0.9, 5), P.far); fillRidge(x, w, h, ridge(w, g - 2.1, 0.7, 8), mixc(P.far, P.mid, 0.5)); },
      (x, w, h, g, P) => { const at = ridge(w, g - 1.5, 0.6, 11); along(x, w, 1, 4, (p) => { x.translate(0, at(p) + 0.2); x.fillStyle = '#fff4e0'; x.beginPath(); x.moveTo(-0.55, 0); x.lineTo(-0.36, -2.2); x.lineTo(0.36, -2.2); x.lineTo(0.55, 0); x.fill(); x.fillStyle = '#e0796a'; x.beginPath(); x.moveTo(-0.5, -2.15); x.lineTo(0, -2.85); x.lineTo(0.5, -2.15); x.fill(); x.save(); x.translate(0, -2.1); for (let i = 0; i < 4; i++) { x.rotate(Math.PI / 2); x.fillStyle = 'rgba(255,255,255,.95)'; x.fillRect(0.06, -0.04, 0.3, 0.08); x.fillRect(0.3, -0.2, 1.15, 0.36); } x.restore(); dab(x, 0, -2.1, 0.12, 0.12, '#c25f55'); }); along(x, w, 9, 12, (p, i, r) => { x.translate(0, at(p) + 0.15); roundTree(x, 0.55 + r(1) * 0.35, mixc(P.mid, '#4fa86a', 0.45), 'rgba(255,255,255,.22)', '#9a7458'); }); fillRidge(x, w, h, at, P.mid); },
      (x, w, h, g, P) => { const at = ridge(w, g - 0.75, 0.35, 21); along(x, w, 8, 22, (p, i, r) => { x.translate(0, at(p) + 0.2); if (r(3) < 0.5) roundTree(x, 0.8 + r(1) * 0.3, mixc(P.near, '#3d8f52', 0.35), 'rgba(255,255,255,.2)', '#87644b'); else { for (const a of [-0.5, 0, 0.5]) dab(x, a, -0.12, 0.42, 0.34, mixc(P.near, '#3d8f52', 0.25)); } }); fillRidge(x, w, h, at, P.near); for (let i = 0; i < 40; i++) { const p = hash(i, 71) * w; dab(x, p, at(p) + 0.25 + hash(i, 72) * 0.8, 0.045, 0.045, i % 2 ? 'rgba(255,255,255,.6)' : 'rgba(255,225,120,.6)'); } },
    ],
    beach: [
      (x, w, h, g, P) => { along(x, w, 4, 3, (p, i, r) => { x.translate(0, g - 5.4 + r(1) * 1.6); puff(x, 0.5 + r(2) * 0.5, 'rgba(255,255,255,.95)', 'rgba(170,225,240,.7)'); }); x.fillStyle = fade(x, 0, g - 2.6, 0, g + 1, ['#5fc9d8', '#2f9fc4']); x.fillRect(0, g - 2.6, w, h); along(x, w, 3, 9, (p, i, r) => { x.translate(0, g - 2.55); dab(x, 0, 0.02, 1.6 + r(1), 0.55 + r(2) * 0.4, P.far); x.fillStyle = '#5fc9d8'; x.fillRect(-3, 0, 6, 1); }); for (let i = 0; i < 46; i++) { const y = g - 2.4 + hash(i, 5) * 2.6; x.fillStyle = 'rgba(255,255,255,.45)'; x.fillRect(hash(i, 6) * (w - 1), y, 0.3 + (y - g + 2.6) * 0.25, 0.035); } },
      (x, w, h, g, P) => { along(x, w, 3, 14, (p, i, r) => { x.translate(0, g - 1.5 + r(1) * 0.5); const s = 0.7 + r(2) * 0.3; x.scale(s, s); x.fillStyle = '#fff7ea'; x.beginPath(); x.moveTo(0.05, -0.2); x.lineTo(0.05, -2); x.quadraticCurveTo(1.1, -0.9, 0.95, -0.25); x.fill(); x.fillStyle = ['#ff8a6b', '#ffd166', '#ff9fc0'][i % 3]; x.beginPath(); x.moveTo(-0.08, -0.2); x.lineTo(-0.08, -1.7); x.lineTo(-0.8, -0.25); x.fill(); x.fillStyle = '#c96a4c'; x.beginPath(); x.moveTo(-0.95, -0.12); x.lineTo(1.05, -0.12); x.lineTo(0.7, 0.25); x.lineTo(-0.65, 0.25); x.fill(); }); along(x, w, 1, 31, () => { x.translate(0, g - 0.8); x.fillStyle = '#8fae9f'; x.beginPath(); x.ellipse(0, 0.4, 2.4, 0.9, 0, 0, TAU); x.fill(); x.fillStyle = '#fff6ec'; x.beginPath(); x.moveTo(-0.5, -0.2); x.lineTo(-0.33, -3); x.lineTo(0.33, -3); x.lineTo(0.5, -0.2); x.fill(); x.fillStyle = '#f0786a'; for (const q of [-0.85, -1.75, -2.6]) { x.beginPath(); x.moveTo(-0.46, q + 0.3); x.lineTo(-0.41, q - 0.12); x.lineTo(0.41, q - 0.12); x.lineTo(0.46, q + 0.3); x.fill(); } x.fillRect(-0.45, -3.12, 0.9, 0.14); x.fillStyle = '#ffe9a0'; x.fillRect(-0.24, -3.5, 0.48, 0.4); x.fillStyle = '#d9574f'; x.beginPath(); x.moveTo(-0.36, -3.48); x.lineTo(0, -3.95); x.lineTo(0.36, -3.48); x.fill(); }); },
      (x, w, h, g, P) => { const at = ridge(w, g - 0.55, 0.22, 21); along(x, w, 6, 23, (p, i, r) => { x.translate(0, at(p) + 0.15); palm(x, 0.95 + r(1) * 0.3, '#5cbf8a', r(2) * 1.2 - 0.6); }); fillRidge(x, w, h, at, P.near); along(x, w, 4, 41, (p, i, r) => { x.translate(0, at(p) + 0.12); if (i % 2) { stroke(x, [[0, 0], [0.12, -1.1]], 0.07, '#fff'); for (let k = 0; k < 6; k++) { x.fillStyle = k % 2 ? '#ffffff' : '#ff9a8a'; x.beginPath(); x.moveTo(0.12, -1.35); x.arc(0.12, -0.85, 0.75, Math.PI * (1 + k / 6), Math.PI * (1 + (k + 1) / 6)); x.fill(); } } else { x.fillStyle = '#e6bf7c'; x.fillRect(-0.5, -0.4, 1, 0.5); for (const a of [-0.5, 0, 0.5]) { x.fillRect(a - 0.16, -0.72, 0.32, 0.6); x.beginPath(); x.moveTo(a - 0.2, -0.7); x.lineTo(a, -1.05); x.lineTo(a + 0.2, -0.7); x.fill(); } } void r; }); },
    ],
    wood: [
      (x, w, h, g, P) => { fillRidge(x, w, h, ridge(w, g - 3.1, 0.6, 5), P.far); along(x, w, 26, 6, (p, i, r) => { x.translate(0, g - 2.2 + r(1) * 0.4); x.globalAlpha = 0.75; roundTree(x, 0.9 + r(2) * 0.6, mixc(P.far, r(3) < 0.5 ? '#f0b05a' : '#e8935f', 0.55), 'rgba(255,255,255,.16)', '#c9976f'); }); fillRidge(x, w, h, ridge(w, g - 1.9, 0.4, 7), mixc(P.far, P.mid, 0.5)); },
      (x, w, h, g, P) => { const at = ridge(w, g - 1.2, 0.35, 11); along(x, w, 8, 13, (p, i, r) => { const tw = 0.3 + r(1) * 0.25; x.fillStyle = mixc(P.mid, '#8a5540', 0.55); x.beginPath(); x.moveTo(-tw, g); x.quadraticCurveTo(-tw * 0.55, g - 3, -tw * 0.6, -1); x.lineTo(tw * 0.6, -1); x.quadraticCurveTo(tw * 0.55, g - 3, tw, g); x.fill(); }); along(x, w, 13, 14, (p, i, r) => { x.translate(0, 0.35 + r(1) * 0.9); const c = ['#f2b347', '#ea8f45', '#e2743f'][i % 3]; dab(x, 0, 0, 1.5 + r(2) * 0.6, 0.8, mixc(P.mid, c, 0.7)); dab(x, -0.4, -0.2, 0.7, 0.35, 'rgba(255,235,170,.35)'); }); fillRidge(x, w, h, at, P.mid); },
      (x, w, h, g, P) => { const at = ridge(w, g - 0.6, 0.28, 21); along(x, w, 7, 24, (p, i, r) => { x.translate(0, at(p) + 0.2); if (r(4) < 0.45) { roundTree(x, 0.95 + r(1) * 0.25, ['#e58a3a', '#d9692f', '#f0a93f'][i % 3], 'rgba(255,240,180,.3)', '#6e4336'); } else { x.fillStyle = '#e9dcc4'; x.fillRect(-0.1, -0.35, 0.2, 0.4); x.fillStyle = '#c94f3d'; x.beginPath(); x.ellipse(0, -0.33, 0.36, 0.28, 0, Math.PI, 0); x.fill(); for (const a of [-0.18, 0.05, 0.2]) dab(x, a, -0.44, 0.045, 0.04, '#fff'); } }); fillRidge(x, w, h, at, P.near); },
    ],
    canyon: [
      (x, w, h, g, P) => { along(x, w, 6, 4, (p, i, r) => { x.translate(0, g - 1.7); mesa(x, 1.8 + r(1) * 1.6, 1.6 + r(2) * 1.5, P.far, '#c86a52'); }); fillRidge(x, w, h, ridge(w, g - 1.8, 0.25, 7), P.far); },
      (x, w, h, g, P) => { along(x, w, 4, 14, (p, i, r) => { x.translate(0, g - 0.9); if (i === 1) { x.fillStyle = P.mid; x.beginPath(); x.moveTo(-1.9, 0.4); x.lineTo(-1.6, -1.9); x.quadraticCurveTo(-1.4, -2.7, 0, -2.7); x.quadraticCurveTo(1.6, -2.7, 1.7, -1.6); x.lineTo(1.9, 0.4); x.lineTo(1.1, 0.4); x.quadraticCurveTo(1.0, -1.7, 0, -1.75); x.quadraticCurveTo(-0.95, -1.7, -1.0, 0.4); x.fill(); } else mesa(x, 2 + r(1) * 1.3, 1.9 + r(2) * 1.1, P.mid, '#a34a3a'); }); fillRidge(x, w, h, ridge(w, g - 1.0, 0.22, 17), P.mid); },
      (x, w, h, g, P) => { const at = ridge(w, g - 0.45, 0.2, 21); along(x, w, 7, 25, (p, i, r) => { x.translate(0, at(p) + 0.15); const s = 0.75 + r(1) * 0.4, c = '#6f9a62'; if (r(2) < 0.7) { for (const [a, b, d, e, q] of [[0, 0, 0, -1.7, 0.34], [0, -0.7, -0.5, -0.75, 0.24], [-0.5, -0.75, -0.5, -1.25, 0.24], [0, -0.95, 0.48, -1.0, 0.22], [0.48, -1.0, 0.48, -1.45, 0.22]]) stroke(x, [[a * s, b * s], [d * s, e * s]], q * s, c); stroke(x, [[-0.06 * s, -0.1], [-0.06 * s, -1.6 * s]], 0.03, 'rgba(255,255,255,.25)'); } else { dab(x, 0, -0.1, 0.6 * s, 0.4 * s, '#a9523a'); dab(x, -0.15, -0.2, 0.3 * s, 0.18 * s, 'rgba(255,220,170,.25)'); } }); fillRidge(x, w, h, at, P.near); },
    ],
    snow: [
      (x, w, h, g, P) => { along(x, w, 5, 4, (p, i, r) => { x.translate(0, g - 1.4); const s = 2.3 + r(1) * 1.6, m = s * 1.05; x.fillStyle = P.far; x.beginPath(); x.moveTo(-m, 0.4); x.lineTo(-m * 0.3, -s * 0.72); x.lineTo(0, -s); x.lineTo(m * 0.4, -s * 0.6); x.lineTo(m, 0.4); x.fill(); x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.moveTo(-m * 0.3, -s * 0.72); x.lineTo(0, -s); x.lineTo(m * 0.4, -s * 0.6); x.lineTo(m * 0.2, -s * 0.5); x.lineTo(m * 0.08, -s * 0.62); x.lineTo(-m * 0.06, -s * 0.44); x.lineTo(-m * 0.2, -s * 0.6); x.fill(); }); fillRidge(x, w, h, ridge(w, g - 1.7, 0.4, 7), mixc(P.far, '#ffffff', 0.35)); },
      (x, w, h, g, P) => { const at = ridge(w, g - 1.1, 0.4, 11); along(x, w, 17, 14, (p, i, r) => { x.translate(0, at(p) + 0.15); pine(x, 0.6 + r(1) * 0.4, mixc(P.mid, '#4f7fae', 0.5), 'rgba(255,255,255,.75)'); }); fillRidge(x, w, h, at, mixc(P.mid, '#ffffff', 0.45)); },
      (x, w, h, g, P) => { const at = ridge(w, g - 0.55, 0.28, 21); along(x, w, 1, 28, (p) => { x.translate(0, at(p) + 0.1); x.fillStyle = '#9c6a52'; x.fillRect(-0.85, -0.95, 1.7, 1.1); for (const q of [-0.72, -0.48, -0.24]) stroke(x, [[-0.85, q], [0.85, q]], 0.03, 'rgba(70,35,40,.35)'); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-1.15, -0.85); x.lineTo(0, -1.75); x.lineTo(1.15, -0.85); x.quadraticCurveTo(0.6, -0.72, 0, -0.85); x.quadraticCurveTo(-0.6, -0.72, -1.15, -0.85); x.fill(); x.fillStyle = '#ffd98a'; x.fillRect(-0.55, -0.62, 0.4, 0.36); x.fillStyle = '#6e4338'; x.fillRect(0.15, -0.65, 0.38, 0.8); }); along(x, w, 7, 24, (p, i, r) => { x.translate(0, at(p) + 0.2); pine(x, 0.95 + r(1) * 0.4, '#5a8fb8', '#ffffff'); }); fillRidge(x, w, h, at, '#dcebfb'); },
    ],
    cave: [
      (x, w, h, g, P) => { along(x, w, 11, 4, (p, i, r) => { x.fillStyle = P.far; const l = 1 + r(1) * 1.9, q = 0.7 + r(2) * 0.6; x.beginPath(); x.moveTo(-q, -2); x.lineTo(q, -2); x.quadraticCurveTo(q * 0.2, l * 0.4, 0, l); x.quadraticCurveTo(-q * 0.2, l * 0.4, -q, -2); x.fill(); }); fillRidge(x, w, h, ridge(w, g - 2.5, 0.8, 7), P.far); along(x, w, 7, 9, (p, i, r) => { x.translate(0, g - 1.9 + r(1) * 0.5); glow(x, 0, -0.5, 1.4, i % 2 ? 'rgba(110,240,225,.3)' : 'rgba(190,140,255,.3)'); crystal(x, 0.7 + r(2) * 0.6, i % 2 ? '#3f8ca6' : '#6a55b0', i % 2 ? '#62c4c9' : '#9a7fe0', r(3) * 0.6 - 0.3); }); },
      (x, w, h, g, P) => { const at = ridge(w, g - 1.3, 0.5, 11); along(x, w, 5, 13, (p, i, r) => { x.fillStyle = P.mid; const l = 0.9 + r(1) * 1.2; x.beginPath(); x.moveTo(-0.9, -2); x.lineTo(0.9, -2); x.quadraticCurveTo(0.2, l * 0.3, 0, l); x.quadraticCurveTo(-0.2, l * 0.3, -0.9, -2); x.fill(); }); along(x, w, 6, 15, (p, i, r) => { x.translate(0, at(p) + 0.1); const c = ['#5fe0d0', '#ff9bd2', '#b79bff'][i % 3], s = 0.6 + r(1) * 0.7; glow(x, 0, -s, 1.6 * s, c === '#5fe0d0' ? 'rgba(95,224,208,.35)' : c === '#ff9bd2' ? 'rgba(255,155,210,.3)' : 'rgba(183,155,255,.35)'); stroke(x, [[0, 0], [0.05, -s * 0.5], [0, -s]], 0.13 * s, '#cfd4ff', true); x.fillStyle = c; x.beginPath(); x.ellipse(0, -s, 0.55 * s, 0.42 * s, 0, Math.PI, 0); x.fill(); for (const a of [-0.25, 0.05, 0.3]) dab(x, a * s, -s * 1.17, 0.06 * s, 0.05 * s, 'rgba(255,255,255,.75)'); }); fillRidge(x, w, h, at, P.mid); },
      (x, w, h, g, P) => { const at = ridge(w, g - 0.6, 0.3, 21); along(x, w, 6, 24, (p, i, r) => { x.translate(0, at(p) + 0.2); for (const [a, s, l] of [[-0.3, 0.7, -0.35], [0.05, 1.1, 0.02], [0.4, 0.6, 0.4]]) { x.save(); x.translate(a, 0); crystal(x, s * (0.8 + r(1) * 0.5), i % 2 ? '#5647a0' : '#2f7a94', i % 2 ? '#8a75d8' : '#55b8c4', l); x.restore(); } }); fillRidge(x, w, h, at, P.near); },
    ],
    jungle: [
      (x, w, h, g, P) => { fillRidge(x, w, h, ridge(w, g - 3.3, 0.9, 5), P.far); along(x, w, 2, 6, (p, i, r) => { x.translate(0, 0); x.fillStyle = 'rgba(255,255,255,.7)'; const ww = 0.5 + r(1) * 0.3; x.beginPath(); x.moveTo(-ww * 0.6, g - 3.2); x.quadraticCurveTo(0, g - 3.9, ww * 0.6, g - 3.2); x.lineTo(ww, g); x.lineTo(-ww, g); x.fill(); for (const a of [-0.3, 0, 0.3]) stroke(x, [[a * ww, g - 3.2], [a * ww * 1.3, g]], 0.05, 'rgba(120,205,215,.6)'); }); along(x, w, 16, 7, (p, i, r) => { x.translate(0, g - 1.9 + r(1) * 0.4); dab(x, 0, 0, 1 + r(2) * 0.4, 0.8, mixc(P.far, P.mid, 0.4 + r(3) * 0.3)); }); fillRidge(x, w, h, ridge(w, g - 1.7, 0.3, 8), mixc(P.far, P.mid, 0.55)); },
      (x, w, h, g, P) => { const at = ridge(w, g - 1.1, 0.3, 11); along(x, w, 6, 13, (p, i, r) => { const c = mixc(P.mid, '#5a6b4c', 0.5), l = r(1) - 0.5; stroke(x, [[0, g], [l * 0.6, g - 3], [l * 1.4, -1]], 0.4 + r(2) * 0.2, c, true); for (const q of [0.5, 0.8]) stroke(x, [[l * 0.9, g * (1 - q)], [l * 0.9 + 1.2, g * (1 - q) + 1.2], [l * 0.9 + 2.2, g * (1 - q) - 0.3]], 0.06, mixc(P.mid, '#2f7a52', 0.5), true); }); along(x, w, 12, 14, (p, i, r) => { x.translate(0, 0.1 + r(1) * 0.8); dab(x, 0, 0, 1.5, 0.7, mixc(P.mid, '#3f9f6c', r(2))); dab(x, -0.4, 0.05, 0.7, 0.2, 'rgba(230,255,190,.25)'); }); fillRidge(x, w, h, at, P.mid); },
      (x, w, h, g, P) => { const at = ridge(w, g - 0.5, 0.25, 21); along(x, w, 11, 25, (p, i, r) => { x.translate(0, at(p) + 0.3); const s = 0.8 + r(1) * 0.6; for (let k = -2; k <= 2; k++) { x.save(); x.rotate(k * 0.5 + r(3) * 0.2 - 0.1); x.fillStyle = k % 2 ? '#3f9a6c' : '#4fb07a'; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(-0.34 * s, -0.8 * s, 0, -1.5 * s); x.quadraticCurveTo(0.34 * s, -0.8 * s, 0, 0); x.fill(); stroke(x, [[0, -0.1], [0, -1.3 * s]], 0.03, 'rgba(210,255,200,.35)'); x.restore(); } if (r(4) < 0.4) { dab(x, 0, -0.7 * s, 0.16, 0.16, '#ff9ab8'); dab(x, 0, -0.7 * s, 0.07, 0.07, '#ffe27a'); } }); fillRidge(x, w, h, at, P.near); },
    ],
    roofs: [
      (x, w, h, g, P) => { for (let i = 0; i < 70; i++) dab(x, hash(i, 1) * w, hash(i, 2) * (g - 3), 0.025 + hash(i, 3) * 0.03, undefined, `rgba(255,250,220,${(0.35 + hash(i, 4) * 0.5).toFixed(2)})`); along(x, w, 16, 4, (p, i, r) => { x.translate(0, g - 0.6); house(x, 1.3 + r(11) * 0.7, 1.6 + r(12) * 1.9, P.far, 0.22, r); }); },
      (x, w, h, g, P) => { along(x, w, 1, 5, () => { x.translate(0, g); x.fillStyle = P.mid; x.fillRect(-0.7, -4.4, 1.4, 5); x.beginPath(); x.moveTo(-0.9, -4.35); x.lineTo(0, -5.6); x.lineTo(0.9, -4.35); x.fill(); dab(x, 0, -3.7, 0.48, 0.48, '#ffe6a6'); stroke(x, [[0, -3.7], [0, -4.0]], 0.06, P.mid); stroke(x, [[0, -3.7], [0.2, -3.6]], 0.06, P.mid); }); along(x, w, 11, 14, (p, i, r) => { x.translate(0, g - 0.2); house(x, 1.5 + r(11) * 0.8, 1.3 + r(12) * 1.5, P.mid, 0.4, r); }); },
      (x, w, h, g, P) => { along(x, w, 8, 24, (p, i, r) => { x.translate(0, g + 0.3); house(x, 1.9 + r(11) * 0.9, 1 + r(12) * 0.9, P.near, 0.5, r); }); along(x, w, 4, 33, () => { const l = w / 4 + 0.4; stroke(x, [[0, g - 2.8], [l / 2, g - 2.0], [l, g - 2.8]], 0.035, '#1c1840', true); for (let k = 1; k < 6; k++) { const q = k / 6, y = g - 2.8 + 4 * q * (1 - q) * 0.4 + 0.18; glow(x, q * l, y, 0.6, 'rgba(255,190,90,.4)'); dab(x, q * l, y, 0.15, 0.18, ['#ffb84d', '#ff7f6b', '#ffd98a'][k % 3]); } }); },
    ],
    clouds: [
      (x, w, h, g, P) => { along(x, w, 1, 4, () => { x.translate(0, g - 1.5); x.globalAlpha = 0.85; for (const [a, s] of [[-1.7, 0.75], [1.7, 0.8], [-0.7, 1.05], [0.8, 0.95], [0, 1.3]]) { x.save(); x.translate(a, 0); tower(x, s, '#e6d4f7', '#b18fe0'); x.restore(); } }); along(x, w, 1, 55, () => { x.globalAlpha = 0.35; ['#ff8f9f', '#ffc37a', '#fff0a0', '#a8ebb0', '#9fd0ff', '#c3a8ff'].forEach((c, i) => { x.strokeStyle = c; x.lineWidth = 0.26; x.beginPath(); x.arc(0, g, 4.4 - i * 0.26, Math.PI, 0); x.stroke(); }); }); along(x, w, 9, 6, (p, i, r) => { x.translate(0, g - 1.3 + r(1) * 0.7); puff(x, 0.9 + r(2) * 0.5, P.far, mixc(P.far, '#9a86d8', 0.35)); }); x.fillStyle = P.far; x.fillRect(0, g - 0.9, w, h); },
      (x, w, h, g, P) => { along(x, w, 4, 13, (p, i, r) => { x.translate(0, g - 4.6 + r(1) * 1.6); puff(x, 0.5 + r(2) * 0.4, 'rgba(255,255,255,.8)', 'rgba(200,170,235,.6)'); }); along(x, w, 9, 14, (p, i, r) => { x.translate(0, g - 0.7 + r(1) * 0.4); puff(x, 1 + r(2) * 0.4, P.mid, mixc(P.mid, '#a78fe0', 0.35)); }); x.fillStyle = P.mid; x.fillRect(0, g - 0.4, w, h); },
      (x, w, h, g, P) => { along(x, w, 10, 24, (p, i, r) => { x.translate(0, g - 0.1 + r(1) * 0.4); puff(x, 1 + r(2) * 0.4, P.near, mixc(P.near, '#c09ce0', 0.45)); }); x.fillStyle = P.near; x.fillRect(0, g + 0.3, w, h); },
    ],
    ember: [
      (x, w, h, g, P) => { along(x, w, 2, 4, (p, i, r) => { x.translate(0, g - 0.8); const s = 3.2 + r(1) * 1.1; glow(x, 0, -s, 2.4, 'rgba(255,170,70,.75)'); x.fillStyle = P.far; x.beginPath(); x.moveTo(-s * 1.15, 0.6); x.quadraticCurveTo(-s * 0.4, -s * 0.5, -0.5, -s); x.lineTo(0.5, -s); x.quadraticCurveTo(s * 0.4, -s * 0.5, s * 1.15, 0.6); x.fill(); stroke(x, [[-0.1, -s + 0.05], [0.25, -s * 0.6], [0.05, -s * 0.2]], 0.16, '#ff8a3a', true); stroke(x, [[0.2, -s + 0.05], [0.6, -s * 0.7], [0.9, -s * 0.35]], 0.1, '#ff6a30', true); dab(x, 0, -s, 0.5, 0.1, '#ffd06b'); for (let k = 0; k < 5; k++) dab(x, 0.2 + k * 0.35, -s - 0.5 - k * 0.45, 0.4 + k * 0.17, 0.3 + k * 0.12, 'rgba(70,30,60,.5)'); }); fillRidge(x, w, h, ridge(w, g - 1.6, 0.5, 7), P.far); },
      (x, w, h, g, P) => { const at = ridge(w, g - 1.0, 0.35, 11); along(x, w, 9, 14, (p, i, r) => { x.translate(0, at(p) + 0.3); x.fillStyle = P.mid; const s = 0.9 + r(1) * 1.3, q = 0.4 + r(2) * 0.4; x.beginPath(); x.moveTo(-q, 0); x.lineTo(-q * 0.35, -s * 0.8); x.lineTo(q * 0.1, -s); x.lineTo(q * 0.45, -s * 0.6); x.lineTo(q, 0); x.fill(); }); fillRidge(x, w, h, at, P.mid); x.save(); x.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) glow(x, hash(i, 91) * w, g - 0.2, 1.4, 'rgba(255,90,40,.28)'); x.restore(); },
      (x, w, h, g, P) => { const at = ridge(w, g - 0.5, 0.3, 21); along(x, w, 6, 24, (p, i, r) => { x.translate(0, at(p) + 0.2); const c = '#40203c'; stroke(x, [[0, 0], [0.05, -0.8], [0.0, -1.5]], 0.16, c, true); stroke(x, [[0.03, -0.8], [0.45, -1.2]], 0.1, c); stroke(x, [[0.02, -1.05], [-0.4, -1.5]], 0.09, c); if (r(1) < 0.5) dab(x, 0.45, -1.22, 0.07, 0.07, '#ff8a3a'); }); fillRidge(x, w, h, at, P.near); for (let i = 0; i < 12; i++) { const p = hash(i, 81) * w; stroke(x, [[p, at(p) + 0.12], [p + 0.3, at(p) + 0.4], [p + 0.2, at(p) + 0.8]], 0.05, 'rgba(255,120,50,.7)'); } },
    ],
  };
  const SPEEDS = [0.1, 0.25, 0.5];

  /** All the scenery of a place, painted once for a screen of W x H pixels with tiles of T pixels. */
  function paint(place, W, H, T) {
    const P = PLACES[place], Hh = H / T, g = Hh * 0.72, sc = Math.min(1, 900 / H);
    const wide = Math.max(18, (W / T) * 1.25), layers = LAYERS[place].map((draw) => {
      const k = T * sc, c = makeCanvas(Math.round(wide * k), Math.round((Hh + 2) * k)), x = c.getContext('2d');
      x.scale(k, k); x.beginPath(); x.rect(0, 0, wide, Hh + 2); x.clip();
      draw(x, wide, Hh + 2, g + 1, P);
      return c;
    });
    const sky = makeCanvas(Math.round(W * 0.5), Math.round(H * 0.5)), x = sky.getContext('2d');
    x.scale(T * 0.5, T * 0.5);
    x.fillStyle = fade(x, 0, 0, 0, g + 0.5, P.sky); x.fillRect(0, 0, W / T + 1, Hh + 1);
    if (P.sun) { const sx = P.sun[0] * (W / T), sy = P.sun[1] * Hh, r = P.sun[2]; glow(x, sx, sy, r * 4.2, P.dark ? 'rgba(255,240,200,.35)' : 'rgba(255,250,215,.8)'); dab(x, sx, sy, r, r, P.sun[3]); if (place === 'roofs') { dab(x, sx + 0.25, sy - 0.1, 0.16, 0.13, 'rgba(210,190,160,.5)'); dab(x, sx - 0.3, sy + 0.25, 0.22, 0.17, 'rgba(210,190,160,.45)'); } }
    return { place, P, sky, layers, wide, W, H, T, g, ground: earth(place, P, T * sc), sc };
  }
  /** A square of the ground's inside, and its top edge, to be repeated. */
  function earth(place, P, k) {
    const n = 6, c = makeCanvas(Math.round(n * k), Math.round(5 * k)), x = c.getContext('2d');
    x.scale(k, k);
    x.fillStyle = fade(x, 0, 0, 0, 5, [P.soil[0], [0.45, mixc(P.soil[0], P.soil[1], 0.75)], P.soil[1]].map((q, i) => (Array.isArray(q) ? q : [i / 2, q]))); x.fillRect(0, 0, n, 5);
    const put = (i, draw) => { const px = hash(i, 11) * n, py = 0.55 + hash(i, 12) * 4.2; for (const o of [-n, 0, n]) { x.save(); x.translate(px + o, py); draw(hash(i, 13), hash(i, 14)); x.restore(); } };
    if (P.style === 'strata') { for (let i = 0; i < 6; i++) { const y = 0.5 + i * 0.72; x.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(30,0,40,.1)'; x.beginPath(); x.moveTo(0, y); for (let q = 0; q <= n; q += 0.25) x.lineTo(q, y + Math.sin((q / n) * TAU * (1 + (i % 3)) + i) * 0.09); for (let q = n; q >= 0; q -= 0.25) x.lineTo(q, y + 0.36 + Math.sin((q / n) * TAU * (1 + (i % 2)) + i * 2) * 0.08); x.fill(); } }
    if (P.style === 'house') { for (let r = 0; r < 14; r++) for (let q = -1; q < 9; q++) { x.fillStyle = `rgba(${hash(r, q) < 0.5 ? '255,220,255' : '20,0,50'},${(0.04 + 0.07 * hash(q + 9, r)).toFixed(3)})`; x.fillRect(q * 0.75 + (r % 2) * 0.375, r * 0.36, 0.7, 0.31); } for (let i = 0; i < 4; i++) { const px = 0.55 + i * 1.5; if (hash(i, 77) < 0.8) { x.fillStyle = '#2b2350'; x.beginPath(); x.roundRect(px, 0.85, 0.72, 0.95, 0.1); x.fill(); x.fillStyle = hash(i, 78) < 0.75 ? '#ffd27a' : '#5f5a9a'; x.beginPath(); x.roundRect(px + 0.07, 0.92, 0.58, 0.81, 0.06); x.fill(); stroke(x, [[px + 0.36, 0.92], [px + 0.36, 1.73]], 0.05, '#2b2350'); stroke(x, [[px + 0.07, 1.3], [px + 0.65, 1.3]], 0.05, '#2b2350'); } } } else if (P.style === 'cloud') { for (let i = 0; i < 26; i++) put(i, (a, b) => dab(x, 0, 0, 0.3 + a * 0.4, 0.2 + b * 0.2, i % 2 ? 'rgba(255,255,255,.35)' : 'rgba(170,140,225,.16)')); } else for (let i = 0; i < 22; i++) put(i, (a, b) => { const r = 0.07 + a * 0.13; dab(x, 0, 0, r * 1.3, r, P.dots, b * 2); dab(x, -r * 0.3, -r * 0.35, r * 0.6, r * 0.32, 'rgba(255,255,255,.22)', b * 2); });
    if (place === 'ember') for (let i = 0; i < 7; i++) put(i + 50, (a, b) => { stroke(x, [[-0.3, -0.2], [0, 0], [0.1, 0.3 + a * 0.3]], 0.05, 'rgba(255,120,50,.85)'); stroke(x, [[0, 0], [0.3, -0.1 - b * 0.2]], 0.04, 'rgba(255,190,80,.8)'); });
    if (place === 'cave') for (let i = 0; i < 5; i++) put(i + 60, (a) => { crystal(x, 0.3 + a * 0.2, '#4fb9c0', '#9af0e6', a - 0.5); });
    if (place === 'beach') for (let i = 0; i < 5; i++) put(i + 70, (a, b) => { x.rotate(b * 6); x.fillStyle = '#fff3dc'; x.beginPath(); x.arc(0, 0, 0.13, Math.PI, 0); x.lineTo(0, 0.1); x.fill(); void a; });
    return c;
  }

  /** The far scenery, moved for a camera at camX, camY (tiles). */
  function drawBack(x, S, camX, camY) {
    const { W, H, T, wide } = S;
    x.drawImage(S.sky, 0, 0, W, H);
    S.layers.forEach((c, i) => {
      const v = SPEEDS[i], w = wide * T, off = (((camX * v) * T) % w + w) % w, y = (-1 + camY * (0.12 + v * 0.55)) * T, h = c.height / S.sc;
      for (let px = -off; px < W; px += w) x.drawImage(c, px, y, w + 0.6, h);
    });
    // a breath of mist over the lot, so the play in front stands out
    x.fillStyle = S.veil || (S.veil = fade(x, 0, 0, 0, H, [[0, S.P.dark ? 'rgba(15,10,45,.1)' : 'rgba(255,255,255,.05)'], [0.72, S.P.dark ? 'rgba(15,10,45,.22)' : 'rgba(255,255,255,.24)'], [1, S.P.dark ? 'rgba(15,10,45,.3)' : 'rgba(255,255,255,.12)']]));
    x.fillRect(0, 0, W, H);
  }

  /** What is down there in the gaps: water, mist, the street or lava. Drawn in tiles, from x0 to x1, its top at y. */
  function drawPit(x, S, x0, x1, y, deep, clock) {
    const [a, b] = S.P.pit, wavy = (q, k) => Math.sin(q * 1.7 + clock * 1.6 + k) * 0.07 + Math.sin(q * 3.1 - clock * 1.1 + k * 2) * 0.04, soft = S.place === 'roofs' || S.place === 'canyon' || S.place === 'clouds' || S.place === 'wood';
    x.fillStyle = fade(x, 0, y - 1.3, 0, y + 0.1, [b + '00', b + 'b0']); x.fillRect(x0, y - 1.3, x1 - x0, 1.4);
    if (soft) { x.fillStyle = fade(x, 0, y - 1.4, 0, y + deep, [[0, b + '00'], [0.35, a + 'cc'], [1, b]]); x.fillRect(x0, y - 1.4, x1 - x0, deep + 1.4); if (S.place === 'clouds') for (let q = Math.floor(x0 / 1.6) * 1.6; q < x1 + 1; q += 1.6) { x.save(); x.translate(q + Math.sin(clock * 0.5 + q) * 0.2, y + 0.35); puff(x, 0.62, 'rgba(255,240,252,.9)', 'rgba(200,170,235,.6)'); x.restore(); } return; }
    if (S.place === 'ember') { x.fillStyle = fade(x, 0, y - 1.6, 0, y, ['rgba(255,120,40,0)', 'rgba(255,140,50,.5)']); x.fillRect(x0, y - 1.6, x1 - x0, 1.6); }
    x.fillStyle = fade(x, 0, y, 0, y + deep, [a, b]);
    x.beginPath(); x.moveTo(x0, y + deep); for (let q = x0; q <= x1 + 0.01; q += 0.22) x.lineTo(q, y + wavy(q, 0)); x.lineTo(x1, y + deep); x.fill();
    x.lineCap = 'round';
    x.strokeStyle = S.place === 'ember' ? '#fff0a0' : S.place === 'cave' ? '#7ff0e6' : 'rgba(255,255,255,.85)'; x.lineWidth = 0.07; x.beginPath(); for (let q = x0; q <= x1 + 0.01; q += 0.22) x.lineTo(q, y + wavy(q, 0)); x.stroke();
    for (let q = Math.floor(x0); q < x1; q++) { const h = hash(q, 7); x.strokeStyle = S.place === 'ember' ? 'rgba(255,235,140,.6)' : 'rgba(255,255,255,.35)'; x.lineWidth = 0.05; const px = q + h + Math.sin(clock * 0.8 + q) * 0.2, py = y + 0.35 + h * 0.9; x.beginPath(); x.moveTo(px, py); x.lineTo(px + 0.3 + h * 0.3, py); x.stroke(); }
  }

  /** One piece of ground from x0 to x1, its top at y (tiles, down), its sides cut off at a gap. */
  function drawGround(x, S, g, y, deep) {
    const P = S.P, w = g.x1 - g.x0, r = 0.2;
    x.save();
    x.beginPath(); x.roundRect(g.x0, y, w, deep + 1, [r, r, 0, 0]); x.clip();
    const n = 6, from = Math.floor(g.x0 / n) * n;
    for (let q = from; q < g.x1; q += n) x.drawImage(S.ground, q, y, n + 0.02, 5);
    if (deep > 5) { x.fillStyle = P.soil[1]; x.fillRect(g.x0, y + 4.98, w, deep); }
    x.fillStyle = fade(x, g.x0, 0, g.x0 + 0.5, 0, ['rgba(255,255,255,.25)', 'rgba(255,255,255,0)']); x.fillRect(g.x0, y, 0.5, deep);
    x.fillStyle = fade(x, g.x1 - 0.6, 0, g.x1, 0, ['rgba(20,0,40,0)', 'rgba(20,0,40,.32)']); x.fillRect(g.x1 - 0.6, y, 0.6, deep);
    x.restore();
    top(x, S, g, y, w);
  }
  function top(x, S, g, y, w) {
    const P = S.P, place = S.place, a = g.x0, b = g.x1;
    if (place === 'roofs') {
      x.fillStyle = A.INK; x.beginPath(); x.roundRect(a - 0.2, y - 0.04, w + 0.4, 0.5, 0.1); x.fill();
      for (let q = a - 0.16, i = 0; q < b + 0.1; q += 0.4, i++) { const e = Math.min(0.4, b + 0.16 - q); x.fillStyle = i % 2 ? P.top : mixc(P.top, P.topDark, 0.4); x.beginPath(); x.roundRect(q, y, e, 0.4, [0.04, 0.04, 0.18, 0.18]); x.fill(); }
      x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(a - 0.12, y + 0.02, w + 0.24, 0.06);
      return;
    }
    if (place === 'clouds') { for (let q = a + 0.32, i = 0; q < b; q += 0.62, i++) dab(x, Math.min(q, b - 0.3), y + 0.18, 0.44, 0.3 + 0.08 * (i % 2), P.topDark); for (let q = a + 0.32, i = 0; q < b; q += 0.62, i++) dab(x, Math.min(q, b - 0.3), y + 0.1, 0.42, 0.22 + 0.07 * (i % 2), P.top); x.fillStyle = P.top; x.beginPath(); x.roundRect(a, y - 0.02, w, 0.2, 0.1); x.fill(); return; }
    const drip = place === 'snow' ? 0.3 : place === 'beach' ? 0.16 : 0.24, step = place === 'ember' || place === 'canyon' ? 0.7 : 0.42;
    const edge = (d, grow) => { x.beginPath(); x.moveTo(a - grow, y + 0.12); x.quadraticCurveTo(a - grow, y - 0.03, a + 0.14, y - 0.03); x.lineTo(b - 0.14, y - 0.03); x.quadraticCurveTo(b + grow, y - 0.03, b + grow, y + 0.12); x.lineTo(b + grow, y + d); const k = Math.max(1, Math.round((w + grow * 2) / step)), s = (w + grow * 2) / k; for (let i = 0; i < k; i++) { const px = b + grow - i * s, dd = d + (hash(Math.round(px * 3), 5) - 0.2) * drip; x.quadraticCurveTo(px - s * 0.5, y + dd + drip, px - s, y + d); } x.closePath(); };
    x.fillStyle = P.topDark; edge(0.26, 0.07); x.fill();
    x.fillStyle = P.top; edge(0.13, 0.05); x.fill();
    x.fillStyle = 'rgba(255,255,255,.38)'; x.beginPath(); x.roundRect(a + 0.08, y - 0.015, w - 0.16, 0.055, 0.03); x.fill();
    if (place === 'hills' || place === 'jungle' || place === 'wood') { x.fillStyle = P.top; for (let q = Math.ceil(a * 2.2) / 2.2 + 0.1; q < b - 0.1; q += 1 / 2.2) { const h = hash(Math.round(q * 10), 3); if (h < 0.55) { x.beginPath(); x.moveTo(q - 0.07, y + 0.02); x.quadraticCurveTo(q - 0.05, y - 0.1, q - 0.1 + h * 0.1, y - 0.12 - h * 0.12); x.quadraticCurveTo(q + 0.04, y - 0.08, q + 0.07, y + 0.02); x.fill(); } } }
  }

  /** Small things that stand on the ground, behind the hero. They are low and pale, never like something to jump over. */
  const PROPS = {
    hills: [(x) => { for (const a of [-0.3, 0.3]) { x.fillStyle = '#f6e6c8'; x.fillRect(a - 0.05, -0.55, 0.1, 0.57); } x.fillRect(-0.55, -0.46, 1.1, 0.08); x.fillRect(-0.55, -0.24, 1.1, 0.08); }, (x, r, t) => flower(x, r, t, ['#ff9ec4', '#ffffff', '#ffb36b'][Math.floor(r * 3)])],
    beach: [(x, r) => { x.rotate(r - 0.5); star5(x, 0.16, '#ff9a7a'); }, (x) => { stroke(x, [[-0.05, 0], [-0.12, -0.4]], 0.04, '#6cc08f'); stroke(x, [[0, 0], [0.02, -0.5]], 0.04, '#7fd3a0'); stroke(x, [[0.05, 0], [0.16, -0.38]], 0.04, '#6cc08f'); }],
    wood: [(x) => { x.fillStyle = '#f3e3cb'; x.fillRect(-0.05, -0.2, 0.1, 0.22); x.fillStyle = '#e06a4c'; x.beginPath(); x.ellipse(0, -0.2, 0.2, 0.16, 0, Math.PI, 0); x.fill(); }, (x, r) => { for (let i = 0; i < 3; i++) dab(x, i * 0.16 - 0.16, -0.05, 0.1, 0.05, ['#f0a93f', '#e2743f', '#ffce6b'][(i + Math.floor(r * 3)) % 3], i); }],
    canyon: [(x) => { dab(x, 0, -0.08, 0.2, 0.12, '#a9523a'); dab(x, 0.2, -0.05, 0.12, 0.08, '#c0603f'); }, (x) => { for (const a of [-0.5, 0, 0.5]) stroke(x, [[0, 0], [a * 0.3, -0.34]], 0.035, '#d9b26b'); }],
    snow: [(x) => { dab(x, 0, -0.04, 0.35, 0.12, '#ffffff'); }, (x) => { stroke(x, [[0, 0], [0, -0.42]], 0.04, '#8a6a6a'); stroke(x, [[0, -0.2], [0.14, -0.36]], 0.03, '#8a6a6a'); dab(x, 0.14, -0.38, 0.05, 0.05, '#ff7f8f'); }],
    cave: [(x, r, t) => { glow(x, 0, -0.25, 0.5, 'rgba(120,255,220,.45)', 0.7 + 0.3 * Math.sin(t * 2 + r * 9)); stroke(x, [[0, 0], [0, -0.22]], 0.05, '#cfd4ff'); dab(x, 0, -0.26, 0.13, 0.08, '#8ff5df'); }, (x) => crystal(x, 0.32, '#5a4fb0', '#a598f0', 0.2)],
    jungle: [(x) => { for (const a of [-0.6, 0, 0.6]) { x.save(); x.rotate(a); x.fillStyle = '#3fa565'; x.beginPath(); x.ellipse(0, -0.24, 0.09, 0.26, 0, 0, TAU); x.fill(); x.restore(); } }, (x, r, t) => flower(x, r, t, '#ff9ab8')],
    roofs: [(x) => { x.fillStyle = '#4a3f7a'; x.fillRect(-0.14, -0.4, 0.28, 0.42); x.fillRect(-0.18, -0.46, 0.36, 0.1); }, (x, r, t) => { glow(x, 0, -0.42, 0.55, 'rgba(255,190,90,.5)', 0.8 + 0.2 * Math.sin(t * 3 + r * 7)); stroke(x, [[0, 0], [0, -0.3]], 0.05, '#2b2350'); dab(x, 0, -0.42, 0.12, 0.14, '#ffce7a'); }],
    clouds: [(x, r, t) => { x.translate(0, -0.3 + Math.sin(t * 2 + r * 8) * 0.05); star5(x, 0.12, '#ffe79a'); }, (x) => { dab(x, 0, -0.05, 0.3, 0.14, '#ffffff'); }],
    ember: [(x) => { x.fillStyle = '#5a3f55'; x.beginPath(); x.moveTo(-0.16, 0.02); x.lineTo(-0.04, -0.34); x.lineTo(0.14, 0.02); x.fill(); }, (x, r, t) => { glow(x, 0, -0.1, 0.4, 'rgba(255,130,50,.6)', 0.6 + 0.4 * Math.sin(t * 4 + r * 9)); dab(x, 0, -0.03, 0.12, 0.05, '#ff9a4d'); }],
  };
  function star5(x, r, c) { x.fillStyle = c; x.fill(A.starPath(0, 0, r, 5, 0.5)); }
  function flower(x, r, t, c) { const s = Math.sin(t * 2 + r * 9) * 0.03; stroke(x, [[0, 0], [s, -0.18], [s * 2, -0.32]], 0.035, '#4f9e35', true); for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5; dab(x, s * 2 + Math.cos(a) * 0.07, -0.34 + Math.sin(a) * 0.07, 0.055, 0.055, c); } dab(x, s * 2, -0.34, 0.04, 0.04, '#fff3c0'); }

  /** Things in the air of a place: leaves, snow, sparks. Drawn over the far scenery, in pixels. */
  const AIR = { wood: ['#f0a93f', '#e2743f', '#ffce6b'], snow: ['#ffffff'], ember: ['#ffb347', '#ff7a2f'], cave: ['#9af0e6', '#c9b8ff'], clouds: ['#fff6d6'], jungle: ['#eaffb0'], hills: ['#ffffff'] };
  function drawAir(x, S, camX, clock, calm) {
    const c = AIR[S.place];
    if (!c || calm) return;
    const { W, H, T } = S, n = S.place === 'snow' ? 46 : S.place === 'ember' ? 30 : 14, up = S.place === 'ember' || S.place === 'cave' || S.place === 'jungle' || S.place === 'hills';
    for (let i = 0; i < n; i++) {
      const v = 0.3 + hash(i, 1) * 0.5, fall = S.place === 'snow' ? 0.09 : 0.06, q = (hash(i, 2) + clock * fall * (0.6 + v)) % 1;
      const px = ((((hash(i, 3) * W * 1.2 - camX * T * (0.35 + v * 0.4) + Math.sin(clock * (0.6 + v) + i) * T * 0.4) % (W * 1.2)) + W * 1.2) % (W * 1.2)) - W * 0.1, py = (up ? 1 - q : q) * H, r = T * (0.03 + hash(i, 4) * 0.035);
      if (S.place === 'wood') dab(x, px, py, r * 2.1, r * 1.1, c[i % 3], clock * 1.6 + i); else { if (S.P.dark) dab(x, px, py, r * 2.4, r * 2.4, S.place === 'ember' ? 'rgba(255,120,40,.22)' : 'rgba(140,240,230,.16)'); dab(x, px, py, r, r, c[i % c.length]); }
    }
  }

  root.BopWorld = { PLACES, PROPS, paint, drawBack, drawPit, drawGround, drawAir, mixc, puff };
})(typeof window !== 'undefined' ? window : globalThis);
