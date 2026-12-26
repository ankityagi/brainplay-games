/* Hand Slam: the look of the courts. Turns metres into screen pixels and paints each opponent's home
   court once into a picture, so that drawing it again costs next to nothing while the camera works. */
(function (root) {
  'use strict';
  const E = root.SlamEngine;
  const CAM = { y: -4.2, z: 3.4, pitch: (17 * Math.PI) / 180 };
  const cos = Math.cos(CAM.pitch), sin = Math.sin(CAM.pitch);
  const makeCanvas = (w, h) => {
    if (root.SLAM_CANVAS) return root.SLAM_CANVAS(w, h);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  };

  /** How the court sits on a w by h screen. `put` answers a place on the screen and `k`, pixels a metre there. */
  function lens(w, h) {
    const f = 1.1 * Math.min(h, w / 1.22);
    const cy = h * 0.5 + Math.max(0, h - w / 1.22) * 0.1;
    const put = (x, y, z) => {
      const dy = y - CAM.y, dz = (z || 0) - CAM.z;
      const deep = Math.max(0.4, dy * cos - dz * sin);
      const up = dy * sin + dz * cos;
      return { x: w / 2 + (x * f) / deep, y: cy - (up * f) / deep, k: f / deep };
    };
    return { w, h, f, put, sky: cy - (f * sin) / cos };
  }

  const PLACES = {
    'Pond Lawn': { sky: ['#8fd9e8', '#e9f7cf'], land: '#6cb344', land2: '#5aa03a', court: '#3f8f3c', inner: '#4aa045', line: '#fffbe6', wall: '#2f6b3a', net: '#f7f3dc' },
    'Red Desert': { sky: ['#ff9a4d', '#ffe0a3'], land: '#e2925a', land2: '#d47f48', court: '#b5482b', inner: '#c65734', line: '#fff3df', wall: '#7d2f22', net: '#ffe9cc' },
    'Coral Beach': { sky: ['#36bdf0', '#c9f3f2'], land: '#f3d696', land2: '#e8c57e', court: '#0f8f9c', inner: '#16a5ae', line: '#ffffff', wall: '#ff7a66', net: '#ffffff' },
    'Snow Dome': { sky: ['#1d2b66', '#7fa9e6'], land: '#e6f1fb', land2: '#cfe2f5', court: '#4f86cf', inner: '#5f98de', line: '#ffffff', wall: '#2c4b94', net: '#eaf4ff' },
    'Midnight Stadium': { sky: ['#0b0a2a', '#33206b'], land: '#241a55', land2: '#1c1445', court: '#3a2391', inner: '#4a2fae', line: '#7df5e6', wall: '#120c33', net: '#e7e2ff' },
    'Practice Court': { sky: ['#a7dcf0', '#eef8ee'], land: '#8fa7a0', land2: '#7f9790', court: '#23665f', inner: '#2b776e', line: '#ffffff', wall: '#b4583f', net: '#f4f4ee' },
  };

  function poly(x, pts, color) {
    x.fillStyle = color;
    x.beginPath();
    pts.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)));
    x.closePath();
    x.fill();
  }
  const blob = (x, cx, cy, rx, ry, color) => { x.fillStyle = color; x.beginPath(); x.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2); x.fill(); };
  const box = (x, a, b, w, h, r, color) => { x.fillStyle = color; x.beginPath(); x.roundRect(a, b, w, h, r); x.fill(); };

  // ---- things that stand around the courts. All take a place in metres and draw at the right size. ----
  function tree(x, L, px, py, size, leaf, dark, trunk) {
    const p = L.put(px, py, 0), u = p.k * size;
    blob(x, p.x, p.y, u * 0.7, u * 0.14, 'rgba(0,0,0,.18)');
    box(x, p.x - u * 0.1, p.y - u * 0.9, u * 0.2, u * 0.95, u * 0.06, trunk);
    for (const [a, b, r] of [[-0.45, -1.15, 0.5], [0.45, -1.1, 0.52], [0, -1.6, 0.62]]) blob(x, p.x + a * u, p.y + b * u, r * u, r * u * 0.92, dark);
    for (const [a, b, r] of [[-0.5, -1.25, 0.4], [0.35, -1.25, 0.4], [-0.08, -1.75, 0.5]]) blob(x, p.x + a * u, p.y + b * u, r * u, r * u * 0.88, leaf);
  }
  function pine(x, L, px, py, size) {
    const p = L.put(px, py, 0), u = p.k * size;
    blob(x, p.x, p.y, u * 0.6, u * 0.12, 'rgba(40,70,130,.25)');
    box(x, p.x - u * 0.08, p.y - u * 0.4, u * 0.16, u * 0.42, u * 0.04, '#5b4a5e');
    for (let i = 0; i < 3; i++) {
      const y = p.y - u * (0.3 + i * 0.5), w = u * (0.62 - i * 0.15);
      poly(x, [{ x: p.x - w, y }, { x: p.x, y: y - u * 0.85 }, { x: p.x + w, y }], '#2d6a72');
      poly(x, [{ x: p.x - w * 0.55, y: y - u * 0.38 }, { x: p.x, y: y - u * 0.85 }, { x: p.x + w * 0.4, y: y - u * 0.5 }, { x: p.x + w * 0.05, y: y - u * 0.42 }], '#f3f9ff');
    }
  }
  function cactus(x, L, px, py, size) {
    const p = L.put(px, py, 0), u = p.k * size;
    blob(x, p.x, p.y, u * 0.5, u * 0.1, 'rgba(90,30,10,.25)');
    x.lineCap = 'round'; x.lineJoin = 'round';
    for (const [c, d, w] of [['#2f7a4d', 0, 0.3], ['#4b9c5f', -0.06, 0.14]]) {
      x.strokeStyle = c; x.lineWidth = u * w;
      x.beginPath(); x.moveTo(p.x + d * u, p.y - u * 0.1); x.lineTo(p.x + d * u, p.y - u * 1.6); x.stroke();
      x.lineWidth = u * w * 0.75;
      x.beginPath(); x.moveTo(p.x + d * u, p.y - u * 0.65); x.lineTo(p.x + (0.45 + d) * u, p.y - u * 0.65); x.lineTo(p.x + (0.45 + d) * u, p.y - u * 1.15); x.stroke();
      x.beginPath(); x.moveTo(p.x + d * u, p.y - u * 0.85); x.lineTo(p.x + (-0.42 + d) * u, p.y - u * 0.85); x.lineTo(p.x + (-0.42 + d) * u, p.y - u * 1.3); x.stroke();
    }
  }
  function palm(x, L, px, py, size, way) {
    const p = L.put(px, py, 0), u = p.k * size;
    blob(x, p.x, p.y, u * 0.5, u * 0.1, 'rgba(120,80,20,.25)');
    x.strokeStyle = '#a9713f'; x.lineWidth = u * 0.17; x.lineCap = 'round';
    const tx = p.x + way * u * 0.5, ty = p.y - u * 2.1;
    x.beginPath(); x.moveTo(p.x, p.y); x.quadraticCurveTo(p.x + way * u * 0.05, p.y - u * 1.2, tx, ty); x.stroke();
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.62, ex = tx + Math.cos(a) * u * 1.05, ey = ty + Math.sin(a) * u * 0.5 + u * 0.35;
      x.fillStyle = i % 2 ? '#2aa06a' : '#1f8559';
      x.beginPath(); x.moveTo(tx, ty); x.quadraticCurveTo((tx + ex) / 2, ty + Math.sin(a) * u * 0.7 - u * 0.12, ex, ey); x.quadraticCurveTo((tx + ex) / 2, ty + Math.sin(a) * u * 0.45 + u * 0.12, tx, ty); x.fill();
    }
    blob(x, tx - u * 0.08, ty + u * 0.1, u * 0.1, u * 0.1, '#7b4a27'); blob(x, tx + u * 0.1, ty + u * 0.12, u * 0.1, u * 0.1, '#8d5831');
  }
  function parasol(x, L, px, py, size, a, b) {
    const p = L.put(px, py, 0), u = p.k * size;
    blob(x, p.x, p.y, u * 0.75, u * 0.14, 'rgba(120,80,20,.22)');
    x.strokeStyle = '#fff'; x.lineWidth = u * 0.07; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x, p.y - u * 1.5); x.stroke();
    x.save(); x.beginPath(); x.ellipse(p.x, p.y - u * 1.2, u * 0.9, u * 0.62, 0, Math.PI, 0); x.closePath(); x.clip();
    x.fillStyle = a; x.fillRect(p.x - u, p.y - u * 2, u * 2, u);
    x.fillStyle = b;
    for (const i of [-1, 1]) { x.beginPath(); x.moveTo(p.x, p.y - u * 1.85); x.lineTo(p.x + i * u * 0.28, p.y - u * 1.15); x.lineTo(p.x + i * u * 0.62, p.y - u * 1.15); x.closePath(); x.fill(); }
    x.restore();
  }
  /** A row of little round fans on a bank or a stand. */
  function crowd(x, L, y, z, from, to, gap, colors, rand, size) {
    for (let px = from; px <= to; px += gap) {
      const p = L.put(px + (rand() - 0.5) * gap * 0.3, y, z + rand() * 0.1), u = p.k * (size || 0.36) * (0.9 + rand() * 0.25);
      const c = colors[Math.floor(rand() * colors.length)];
      blob(x, p.x, p.y, u, u * 1.15, c);
      if (rand() < 0.5) { blob(x, p.x - u * 0.6, p.y - u * 0.95, u * 0.3, u * 0.36, c); blob(x, p.x + u * 0.6, p.y - u * 0.95, u * 0.3, u * 0.36, c); }
      for (const s of [-1, 1]) { blob(x, p.x + s * u * 0.32, p.y - u * 0.25, u * 0.2, u * 0.24, '#fff'); blob(x, p.x + s * u * 0.32, p.y - u * 0.2, u * 0.1, u * 0.12, '#1c1430'); }
    }
  }

  function scenery(x, L, name, rand) {
    const { w, h, sky } = L;
    const foot = Math.max(sky, L.put(0, 40, 0).y) + 4; // where the ground begins
    if (name === 'Pond Lawn') {
      blob(x, w * 0.8, sky * 0.45, h * 0.055, h * 0.055, '#fff6c2');
      for (const [a, b, c] of [[0.12, 0.05, '#a6d98a'], [0.42, 0.075, '#95cf7b'], [0.82, 0.06, '#a6d98a'], [1.02, 0.08, '#95cf7b']]) blob(x, w * a, foot, w * 0.26, h * b * 1.3, c);
    } else if (name === 'Red Desert') {
      blob(x, w * 0.24, sky * 0.6, h * 0.07, h * 0.07, '#fff0bd');
      for (const [a, ww, hh, c] of [[0.02, 0.2, 0.11, '#c8653a'], [0.63, 0.16, 0.13, '#c8653a'], [0.82, 0.24, 0.085, '#d97b48']]) poly(x, [{ x: w * a, y: foot }, { x: w * (a + ww * 0.12), y: sky - h * hh }, { x: w * (a + ww * 0.8), y: sky - h * hh }, { x: w * (a + ww), y: foot }], c);
    } else if (name === 'Coral Beach') {
      x.fillStyle = '#1593c4'; x.fillRect(0, sky - 2, w, h * 0.075);
      x.fillStyle = '#4fc3dc'; x.fillRect(0, sky + h * 0.045, w, h * 0.03);
      x.fillStyle = '#fff'; x.fillRect(0, sky + h * 0.07, w, h * 0.006);
      blob(x, w * 0.16, sky * 0.5, h * 0.05, h * 0.05, '#fff3b0');
      for (const [a, s] of [[0.7, 1], [0.36, 0.7]]) { const u = h * 0.05 * s; poly(x, [{ x: w * a, y: sky }, { x: w * a, y: sky - u * 1.7 }, { x: w * a + u, y: sky }], '#fff'); poly(x, [{ x: w * a - u * 0.8, y: sky }, { x: w * a - u * 0.1, y: sky - u * 1.4 }, { x: w * a - u * 0.1, y: sky }], '#ff7a66'); box(x, w * a - u * 0.8, sky, u * 1.9, u * 0.28, u * 0.14, '#7b3f2d'); }
      for (const [a, b, s] of [[0.52, 0.35, 1], [0.86, 0.5, 0.8]]) for (const [dx, r] of [[-0.05, 0.022], [0, 0.034], [0.05, 0.024]]) blob(x, w * a + dx * h * s, h * 0.12 * b, r * h * 1.5 * s, r * h * 0.8 * s, 'rgba(255,255,255,.85)');
    } else if (name === 'Snow Dome') {
      for (const [a, c] of [[0.3, 'rgba(116,255,205,.35)'], [0.55, 'rgba(150,140,255,.35)'], [0.7, 'rgba(116,255,205,.25)']]) { x.fillStyle = c; x.beginPath(); x.moveTo(w * (a - 0.3), sky * 0.5); x.bezierCurveTo(w * (a - 0.1), -sky * 0.4, w * (a + 0.1), sky * 0.9, w * (a + 0.35), sky * 0.05); x.lineTo(w * (a + 0.35), sky * 0.45); x.bezierCurveTo(w * (a + 0.1), sky * 1.2, w * (a - 0.1), sky * 0.1, w * (a - 0.3), sky * 0.8); x.fill(); }
      for (const [a, hh] of [[0.0, 0.12], [0.3, 0.09], [0.62, 0.13], [0.92, 0.1]]) { const c = w * a, u = h * hh; poly(x, [{ x: c - u * 2.4, y: foot }, { x: c, y: sky - u }, { x: c + u * 2.4, y: foot }], '#8fb4e6'); poly(x, [{ x: c - u * 0.62, y: sky - u * 0.62 }, { x: c, y: sky - u }, { x: c + u * 0.62, y: sky - u * 0.62 }, { x: c + u * 0.2, y: sky - u * 0.5 }, { x: c - u * 0.15, y: sky - u * 0.66 }], '#fff'); }
    } else if (name === 'Midnight Stadium') {
      for (let i = 0; i < 40; i++) blob(x, rand() * w, rand() * sky, 1 + rand() * h * 0.0022, 1 + rand() * h * 0.0022, 'rgba(255,255,255,.8)');
    } else {
      for (const [a, b, s] of [[0.2, 0.4, 1], [0.7, 0.3, 1.1]]) for (const [dx, r] of [[-0.05, 0.022], [0, 0.034], [0.05, 0.024]]) blob(x, w * a + dx * h * s, h * 0.12 * b, r * h * 1.5 * s, r * h * 0.8 * s, '#fff');
    }
  }

  function surroundings(x, L, name, P, rand) {
    const { put } = L;
    const back = E.COURT.long + 5.2;
    const wall = (z, color) => { const a = put(-16, back, 0), b = put(16, back, z); x.fillStyle = color; x.fillRect(a.x, b.y, b.x - a.x, a.y - b.y); };
    if (name === 'Midnight Stadium') {
      const fans = ['#ff5c8a', '#ffd23f', '#5ad1ff', '#9dff7a', '#ff9f4a', '#c79bff'];
      for (let r = 3; r >= 0; r--) { const a = put(-18, back + 1 + r, 1 + r * 0.75), b = put(18, back + 1 + r, 1 + r * 0.75); x.fillStyle = r % 2 ? '#2d1f6e' : '#362580'; x.fillRect(0, a.y, L.w, L.h * 0.08); void b; crowd(x, L, back + 1 + r, 1.35 + r * 0.75, -13, 13, 0.82, fans, rand, 0.3); }
      wall(1.05, '#1b1249');
      for (const s of [-1, 1]) { const b = put(s * 8.6, back, 0), t = put(s * 8.6, back, 5.2); x.strokeStyle = '#8f86c9'; x.lineWidth = b.k * 0.2; x.beginPath(); x.moveTo(b.x, b.y); x.lineTo(t.x, t.y); x.stroke(); const u = b.k; const g = x.createRadialGradient(t.x, t.y, 0, t.x, t.y, u * 4); g.addColorStop(0, 'rgba(255,250,210,.75)'); g.addColorStop(1, 'rgba(255,250,210,0)'); x.fillStyle = g; x.fillRect(t.x - u * 4, t.y - u * 4, u * 8, u * 8); box(x, t.x - u * 0.9, t.y - u * 0.45, u * 1.8, u * 0.9, u * 0.12, '#fffbe0'); }
    } else if (name === 'Practice Court') {
      wall(2.4, P.wall);
      const a = put(-16, back, 2.4), b = put(16, back, 0), rows = 7;
      x.strokeStyle = 'rgba(255,220,190,.28)'; x.lineWidth = Math.max(1, L.h * 0.002);
      for (let r = 0; r <= rows; r++) { const y = a.y + ((b.y - a.y) * r) / rows; x.beginPath(); x.moveTo(0, y); x.lineTo(L.w, y); x.stroke(); for (let q = r % 2; q < 60; q += 2) { const qx = (q / 60) * L.w; x.beginPath(); x.moveTo(qx, y); x.lineTo(qx, y + (b.y - a.y) / rows); x.stroke(); } }
      const t = put(0, back, 1.45); for (const [r, c] of [[1.0, '#fff'], [0.72, '#ff5c4d'], [0.42, '#fff'], [0.18, '#ff5c4d']]) for (const s of [-4.6, 4.6]) blob(x, t.x + s * t.k, t.y, r * t.k, r * t.k, c);
      for (const [px, py, s] of [[-5.6, 6, 1.5], [5.7, 8, 1.4], [5.9, 3.4, 1.4]]) tree(x, L, px, py, s, '#6fc06a', '#4f9f55', '#7a5a3c');
    } else {
      wall(name === 'Snow Dome' ? 0.85 : 0.75, P.wall);
      const fans = { 'Pond Lawn': ['#ffcf5a', '#f58b6c', '#8fd1f0', '#fff1c9', '#c7e36b'], 'Red Desert': ['#ffd98a', '#5fb0a5', '#f7f0d8', '#f28f4c'], 'Coral Beach': ['#ffd23f', '#ff8fa3', '#a78bfa', '#fff', '#7ae0c0'], 'Snow Dome': ['#fff', '#ffb3c7', '#b9e2ff', '#ffe08a'] }[name];
      crowd(x, L, back + 0.4, 1.0, -9, 9, 0.95, fans, rand);
      const a = put(-16, back, 0), t = put(-16, back, 0.62); x.fillStyle = P.wall; x.fillRect(0, t.y, L.w, a.y - t.y);
    }
    if (name === 'Pond Lawn') {
      for (const [px, py, r] of [[-6.2, 7.5, 1.7], [6.3, 5, 1.5]]) { const p = put(px, py, 0); blob(x, p.x, p.y, r * p.k * 1.1, r * p.k * 0.36, '#d9e6a5'); blob(x, p.x, p.y, r * p.k, r * p.k * 0.31, '#4db3cf'); blob(x, p.x - 0.3 * p.k, p.y - 0.06 * p.k, 0.4 * p.k, 0.11 * p.k, '#8fe08a'); blob(x, p.x + 0.5 * p.k, p.y + 0.1 * p.k, 0.34 * p.k, 0.1 * p.k, '#6ccf72'); blob(x, p.x - 0.3 * p.k, p.y - 0.14 * p.k, 0.12 * p.k, 0.1 * p.k, '#ff9ec2'); }
      for (const [px, py, s] of [[-7.6, 13, 1.9], [7.4, 12.5, 2], [-5.9, 3, 1.3], [6.4, 9.5, 1.5]]) tree(x, L, px, py, s, '#7fcf57', '#4f9f45', '#8a6239');
    } else if (name === 'Red Desert') {
      for (const [px, py, s] of [[-6.6, 12, 1.6], [6.8, 10, 1.7], [-5.8, 5.5, 1.2], [5.9, 3.6, 1.1]]) cactus(x, L, px, py, s);
      for (const [px, py, r] of [[6.2, 13, 0.7], [-6.8, 8.4, 0.6], [6.4, 6.4, 0.5]]) { const p = put(px, py, 0); blob(x, p.x, p.y - r * p.k * 0.3, r * p.k, r * p.k * 0.6, '#a4502f'); blob(x, p.x - r * p.k * 0.2, p.y - r * p.k * 0.45, r * p.k * 0.6, r * p.k * 0.36, '#c26a41'); }
    } else if (name === 'Coral Beach') {
      for (const [px, py, s, way] of [[-7.2, 12, 1.7, 1], [7.3, 11, 1.8, -1], [-6.3, 4.6, 1.3, 1]]) palm(x, L, px, py, s, way);
      parasol(x, L, 6.2, 7, 1.2, '#ff5c4d', '#fff'); parasol(x, L, -6.6, 8.4, 1.2, '#ffd23f', '#fff'); parasol(x, L, 6, 3.2, 1.1, '#5b7cff', '#fff');
    } else if (name === 'Snow Dome') {
      for (const [px, py, s] of [[-6.6, 13, 1.5], [6.8, 12.6, 1.7], [-6.4, 8, 1.3], [6.4, 7.4, 1.4], [-5.8, 4, 1.1], [5.9, 3.2, 1.0]]) pine(x, L, px, py, s);
    }
  }

  function floor(x, L, P, name) {
    const { put, w, h, sky } = L;
    const top = Math.max(sky, put(0, 40, 0).y);
    const g = x.createLinearGradient(0, top, 0, h);
    g.addColorStop(0, P.land2); g.addColorStop(1, P.land);
    x.fillStyle = g; x.fillRect(0, top - 1, w, h - top + 2);
    if (name === 'Coral Beach') { x.fillStyle = '#1593c4'; x.fillRect(0, sky - 1, w, put(0, 40, 0).y - sky + 2); }
  }
  function lines(x, L, P, name) {
    const { put } = L;
    const { long, half, net } = E.COURT;
    const quad = (x0, y0, x1, y1, c) => poly(x, [put(x0, y0), put(x1, y0), put(x1, y1), put(x0, y1)], c);
    quad(-half - 1.1, -2.6, half + 1.1, long + 1.6, P.court);
    if (name === 'Pond Lawn') for (let i = 0; i < 8; i++) quad(-half, -2.6 + i * 1.83, half, -2.6 + i * 1.83 + 0.92, P.inner); // mown stripes
    else quad(-half, -0.6, half, long, P.inner);
    const m = 0.045;
    const line = (x0, y0, x1, y1) => quad(x0 - (x0 === x1 ? m : 0), y0 - (y0 === y1 ? m * 1.6 : 0), x1 + (x0 === x1 ? m : 0), y1 + (y0 === y1 ? m * 1.6 : 0), P.line);
    line(-half, -0.6, -half, long); line(half, -0.6, half, long);
    line(-half, long, half, long); line(-half, -0.6, half, -0.6);
    line(-half, net - 3.2, half, net - 3.2); line(-half, net + 3.2, half, net + 3.2);
    line(0, net - 3.2, 0, net + 3.2);
    if (name === 'Snow Dome') for (const [a, b, l] of [[-2, 3, 1.4], [1.2, 1.2, 1.1], [2.2, 8.5, 1.5], [-1.4, 10, 1]]) poly(x, [put(a, b), put(a + 0.5, b), put(a + 0.5 + l * 0.5, b + l), put(a + l * 0.5, b + l)], 'rgba(255,255,255,.18)');
  }

  /** The whole empty court as one picture. */
  function paint(w, h, name) {
    const c = makeCanvas(w, h), x = c.getContext('2d'), L = lens(w, h), P = PLACES[name];
    const rand = E.rng(name.length * 77 + 5);
    const g = x.createLinearGradient(0, 0, 0, L.sky);
    g.addColorStop(0, P.sky[0]); g.addColorStop(1, P.sky[1]);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    scenery(x, L, name, rand);
    floor(x, L, P, name);
    if (name === 'Coral Beach') scenery(x, L, name, rand);
    lines(x, L, P, name);
    surroundings(x, L, name, P, rand);
    return c;
  }
  /** The net alone, drawn again over anything that is behind it. */
  function paintNet(w, h, name) {
    const c = makeCanvas(w, h), x = c.getContext('2d'), L = lens(w, h), P = PLACES[name];
    const { half, net, high } = E.COURT;
    const X = half + 0.7;
    const a = L.put(-X, net, 0), b = L.put(X, net, 0), t = L.put(-X, net, high), k = a.k;
    x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(a.x, a.y - k * 0.03, b.x - a.x, k * 0.12);
    x.fillStyle = 'rgba(20,20,40,.22)'; x.fillRect(a.x, t.y, b.x - a.x, a.y - t.y);
    x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = Math.max(1, k * 0.018);
    x.beginPath();
    for (let q = -X; q <= X; q += 0.16) { const px = L.put(q, net, 0).x; x.moveTo(px, t.y); x.lineTo(px, a.y); }
    for (let z = 0.14; z < high; z += 0.16) { const y = L.put(0, net, z).y; x.moveTo(a.x, y); x.lineTo(b.x, y); }
    x.stroke();
    box(x, a.x, t.y - k * 0.05, b.x - a.x, k * 0.14, k * 0.04, P.net);
    box(x, L.w / 2 - k * 0.05, t.y, k * 0.1, a.y - t.y, 0, P.net);
    for (const q of [a.x, b.x]) box(x, q - k * 0.08, t.y - k * 0.14, k * 0.16, a.y - t.y + k * 0.2, k * 0.05, P.wall);
    const top = Math.floor(t.y - k * 0.2), tall = Math.ceil(a.y - t.y + k * 0.5);
    const cut = makeCanvas(w, tall);
    cut.getContext('2d').drawImage(c, 0, -top);
    return { picture: cut, y: top };
  }

  root.SlamCourt = { lens, paint, paintNet, PLACES, blob, box, poly, makeCanvas };
})(typeof window !== 'undefined' ? window : globalThis);
