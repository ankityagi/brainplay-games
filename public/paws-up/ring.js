/* Paws Up: the boxing rings. Each opponent's home is painted once into two pictures (what lies behind
   the ropes, and the ring itself), so drawing them again costs next to nothing while the camera works.
   The pictures are wider and taller than the screen, because the view moves when the child does. */
(function (root) {
  'use strict';
  const { TAU, INK, lerp, makeCanvas, oval, rounded, poly, soft, limb, shaggy, starPath, solid, dab, stroke } = root.PawsInk;
  const { rng } = root.PawsEngine;
  const MORE = 1.24; // how much bigger than the screen the pictures are

  const PLACES = {
    'Treetop Gym': { sky: ['#c9f26e', '#4cc487'], mat: '#f2c777', mat2: '#dba550', edge: '#8a5a2b', ropes: ['#ff6b57', '#fff6e5', '#2f9e6e'], post: '#2f9e6e', crowd: ['#ffcf5a', '#ff8f6b', '#7ad0ff', '#fff3df', '#c79bff'], stand: '#2d7d4e' },
    'Barn Brawl': { sky: ['#ffb25a', '#ffe3a0'], mat: '#ffe7b8', mat2: '#f2cc85', edge: '#a3452b', ropes: ['#e8402f', '#fff6e5', '#2f6fe0'], post: '#e8402f', crowd: ['#fff3df', '#ffd0d8', '#e0b98a', '#ffcf5a', '#d9e4ff'], stand: '#a03a26' },
    'Outback Ring': { sky: ['#5b2a86', '#ff8a4a'], mat: '#f0905a', mat2: '#dc7440', edge: '#7a2f3a', ropes: ['#ffd52e', '#fff6e5', '#ff5a4d'], post: '#ffb21f', crowd: ['#ffb27a', '#ffd9a0', '#c79bff', '#ff8f8f', '#8fe0d0'], stand: '#7d2f4d' },
    'Pier Pavilion': { sky: ['#123a7a', '#37b6c9'], mat: '#8fe3dc', mat2: '#63c9c6', edge: '#0f5a78', ropes: ['#ff5aa0', '#fff6e5', '#ffd52e'], post: '#ff5aa0', crowd: ['#ffd52e', '#ff9ecb', '#9dff9a', '#fff', '#9cc8ff'], stand: '#134f7c' },
    'Snowpine Lodge': { sky: ['#1b2a6b', '#8fc4f0'], mat: '#e6f3ff', mat2: '#c4def5', edge: '#40609e', ropes: ['#e8402f', '#fff', '#2f62d8'], post: '#c22f3a', crowd: ['#fff', '#ffd0a0', '#a8d8ff', '#ff9aa5', '#d8ffb8'], stand: '#34508f' },
    'Champion Arena': { sky: ['#14082e', '#5a1f8a'], mat: '#7a4fd0', mat2: '#6238b5', edge: '#ffcf3a', ropes: ['#ffcf3a', '#fff', '#ffcf3a'], post: '#ffcf3a', crowd: ['#ff9ecb', '#ffd52e', '#7df5e6', '#fff', '#ff8f6b', '#a8b8ff'], stand: '#2a1150' },
  };

  function dots(x, W, H, color, gap, y0, y1) { // printed-comic dots that fade away downward
    x.fillStyle = color;
    for (let j = 0, y = y0; y < y1; j++, y += gap * 0.86) for (let q = (j % 2) * gap * 0.5; q < W; q += gap) { const r = gap * 0.34 * (1 - (y - y0) / (y1 - y0)); x.beginPath(); x.arc(q, y, r, 0, TAU); x.fill(); }
  }
  function fan(x, cx, cy, r, color, rand) {
    const kind = Math.floor(rand() * 4), line = 0.07;
    x.save(); x.translate(cx, cy); x.scale(r, r);
    if (rand() < 0.3) for (const s of [-1, 1]) solid(x, limb([s * 0.7, 0.5], [s * 1.05, -0.9], 0.34, 0.3), color, { line });
    if (kind === 0) for (const s of [-1, 1]) solid(x, oval(s * 0.66, -0.72, 0.32, 0.32), color, { line });
    if (kind === 1) for (const s of [-1, 1]) solid(x, poly([[s * 0.2, -0.85], [s * 0.72, -1.4], [s * 0.86, -0.5]]), color, { line });
    if (kind === 2) for (const s of [-1, 1]) solid(x, oval(s * 0.34, -1.25, 0.2, 0.55, s * 0.15), color, { line });
    solid(x, soft([[-0.95, 1.6], [-1, -0.2], [-0.6, -0.95], [0.6, -0.95], [1, -0.2], [0.95, 1.6]]), color, { line, shade: 0.16 });
    for (const s of [-1, 1]) dab(x, s * 0.34, -0.2, 0.13, 0.17, INK);
    if (rand() < 0.5) dab(x, 0, 0.22, 0.24, 0.2, '#7a1c3c'); else stroke(x, [[-0.2, 0.15], [0, 0.32], [0.2, 0.15]], 0.09, INK, true);
    x.restore();
  }
  function crowd(x, W, y, r, rows, c, rand) {
    for (let j = 0; j < rows; j++) {
      const q = r * (1 + j * 0.22), yy = y + j * r * 1.35;
      for (let i = -1; i < W / (q * 2.15) + 1; i++) fan(x, (i + (j % 2) * 0.5 + 0.25 + (rand() - 0.5) * 0.12) * q * 2.15, yy + (rand() - 0.5) * q * 0.3, q, c.crowd[Math.floor(rand() * c.crowd.length)], rand);
      x.fillStyle = `rgba(30,8,50,${0.2 - j * 0.07})`; x.fillRect(0, yy - q * 1.8, W, q * 3.2);
    }
  }
  const leaf = (x, a, b, r, color, rand) => solid(x, shaggy(a, b, r, r * 0.86, 13, 0.12, rand() * 3), color, { line: r * 0.045, shade: r * 0.16 });

  const SCENES = {
    'Treetop Gym'(x, W, H, rand) {
      const L = H * 0.006;
      x.fillStyle = 'rgba(255,255,220,.3)'; for (let i = 0; i < 6; i++) { const a = W * (0.1 + i * 0.17); x.beginPath(); x.moveTo(a, 0); x.lineTo(a + W * 0.05, 0); x.lineTo(a - W * 0.06, H * 0.7); x.lineTo(a - W * 0.17, H * 0.7); x.fill(); }
      for (const [a, w] of [[0.08, 0.07], [0.27, 0.045], [0.75, 0.05], [0.93, 0.08]]) { solid(x, rounded(W * (a - w / 2), -20, W * w, H * 0.8, 10), '#9a6b3d', { line: L, shade: W * w * 0.2 }); for (let i = 0; i < 6; i++) stroke(x, [[W * (a - w * 0.2), H * (0.08 + i * 0.1)], [W * (a + w * 0.15), H * (0.09 + i * 0.1)]], L, '#7a4f28'); }
      for (let i = 0; i < 26; i++) leaf(x, rand() * W, H * (rand() * 0.12 - 0.02), H * (0.07 + rand() * 0.06), ['#2f9e5a', '#46b84f', '#1f8250'][i % 3], rand);
      for (const a of [0.18, 0.4, 0.62, 0.84]) { const y = H * (0.24 + rand() * 0.14); stroke(x, [[W * a, 0], [W * (a + 0.02), y / 2], [W * a, y]], L * 1.5, '#1f7a45', true); for (let i = 0; i < 4; i++) dab(x, W * a + (i % 2 ? 1 : -1) * H * 0.012, y * (0.4 + i * 0.18), H * 0.018, H * 0.01, '#58c43f', i % 2 ? 0.5 : -0.5); }
      for (const a of [0.33, 0.67]) { stroke(x, [[W * a, 0], [W * a, H * 0.2]], L * 1.4, '#7a5a2b'); solid(x, oval(W * a, H * 0.23, H * 0.03, H * 0.04), '#ffd52e', { line: L }); dab(x, W * a, H * 0.23, H * 0.09, H * 0.09, 'rgba(255,230,90,.25)'); }
    },
    'Barn Brawl'(x, W, H, rand) {
      const L = H * 0.006;
      for (let i = 0; i < 26; i++) { x.fillStyle = i % 2 ? '#b8432c' : '#c94f34'; x.fillRect((i * W) / 26, 0, W / 26 + 1, H * 0.75); stroke(x, [[(i * W) / 26, 0], [(i * W) / 26, H * 0.75]], L * 0.6, '#8a2c1c'); }
      const cx = W / 2; solid(x, poly([[cx - H * 0.26, H * 0.46], [cx - H * 0.26, H * 0.16], [cx, H * 0.02], [cx + H * 0.26, H * 0.16], [cx + H * 0.26, H * 0.46]]), '#ffcf70', { line: L * 2.4, ink: '#fff3df' });
      dab(x, cx + H * 0.05, H * 0.26, H * 0.08, H * 0.08, '#fff3c9'); x.save(); x.beginPath(); x.rect(cx - H * 0.26, H * 0.33, H * 0.52, H * 0.13); x.clip(); dab(x, cx - H * 0.16, H * 0.5, H * 0.26, H * 0.16, '#7dbb4a'); dab(x, cx + H * 0.2, H * 0.52, H * 0.3, H * 0.16, '#5fa03a'); x.restore();
      for (const a of [0.1, 0.24, 0.76, 0.9]) { stroke(x, [[W * a - H * 0.1, H * 0.08], [W * a + H * 0.1, H * 0.42]], L * 3, '#fff3df'); stroke(x, [[W * a + H * 0.1, H * 0.08], [W * a - H * 0.1, H * 0.42]], L * 3, '#fff3df'); x.strokeStyle = '#fff3df'; x.lineWidth = L * 3; x.strokeRect(W * a - H * 0.1, H * 0.08, H * 0.2, H * 0.34); }
      stroke(x, [[0, H * 0.05], [W / 2, H * 0.2], [W, H * 0.05]], L, '#4a1a1a', true); for (let i = 1; i < 16; i++) { const k = i / 16, y = H * (0.05 + 0.3 * k * (1 - k)); dab(x, W * k, y + H * 0.015, H * 0.04, H * 0.04, 'rgba(255,240,150,.25)'); solid(x, oval(W * k, y + H * 0.015, H * 0.012, H * 0.015), ['#fff3a0', '#ffd0a0', '#ffe36e'][i % 3], { line: L * 0.5 }); }
      for (const a of [0.03, 0.14, 0.86, 0.97]) { const y = H * 0.56; solid(x, rounded(W * a - H * 0.09, y - H * 0.1, H * 0.18, H * 0.12, H * 0.015), '#ffc940', { line: L, shade: H * 0.02 }); for (let i = 0; i < 6; i++) stroke(x, [[W * a - H * 0.08 + i * H * 0.03, y - H * 0.09], [W * a - H * 0.075 + i * H * 0.03, y]], L * 0.6, '#d99a1a'); }
    },
    'Outback Ring'(x, W, H, rand) {
      const L = H * 0.006;
      for (let i = 0; i < 60; i++) solid(x, starPath(rand() * W, rand() * H * 0.25, H * (0.003 + rand() * 0.005), 5, 0.4), '#ffe9c0', { line: 0 });
      dab(x, W * 0.7, H * 0.26, H * 0.17, H * 0.17, 'rgba(255,220,120,.25)'); dab(x, W * 0.7, H * 0.26, H * 0.11, H * 0.11, '#ffe08a');
      solid(x, soft([[W * 0.02, H * 0.55], [W * 0.1, H * 0.3], [W * 0.24, H * 0.2], [W * 0.42, H * 0.22], [W * 0.54, H * 0.36], [W * 0.62, H * 0.55]]), '#c2402f', { line: L, shade: H * 0.05 }); for (let i = 0; i < 6; i++) stroke(x, [[W * (0.12 + i * 0.075), H * [0.33, 0.27, 0.25, 0.26, 0.29, 0.38][i]], [W * (0.1 + i * 0.08), H * 0.5]], L, '#92292a', false);
      solid(x, soft([[W * 0.66, H * 0.55], [W * 0.76, H * 0.4], [W * 0.92, H * 0.38], [W * 1.05, H * 0.55]]), '#a8323a', { line: L, shade: H * 0.03 });
      for (const [a, s] of [[0.06, 1.1], [0.9, 1.3], [0.98, 0.9]]) { const px = W * a, py = H * 0.6, u = H * 0.3 * s; stroke(x, [[px, py], [px + u * 0.05, py - u * 0.5], [px - u * 0.08, py - u]], u * 0.09 + L * 2, INK, true); stroke(x, [[px, py], [px + u * 0.05, py - u * 0.5], [px - u * 0.08, py - u]], u * 0.09, '#f2dcc0', true); for (const [dx, dy, r] of [[-0.25, -1, 0.26], [0.15, -1.1, 0.3], [0, -0.78, 0.2]]) leaf(x, px + dx * u, py + dy * u, r * u, '#4d7a4a', rand); }
    },
    'Pier Pavilion'(x, W, H, rand) {
      const L = H * 0.006;
      for (let i = 0; i < 50; i++) dab(x, rand() * W, rand() * H * 0.3, H * 0.002 + rand() * H * 0.002, H * 0.003, '#fff');
      x.fillStyle = '#1b7f9e'; x.fillRect(0, H * 0.42, W, H * 0.3); for (let i = 0; i < 50; i++) { const y = H * (0.43 + rand() * 0.2); stroke(x, [[rand() * W, y], [rand() * W * 0.02 + rand() * W, y]].map(([a], j, all) => [j ? all[0][0] + W * 0.03 : a, y]), L * 0.6, 'rgba(180,255,250,.5)'); }
      const cx = W * 0.2, cy = H * 0.26, r = H * 0.19; stroke(x, [[cx - r * 0.5, H * 0.52], [cx, cy], [cx + r * 0.5, H * 0.52]], L * 2.4, '#fff3df'); x.strokeStyle = '#ff5aa0'; x.lineWidth = L * 2; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke(); x.strokeStyle = '#ffd52e'; x.lineWidth = L; x.beginPath(); x.arc(cx, cy, r * 0.86, 0, TAU); x.stroke(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, p = [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; stroke(x, [[cx, cy], p], L * 0.8, '#9cd8e8'); solid(x, rounded(p[0] - r * 0.1, p[1], r * 0.2, r * 0.18, r * 0.04), ['#ffd52e', '#ff5aa0', '#7df5c6', '#ff8a4a'][i % 4], { line: L * 0.7 }); }
      const tx = W * 0.79; solid(x, poly([[tx - H * 0.18, H * 0.24], [tx, H * 0.08], [tx + H * 0.18, H * 0.24]]), '#ff5aa0', { line: L }); for (const s of [-1, 1]) solid(x, poly([[tx + s * H * 0.02, H * 0.24], [tx, H * 0.08], [tx + s * H * 0.1, H * 0.24]]), '#fff3df', { line: 0 }); solid(x, rounded(tx - H * 0.16, H * 0.24, H * 0.32, H * 0.26, 4), '#2f6fe0', { line: L }); for (let i = 0; i < 5; i++) { x.fillStyle = i % 2 ? '#fff3df' : '#2f6fe0'; x.fillRect(tx - H * 0.155 + i * H * 0.062, H * 0.25, H * 0.062, H * 0.25); }
      stroke(x, [[0, H * 0.07], [W * 0.25, H * 0.17], [W * 0.5, H * 0.07]], L, INK, true); stroke(x, [[W * 0.5, H * 0.07], [W * 0.75, H * 0.17], [W, H * 0.07]], L, INK, true); for (let i = 1; i < 22; i++) { const k = (i / 11) % 1, y = H * (0.07 + 0.2 * k * (1 - k)), a = (W * i) / 22; dab(x, a, y + H * 0.012, H * 0.03, H * 0.03, 'rgba(255,255,180,.25)'); solid(x, oval(a, y + H * 0.012, H * 0.01, H * 0.012), ['#ffd52e', '#ff9ecb', '#9dff9a'][i % 3], { line: L * 0.4 }); }
    },
    'Snowpine Lodge'(x, W, H, rand) {
      const L = H * 0.006;
      for (let i = 0; i < 4; i++) { x.fillStyle = ['rgba(125,255,200,.28)', 'rgba(125,220,255,.25)', 'rgba(200,150,255,.25)', 'rgba(125,255,170,.2)'][i]; x.beginPath(); x.moveTo(0, H * (0.05 + i * 0.05)); for (let q = 0; q <= 12; q++) x.lineTo((q / 12) * W, H * (0.08 + i * 0.045 + Math.sin(q * 0.9 + i * 1.7) * 0.04)); for (let q = 12; q >= 0; q--) x.lineTo((q / 12) * W, H * (0.2 + i * 0.045 + Math.sin(q * 0.9 + i * 1.7) * 0.05)); x.fill(); }
      solid(x, poly([[0, H * 0.6], [0, H * 0.4], [W * 0.14, H * 0.2], [W * 0.27, H * 0.4], [W * 0.4, H * 0.26], [W * 0.56, H * 0.44], [W * 0.72, H * 0.18], [W * 0.9, H * 0.42], [W, H * 0.34], [W, H * 0.6]]), '#5a78bd', { line: L }); for (const [a, b] of [[0.14, 0.2], [0.4, 0.26], [0.72, 0.18]]) solid(x, poly([[W * a, H * b], [W * (a - 0.045), H * (b + 0.075)], [W * (a - 0.015), H * (b + 0.06)], [W * a, H * (b + 0.085)], [W * (a + 0.02), H * (b + 0.055)], [W * (a + 0.045), H * (b + 0.075)]]), '#fff', { line: 0 });
      const tx = W * 0.5; solid(x, rounded(tx - H * 0.2, H * 0.36, H * 0.4, H * 0.2, 4), '#8a5530', { line: L }); for (let i = 1; i < 5; i++) stroke(x, [[tx - H * 0.2, H * (0.36 + i * 0.035)], [tx + H * 0.2, H * (0.36 + i * 0.035)]], L * 0.7, '#613717'); solid(x, poly([[tx - H * 0.26, H * 0.38], [tx, H * 0.2], [tx + H * 0.26, H * 0.38]]), '#fff', { line: L, shade: H * 0.02 }); for (const s of [-1, 1]) { dab(x, tx + s * H * 0.1, H * 0.44, H * 0.09, H * 0.07, 'rgba(255,220,110,.35)'); solid(x, rounded(tx + s * H * 0.1 - H * 0.035, H * 0.41, H * 0.07, H * 0.06, 4), '#ffe08a', { line: L }); }
      for (let i = 0; i < 13; i++) { const a = W * (i < 7 ? i * 0.055 : 0.62 + (i - 7) * 0.07), u = H * (0.2 + rand() * 0.12), y = H * 0.6; for (let q = 0; q < 3; q++) { const yy = y - u * (0.12 + q * 0.3), w = u * (0.42 - q * 0.1); solid(x, poly([[a - w, yy], [a, yy - u * 0.5], [a + w, yy]]), '#1f5a63', { line: L * 0.8 }); solid(x, poly([[a - w * 0.5, yy - u * 0.25], [a, yy - u * 0.5], [a + w * 0.5, yy - u * 0.25], [a + w * 0.16, yy - u * 0.2], [a, yy - u * 0.27], [a - w * 0.2, yy - u * 0.19]]), '#fff', { line: 0 }); } }
      for (let i = 0; i < 90; i++) dab(x, rand() * W, rand() * H * 0.6, H * 0.004, H * 0.004, '#fff');
    },
    'Champion Arena'(x, W, H, rand) {
      const L = H * 0.006;
      for (const [a, b, c] of [[0.15, 0.32, '255,220,120'], [0.38, 0.45, '255,120,200'], [0.62, 0.55, '125,245,230'], [0.85, 0.68, '255,220,120']]) { const g = x.createLinearGradient(0, 0, 0, H * 0.75); g.addColorStop(0, `rgba(${c},.55)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.beginPath(); x.moveTo(W * a - 8, H * 0.03); x.lineTo(W * a + 8, H * 0.03); x.lineTo(W * b + H * 0.16, H * 0.75); x.lineTo(W * b - H * 0.16, H * 0.75); x.fill(); }
      for (let j = 0; j < 4; j++) for (let i = 0; i < W / (H * 0.036); i++) { const a = i * H * 0.036 + (j % 2) * H * 0.018, y = H * (0.17 + j * 0.055), c = PLACES['Champion Arena'].crowd[Math.floor(rand() * 6)]; x.globalAlpha = 0.45 + j * 0.13; dab(x, a, y, H * 0.015, H * 0.018, c); dab(x, a, y + H * 0.03, H * 0.02, H * 0.018, c); } x.globalAlpha = 1;
      solid(x, rounded(W * 0.06, H * 0.015, W * 0.88, H * 0.03, 6), '#4a4470', { line: L }); for (let i = 0; i < 9; i++) { solid(x, rounded(W * (0.1 + i * 0.1) - H * 0.02, H * 0.035, H * 0.04, H * 0.035, 5), '#2b2645', { line: L }); dab(x, W * (0.1 + i * 0.1), H * 0.072, H * 0.017, H * 0.009, '#fff6c0'); dab(x, W * (0.1 + i * 0.1), H * 0.075, H * 0.05, H * 0.03, 'rgba(255,245,180,.3)'); }
      for (let i = 0; i < 40; i++) solid(x, starPath(rand() * W, H * (0.1 + rand() * 0.4), H * 0.006, 4, 0.3), '#fff', { line: 0 });
    },
  };

  /** Paints what is behind the ropes and the ring itself. w, h: the screen's size in pixels. */
  function paint(w, h, name) {
    const c = PLACES[name], W = Math.ceil(w * MORE), H = Math.ceil(h * MORE);
    const far = makeCanvas(W, H), near = makeCanvas(W, H), rand = rng(name.length * 77 + 5);
    let x = far.getContext('2d');
    x.lineJoin = 'round';
    const g = x.createLinearGradient(0, 0, 0, H * 0.62);
    g.addColorStop(0, c.sky[0]); g.addColorStop(1, c.sky[1]);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    dots(x, W, H, 'rgba(255,255,255,.13)', H * 0.03, 0, H * 0.5);
    SCENES[name](x, W, H, rand);
    x.fillStyle = c.stand; x.fillRect(0, H * 0.56, W, H * 0.44);
    crowd(x, W, H * 0.565, H * 0.032, 3, c, rand);

    x = near.getContext('2d');
    x.lineJoin = 'round';
    const L = H * 0.007, back = H * 0.665, side = Math.max(W * 0.5 - H * 0.62, W * 0.1);
    // the mat, wider toward the viewer
    solid(x, poly([[side - H * 0.02, back], [W - side + H * 0.02, back], [W + H * 0.5, H * 1.1], [-H * 0.5, H * 1.1]]), c.mat, { line: L });
    x.save(); x.clip(poly([[side - H * 0.02, back], [W - side + H * 0.02, back], [W + H * 0.5, H * 1.1], [-H * 0.5, H * 1.1]]));
    for (let i = -9; i < 9; i++) if (i % 2) { x.fillStyle = c.mat2; const a = W / 2 + i * H * 0.075, b = W / 2 + i * H * 0.19; x.globalAlpha = 0.5; x.beginPath(); x.moveTo(a, back); x.lineTo(a + H * 0.075, back); x.lineTo(b + H * 0.19, H * 1.1); x.lineTo(b, H * 1.1); x.fill(); } x.globalAlpha = 1;
    x.translate(W / 2, H * 0.785); x.scale(1, 0.36); x.globalAlpha = 0.5; // a paw print in the middle
    dab(x, 0, H * 0.06, H * 0.15, H * 0.13, c.edge); for (const [a, b] of [[-0.17, -0.06], [-0.065, -0.15], [0.065, -0.15], [0.17, -0.06]]) dab(x, a * H, b * H, H * 0.05, H * 0.07, c.edge);
    x.restore();
    stroke(x, [[side - H * 0.02, back + H * 0.012], [W - side + H * 0.02, back + H * 0.012]], H * 0.018, c.edge);
    // ropes and corner posts
    const top = H * 0.40, step = (back - top) / 3.6;
    for (const s of [0, 1]) {
      const px = s ? W - side : side, out = s ? W + H * 0.12 : -H * 0.12;
      for (let i = 0; i < 3; i++) { const y = top + H * 0.025 + i * step; for (const [w1, col] of [[L * 3.6, INK], [L * 2, c.ropes[i]]]) stroke(x, [[px, y], [out, y + (y - H * 0.5) * 0.9 + H * 0.06]], w1, col); }
    }
    for (let i = 0; i < 3; i++) { const y = top + H * 0.025 + i * step; for (const [w1, col] of [[L * 3.4, INK], [L * 1.8, c.ropes[i]]]) stroke(x, [[side, y], [W / 2, y + H * 0.014], [W - side, y]], w1, col, true); }
    for (const s of [0, 1]) { const px = s ? W - side : side; solid(x, rounded(px - H * 0.022, top - H * 0.03, H * 0.044, back - top + H * 0.045, H * 0.012), c.post, { line: L, shade: H * 0.012 }); for (let i = 0; i < 3; i++) solid(x, rounded(px - H * 0.032, top + H * 0.002 + i * step, H * 0.064, H * 0.046, H * 0.012), '#fff6e5', { line: L * 0.8, shade: H * 0.01 }); solid(x, oval(px, top - H * 0.035, H * 0.024, H * 0.018), '#ffd52e', { line: L }); }
    return { w, h, W, H, far, near, name };
  }
  /** Draws a ring's pictures. vx, vy: how far the view has moved, in pixels. */
  function draw(x, bg, vx, vy, zoom) {
    const { w, h, W, H } = bg, z = zoom || 1;
    const lay = (pic, k) => { const s = 1 + (z - 1) * k; x.drawImage(pic, w / 2 - (W * s) / 2 - vx * k, h * 0.5 - (H * s) / 2 - vy * k, W * s, H * s); };
    lay(bg.far, 0.45);
    lay(bg.near, 0.8);
  }

  root.PawsRing = { PLACES, MORE, paint, draw };
})(typeof window !== 'undefined' ? window : globalThis);
