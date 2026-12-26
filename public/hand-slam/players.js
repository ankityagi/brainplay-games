/* Hand Slam: draws the players. The opponents stand with their feet at (0, 0), one metre = u pixels.
   The child's own player is seen from behind and moves its arms the way the child does. */
(function (root) {
  'use strict';
  const { blob, box, poly } = root.SlamCourt;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const TAU = Math.PI * 2;

  function racquet(x, px, py, ang, size, color, grip) {
    x.save();
    x.translate(px, py);
    x.rotate(ang);
    x.lineCap = 'round';
    x.strokeStyle = grip || '#2a2233'; x.lineWidth = size * 0.13;
    x.beginPath(); x.moveTo(-size * 0.08, 0); x.lineTo(size * 0.3, 0); x.stroke();
    x.strokeStyle = color; x.lineWidth = size * 0.075;
    x.beginPath(); x.moveTo(size * 0.3, 0); x.lineTo(size * 0.5, -size * 0.13); x.moveTo(size * 0.3, 0); x.lineTo(size * 0.5, size * 0.13); x.stroke();
    const cx = size * 0.82, rx = size * 0.38, ry = size * 0.29;
    blob(x, cx, 0, rx, ry, 'rgba(255,255,255,.28)');
    x.save();
    x.beginPath(); x.ellipse(cx, 0, rx, ry, 0, 0, TAU); x.clip();
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = Math.max(1, size * 0.016);
    x.beginPath();
    for (let i = -4; i <= 4; i++) { x.moveTo(cx + i * size * 0.085, -ry); x.lineTo(cx + i * size * 0.085, ry); x.moveTo(cx - rx, i * size * 0.075); x.lineTo(cx + rx, i * size * 0.075); }
    x.stroke();
    x.restore();
    x.strokeStyle = color; x.lineWidth = size * 0.09;
    x.beginPath(); x.ellipse(cx, 0, rx, ry, 0, 0, TAU); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = size * 0.03;
    x.beginPath(); x.ellipse(cx, 0, rx, ry, 0, Math.PI * 1.1, Math.PI * 1.7); x.stroke();
    x.restore();
  }

  function limb(x, pts, width, color) {
    x.strokeStyle = color; x.lineWidth = width; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
    if (pts.length === 3) x.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]); else x.lineTo(pts[1][0], pts[1][1]);
    x.stroke();
  }
  /** Eyes that look at the ball. mood: '' as usual, 'happy', 'sad' or 'wow'. */
  function eyes(x, cx, cy, gap, r, look, mood, lid) {
    for (const s of [-1, 1]) {
      const ex = cx + s * gap;
      if (mood === 'happy') { x.strokeStyle = '#1c1430'; x.lineWidth = r * 0.42; x.lineCap = 'round'; x.beginPath(); x.arc(ex, cy + r * 0.3, r * 0.75, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); continue; }
      blob(x, ex, cy, r, r * (mood === 'wow' ? 1.25 : 1.08), '#fff');
      blob(x, ex + clamp(look.x, -1, 1) * r * 0.38, cy + clamp(look.y, -1, 1) * r * 0.38, r * 0.52, r * 0.56, '#1c1430');
      blob(x, ex + clamp(look.x, -1, 1) * r * 0.38 - r * 0.18, cy + clamp(look.y, -1, 1) * r * 0.38 - r * 0.2, r * 0.17, r * 0.17, '#fff');
      if (lid) { x.save(); x.beginPath(); x.ellipse(ex, cy, r * 1.08, r * 1.16, 0, 0, TAU); x.clip(); x.translate(ex, cy); x.rotate(s * (mood === 'sad' ? 0.35 : -0.3)); x.fillStyle = lid; x.fillRect(-r * 1.5, -r * 1.9, r * 3, r * 1.25); x.restore(); }
    }
  }
  function mouth(x, cx, cy, w, mood, fill) {
    x.lineCap = 'round'; x.strokeStyle = '#1c1430'; x.lineWidth = w * 0.16;
    if (mood === 'happy') { x.fillStyle = fill || '#8c1f3c'; x.beginPath(); x.moveTo(cx - w * 0.55, cy - w * 0.1); x.quadraticCurveTo(cx, cy + w * 0.95, cx + w * 0.55, cy - w * 0.1); x.closePath(); x.fill(); } else if (mood === 'wow') blob(x, cx, cy + w * 0.1, w * 0.22, w * 0.28, fill || '#8c1f3c');
    else { x.beginPath(); if (mood === 'sad') x.arc(cx, cy + w * 0.5, w * 0.45, Math.PI * 1.2, Math.PI * 1.8); else x.arc(cx, cy - w * 0.25, w * 0.45, Math.PI * 0.2, Math.PI * 0.8); x.stroke(); }
  }

  /** Where an arm that swings from `side` is: hand and racquet angle, for swing k (0 back, 1 through). */
  function armAt(o, reach, up) {
    const k = o.swing;
    if (k <= 0) return { hx: o.side * reach * 0.62, hy: up * 0.75, a: o.side > 0 ? -0.9 : Math.PI + 0.9 };
    const go = smooth(k);
    const a0 = o.side > 0 ? -0.35 : Math.PI + 0.35, a1 = o.side > 0 ? 0.1 - Math.PI : TAU - 0.1;
    const a = lerp(a0, a1, go);
    return { hx: Math.cos(a) * reach, hy: up + Math.sin(a) * reach * 0.55, a };
  }

  // o: { clock, run (-1, 0, 1), swing (0 to 1), side (which side the racquet is on), mood, look: {x, y} }
  const FOES = {
    /** Pudge the Tortoise: slow, round and pleased with himself. */
    pudge(x, u, o) {
      const b = Math.sin(o.clock * (o.run ? 13 : 3)) * 0.04 * u;
      for (const s of [-1, 1]) { const st = o.run ? Math.sin(o.clock * 13 + (s > 0 ? 0 : Math.PI)) * 0.14 * u : 0; box(x, s * 0.42 * u - 0.21 * u + st, -0.5 * u, 0.42 * u, 0.52 * u, 0.16 * u, '#7ba23a'); blob(x, s * 0.42 * u + st, -0.03 * u, 0.25 * u, 0.08 * u, '#638a2c'); }
      const y = -1.05 * u + b;
      blob(x, 0, y, 1.0 * u, 0.86 * u, '#6f4a22'); // the shell
      blob(x, 0, y - 0.05 * u, 0.93 * u, 0.79 * u, '#a86f32');
      for (const [a, c, r] of [[-0.68, -0.3, 0.2], [0.68, -0.3, 0.2], [-0.8, 0.12, 0.15], [0.8, 0.12, 0.15]]) blob(x, a * u, y + c * u, r * u, r * u * 1.1, '#c98d45');
      blob(x, 0, y + 0.1 * u, 0.66 * u, 0.68 * u, '#ffe9a8'); // the tummy
      x.strokeStyle = 'rgba(190,140,60,.45)'; x.lineWidth = 0.04 * u; for (const d of [-0.12, 0.16, 0.42]) { x.beginPath(); x.ellipse(0, y + d * u - 0.25 * u, 0.55 * u, 0.3 * u, 0, 0.35, Math.PI - 0.35); x.stroke(); }
      const arm = armAt(o, 0.95 * u, y - 0.05 * u);
      limb(x, [[-o.side * 0.72 * u, y - 0.1 * u], [-o.side * 1.05 * u, y + 0.1 * u], [-o.side * 0.98 * u, y - 0.32 * u]], 0.25 * u, '#8fb845');
      racquet(x, arm.hx, arm.hy, arm.a, 0.95 * u, '#ff5c4d');
      limb(x, [[o.side * 0.68 * u, y - 0.1 * u], [(o.side * 0.7 * u + arm.hx) / 2, (y + arm.hy) / 2 + 0.12 * u], [arm.hx, arm.hy]], 0.26 * u, '#8fb845');
      const hy = y - 1.02 * u + b * 0.5;
      limb(x, [[0, y - 0.6 * u], [0, hy + 0.2 * u]], 0.42 * u, '#8fb845');
      blob(x, 0, hy, 0.5 * u, 0.44 * u, '#a3cc52');
      blob(x, 0, hy + 0.16 * u, 0.44 * u, 0.25 * u, '#b9dd6b');
      eyes(x, 0, hy - 0.08 * u, 0.2 * u, 0.15 * u, o.look, o.mood, '#8fb845');
      mouth(x, 0, hy + 0.2 * u, 0.34 * u, o.mood);
      box(x, -0.52 * u, hy - 0.36 * u, 1.04 * u, 0.15 * u, 0.06 * u, '#ff5c4d'); // sweatband
    },
    /** Zing the Gecko: thin, quick, never still. */
    zing(x, u, o) {
      const j = Math.abs(Math.sin(o.clock * (o.run ? 15 : 6))) * 0.09 * u, y = -1.0 * u - j;
      x.strokeStyle = '#1f9d8a'; x.lineCap = 'round';
      for (let i = 0; i < 9; i++) { const k = i / 8; x.lineWidth = lerp(0.3, 0.06, k) * u; const a = -o.side; const p = (q) => [a * (0.15 + q * 1.15) * u, y + 0.35 * u + Math.sin(q * 5 + o.clock * 5) * 0.16 * u - q * q * 0.75 * u]; if (i < 8) { x.beginPath(); x.moveTo(...p(k)); x.lineTo(...p((i + 1) / 8)); x.stroke(); } }
      for (const s of [-1, 1]) { const st = o.run ? Math.sin(o.clock * 15 + (s > 0 ? 0 : Math.PI)) * 0.22 * u : 0; limb(x, [[s * 0.18 * u, y + 0.4 * u], [s * 0.52 * u + st * 0.4, y + 0.55 * u], [s * 0.36 * u + st, -0.05 * u]], 0.17 * u, '#25b59d'); for (const f of [-0.13, 0, 0.13]) blob(x, s * 0.36 * u + st + f * u, -0.03 * u, 0.07 * u, 0.06 * u, '#ffd23f'); }
      x.fillStyle = '#2cc9ad'; x.beginPath(); x.ellipse(0, y, 0.38 * u, 0.62 * u, 0, 0, TAU); x.fill();
      blob(x, 0, y + 0.05 * u, 0.25 * u, 0.5 * u, '#d8f7c8');
      box(x, -0.36 * u, y + 0.22 * u, 0.72 * u, 0.24 * u, 0.1 * u, '#ff7a2f');
      const arm = armAt(o, 0.95 * u, y - 0.2 * u);
      limb(x, [[-o.side * 0.3 * u, y - 0.3 * u], [-o.side * 0.75 * u, y - 0.1 * u], [-o.side * 0.7 * u, y - 0.55 * u]], 0.14 * u, '#25b59d');
      racquet(x, arm.hx, arm.hy, arm.a, 0.95 * u, '#ffd23f');
      limb(x, [[o.side * 0.3 * u, y - 0.3 * u], [(o.side * 0.3 * u + arm.hx) / 2, (y + arm.hy) / 2 + 0.05 * u], [arm.hx, arm.hy]], 0.15 * u, '#25b59d');
      const hy = y - 0.88 * u;
      blob(x, 0, hy + 0.1 * u, 0.56 * u, 0.36 * u, '#2cc9ad');
      blob(x, 0, hy + 0.2 * u, 0.48 * u, 0.24 * u, '#7fe6c6');
      for (const s of [-1, 1]) blob(x, s * 0.32 * u, hy - 0.16 * u, 0.25 * u, 0.25 * u, '#2cc9ad');
      eyes(x, 0, hy - 0.16 * u, 0.32 * u, 0.19 * u, o.look, o.mood, '');
      for (const [a, c] of [[-0.12, -0.12], [0.12, -0.1], [0, -0.02]]) blob(x, a * u, hy + c * u, 0.05 * u, 0.05 * u, '#ff9f4a');
      mouth(x, 0, hy + 0.2 * u, 0.42 * u, o.mood);
    },
    /** Octavia the Octopus: four racquets, so there's no way round her. */
    octavia(x, u, o) {
      const y = -1.35 * u + Math.sin(o.clock * 2.6) * 0.05 * u;
      const c = '#e0508f', d = '#c03a78';
      for (let i = 0; i < 4; i++) { const s = i < 2 ? -1 : 1, n = i % 2; const w = Math.sin(o.clock * (o.run ? 9 : 3) + i * 1.6) * 0.09 * u; limb(x, [[s * (0.12 + n * 0.22) * u, y + 0.5 * u], [s * (0.2 + n * 0.45) * u + w, y + 1.0 * u], [s * (0.36 + n * 0.5) * u + w, -0.04 * u]], 0.25 * u, i % 2 ? c : d); }
      const colors = ['#ffd23f', '#5ad1ff', '#9dff7a', '#fff'];
      [[-1, -0.55], [-1, 0.2], [1, 0.2], [1, -0.55]].forEach(([s, h], i) => {
        const main = s === o.side; const k = main ? smooth(o.swing) : 0;
        const w = Math.sin(o.clock * 3 + i * 2) * 0.07 * u;
        const ex = s * (1.18 - k * 1.1) * u, ey = y + h * u + w - Math.sin(k * Math.PI) * 0.1 * u;
        racquet(x, ex, ey, (s > 0 ? -0.5 : Math.PI + 0.5) - s * k * 2, 0.78 * u, colors[i]);
        limb(x, [[s * 0.38 * u, y + 0.2 * u], [s * 0.85 * u, y + (h > 0 ? 0.55 : 0.1) * u], [ex, ey]], 0.2 * u, i % 2 ? c : d);
      });
      blob(x, 0, y - 0.12 * u, 0.64 * u, 0.74 * u, c);
      blob(x, 0, y + 0.42 * u, 0.55 * u, 0.32 * u, c);
      blob(x, -0.22 * u, y - 0.52 * u, 0.2 * u, 0.13 * u, 'rgba(255,255,255,.35)');
      for (const [a, b, r] of [[0.4, -0.45, 0.08], [0.5, -0.22, 0.06], [-0.5, -0.1, 0.07]]) blob(x, a * u, y + b * u, r * u, r * u, d);
      eyes(x, 0, y + 0.0 * u, 0.24 * u, 0.2 * u, o.look, o.mood, c);
      mouth(x, 0, y + 0.36 * u, 0.36 * u, o.mood);
      x.fillStyle = '#fff'; x.beginPath(); x.ellipse(0, y - 0.62 * u, 0.62 * u, 0.13 * u, 0, 0, TAU); x.fill(); // sun visor
      x.fillStyle = '#5b7cff'; x.beginPath(); x.ellipse(0, y - 0.68 * u, 0.5 * u, 0.13 * u, 0, 0, TAU); x.fill();
    },
    /** Brr the Yeti: big, shaggy, slides on the ice. */
    brr(x, u, o) {
      const lean = o.run * 0.12, y = -1.2 * u + Math.sin(o.clock * 2.4) * 0.03 * u;
      x.save(); x.rotate(-lean);
      const fur = (cx, cy, rx, ry, n, color) => { x.fillStyle = color; x.beginPath(); for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * TAU, k = i % 2 ? 1 : 1.1; x.lineTo(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k); } x.closePath(); x.fill(); };
      for (const s of [-1, 1]) { box(x, s * 0.36 * u - 0.24 * u, -0.5 * u, 0.48 * u, 0.42 * u, 0.12 * u, '#c5dcf4'); box(x, s * 0.36 * u - 0.27 * u, -0.17 * u, 0.56 * u, 0.13 * u, 0.06 * u, '#ff7a3d'); box(x, s * 0.36 * u - 0.32 * u, -0.05 * u, 0.66 * u, 0.045 * u, 0.02 * u, '#7c8fb5'); }
      fur(0, y + 0.1 * u, 0.84 * u, 0.9 * u, 17, '#c5dcf4');
      fur(0, y + 0.02 * u, 0.78 * u, 0.86 * u, 17, '#f4faff');
      const arm = armAt(o, 1.12 * u, y - 0.1 * u);
      limb(x, [[-o.side * 0.68 * u, y - 0.25 * u], [-o.side * 1.15 * u, y], [-o.side * 1.0 * u, y + 0.38 * u]], 0.34 * u, '#e4f0fc');
      blob(x, -o.side * 1.0 * u, y + 0.42 * u, 0.18 * u, 0.18 * u, '#6b8fd6');
      racquet(x, arm.hx, arm.hy, arm.a, 1.05 * u, '#2f62d8');
      limb(x, [[o.side * 0.66 * u, y - 0.25 * u], [(o.side * 0.66 * u + arm.hx) / 2, (y + arm.hy) / 2 + 0.08 * u], [arm.hx, arm.hy]], 0.34 * u, '#e4f0fc');
      blob(x, arm.hx, arm.hy, 0.18 * u, 0.18 * u, '#6b8fd6');
      const hy = y - 0.5 * u;
      for (const s of [-1, 1]) { x.fillStyle = '#f0c36b'; x.beginPath(); x.moveTo(s * 0.36 * u, hy - 0.34 * u); x.quadraticCurveTo(s * 0.8 * u, hy - 0.42 * u, s * 0.68 * u, hy - 0.8 * u); x.quadraticCurveTo(s * 0.55 * u, hy - 0.6 * u, s * 0.2 * u, hy - 0.5 * u); x.fill(); }
      blob(x, 0, hy + 0.06 * u, 0.46 * u, 0.4 * u, '#7fa6ea');
      eyes(x, 0, hy - 0.05 * u, 0.19 * u, 0.16 * u, o.look, o.mood, '#7fa6ea');
      mouth(x, 0, hy + 0.24 * u, 0.42 * u, o.mood);
      if (o.mood !== 'happy' && o.mood !== 'wow') for (const s of [-1, 1]) poly(x, [{ x: s * 0.13 * u - 0.05 * u, y: hy + 0.3 * u }, { x: s * 0.13 * u + 0.05 * u, y: hy + 0.3 * u }, { x: s * 0.13 * u, y: hy + 0.19 * u }], '#fff');
      box(x, -0.5 * u, y + 0.0 * u, 1.0 * u, 0.2 * u, 0.09 * u, '#ff7a3d'); box(x, -o.side * 0.3 * u - 0.11 * u, y + 0.08 * u, 0.22 * u, 0.55 * u, 0.07 * u, '#ff7a3d'); box(x, -o.side * 0.3 * u - 0.11 * u, y + 0.45 * u, 0.22 * u, 0.08 * u, 0, '#fff');
      x.restore();
    },
    /** Rexina the T. rex: the champion. Tiny arms, two tiny racquets, enormous feet. */
    rexina(x, u, o) {
      const s0 = o.side, stomp = o.run ? Math.abs(Math.sin(o.clock * 12)) * 0.1 * u : Math.sin(o.clock * 2.5) * 0.02 * u;
      const y = -1.15 * u - stomp;
      x.fillStyle = '#d1442f'; x.beginPath(); x.moveTo(-s0 * 0.2 * u, y - 0.1 * u); x.quadraticCurveTo(-s0 * 1.2 * u, y + 0.1 * u, -s0 * (1.65 + Math.sin(o.clock * 3) * 0.08) * u, y - 0.6 * u); x.quadraticCurveTo(-s0 * 1.1 * u, y + 0.75 * u, -s0 * 0.1 * u, y + 0.65 * u); x.fill();
      for (const s of [-1, 1]) { const st = o.run ? Math.sin(o.clock * 12 + (s > 0 ? 0 : Math.PI)) * 0.2 * u : 0; blob(x, s * 0.4 * u + st * 0.4, y + 0.42 * u, 0.36 * u, 0.42 * u, '#d1442f'); limb(x, [[s * 0.45 * u + st * 0.5, y + 0.6 * u], [s * 0.45 * u + st, -0.12 * u]], 0.26 * u, '#d1442f'); blob(x, s * 0.45 * u + st, -0.06 * u, 0.33 * u, 0.12 * u, '#b53623'); for (const t of [-0.22, 0, 0.22]) blob(x, s * 0.45 * u + st + t * u, -0.02 * u, 0.06 * u, 0.055 * u, '#fff3d6'); }
      blob(x, 0, y, 0.62 * u, 0.82 * u, '#ee5a3c');
      blob(x, 0, y + 0.1 * u, 0.42 * u, 0.66 * u, '#ffd9a0');
      box(x, -0.6 * u, y + 0.32 * u, 1.2 * u, 0.2 * u, 0.08 * u, '#5a2fd0'); blob(x, 0, y + 0.42 * u, 0.16 * u, 0.16 * u, '#ffd23f'); // champion's belt
      for (const s of [-1, 1]) { const k = s === s0 ? smooth(o.swing) : 0; const hx = s * (0.72 - k * 0.55) * u, hy = y - 0.32 * u - Math.sin(k * Math.PI) * 0.18 * u; racquet(x, hx, hy, (s > 0 ? -0.6 : Math.PI + 0.6) - s * k * 2.2, 0.72 * u, s > 0 ? '#7df5e6' : '#ffd23f'); limb(x, [[s * 0.44 * u, y - 0.25 * u], [hx, hy]], 0.13 * u, '#d1442f'); }
      const hy = y - 1.05 * u + Math.sin(o.clock * 2.5 + 1) * 0.02 * u;
      limb(x, [[0, y - 0.5 * u], [0, hy]], 0.6 * u, '#ee5a3c');
      box(x, -0.62 * u, hy - 0.46 * u, 1.24 * u, 0.72 * u, 0.28 * u, '#ee5a3c');
      const open = o.mood === 'happy' || o.mood === 'wow' || o.swing > 0 ? 0.26 : 0.1;
      box(x, -0.5 * u, hy + 0.16 * u, 1.0 * u, (0.22 + open) * u, 0.16 * u, '#d1442f'); // jaw
      box(x, -0.44 * u, hy + 0.16 * u, 0.88 * u, (0.04 + open) * u, 0.08 * u, '#7c1730');
      box(x, -0.66 * u, hy - 0.1 * u, 1.32 * u, 0.34 * u, 0.16 * u, '#f57253');
      for (let i = 0; i < 7; i++) poly(x, [{ x: (-0.51 + i * 0.15) * u, y: hy + 0.22 * u }, { x: (-0.4 + i * 0.15) * u, y: hy + 0.22 * u }, { x: (-0.455 + i * 0.15) * u, y: hy + 0.33 * u }], '#fff');
      for (const s of [-1, 1]) blob(x, s * 0.2 * u, hy - 0.0 * u, 0.045 * u, 0.035 * u, '#a02a1b');
      eyes(x, 0, hy - 0.28 * u, 0.3 * u, 0.16 * u, o.look, o.mood, '#ee5a3c');
      poly(x, [{ x: -0.36 * u, y: hy - 0.43 * u }, { x: -0.42 * u, y: hy - 0.86 * u }, { x: -0.18 * u, y: hy - 0.64 * u }, { x: 0, y: hy - 0.94 * u }, { x: 0.18 * u, y: hy - 0.64 * u }, { x: 0.42 * u, y: hy - 0.86 * u }, { x: 0.36 * u, y: hy - 0.43 * u }], '#ffd23f'); // crown
      for (const a of [-0.2, 0, 0.2]) blob(x, a * u, hy - 0.52 * u, 0.045 * u, 0.045 * u, '#ff4f9a');
    },
    /** Popper the ball machine, for practice. */
    popper(x, u, o) {
      const puff = o.swing > 0 ? 1 - o.swing : 0, y = -1.0 * u;
      for (const s of [-1, 1]) { blob(x, s * 0.55 * u, -0.26 * u, 0.28 * u, 0.28 * u, '#2a2233'); blob(x, s * 0.55 * u, -0.26 * u, 0.12 * u, 0.12 * u, '#c9ccd6'); }
      box(x, -0.6 * u, y - 0.25 * u, 1.2 * u, 1.05 * u, 0.24 * u, '#d64531'); box(x, -0.6 * u, y - 0.32 * u, 1.2 * u, 0.96 * u, 0.24 * u, '#ff6a4d');
      x.fillStyle = '#ffd23f'; x.beginPath(); x.moveTo(-0.85 * u, y - 1.05 * u); x.lineTo(0.85 * u, y - 1.05 * u); x.lineTo(0.42 * u, y - 0.3 * u); x.lineTo(-0.42 * u, y - 0.3 * u); x.fill();
      for (let i = 0; i < 6; i++) blob(x, (-0.62 + i * 0.25) * u, y - 1.1 * u - (i % 2) * 0.1 * u, 0.16 * u, 0.16 * u, '#d9f22e');
      box(x, -0.9 * u, y - 1.1 * u, 1.8 * u, 0.14 * u, 0.07 * u, '#f5b400');
      eyes(x, 0, y - 0.02 * u, 0.26 * u, 0.17 * u, o.look, o.mood, '');
      blob(x, 0, y + 0.36 * u, (0.24 + puff * 0.09) * u, (0.22 + puff * 0.09) * u, '#fff'); blob(x, 0, y + 0.36 * u, (0.17 + puff * 0.07) * u, (0.15 + puff * 0.07) * u, '#2a2233');
      if (puff > 0.3) for (const a of [-0.35, 0, 0.35]) blob(x, a * u * (1.4 - puff), y + 0.36 * u + Math.abs(a) * 0.2 * u, 0.13 * u * puff, 0.13 * u * puff, 'rgba(255,255,255,.7)');
    },
  };
  const TALL = { pudge: 1.06, zing: 1.16, octavia: 1.0, brr: 1.12, rexina: 0.96, popper: 1.0 };
  function foe(x, id, px, py, u, o) {
    x.save();
    x.translate(px, py);
    blob(x, 0, 0, 0.95 * u, 0.17 * u, 'rgba(0,0,0,.25)');
    FOES[id](x, u * TALL[id], o);
    x.restore();
  }

  // ---- the child's player, from behind --------------------------------------------------------
  /** Kits to choose from. hair: 'cap', 'tail' (ponytail), 'curls' or 'short'. */
  const KITS = [
    { id: 'coral', name: 'Coral', skin: '#c98a5e', hair: '#2b1a14', style: 'cap', shirt: '#ff5c4d', dark: '#d93f35', trim: '#fff', cap: '#ffd23f' },
    { id: 'blue', name: 'Ocean', skin: '#e9b48c', hair: '#6b3d1f', style: 'tail', shirt: '#2f7bff', dark: '#1c5bd0', trim: '#d9f22e', cap: '#fff' },
    { id: 'lime', name: 'Lime', skin: '#8a5636', hair: '#1c1210', style: 'curls', shirt: '#57c22d', dark: '#3f9a1d', trim: '#fff', cap: '#ff5c4d' },
    { id: 'grape', name: 'Grape', skin: '#b97a50', hair: '#1c1210', style: 'short', shirt: '#8f4dff', dark: '#6d2fd6', trim: '#ffd23f', cap: '#ffd23f' },
  ];
  const T = 0.43; // metres in one torso
  /**
   * j: joints in torsos from the middle of the shoulders, screen way round: head, sL, sR, eL, eR, hL, hR
   * (hands). o: { kit, clock, run, hand ('L' or 'R'), color of the racquet, ang: racquet angle or null }.
   * (px, py) is where the feet are and u the pixels in a metre.
   */
  function hero(x, px, py, u, j, o) {
    const q = u * T, kit = o.kit;
    const bob = o.run ? Math.abs(Math.sin(o.clock * 13)) * 0.12 * q : Math.sin(o.clock * 4) * 0.03 * q;
    blob(x, px, py, 1.1 * q, 0.24 * q, 'rgba(0,0,0,.28)');
    const cx = px, cy = py - 2.5 * q - bob;
    const at = (p) => [cx + p.x * q, cy + p.y * q];
    // legs
    for (const s of [-1, 1]) {
      const st = o.run ? Math.sin(o.clock * 13 + (s > 0 ? 0 : Math.PI)) : 0;
      const kx = cx + (s * 0.3 + st * 0.12) * q, ky = cy + 1.72 * q, fx = cx + (s * 0.38 + st * 0.35) * q, fy = py - 0.1 * q - Math.max(0, st) * 0.3 * q;
      limb(x, [[cx + s * 0.2 * q, cy + 1.05 * q], [kx, ky], [fx, fy - 0.15 * q]], 0.3 * q, kit.skin);
      limb(x, [[cx + s * 0.2 * q, cy + 1.02 * q], [cx + s * 0.25 * q, cy + 1.36 * q]], 0.42 * q, '#fff');
      limb(x, [[fx, fy - 0.3 * q], [fx, fy - 0.12 * q]], 0.27 * q, '#fff');
      box(x, fx - 0.2 * q, fy - 0.14 * q, 0.42 * q, 0.24 * q, 0.1 * q, kit.shirt);
    }
    const arm = (side) => {
      const s = at(j['s' + side]), e = at(j['e' + side]), h = at(j['h' + side]);
      limb(x, [s, e], 0.25 * q, kit.skin); limb(x, [e, h], 0.22 * q, kit.skin);
      limb(x, [s, [lerp(s[0], e[0], 0.5), lerp(s[1], e[1], 0.5)]], 0.34 * q, kit.shirt);
      const w = [lerp(e[0], h[0], 0.72), lerp(e[1], h[1], 0.72)];
      if (side === o.hand) { limb(x, [w, [lerp(e[0], h[0], 0.82), lerp(e[1], h[1], 0.82)]], 0.28 * q, kit.trim); const a = o.ang === null || o.ang === undefined ? Math.atan2(h[1] - e[1], h[0] - e[0]) : o.ang; racquet(x, h[0], h[1], a, u * 0.62, o.color || '#d9f22e', '#2a2233'); }
      blob(x, h[0], h[1], 0.17 * q, 0.17 * q, kit.skin);
    };
    const lead = o.hand || 'L', other = lead === 'R' ? 'L' : 'R';
    arm(other);
    // body
    const L = at(j.sL), R = at(j.sR);
    x.fillStyle = kit.shirt;
    x.beginPath();
    x.moveTo(L[0] - 0.05 * q, L[1] - 0.05 * q);
    x.quadraticCurveTo(cx, cy - 0.2 * q, R[0] + 0.05 * q, R[1] - 0.05 * q);
    x.lineTo(cx + 0.36 * q, cy + 1.12 * q); x.quadraticCurveTo(cx, cy + 1.22 * q, cx - 0.36 * q, cy + 1.12 * q);
    x.closePath(); x.fill();
    x.fillStyle = kit.dark; x.beginPath(); x.moveTo(cx + 0.12 * q, cy + 0.0 * q); x.lineTo(R[0] + 0.02 * q, R[1] + 0.02 * q); x.lineTo(cx + 0.35 * q, cy + 1.12 * q); x.quadraticCurveTo(cx + 0.2 * q, cy + 1.2 * q, cx + 0.1 * q, cy + 1.18 * q); x.fill();
    x.fillStyle = kit.trim; x.font = `${0.62 * q}px "Lilita One", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('1', cx, cy + 0.52 * q);
    // head
    const [hx, hy] = at(j.head);
    limb(x, [[cx, cy], [hx, hy + 0.2 * q]], 0.26 * q, kit.skin);
    for (const s of [-1, 1]) blob(x, hx + s * 0.4 * q, hy + 0.05 * q, 0.09 * q, 0.13 * q, kit.skin);
    if (kit.style === 'curls') for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; blob(x, hx + Math.cos(a) * 0.32 * q, hy - 0.08 * q + Math.sin(a) * 0.32 * q, 0.2 * q, 0.2 * q, kit.hair); }
    blob(x, hx, hy, 0.4 * q, 0.44 * q, kit.hair);
    if (kit.style === 'tail') { const sw = Math.sin(o.clock * 5) * 0.1 + (o.run || 0) * -0.2; limb(x, [[hx, hy - 0.1 * q], [hx + sw * q, hy + 0.3 * q], [hx + sw * 1.8 * q, hy + 0.62 * q]], 0.22 * q, kit.hair); blob(x, hx, hy - 0.08 * q, 0.11 * q, 0.08 * q, kit.trim); }
    if (kit.style === 'cap') { x.fillStyle = kit.cap; x.beginPath(); x.ellipse(hx, hy - 0.06 * q, 0.43 * q, 0.42 * q, 0, Math.PI, 0); x.closePath(); x.fill(); box(x, hx - 0.3 * q, hy - 0.1 * q, 0.6 * q, 0.15 * q, 0.07 * q, '#f0b400'); } else { x.strokeStyle = kit.cap; x.lineWidth = 0.11 * q; x.lineCap = 'butt'; x.beginPath(); x.ellipse(hx, hy - 0.02 * q, 0.41 * q, 0.2 * q, 0, 0.12, Math.PI - 0.12); x.stroke(); }
    arm(lead);
  }

  /** Arms at rest: racquet up in front, ready. */
  function readyPose(clock, hand) {
    const s = hand === 'R' ? 1 : -1, b = Math.sin(clock * 4) * 0.03;
    const J = { head: { x: 0, y: -0.62 }, sL: { x: -0.36, y: 0 }, sR: { x: 0.36, y: 0 }, eL: { x: -0.66, y: 0.42 + b }, eR: { x: 0.66, y: 0.42 + b }, hL: { x: -0.62, y: 0.02 + b }, hR: { x: 0.62, y: 0.02 + b } };
    J[hand === 'R' ? 'hR' : 'hL'] = { x: s * 0.8, y: -0.1 + b };
    return J;
  }
  /** The elbow between a shoulder and a hand, for arms the drawing moves by itself. */
  function bend(s, h, way) {
    const L = 0.62, dx = h.x - s.x, dy = h.y - s.y, d = Math.min(Math.hypot(dx, dy), 2 * L - 0.01) || 0.01;
    const out = Math.sqrt(Math.max(0, L * L - (d * d) / 4));
    return { x: s.x + dx / 2 - (dy / d) * out * way, y: s.y + dy / 2 + (dx / d) * out * way };
  }
  /**
   * A full swing drawn for the child, from where their hand was: the camera loses a hand that crosses
   * the body, so this part of the movement is the game's own. k: 0 to 1.
   */
  function swingPose(J, hand, stroke, side, k, from) {
    const hk = hand === 'R' ? 'hR' : 'hL', ek = hand === 'R' ? 'eR' : 'eL', sh = J[hand === 'R' ? 'sR' : 'sL'];
    const high = stroke === 'smash' || stroke === 'serve';
    const hit = high ? { x: side * 0.35, y: -1.15 } : { x: side * 1.12, y: 0.0 };
    const end = high ? { x: -side * 0.45, y: 0.7 } : { x: -side * 0.55, y: -0.5 };
    let p, a;
    const a0 = high ? -Math.PI / 2 - side * 0.5 : side > 0 ? 0.25 : Math.PI - 0.25;
    if (k < 0.18) { const q = smooth(k / 0.18); p = { x: lerp(from.x, hit.x, q), y: lerp(from.y, hit.y, q) }; a = a0; } else {
      const q = smooth((k - 0.18) / 0.62), c = high ? { x: side * 0.9, y: -0.3 } : { x: side * 0.5, y: 0.35 };
      p = { x: (1 - q) * (1 - q) * hit.x + 2 * q * (1 - q) * c.x + q * q * end.x, y: (1 - q) * (1 - q) * hit.y + 2 * q * (1 - q) * c.y + q * q * end.y };
      a = high ? a0 + side * q * 2.6 : a0 - side * q * 2.5;
    }
    const out = Object.assign({}, J);
    out[hk] = p;
    out[ek] = bend(sh, p, side * (high ? -1 : 1));
    return { J: out, ang: a };
  }

  function ball(x, px, py, r, spin) {
    blob(x, px, py, r, r, '#d9f22e');
    x.save(); x.beginPath(); x.arc(px, py, r, 0, TAU); x.clip();
    blob(x, px + r * 0.35, py + r * 0.4, r, r, 'rgba(120,150,0,.28)');
    x.translate(px, py); x.rotate(spin || 0);
    x.strokeStyle = '#fff'; x.lineWidth = r * 0.17;
    x.beginPath(); x.arc(-r * 1.15, 0, r * 0.95, -1, 1); x.stroke(); x.beginPath(); x.arc(r * 1.15, 0, r * 0.95, Math.PI - 1, Math.PI + 1); x.stroke();
    x.restore();
    blob(x, px - r * 0.35, py - r * 0.4, r * 0.24, r * 0.18, 'rgba(255,255,255,.8)');
  }

  root.SlamPlayers = { foe, hero, racquet, ball, KITS, readyPose, swingPose, bend, T, smooth };
})(typeof window !== 'undefined' ? window : globalThis);
