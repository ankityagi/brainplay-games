/* Paws Up: draws every boxer, the six opponents and the child's own animal. A boxer faces the viewer,
   stands with the feet at (0, 0) and is drawn in units of its own size; `u` is the pixels in a unit.
   Poses come from outside; nothing here knows the rules. Hurt boxers get bumps, plasters, puffy eyes,
   droopy ears and dizzy stars. Never blood. */
(function (root) {
  'use strict';
  const { TAU, INK, clamp, lerp, smooth, oval, rounded, poly, soft, limb, shaggy, starPath, solid, dab, stroke } = root.PawsInk;

  // ---- gloves -------------------------------------------------------------------------------------
  /** A glove seen from the front. r: its size, a: which way the wrist points (down = 0), side: -1 or 1 (thumb). */
  function glove(x, cx, cy, r, a, side, c, o) {
    o = o || {};
    x.save();
    x.translate(cx, cy);
    x.rotate(a);
    x.scale(r * side, r);
    const line = o.line || 0.085;
    solid(x, rounded(-0.5, 0.5, 1, 0.62, 0.16), c.cuff || '#fff6e5', { line, shade: 0.12 }); // cuff
    x.fillStyle = c.main; x.fillRect(-0.5, 0.86, 1, 0.12);
    solid(x, soft([[-0.86, 0.72], [-1.06, 0], [-0.94, -0.78], [-0.3, -1.08], [0.5, -1.04], [1.04, -0.6], [1.02, 0.2], [0.8, 0.74], [0, 0.86]]), c.main, { line, shade: 0.24, dark: c.dark });
    solid(x, soft([[-0.62, 0.62], [-0.98, 0.3], [-1.06, -0.24], [-0.74, -0.5], [-0.44, -0.2], [-0.3, 0.4]]), c.main, { line: line * 0.8 }); // thumb
    stroke(x, [[0.02, -0.42], [0.42, -0.5], [0.74, -0.36]], 0.07, c.dark, true);
    dab(x, 0.02, -0.76, 0.42, 0.13, 'rgba(255,255,255,.55)', -0.08);
    dab(x, 0.6, -0.62, 0.09, 0.07, 'rgba(255,255,255,.55)', 0.4);
    if (o.star) solid(x, starPath(0.3, 0.12, 0.34, 5, 0.46), '#fff3b0', { line: 0 });
    x.restore();
  }
  /** Clawdia needs no gloves. `open`: how wide the claw gapes. */
  function claw(x, cx, cy, r, a, side, c, o) {
    x.save();
    x.translate(cx, cy);
    x.rotate(a);
    x.scale(r * side * 1.12, r * 1.12);
    const g = 0.12 + 0.3 * ((o && o.gape) || 0);
    solid(x, soft([[-0.5, 0.85], [-0.85, 0.3], [-0.6, -0.2], [0.6, -0.2], [0.85, 0.3], [0.5, 0.85]]), c.main, { line: 0.08, shade: 0.2, dark: c.dark });
    x.save(); x.rotate(-g); solid(x, soft([[-0.86, 0.2], [-1.12, -0.5], [-0.72, -1.3], [-0.1, -1.5], [-0.28, -0.9], [-0.2, -0.3], [0.1, 0.1]]), c.main, { line: 0.08, shade: 0.16, dark: c.dark }); x.restore();
    x.save(); x.rotate(g); solid(x, soft([[0.86, 0.2], [1.02, -0.4], [0.72, -1.05], [0.24, -1.22], [0.3, -0.8], [0.12, -0.3], [-0.1, 0.1]]), c.main, { line: 0.08, shade: 0.16, dark: c.dark }); x.restore();
    solid(x, rounded(-0.52, 0.5, 1.04, 0.42, 0.14), '#fff6e5', { line: 0.07 });
    for (const q of [-0.2, 0.12]) stroke(x, [[q - 0.2, 0.86], [q + 0.24, 0.56]], 0.06, '#d9c7b0');
    dab(x, -0.72, -0.55, 0.12, 0.28, 'rgba(255,255,255,.5)', 0.2);
    x.restore();
  }

  // ---- faces ----------------------------------------------------------------------------------------
  /**
   * Eyes, brows and what a fight does to them. e: { x, y, r (of one eye), lid (fur color), iris, brow },
   * f: { mood, look: {x, y}, blink }, hurt: 0 to 5. mood: 'calm', 'mad', 'hit', 'dizzy', 'happy', 'sad', 'wow', 'sleepy'.
   */
  function eyes(x, e, f, hurt, clock) {
    const mood = hurt >= 5 ? 'ko' : f.mood;
    for (const s of [-1, 1]) {
      const cx = s * e.x, cy = e.y, r = e.r, puffy = hurt >= 3 && s === 1;
      if (puffy) { dab(x, cx, cy, r * 1.62, r * 1.5, '#8a5bb8'); dab(x, cx + r * 0.2, cy + r * 0.25, r * 1.3, r * 1.12, '#a878d0'); }
      if (mood === 'ko' || mood === 'dizzy') {
        solid(x, oval(cx, cy, r, r * 1.08), '#fff', { line: 0.035 });
        x.strokeStyle = INK; x.lineWidth = r * 0.2; x.lineCap = 'round'; x.beginPath(); // a swirl
        for (let i = 0; i <= 22; i++) { const q = i / 22, a = q * 11 + clock * 5 * s, d = q * r * 0.78; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * d, cy + Math.sin(a) * d); }
        x.stroke();
        continue;
      }
      if (mood === 'hit' || mood === 'happy') {
        const w = r * 0.85;
        if (mood === 'hit') stroke(x, [[cx - s * w * 0.9, cy - w * 0.7], [cx + s * w * 0.75, cy], [cx - s * w * 0.9, cy + w * 0.7]].map(([a, b]) => [2 * cx - a, b]), r * 0.36, INK); // squeezed shut
        else stroke(x, [[cx - w, cy + w * 0.35], [cx, cy - w * 1.15], [cx + w, cy + w * 0.35]], r * 0.36, INK, true);
        continue;
      }
      const eye = oval(cx, cy, r, r * (mood === 'wow' ? 1.3 : 1.12));
      solid(x, eye, '#fff', { line: 0.04 });
      x.save();
      x.clip(eye);
      const lx = cx + clamp(f.look ? f.look.x : 0, -1, 1) * r * 0.34, ly = cy + clamp(f.look ? f.look.y : 0, -1, 1) * r * 0.3, k = mood === 'wow' ? 0.4 : 0.62;
      dab(x, lx, ly, r * k, r * k * 1.05, e.iris || '#6b3a1a'); dab(x, lx, ly, r * k * 0.62, r * k * 0.66, '#180b1c'); dab(x, lx - r * 0.2, ly - r * 0.24, r * 0.17, r * 0.17, '#fff');
      // lids: heavier when tired, slanted when cross
      const tired = mood === 'sleepy' ? 0.55 : mood === 'sad' ? 0.3 : hurt >= 4 ? 0.42 : puffy ? 0.5 : mood === 'mad' ? 0.32 : 0.12;
      const shut = f.blink ? 1 : tired, tilt = mood === 'mad' ? 0.38 : mood === 'sad' || hurt >= 4 ? -0.28 : 0;
      x.translate(cx, cy - r * 1.2);
      x.rotate(-s * tilt);
      x.fillStyle = e.lid; x.fillRect(-r * 1.8, -r * 1.3, r * 3.6, r * 1.3 + shut * r * 2.4);
      x.fillStyle = INK; x.fillRect(-r * 1.8, shut * r * 2.4, r * 3.6, r * 0.13);
      x.restore();
      if (e.lash) for (const q of [0.5, 1, 1.5]) stroke(x, [[cx + s * r * 0.8 * Math.cos(q * 0.7), cy - r * Math.sin(q * 0.7) * 1.1], [cx + s * r * 1.35 * Math.cos(q * 0.7), cy - r * 1.6 * Math.sin(q * 0.7)]], 0.035, INK);
    }
    if (mood !== 'ko' && mood !== 'dizzy' && e.brow) {
      const a = mood === 'mad' ? 0.42 : mood === 'sad' || hurt >= 4 ? -0.42 : mood === 'wow' ? -0.1 : 0.08, up = mood === 'wow' ? e.r * 0.5 : 0;
      for (const s of [-1, 1]) { x.save(); x.translate(s * e.x * 1.04, e.y - e.r * 1.62 - up); x.rotate(-s * a); solid(x, rounded(-e.r * 0.95, -e.r * 0.22, e.r * 1.9, e.r * 0.44, e.r * 0.2), e.brow, { line: 0 }); x.restore(); }
    }
  }
  /** A mouth of width w. teeth: 'fang', 'gap', 'row' or ''. */
  function mouth(x, cx, cy, w, mood, hurt, o) {
    o = o || {};
    if (hurt >= 5 || mood === 'dizzy') { // tongue out
      solid(x, soft([[cx - w * 0.5, cy - w * 0.12], [cx + w * 0.5, cy - w * 0.12], [cx + w * 0.4, cy + w * 0.3], [cx - w * 0.4, cy + w * 0.3]]), '#7a1c3c', { line: 0.03 });
      solid(x, rounded(cx - w * 0.02, cy + w * 0.02, w * 0.34, w * 0.52, w * 0.17), '#ff8fa8', { line: 0.03 });
    } else if (mood === 'hit' || mood === 'wow') solid(x, oval(cx, cy + w * 0.08, w * 0.3, w * (mood === 'hit' ? 0.36 : 0.26)), '#7a1c3c', { line: 0.035 });
    else if (mood === 'mad' || mood === 'happy') {
      const up = mood === 'happy' ? 1 : 0.55;
      const p = soft([[cx - w * 0.62, cy - w * 0.16 * up], [cx, cy - w * 0.02], [cx + w * 0.62, cy - w * 0.16 * up], [cx + w * 0.4, cy + w * 0.42 * up], [cx, cy + w * 0.56 * up], [cx - w * 0.4, cy + w * 0.42 * up]]);
      solid(x, p, '#7a1c3c', { line: 0.035 });
      x.save(); x.clip(p);
      x.fillStyle = '#fff'; x.fillRect(cx - w, cy - w * 0.3, w * 2, w * 0.38);
      if (hurt >= 2) { x.fillStyle = '#7a1c3c'; x.fillRect(cx + w * 0.06, cy - w * 0.3, w * 0.16, w * 0.4); } // a gap in the grin
      dab(x, cx, cy + w * 0.52 * up, w * 0.34, w * 0.2, '#ff8fa8');
      x.restore();
    } else if (mood === 'sad' || hurt >= 4) stroke(x, [[cx - w * 0.42, cy + w * 0.16], [cx - w * 0.2, cy - w * 0.02], [cx, cy + w * 0.12], [cx + w * 0.2, cy - w * 0.02], [cx + w * 0.42, cy + w * 0.16]], w * 0.11, INK);
    else stroke(x, [[cx - w * 0.4, cy], [cx + w * 0.05, cy + w * 0.3], [cx + w * 0.42, cy - w * 0.06]], w * 0.11, INK, true);
    if (o.fang && mood !== 'hit' && hurt < 5) for (const s of [-1, 1]) solid(x, poly([[cx + s * w * 0.36 - w * 0.08, cy - w * 0.02], [cx + s * w * 0.36 + w * 0.08, cy - w * 0.02], [cx + s * w * 0.36, cy + w * 0.2]]), '#fff', { line: 0.018 });
  }
  function plaster(x, cx, cy, w, a) {
    x.save(); x.translate(cx, cy); x.rotate(a);
    solid(x, rounded(-w, -w * 0.36, w * 2, w * 0.72, w * 0.34), '#ffd9ae', { line: 0.028 });
    x.fillStyle = '#f3bd85'; x.fillRect(-w * 0.36, -w * 0.34, w * 0.72, w * 0.68);
    for (const q of [-0.7, 0.7]) for (const v of [-0.12, 0.12]) dab(x, q * w, v * w, w * 0.05, w * 0.05, '#c98a55');
    x.restore();
  }
  /** Bumps, plasters and sweat. m: { top: [x, y] (crown of the head), cheek: [x, y], size } */
  function marks(x, m, hurt, clock) {
    const z = m.size;
    if (hurt >= 1) { dab(x, -m.cheek[0], m.cheek[1], z * 0.2, z * 0.13, 'rgba(255,70,90,.5)'); plaster(x, m.cheek[0], m.cheek[1], z * 0.19, -0.35); }
    if (hurt >= 2) { // a bump with a cross on it
      solid(x, soft([[m.top[0] - z * 0.24, m.top[1] + z * 0.12], [m.top[0] - z * 0.2, m.top[1] - z * 0.3], [m.top[0] + z * 0.2, m.top[1] - z * 0.3], [m.top[0] + z * 0.24, m.top[1] + z * 0.12]]), '#ff9aa5', { line: 0.04 });
      plaster(x, m.top[0], m.top[1] - z * 0.12, z * 0.15, 0.7); plaster(x, m.top[0], m.top[1] - z * 0.12, z * 0.15, -0.7);
    }
    if (hurt >= 3) for (let i = 0; i < 2; i++) { const k = (clock * 0.8 + i * 0.5) % 1, s = i ? 1 : -1; x.globalAlpha = 1 - k; solid(x, poly([[s * z * (0.78 + k * 0.25), m.top[1] + z * (0.45 + k * 0.5) - z * 0.16], [s * z * (0.78 + k * 0.25) + z * 0.08, m.top[1] + z * (0.45 + k * 0.5) + z * 0.05], [s * z * (0.78 + k * 0.25) - z * 0.08, m.top[1] + z * (0.45 + k * 0.5) + z * 0.05]]), '#9fe4ff', { line: 0.02 }); x.globalAlpha = 1; }
  }
  function dizzyStars(x, cx, cy, r, clock, n) {
    const all = [...Array(n)].map((_, i) => { const a = clock * 3 + (i / n) * TAU; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.3, Math.sin(a), i]; }).sort((a, b) => a[2] - b[2]);
    for (const [a, b, d, i] of all) solid(x, starPath(a, b, r * (0.2 + 0.05 * d), 5, 0.48, clock * 2 + i), i % 2 ? '#fff' : '#ffd52e', { line: 0.03 });
  }

  // ---- ears that droop: k 0 = up, 1 = hanging ---------------------------------------------------------
  const drooped = (x, px, py, a, fn) => { x.save(); x.translate(px, py); x.rotate(a); fn(); x.restore(); };

  // ---- the animals ------------------------------------------------------------------------------------
  // hip, chest: half widths. tall: shoulder height. leg: hip height. head: how far the head's middle is
  // above the shoulders. arm: [thick at the shoulder, thick at the wrist, length]. fist: glove size.
  const A = {};
  A.noodle = {
    hip: 0.52, chest: 0.6, tall: 1.72, leg: 0.52, head: 0.42, arm: [0.32, 0.27, 1.75], fist: 0.34, sh: 0.5,
    fur: '#a5815c', dark: '#7d5c3e', belly: '#d8b98f', shorts: '#2f9e6e', trim: '#ffe36e', glove: { main: '#36b37a', dark: '#1f7d53' },
    body(x, c, p) { solid(x, shaggy(0, -1.12, 0.74, 0.86, 17, 0.09, Math.sin(p.clock * 2) * 0.02), c.fur, { shade: 0.16 }); solid(x, oval(0, -1.02, 0.44, 0.56), c.belly, { line: 0 }); },
    face(x, c, f, hurt, p) {
      solid(x, shaggy(0, -0.02, 0.62, 0.56, 15, 0.1), c.fur, { shade: 0.12 });
      solid(x, soft([[-0.46, -0.1], [-0.36, -0.36], [0, -0.3], [0.36, -0.36], [0.46, -0.1], [0.36, 0.34], [0, 0.44], [-0.36, 0.34]]), '#f0dcb8', { line: 0 });
      for (const s of [-1, 1]) dab(x, s * 0.27, -0.02, 0.21, 0.13, '#6d4a31', s * 0.55);
      eyes(x, { x: 0.22, y: -0.05, r: 0.115, lid: '#6d4a31', iris: '#3b6b2e' }, Object.assign({}, f, { mood: f.mood === 'calm' ? 'sleepy' : f.mood }), hurt, p.clock);
      solid(x, soft([[-0.13, 0.08], [0.13, 0.08], [0.1, 0.2], [-0.1, 0.2]]), '#3a2230', { line: 0 });
      mouth(x, 0, 0.29, 0.34, f.mood, hurt);
      solid(x, soft([[-0.62, -0.38], [0, -0.52], [0.62, -0.38], [0.62, -0.2], [0, -0.34], [-0.62, -0.2]]), '#ff6b57', { line: 0.045 }); // headband
      drooped(x, 0.1, -0.52, hurt >= 3 ? 1.1 : 0.15 + Math.sin(p.clock * 2) * 0.08, () => { stroke(x, [[0, 0], [0.02, -0.2]], 0.05, '#2b6b3c'); solid(x, soft([[0.02, -0.18], [0.24, -0.34], [0.36, -0.52], [0.1, -0.48], [-0.02, -0.32]]), '#58c43f', { line: 0.035 }); });
      return { top: [-0.28, -0.52], cheek: [0.36, 0.2], size: 0.62 };
    },
  };
  A.peck = {
    hip: 0.4, chest: 0.52, tall: 1.68, leg: 0.62, head: 0.52, arm: [0.32, 0.18, 1.35], fist: 0.32, sh: 0.46,
    fur: '#fff3df', dark: '#e0c9a4', belly: '#ffd9a0', shorts: '#2f6fe0', trim: '#ffd52e', glove: { main: '#ffb21f', dark: '#cc7a00' }, legs: 'bird',
    back(x, c, p) { const w = Math.sin(p.clock * 4) * 0.05; [['#1f8f6b', -0.95], ['#2f6fe0', -0.6], ['#e8402f', -0.2], ['#ffb21f', 0.2], ['#2f6fe0', 0.6], ['#1f8f6b', 0.95]].forEach(([col, a]) => { x.save(); x.translate(0, -1.0); x.rotate(a + w); solid(x, soft([[-0.14, 0], [-0.24, -0.9], [0.02, -1.36], [0.26, -0.9], [0.14, 0]]), col, { shade: 0.08 }); x.restore(); }); },
    body(x, c) { solid(x, soft([[-0.5, -0.62], [-0.7, -1.1], [-0.5, -1.72], [0, -1.95], [0.5, -1.72], [0.7, -1.1], [0.5, -0.62], [0, -0.5]]), c.fur, { shade: 0.16 }); for (const [a, b] of [[-0.26, -1.42], [0, -1.32], [0.26, -1.42], [-0.13, -1.14], [0.13, -1.14]]) stroke(x, [[a - 0.09, b], [a, b + 0.1], [a + 0.09, b]], 0.045, c.dark, true); },
    face(x, c, f, hurt, p) {
      drooped(x, 0, -0.42, hurt >= 3 ? 0.35 : 0, () => solid(x, soft([[-0.3, 0.1], [-0.42, -0.28], [-0.22, -0.5], [-0.14, -0.3], [0, -0.66], [0.13, -0.32], [0.3, -0.52], [0.38, -0.2], [0.26, 0.1]].map(([a, b]) => [a, hurt >= 3 ? b * 0.6 : b])), '#f03b3b', { shade: 0.08 })); // comb
      solid(x, soft([[-0.42, 0.42], [-0.5, -0.1], [-0.3, -0.5], [0.3, -0.5], [0.5, -0.1], [0.42, 0.42], [0, 0.56]]), c.fur, { shade: 0.1 });
      eyes(x, { x: 0.2, y: -0.14, r: 0.145, lid: '#ffe2b8', iris: '#d2541b', brow: '#c98f3a' }, f, hurt, p.clock);
      const open = f.mood === 'mad' || f.mood === 'happy' || f.mood === 'hit' || hurt >= 5 ? 0.17 : 0.03;
      for (const s of [-1, 1]) solid(x, soft([[s * 0.04, 0.34], [s * 0.2, 0.36], [s * 0.2, 0.62], [s * 0.08, 0.66]]), '#f03b3b', { line: 0.035 }); // wattles
      solid(x, soft([[-0.2, 0.16], [0, 0.12], [0.2, 0.16], [0.08, 0.3 + open], [0, 0.4 + open], [-0.08, 0.3 + open]]), '#e08a12', { line: 0.04 });
      solid(x, soft([[-0.27, 0.08], [0, -0.08], [0.27, 0.08], [0.1, 0.24], [0, 0.34], [-0.1, 0.24]]), '#ffb21f', { line: 0.04 }); // beak
      return { top: [0.26, -0.46], cheek: [0.36, 0.12], size: 0.52 };
    },
  };
  A.boomer = {
    hip: 0.58, chest: 0.52, tall: 1.78, leg: 0.6, head: 0.55, arm: [0.32, 0.25, 1.32], fist: 0.36, sh: 0.48,
    fur: '#d08a4a', dark: '#a3622c', belly: '#f6d7a8', shorts: '', trim: '#fff', glove: { main: '#e8352e', dark: '#a81620' }, legs: 'roo',
    back(x, c, p) { const w = Math.sin(p.clock * 2.4) * 0.08; solid(x, soft([[0.1, -0.5], [0.9, -0.2 + w], [1.5, -0.34 + w], [1.72, -0.7 + w * 2], [1.4, -0.05], [0.7, 0.04], [0, -0.1]]), c.fur, { shade: 0.1 }); },
    body(x, c, p) {
      solid(x, soft([[-0.66, -0.4], [-0.78, -0.9], [-0.5, -1.4], [-0.46, -1.86], [0, -1.98], [0.46, -1.86], [0.5, -1.4], [0.78, -0.9], [0.66, -0.4], [0, -0.28]]), c.fur, { shade: 0.16 });
      solid(x, soft([[-0.44, -0.46], [-0.5, -0.95], [-0.3, -1.6], [0.3, -1.6], [0.5, -0.95], [0.44, -0.46], [0, -0.36]]), c.belly, { line: 0 });
      // the joey in the pouch, who has opinions
      const up = p.hurt >= 5 ? -0.12 : Math.abs(Math.sin(p.clock * 3)) * 0.05 + (p.face.mood === 'happy' ? 0.1 : 0), y = -1.2 - up;
      for (const s of [-1, 1]) solid(x, oval(s * 0.13, y - 0.24, 0.07, 0.16, s * 0.3), c.fur, { line: 0.035 });
      solid(x, oval(0, y, 0.22, 0.2), '#e0a05c', { line: 0.04 });
      for (const s of [-1, 1]) dab(x, s * 0.08, y - 0.03, 0.035, 0.045, INK);
      dab(x, 0, y + 0.06, 0.05, 0.035, INK);
      solid(x, soft([[-0.42, -0.98], [0, -0.84], [0.42, -0.98], [0.38, -0.56], [0, -0.44], [-0.38, -0.56]]), '#eec48c', { line: 0.045 });
    },
    face(x, c, f, hurt, p) {
      const d = hurt >= 4 ? 1.5 : hurt >= 3 ? 0.9 : 0, w = Math.sin(p.clock * 3) * 0.04;
      for (const s of [-1, 1]) drooped(x, s * 0.24, -0.32, s * (0.32 + d + w), () => { solid(x, soft([[-0.13, 0.08], [-0.2, -0.42], [0, -0.82], [0.2, -0.42], [0.13, 0.08]]), c.fur, { shade: 0.06 }); solid(x, soft([[-0.06, -0.04], [-0.1, -0.4], [0, -0.64], [0.1, -0.4], [0.06, -0.04]]), '#f7b9a0', { line: 0 }); });
      solid(x, soft([[-0.42, 0.1], [-0.46, -0.26], [-0.2, -0.46], [0.2, -0.46], [0.46, -0.26], [0.42, 0.1], [0.3, 0.44], [0, 0.54], [-0.3, 0.44]]), c.fur, { shade: 0.12 });
      solid(x, soft([[-0.27, 0.08], [0, -0.02], [0.27, 0.08], [0.3, 0.38], [0, 0.52], [-0.3, 0.38]]), c.belly, { line: 0 });
      eyes(x, { x: 0.22, y: -0.14, r: 0.12, lid: c.dark, iris: '#5b3516', brow: '#7a4319' }, f, hurt, p.clock);
      solid(x, soft([[-0.14, 0.04], [0.14, 0.04], [0.09, 0.18], [0, 0.22], [-0.09, 0.18]]), '#2b1330', { line: 0 }); dab(x, -0.04, 0.08, 0.04, 0.02, 'rgba(255,255,255,.6)');
      mouth(x, 0, 0.32, 0.3, f.mood, hurt);
      return { top: [0, -0.48], cheek: [0.34, 0.16], size: 0.55 };
    },
  };
  A.clawdia = {
    hip: 0.7, chest: 0.9, tall: 1.25, leg: 0.5, head: 0.28, arm: [0.26, 0.24, 1.3], fist: 0.44, sh: 0.86, claws: true,
    fur: '#ff6a3d', dark: '#c93a1c', belly: '#ffc48a', shorts: '', trim: '#fff', glove: { main: '#ff6a3d', dark: '#c93a1c' }, legs: 'crab',
    body(x, c) {
      solid(x, soft([[-0.86, -0.42], [-1.16, -0.86], [-0.8, -1.36], [0, -1.5], [0.8, -1.36], [1.16, -0.86], [0.86, -0.42], [0, -0.26]]), c.fur, { shade: 0.2, dark: 'rgba(150,20,30,.32)' });
      solid(x, soft([[-0.62, -0.4], [-0.72, -0.66], [0, -0.82], [0.72, -0.66], [0.62, -0.4], [0, -0.28]]), c.belly, { line: 0.03 });
      for (const [a, b, r] of [[-0.76, -1.06, 0.07], [-0.56, -1.2, 0.05], [0.78, -1.04, 0.07], [0.58, -1.2, 0.05]]) dab(x, a, b, r, r, '#ffa06b');
      for (let i = -4; i <= 4; i++) solid(x, oval(i * 0.13, -0.6 + (16 - i * i) * 0.006 - 0.02, 0.07, 0.07), '#fff', { line: 0.022 }); // pearls
    },
    face(x, c, f, hurt, p) {
      const sway = Math.sin(p.clock * 2.6) * 0.04, low = hurt >= 4 ? 0.3 : hurt >= 3 ? 0.16 : 0;
      for (const s of [-1, 1]) solid(x, limb([s * 0.26, 0.08], [s * (0.32 + low * 0.6) + sway, -0.46 + low], 0.16, 0.13), c.fur, { line: 0.04 });
      x.save(); x.translate(sway, -0.52 + low);
      for (const s of [-1, 1]) solid(x, oval(s * (0.32 + low * 0.6), 0, 0.26, 0.27), c.fur, { shade: 0.06 });
      eyes(x, { x: 0.32 + low * 0.6, y: 0, r: 0.18, lid: c.dark, iris: '#1c8f8a', lash: true, brow: '' }, f, hurt, p.clock);
      if (f.mood === 'mad') for (const s of [-1, 1]) stroke(x, [[s * 0.1, -0.12], [s * 0.54, -0.34]], 0.08, INK);
      x.restore();
      mouth(x, 0, 0.22, 0.52, f.mood, hurt);
      drooped(x, -0.44, -0.1, -0.5, () => { solid(x, soft([[0, 0], [-0.3, -0.2], [-0.32, 0.2]]), '#ffd52e', { line: 0.035 }); solid(x, soft([[0, 0], [0.3, -0.2], [0.32, 0.2]]), '#ffd52e', { line: 0.035 }); solid(x, oval(0, 0, 0.08, 0.08), '#fff3b0', { line: 0.03 }); }); // bow
      return { top: [0.5, -0.1], cheek: [0.62, 0.22], size: 0.6 };
    },
  };
  A.grizz = {
    hip: 0.72, chest: 0.86, tall: 1.88, leg: 0.5, head: 0.4, arm: [0.5, 0.4, 1.42], fist: 0.44, sh: 0.76,
    fur: '#8a5530', dark: '#613717', belly: '#d9a566', shorts: '#c22f3a', trim: '#ffd9a0', glove: { main: '#2f62d8', dark: '#1a3c97' }, plaid: true,
    body(x, c) { solid(x, soft([[-0.78, -0.4], [-1.0, -1.0], [-0.92, -1.72], [-0.4, -2.05], [0.4, -2.05], [0.92, -1.72], [1.0, -1.0], [0.78, -0.4], [0, -0.26]]), c.fur, { shade: 0.22 }); solid(x, soft([[-0.52, -0.5], [-0.62, -1.05], [-0.36, -1.55], [0.36, -1.55], [0.62, -1.05], [0.52, -0.5], [0, -0.38]]), c.belly, { line: 0 }); },
    face(x, c, f, hurt, p) {
      const d = hurt >= 3 ? 0.14 : 0;
      for (const s of [-1, 1]) { solid(x, oval(s * (0.52 + d * 0.6), -0.36 + d, 0.21, 0.21), c.fur, { line: 0.05 }); dab(x, s * (0.52 + d * 0.6), -0.33 + d, 0.11, 0.11, '#e0a080'); }
      solid(x, soft([[-0.66, 0.16], [-0.64, -0.34], [-0.28, -0.56], [0.28, -0.56], [0.64, -0.34], [0.66, 0.16], [0.36, 0.54], [-0.36, 0.54]]), c.fur, { shade: 0.16 });
      solid(x, soft([[-0.36, 0.18], [-0.2, 0], [0.2, 0], [0.36, 0.18], [0.28, 0.46], [0, 0.52], [-0.28, 0.46]]), c.belly, { line: 0.03 });
      eyes(x, { x: 0.27, y: -0.12, r: 0.12, lid: c.dark, iris: '#3a2412', brow: '#4a2810' }, f, hurt, p.clock);
      solid(x, soft([[-0.17, 0.03], [0.17, 0.03], [0.12, 0.17], [0, 0.21], [-0.12, 0.17]]), '#2b1330', { line: 0 }); dab(x, -0.05, 0.07, 0.05, 0.025, 'rgba(255,255,255,.55)');
      mouth(x, 0, 0.3, 0.38, f.mood, hurt, { fang: true });
      // a knitted hat
      solid(x, soft([[-0.52, -0.34], [-0.46, -0.76], [0, -0.94], [0.46, -0.76], [0.52, -0.34]]), '#ef4a4a', { shade: 0.1 });
      solid(x, rounded(-0.58, -0.5, 1.16, 0.2, 0.1), '#fff3df', { line: 0.045 });
      for (let i = -4; i <= 4; i++) stroke(x, [[i * 0.12, -0.46], [i * 0.12, -0.34]], 0.03, '#d9c3a0');
      solid(x, shaggy(0, -0.94, 0.16, 0.16, 9, 0.2), '#fff3df', { line: 0.04 });
      return { top: [0.44, -0.62], cheek: [0.48, 0.2], size: 0.66 };
    },
  };
  A.titan = {
    hip: 0.78, chest: 1.0, tall: 2.0, leg: 0.52, head: 0.3, arm: [0.56, 0.42, 1.45], fist: 0.47, sh: 0.9,
    fur: '#8d8fb8', dark: '#63648f', belly: '#b9bad8', shorts: '#23204f', trim: '#ffcf3a', glove: { main: '#ffc21f', dark: '#c98700', cuff: '#23204f' }, belt: true,
    back(x, c, p) { const w = Math.sin(p.clock * 2) * 0.06; solid(x, soft([[-0.86, -1.9], [0.86, -1.9], [1.24 + w, -0.6], [1.1 + w, 0.02], [0.4, -0.08], [-0.4, 0.02], [-1.1 + w, -0.04], [-1.24 + w, -0.7]]), '#b3123f', { shade: 0.14 }); },
    body(x, c) { solid(x, soft([[-0.82, -0.4], [-1.02, -1.0], [-1.12, -1.78], [-0.5, -2.2], [0.5, -2.2], [1.12, -1.78], [1.02, -1.0], [0.82, -0.4], [0, -0.26]]), c.fur, { shade: 0.24 }); solid(x, soft([[-0.56, -0.7], [-0.64, -1.2], [-0.4, -1.66], [0.4, -1.66], [0.64, -1.2], [0.56, -0.7], [0, -0.5]]), c.belly, { line: 0 }); for (const s of [-1, 1]) stroke(x, [[s * 0.1, -1.5], [s * 0.34, -1.36], [s * 0.56, -1.5]], 0.05, c.dark, true); for (const s of [-1, 1]) solid(x, starPath(s * 0.72, -1.98, 0.16, 5, 0.5), '#ffcf3a', { line: 0.035 }); },
    face(x, c, f, hurt, p) {
      const d = hurt >= 4 ? 1.2 : hurt >= 3 ? 0.7 : 0;
      for (const s of [-1, 1]) drooped(x, s * 0.5, -0.46, s * (0.45 + d + Math.sin(p.clock * 5) * 0.03), () => { solid(x, soft([[-0.12, 0.1], [-0.18, -0.2], [0, -0.42], [0.18, -0.2], [0.12, 0.1]]), c.fur, { line: 0.045 }); solid(x, soft([[-0.05, 0], [-0.08, -0.18], [0, -0.3], [0.08, -0.18], [0.05, 0]]), '#d99ab8', { line: 0 }); });
      solid(x, soft([[-0.62, 0], [-0.62, -0.42], [-0.28, -0.62], [0.28, -0.62], [0.62, -0.42], [0.62, 0], [0.58, 0.44], [0.3, 0.7], [-0.3, 0.7], [-0.58, 0.44]]), c.fur, { shade: 0.18 });
      solid(x, soft([[-0.46, 0.2], [0, 0.06], [0.46, 0.2], [0.5, 0.5], [0.24, 0.7], [-0.24, 0.7], [-0.5, 0.5]]), '#a4a6cc', { line: 0.03 });
      for (const s of [-1, 1]) dab(x, s * 0.25, 0.36, 0.055, 0.075, '#3d3c66', s * 0.4);
      eyes(x, { x: 0.35, y: -0.18, r: 0.115, lid: c.dark, iris: '#a3221f', brow: '#4c4c78' }, f, hurt, p.clock);
      mouth(x, 0, 0.53, 0.4, f.mood, hurt);
      solid(x, soft([[-0.2, 0.26], [-0.17, -0.2], [0.02, -0.86], [0.17, -0.2], [0.2, 0.26], [0, 0.34]]), '#f7ecd2', { shade: 0.08 }); // horn
      solid(x, soft([[-0.1, -0.3], [0.02, -0.92], [0.12, -0.3], [0, -0.24]]), '#ffcf3a', { line: 0.035 });
      return { top: [0.36, -0.62], cheek: [0.48, 0.12], size: 0.66 };
    },
  };

  // ---- the child's own animals: smaller bodies, bigger heads ----
  const small = { hip: 0.42, chest: 0.44, tall: 1.18, leg: 0.4, head: 0.56, arm: [0.26, 0.22, 1.12], fist: 0.33, sh: 0.4, small: true };
  const smallBody = (x, c) => { solid(x, soft([[-0.42, -0.34], [-0.52, -0.72], [-0.36, -1.24], [0.36, -1.24], [0.52, -0.72], [0.42, -0.34], [0, -0.26]]), c.fur, { shade: 0.12 }); solid(x, soft([[-0.26, -0.4], [-0.3, -0.72], [0, -1.1], [0.3, -0.72], [0.26, -0.4]]), c.belly, { line: 0 }); };
  A.ziggy = Object.assign({}, small, {
    name: 'Ziggy', kind: 'Fox', fur: '#ff8a2b', dark: '#cc5a0c', belly: '#fff3df', shorts: '#2b62e0', trim: '#fff', glove: { main: '#ff3f4e', dark: '#b3142c' }, body: smallBody,
    back(x, c, p) { x.save(); x.translate(0.3, -0.5); x.rotate(0.5 + Math.sin(p.clock * 4) * 0.12); solid(x, soft([[0, 0.1], [0.5, 0.1], [0.86, -0.4], [0.72, -1.06], [0.4, -0.7], [0.1, -0.24]]), c.fur, { shade: 0.08 }); solid(x, soft([[0.5, -0.66], [0.84, -0.56], [0.74, -1.08]]), '#fff', { line: 0.035 }); x.restore(); },
    face(x, c, f, hurt, p) {
      const d = hurt >= 4 ? 1.25 : hurt >= 3 ? 0.75 : hurt >= 2 ? 0.25 : 0;
      for (const s of [-1, 1]) drooped(x, s * 0.42, -0.34, s * (0.18 + d), () => { solid(x, soft([[-0.24, 0.14], [-0.2, -0.3], [0.04 * s, -0.78], [0.2, -0.3], [0.24, 0.14]]), c.fur, { shade: 0.05 }); solid(x, soft([[-0.1, 0], [-0.08, -0.26], [0.02 * s, -0.5], [0.08, -0.26], [0.1, 0]]), '#4a2230', { line: 0 }); });
      solid(x, soft([[-0.72, 0.06], [-0.6, -0.4], [-0.2, -0.56], [0.2, -0.56], [0.6, -0.4], [0.72, 0.06], [0.34, 0.5], [0, 0.58], [-0.34, 0.5]]), c.fur, { shade: 0.12 });
      for (const s of [-1, 1]) solid(x, soft([[s * 0.66, 0.08], [s * 0.36, 0.0], [s * 0.05, 0.2], [s * 0.05, 0.52], [s * 0.36, 0.46]]), '#fff', { line: 0 });
      eyes(x, { x: 0.27, y: -0.08, r: 0.145, lid: c.dark, iris: '#2f8f5a', brow: '#a8470a' }, f, hurt, p.clock);
      solid(x, oval(0, 0.18, 0.1, 0.075), '#2b1330', { line: 0 }); mouth(x, 0, 0.33, 0.3, f.mood, hurt);
      return { top: [0, -0.56], cheek: [0.46, 0.2], size: 0.66 };
    },
  });
  A.mochi = Object.assign({}, small, {
    name: 'Mochi', kind: 'Panda', fur: '#f7f4ee', dark: '#cfc8bd', belly: '#fff', limbs: '#2d2836', shorts: '#8f3fe0', trim: '#ffd52e', glove: { main: '#29c2d6', dark: '#0f8396' }, body: smallBody,
    face(x, c, f, hurt, p) {
      const d = hurt >= 4 ? 0.24 : hurt >= 3 ? 0.15 : 0;
      for (const s of [-1, 1]) solid(x, oval(s * (0.52 + d * 0.7), -0.42 + d, 0.23, 0.22 - d * 0.2), '#2d2836', { line: 0.05 });
      solid(x, soft([[-0.72, 0.1], [-0.66, -0.36], [-0.26, -0.58], [0.26, -0.58], [0.66, -0.36], [0.72, 0.1], [0.44, 0.52], [-0.44, 0.52]]), c.fur, { shade: 0.12 });
      for (const s of [-1, 1]) dab(x, s * 0.29, -0.04, 0.23, 0.19, '#2d2836', s * 0.7);
      eyes(x, { x: 0.26, y: -0.07, r: 0.135, lid: '#2d2836', iris: '#5b3a1a' }, f, hurt, p.clock);
      solid(x, oval(0, 0.17, 0.1, 0.07), '#2b1330', { line: 0 }); mouth(x, 0, 0.31, 0.28, f.mood, hurt);
      return { top: [0, -0.56], cheek: [0.48, 0.22], size: 0.66 };
    },
  });
  A.biscuit = Object.assign({}, small, {
    name: 'Biscuit', kind: 'Puppy', fur: '#f0c27a', dark: '#b98238', belly: '#fff3df', shorts: '#e0344f', trim: '#fff', glove: { main: '#3a7bff', dark: '#1a49b8' }, body: smallBody,
    back(x, c, p) { x.save(); x.translate(0.34, -0.5); x.rotate(0.7 + Math.sin(p.clock * (p.hurt >= 3 ? 2 : 13)) * (p.hurt >= 3 ? 0.08 : 0.3)); solid(x, limb([0, 0], [0.2, -0.55], 0.2, 0.13), c.fur, { line: 0.05 }); x.restore(); },
    face(x, c, f, hurt, p) {
      solid(x, soft([[-0.66, 0.12], [-0.6, -0.36], [-0.24, -0.58], [0.24, -0.58], [0.6, -0.36], [0.66, 0.12], [0.4, 0.52], [-0.4, 0.52]]), c.fur, { shade: 0.12 });
      dab(x, 0.27, -0.09, 0.24, 0.25, '#b9793a');
      const perk = hurt >= 4 ? 0.12 : hurt >= 3 ? 0.35 : 1, w = Math.sin(p.clock * 3) * 0.05;
      for (const s of [-1, 1]) drooped(x, s * 0.5, -0.42, s * (-0.95 * perk - 0.08 + w), () => solid(x, soft([[-0.18, -0.04], [0.18, -0.04], [0.24, 0.44], [0, 0.74], [-0.24, 0.44]]), '#a8662c', { shade: 0.06 }));
      solid(x, soft([[-0.32, 0.22], [0, 0.04], [0.32, 0.22], [0.26, 0.46], [0, 0.52], [-0.26, 0.46]]), '#fff3df', { line: 0 });
      eyes(x, { x: 0.27, y: -0.1, r: 0.145, lid: c.dark, iris: '#6b3a1a', brow: '#8f5a24' }, f, hurt, p.clock);
      solid(x, oval(0, 0.14, 0.13, 0.09), '#2b1330', { line: 0 }); dab(x, -0.04, 0.11, 0.04, 0.02, 'rgba(255,255,255,.6)'); mouth(x, 0, 0.31, 0.32, f.mood, hurt);
      return { top: [0, -0.56], cheek: [0.46, 0.2], size: 0.64 };
    },
  });
  A.clover = Object.assign({}, small, {
    name: 'Clover', kind: 'Bunny', fur: '#d9c8f2', dark: '#a58ccc', belly: '#fff', shorts: '#19a974', trim: '#fff', glove: { main: '#ff6fb1', dark: '#c93480' }, body: smallBody,
    back(x) { solid(x, shaggy(0.46, -0.5, 0.2, 0.2, 9, 0.16), '#fff', { line: 0.045 }); },
    face(x, c, f, hurt, p) {
      const d = hurt >= 4 ? 2.1 : hurt >= 3 ? 1.35 : hurt >= 2 ? 0.5 : 0;
      for (const s of [-1, 1]) drooped(x, s * 0.24, -0.44, s * (0.12 + d * (s > 0 ? 1 : 0.8) + Math.sin(p.clock * 3 + s) * 0.04), () => { solid(x, soft([[-0.15, 0.1], [-0.2, -0.5], [0, -1.02], [0.2, -0.5], [0.15, 0.1]]), c.fur, { shade: 0.06 }); solid(x, soft([[-0.06, -0.05], [-0.1, -0.5], [0, -0.82], [0.1, -0.5], [0.06, -0.05]]), '#ffb3cf', { line: 0 }); });
      solid(x, soft([[-0.66, 0.1], [-0.58, -0.36], [-0.22, -0.56], [0.22, -0.56], [0.58, -0.36], [0.66, 0.1], [0.4, 0.52], [-0.4, 0.52]]), c.fur, { shade: 0.12 });
      eyes(x, { x: 0.27, y: -0.08, r: 0.15, lid: c.dark, iris: '#7a3ad0', brow: '#8a6bb8' }, f, hurt, p.clock);
      for (const s of [-1, 1]) dab(x, s * 0.12, 0.28, 0.16, 0.12, '#fff');
      solid(x, soft([[-0.09, 0.12], [0.09, 0.12], [0, 0.23]]), '#ff6fa0', { line: 0 }); mouth(x, 0, 0.32, 0.26, f.mood, hurt);
      if (hurt < 5 && f.mood !== 'hit') solid(x, rounded(-0.07, 0.36, 0.14, 0.12, 0.03), '#fff', { line: 0.02 });
      return { top: [0, -0.54], cheek: [0.46, 0.2], size: 0.64 };
    },
  });
  const HEROES = ['ziggy', 'mochi', 'biscuit', 'clover'];

  // ---- legs ---------------------------------------------------------------------------------------------
  function legs(x, c, p) {
    const st = p.step || 0, sq = p.crouch || 0, hipY = -c.leg - 0.02 + sq * 0.3, w = c.limbs || c.fur;
    for (const s of [-1, 1]) {
      const fx = s * (c.hip * 0.78 + sq * 0.2) + st * s * 0.05, lift = Math.max(0, st * s) * 0.12, fy = -0.08 - lift;
      if (c.legs === 'bird') {
        solid(x, limb([s * 0.2, hipY - 0.1], [fx, fy], 0.12, 0.09), '#f5a11a', { line: 0.045 });
        for (const q of [-0.2, 0, 0.2]) solid(x, limb([fx, fy], [fx + q, 0.02 - lift], 0.09, 0.07), '#f5a11a', { line: 0.04 });
      } else if (c.legs === 'roo') {
        solid(x, soft([[s * 0.2, hipY - 0.32], [s * 0.86, hipY - 0.3], [s * 0.9, hipY + 0.2], [s * 0.5, hipY + 0.36], [s * 0.2, hipY + 0.1]]), c.fur, { shade: 0.1 });
        solid(x, soft([[fx - 0.24, 0.04 - lift], [fx - 0.2, -0.22 - lift], [fx + 0.1 * s, -0.4 - lift], [fx + 0.26, -0.2 - lift], [fx + 0.28, 0.04 - lift]]), c.dark, { line: 0.05 });
      } else if (c.legs === 'crab') {
        for (const q of [0, 1, 2]) { const wv = Math.sin(p.clock * 6 + q * 1.4 + s) * 0.05; const kx = s * (0.62 + q * 0.3), ky = -0.52 + q * 0.06 - 0.1 + wv; solid(x, limb([s * (0.4 + q * 0.16), -0.5], [kx + s * 0.12, ky], 0.15, 0.13), c.dark, { line: 0.04 }); solid(x, limb([kx + s * 0.12, ky], [kx + s * 0.16, -0.02], 0.13, 0.05), c.fur, { line: 0.04 }); }
      } else {
        solid(x, limb([s * c.hip * 0.5, hipY - 0.05], [fx, fy - 0.1], c.small ? 0.3 : 0.42, c.small ? 0.24 : 0.34), w, { shade: 0.08 });
        solid(x, soft([[fx - 0.24, 0.03 - lift], [fx - 0.2, -0.2 - lift], [fx, -0.28 - lift], [fx + 0.2, -0.2 - lift], [fx + 0.24, 0.03 - lift]].map(([a, b]) => [fx + (a - fx) * (c.small ? 1 : 1.35), b])), c.glove.main, { line: 0.05 }); // boots
        solid(x, rounded(fx - (c.small ? 0.22 : 0.32), -0.03 - lift, c.small ? 0.44 : 0.64, 0.08, 0.03), '#fff6e5', { line: 0.03 });
      }
    }
  }
  function shorts(x, c, sq) {
    if (!c.shorts) return;
    const y = -c.leg + sq * 0.3, w = c.hip * 1.12;
    const p = soft([[-w, y - 0.26], [w, y - 0.26], [w * 1.12, y + 0.16], [w * 0.3, y + 0.2], [0, y + 0.02], [-w * 0.3, y + 0.2], [-w * 1.12, y + 0.16]]);
    solid(x, p, c.shorts, { shade: 0.1 });
    x.save(); x.clip(p);
    if (c.plaid) { x.fillStyle = 'rgba(30,10,30,.28)'; for (let i = -4; i <= 4; i++) x.fillRect(i * 0.26 - 0.05, y - 0.5, 0.1, 1); x.fillRect(-2, y - 0.02, 4, 0.09); }
    for (const s of [-1, 1]) { x.fillStyle = c.trim; x.fillRect(s * w * 0.98 - 0.05, y - 0.4, 0.1, 1); }
    x.restore();
    solid(x, rounded(-w * 0.98, y - 0.36, w * 1.96, c.belt ? 0.3 : 0.17, 0.08), c.belt ? '#ffcf3a' : c.trim, { line: 0.045 });
    if (c.belt) { solid(x, oval(0, y - 0.2, 0.3, 0.24), '#fff0a8', { line: 0.045 }); solid(x, starPath(0, y - 0.19, 0.17, 5, 0.48), '#e8352e', { line: 0.025 }); }
  }

  /** Where the elbow goes for a hand at h: down and a little out, the more the closer the hand is. */
  function elbowOf(s, h, long, side) {
    const dx = h.x - s[0], dy = h.y - s[1], d = Math.min(Math.hypot(dx, dy), long * 0.99), m = Math.sqrt(Math.max(0, (long / 2) ** 2 - (d / 2) ** 2)) * 0.72;
    return [s[0] + dx * 0.5 + side * m * (h.out === undefined ? 0.45 : h.out), s[1] + dy * 0.5 + m * (h.up ? -0.6 : 0.85)];
  }

  const REST = (c) => { const x = c.sh * 0.72 + c.fist * 0.55, y = -c.tall + (c.claws ? -0.1 : 0.34); return { L: { x: -x, y, s: 1 }, R: { x, y, s: 1 } }; };
  /**
   * p: { clock, face: { mood, look, blink }, hurt (0 to 5), lean (turn of the upper body), dx, crouch (0 to 1),
   * step (-1 to 1), head: { x, y, a }, L and R: where the gloves are { x, y, s (size, bigger = nearer), a },
   * glow: 'L', 'R', 'B' or '', big: which glove is drawn last }
   */
  function boxer(x, id, px, py, u, p) {
    const c = A[id], rest = REST(c), sq = p.crouch || 0, hurt = p.hurt || 0;
    x.save();
    x.translate(px, py);
    x.scale(u, u);
    if (!p.noShadow) dab(x, 0, 0.02, c.hip * 1.9, 0.17, 'rgba(30,5,40,.32)');
    x.translate(p.dx || 0, 0);
    if (c.back) { x.save(); x.translate(0, sq * 0.3); c.back(x, c, p); x.restore(); }
    legs(x, c, p);
    x.save();
    // the upper body leans about the hips
    x.translate(0, -c.leg + sq * 0.34);
    x.rotate(p.lean || 0);
    x.translate(0, c.leg);
    const br = 1 + Math.sin(p.clock * 2.6) * 0.012;
    x.scale(1, br);
    c.body(x, c, Object.assign({ hurt }, p));
    if (c.shorts) { x.save(); x.translate(0, -sq * 0.3); shorts(x, c, sq); x.restore(); }
    const arms = ['L', 'R'].map((k) => {
      const side = k === 'L' ? -1 : 1, h = Object.assign({}, rest[k], p[k]), s = [side * c.sh, -c.tall + 0.2], e = elbowOf(s, h, c.arm[2], side);
      return { k, side, h, s, e, a: h.a === undefined ? clamp((h.x - side * 0.2) * -0.22, -0.4, 0.4) : h.a };
    }).sort((a, b) => a.h.s - b.h.s);
    const drawArm = (q) => {
      const col = c.limbs || c.fur, z = Math.max(1, q.h.s * 0.85);
      const w1 = c.arm[0], w2 = c.arm[1] * z;
      solid(x, limb(q.s, q.e, w1, lerp(w1, w2, 0.55)), col, { shade: 0.07 });
      solid(x, limb(q.e, [q.h.x, q.h.y], lerp(w1, w2, 0.55), w2), col, { shade: 0.07 });
    };
    const drawFist = (q) => {
      const r = c.fist * q.h.s;
      if (p.glow === q.k || p.glow === 'B') { const k = 0.5 + 0.5 * Math.sin(p.clock * 22); dab(x, q.h.x, q.h.y, r * (1.75 + k * 0.25), r * (1.75 + k * 0.25), 'rgba(255,240,90,.42)'); solid(x, starPath(q.h.x, q.h.y, r * (1.62 + k * 0.2), 12, 0.78, p.clock), 'rgba(255,255,255,.75)', { line: 0 }); }
      if (c.claws) claw(x, q.h.x, q.h.y, r, q.a, q.side, c.glove, { gape: p.gape || 0.25 + 0.2 * Math.sin(p.clock * 5) }); else glove(x, q.h.x, q.h.y, r, q.a, q.side, c.glove, { line: 0.085 / Math.max(1, q.h.s * 0.7) });
    };
    const behind = arms.filter((q) => q.h.behind), front = arms.filter((q) => !q.h.behind);
    for (const q of behind) { drawArm(q); drawFist(q); }
    x.save(); // the head
    const hd = p.head || { x: 0, y: 0, a: 0 };
    x.translate(hd.x || 0, -c.tall - c.head + (hd.y || 0));
    x.rotate((hd.a || 0) - (p.lean || 0) * 0.5);
    if (hd.s) x.scale(hd.s, hd.s);
    const m = c.face(x, c, p.face, hurt, p);
    marks(x, m, hurt, p.clock);
    if (p.stars || hurt >= 4) dizzyStars(x, 0, m.top[1] - 0.22, m.size * 1.05, p.clock, p.stars || 3);
    x.restore();
    for (const q of front) drawArm(q);
    for (const q of front) drawFist(q);
    x.restore();
    x.restore();
  }
  /** Just the head, for buttons and the score. */
  function portrait(x, id, px, py, u, o) {
    const c = A[id];
    x.save(); x.translate(px, py); x.scale(u, u);
    const p = Object.assign({ clock: 1, hurt: 0, face: { mood: 'calm', look: { x: 0, y: 0.1 } } }, o);
    const m = c.face(x, c, p.face, p.hurt, p);
    marks(x, m, p.hurt, p.clock);
    x.restore();
  }

  root.PawsBoxers = { ANIMALS: A, HEROES, boxer, portrait, glove, claw, limb, dizzyStars, REST };
})(typeof window !== 'undefined' ? window : globalThis);
