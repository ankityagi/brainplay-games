/* Run Hop Bop: puts a moment of the game on the canvas: the camera that follows the hero, everything in the
   stage, the signs that say what is coming, sparks, and the hearts and bells at the top. */
(function (root) {
  'use strict';
  const A = root.BopArt, E = root.BopEngine, World = root.BopWorld;
  const { TAU, INK, clamp, lerp, smooth, hash, dab, solid, stroke, words, glow, rounded, poly, starPath } = A;
  const C = { GOLD: '#ffd23f', LIME: '#b9f24a', RED: '#ff4f5e', SKY: '#7fe3ff', CREAM: '#fff6e5' };

  /** How big a tile is on this screen, and where the ground goes. */
  function layout(W, H, corner) {
    const tall = H > W * 1.05;
    const T = tall ? Math.min(W / 8.6, H / 9) : Math.min(H / 7.7, W / 12.4);
    return { W, H, T, tall, ground: H * (tall ? 0.62 : 0.72), hud: Math.min(H * 0.062, W * 0.055), corner: corner || 0 };
  }
  const newView = () => ({ x: 0, y: 0, zoom: 1, set: false, lead: 0 });
  /** The camera runs a little ahead of the hero, more so when they run, and comes closer in a fight. */
  function follow(v, L, s, dt) {
    const p = s.hero, wide = L.W / L.T, box = s.fight >= 0 || s.phase === 'gong';
    v.lead += ((box ? 0.36 : lerp(0.3, 0.2, clamp(p.vx / 6, 0, 1))) - v.lead) * (v.set ? 1 - Math.exp(-dt * 2.2) : 1);
    const f = s.fight >= 0 ? s.foes[s.fight] : null, zoom = f ? (f.big ? 1.02 : 1.16) : s.phase === 'won' ? 1.1 : 1;
    v.zoom += (zoom - v.zoom) * (v.set ? 1 - Math.exp(-dt * 3) : 1);
    const tx = p.x - (wide / v.zoom) * (L.at || (L.tall ? v.lead * 0.9 : v.lead)), base = p.ground || p.hang > 0 ? p.h : Math.max(Math.min(p.h, v.h ?? 0), (v.h ?? 0) - 0.01);
    if (p.ground || p.hang > 0) v.h = p.h; else if (v.h === undefined) v.h = 0;
    v.x = v.set ? v.x + (tx - v.x) * (1 - Math.exp(-dt * (s.phase === 'play' ? 7 : 4))) : tx;
    const high = Math.max(0, p.h - (v.h || 0) - 2.2); // only a really high jump lifts the picture
    v.y = v.set ? v.y + (base + high - v.y) * (1 - Math.exp(-dt * 4)) : base;
    v.set = true;
  }

  // ---- sparks, words that pop up, confetti (in tiles, in the world) -------------------------------------
  function createFx() {
    let bits = [];
    const add = (b) => { bits.push(b); if (bits.length > 260) bits.shift(); };
    return {
      clear() { bits = []; },
      burst(px, py, n, colors, o) { o = o || {}; for (let i = 0; i < n; i++) { const a = (o.a ?? Math.random() * TAU) + (Math.random() - 0.5) * (o.spread ?? TAU), v = (o.v || 4) * (0.4 + Math.random() * 0.8); add({ k: o.k || 'dot', x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: o.g ?? 9, r: (o.r || 0.09) * (0.6 + Math.random() * 0.8), c: colors[i % colors.length], life: 0, max: (o.life || 0.6) * (0.7 + Math.random() * 0.6), spin: (Math.random() - 0.5) * 12 }); } },
      ring(px, py, r, c, life) { add({ k: 'ring', x: px, y: py, vx: 0, vy: 0, g: 0, r, c, life: 0, max: life || 0.4 }); },
      bang(px, py, r, c, text) { add({ k: 'bang', x: px, y: py, vx: 0, vy: 0, g: 0, r, c, life: 0, max: 0.34, text, spin: (Math.random() - 0.5) * 0.5 }); },
      text(t, px, py, size, c, life) { add({ k: 'text', text: t, x: px, y: py, vx: 0, vy: -0.7, g: 0, r: size, c, life: 0, max: life || 0.9 }); },
      wave(px, py) { add({ k: 'wave', x: px, y: py, vx: -7, vy: 0, g: 0, r: 1, c: '#fff', life: 0, max: 0.5 }); },
      plank(px, py, place) { add({ k: 'plank', x: px, y: py, vx: 0, vy: 0.5, g: 15, r: 1, c: place, life: 0, max: 1.3, spin: (Math.random() - 0.5) * 5 }); },
      foe(px, py, kind, big) { add({ k: 'foe', kind, big, x: px, y: py, vx: 5.5, vy: -8.5, g: 17, r: 1, life: 0, max: 1.5, spin: 6 }); },
      draw(x, dt, late) {
        bits = bits.filter((b) => b.life < b.max);
        for (const b of bits) {
          if ((b.k === 'text' || b.k === 'bang') !== !!late) continue;
          b.life += dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
          const q = clamp(b.life / b.max, 0, 1), out = 1 - q;
          x.save(); x.translate(b.x, b.y);
          if (b.k === 'dot') dab(x, 0, 0, b.r * (0.4 + 0.6 * out), undefined, b.c); else if (b.k === 'star') { x.rotate(b.spin * b.life); x.fillStyle = b.c; x.fill(starPath(0, 0, b.r * 1.7 * (0.3 + 0.7 * out), 5, 0.45)); } else if (b.k === 'dust') { x.globalAlpha = out * 0.7; dab(x, 0, 0, b.r * (1 + q * 1.6), undefined, b.c); } else if (b.k === 'paper') { x.rotate(b.spin * b.life); x.scale(1, Math.cos(b.life * 9 + b.r * 90)); x.fillStyle = b.c; x.fillRect(-b.r, -b.r * 0.6, b.r * 2, b.r * 1.2); } else if (b.k === 'ring') { x.globalAlpha = out; x.strokeStyle = b.c; x.lineWidth = 0.12 * out + 0.02; x.beginPath(); x.arc(0, 0, b.r * (0.3 + 0.7 * smooth(q)), 0, TAU); x.stroke(); } else if (b.k === 'bang') { const k = q < 0.25 ? q / 0.25 : 1; x.globalAlpha = q > 0.7 ? (1 - q) / 0.3 : 1; x.rotate(b.spin); solid(x, starPath(0, 0, b.r * k, 10, 0.6, 0.2), b.c, { line: 0.05 }); solid(x, starPath(0, 0, b.r * k * 0.62, 10, 0.62, 0.5), '#fff', { line: 0 }); if (b.text) words(x, b.text, 0, 0, b.r * 0.62 * k, C.RED, { tilt: -0.08, thick: 0.2 }); } else if (b.k === 'text') { const k = q < 0.16 ? 0.5 + (q / 0.16) * 0.65 : 1.15 - Math.min(0.15, (q - 0.16) * 0.8); x.globalAlpha = q > 0.75 ? (1 - q) / 0.25 : 1; words(x, b.text, 0, 0, b.r * k, b.c); } else if (b.k === 'wave') { x.globalAlpha = out; for (const s of [0, 0.45]) stroke(x, [[s, 0], [s - 0.25, -0.55], [s + 0.18, -0.95]], 0.13, s ? '#ffd23f' : '#fff', true); } else if (b.k === 'plank') { x.rotate(b.spin * b.life); solid(x, rounded(-0.42, -0.08, 0.84, 0.16, 0.05), '#c8874e', { line: 0.035 }); } else if (b.k === 'foe') { x.rotate(b.spin * b.life); const z = (b.big ? 1.5 : 0.95) * (1 - 0.35 * q); x.scale(z, z); x.translate(0, 0.7); A.foe(x, b.kind, { t: b.life, act: 'dizzy', gone: true }); }
          x.restore();
        }
      },
    };
  }

  // ---- the stage --------------------------------------------------------------------------------------------
  const PIT = 1.05;
  function drawStage(x, g) {
    const { L, W: S, s, view: v, fx, clock, dt, calm } = g, { T, W, H } = L, lv = s.lv, p = s.hero, Z = T * v.zoom;
    World.drawBack(x, S, v.x, v.y);
    World.drawAir(x, S, v.x, clock, calm);
    const jolt = calm ? 0 : g.shake || 0, jx = Math.sin(clock * 91) * jolt * 0.09, jy = Math.cos(clock * 77) * jolt * 0.07;
    x.save();
    x.translate(0, L.ground); x.scale(Z, Z); x.translate(-v.x + jx, v.y + jy); // now y = -height
    const x0 = v.x - 0.6, x1 = v.x + W / Z + 0.6, y1 = (H - L.ground) / Z - v.y + 0.3, seen = (a, b) => b > x0 && a < x1;

    // gaps first, then the ground over them
    let low = Infinity; for (const q of lv.ground) if (seen(q.x0 - 4, q.x1 + 4)) low = Math.min(low, q.h);
    if (low === Infinity) low = 0;
    World.drawPit(x, S, x0, x1, -low + PIT, Math.max(0.5, y1 + low - PIT), clock);
    for (const q of lv.ground) if (q.bridge === undefined && seen(q.x0 - 0.3, q.x1 + 0.3)) World.drawGround(x, S, { x0: Math.max(q.x0, x0 - 2), x1: Math.min(q.x1, x1 + 2) }, -q.h, Math.max(0.6, y1 + q.h));
    lv.bridges.forEach((b, i) => { if (seen(b.x0, b.x1)) drawBridge(x, b, s.bridges[i], clock, p); });
    // small things on the ground
    const props = World.PROPS[lv.place];
    for (const q of lv.ground) {
      if (q.bridge !== undefined || !seen(q.x0, q.x1)) continue;
      for (let k = Math.ceil((q.x0 + 0.5) / 1.7); k * 1.7 < q.x1 - 0.5; k++) {
        const r = hash(k, 17), px = k * 1.7 + r * 0.7;
        if (px < x0 || px > x1 || r < 0.3 || px > q.x1 - 0.4 || lv.vents.some((e) => px > e.x - 0.5 && px < e.x + 1.7) || lv.pads.some((e) => px > e.x - 0.3 && px < e.x + e.w + 0.3) || lv.blocks.some((e) => px > e.x - 0.6 && px < e.x + e.w + 0.6)) continue;
        x.save(); x.translate(px, -q.h); props[k & 1](x, hash(k, 23), clock); x.restore();
      }
    }
    drawMarks(x, g, seen);
    for (const f of lv.flags) if (seen(f.x - 1, f.x + 1.2)) { const i = lv.flags.indexOf(f); x.save(); x.translate(f.x, -f.h); if (s.flags[i]) g.flagAt[i] = Math.min(1, (g.flagAt[i] || 0) + dt * 2.5); A.flag(x, s.flags[i], clock, g.flagAt[i] || 0); x.restore(); }
    if (seen(lv.goal - 2, lv.goal + 3)) { x.save(); x.translate(lv.goal + 0.75, -lv.goalH); const w = s.phase === 'won' ? s.t - (s.until - 2.2) : -1; A.gong(x, clock, w >= 0 ? Math.sin(w * 7) * 0.42 * Math.exp(-w * 0.7) : Math.sin(clock * 1.3) * 0.02, s.phase === 'won' || s.phase === 'gong'); x.restore(); }
    for (const q of lv.pads) if (seen(q.x, q.x + q.w)) { x.save(); x.translate(q.x, -q.h); A.pad(x, q.w, g.padHit && Math.abs(g.padHit.x - q.x) < 3 ? clamp(1 - (clock - g.padHit.t) * 2, 0, 1) : 0, clock); x.restore(); }
    for (const b of lv.blocks) if (seen(b.x - 0.2, b.x + b.w + 0.2)) { x.save(); x.translate(b.x, -b.h); A.block(x, lv.place, b.w, b.tall, b.v); x.restore(); }
    lv.shooters.forEach((q, i) => { if (seen(q.x - 1, q.x + 1.5)) { const m = s.shooters[i]; x.save(); x.translate(q.x + 0.75, -q.h); const next = m.at >= 0 ? s.rollers.find((r) => r.shooter === i && r.state === 'wait') : null; A.shooter(x, clock, clamp(1 - (s.t - m.shotT) * 2.2, 0, 1), next ? clamp(1 - (m.at + 0.5 + next.i * E.ROLL.every - s.t) / 0.5, 0, 1) : 0); x.restore(); } });
    for (const q of lv.vents) if (seen(q.x - 0.4, q.x + 1.6)) { const ph = E.ventPhase(s, q), off = E.VENT.off, on = ph > off ? Math.min(1, (ph - off) * 7, (off + E.VENT.on - ph) * 6) : 0; x.save(); x.translate(q.x, -q.h); A.vent(x, lv.place, E.VENT.w, on, on ? 0 : clamp((ph - (off - E.VENT.warn)) / E.VENT.warn, 0, 1), clock); x.restore(); }
    lv.bells.forEach((b, i) => { if (!s.bells[i] && seen(b.x - 0.4, b.x + 0.4)) { x.save(); x.translate(b.x, -b.h + Math.sin(clock * 3 + b.x) * 0.04); A.bell(x, clock + b.x * 0.3, 0.215); x.restore(); } });
    lv.hearts.forEach((q, i) => { if (!s.taken[i] && seen(q.x - 0.5, q.x + 0.5)) { x.save(); x.translate(q.x, -q.h - 0.1 + Math.sin(clock * 3) * 0.06); glow(x, 0, 0, 0.9, 'rgba(255,150,170,.7)'); A.heart(x, 0.3, true, clock); x.restore(); } });
    for (const r of s.rollers) if (r.state === 'roll' && seen(r.x - 0.6, r.x + 0.6)) { x.save(); x.translate(r.x, -r.h - E.ROLL.r); dab(x, 0, E.ROLL.r + 0.02, 0.4, 0.06, 'rgba(20,10,40,.3)'); A.roller(x, lv.place, E.ROLL.r, r.spin, clock); x.restore(); }

    fx.draw(x, dt, false);
    for (const f of s.foes) if (f.alive && seen(f.x - 2, f.x + 2)) drawFoe(x, s, f, clock);
    drawHero(x, g);
    fx.draw(x, dt, true);
    x.restore();
  }
  function drawBridge(x, b, q, clock, p) {
    const n = Math.round((b.x1 - b.x0) / 0.5), w = (b.x1 - b.x0) / n, y = -b.h, sag = (k) => Math.sin(k * Math.PI) * 0.06;
    for (const s of [b.x0 + 0.06, b.x1 - 0.06]) solid(x, rounded(s - 0.09, y - 0.85, 0.18, 1.05, 0.06), '#8a5532', { line: 0.04, shade: 0.04 });
    for (let i = 0; i < n; i++) {
      const px = b.x0 + i * w; if (q.on && px + w * 0.6 < q.front) continue;
      const near = q.on && px < q.front + 1.3, d = near ? Math.sin(clock * 60 + i) * 0.035 : Math.abs(px + w / 2 - p.x) < 0.5 && p.ground ? 0.03 : 0;
      solid(x, rounded(px + 0.02, y + d + sag((i + 0.5) / n) - 0.02, w - 0.04, 0.17, 0.04), i % 2 ? '#d99a5b' : '#c8874e', { line: 0.032, shade: 0.035 });
    }
    const from = q.on ? clamp(q.front, b.x0, b.x1) : b.x0, k0 = (from - b.x0) / (b.x1 - b.x0);
    if (k0 < 0.98) stroke(x, [[from, y - 0.75 + 0.35 * Math.sin(k0 * Math.PI)], [(from + b.x1) / 2, y - 0.4], [b.x1, y - 0.75]], 0.05, '#f0d9a8', true);
  }
  function drawFoe(x, s, f, clock) {
    const z = f.big ? 1.62 : 1.02, near = f.fightT >= 0, k = clamp((s.t - f.at) / Math.max(0.01, f.until - f.at), 0, 1), hit = clamp(1 - (s.t - f.hitT) * 5, 0, 1);
    x.save(); x.translate(f.x, -f.h); x.save(); x.scale(z, z); A.shadow(x, 0.75, 1); x.restore();
    x.scale(z, z); A.foe(x, f.kind, { t: clock + f.n * 1.7, act: near ? f.act : 'laugh', k, hit, side: f.side }); x.restore();
    if (!near) return;
    // power left, and how far the big swing is wound up
    const w = f.big ? 2.6 : 1.7, y = -f.h - (f.big ? 3.35 : 2.12);
    x.save(); x.translate(f.x - (f.big ? 0.3 : 0), y);
    x.fillStyle = INK; x.beginPath(); x.roundRect(-w / 2 - 0.06, -0.15, w + 0.12, 0.3, 0.15); x.fill(); x.fillStyle = '#5b4a78'; x.beginPath(); x.roundRect(-w / 2, -0.09, w, 0.18, 0.09); x.fill();
    const left = clamp(f.hp / f.max, 0, 1); if (left > 0) { x.fillStyle = left > 0.5 ? '#ff6b6b' : '#ffb03a'; x.beginPath(); x.roundRect(-w / 2, -0.09, Math.max(0.18, w * left), 0.18, 0.09); x.fill(); x.fillStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.roundRect(-w / 2 + 0.05, -0.07, Math.max(0.08, w * left - 0.1), 0.05, 0.03); x.fill(); }
    if (f.act === 'wind' || f.act === 'lift') { x.translate(-w / 2 - 0.42, 0.02); const pop = 1 + 0.12 * Math.sin(clock * 18) * k; x.scale(pop, pop); dab(x, 0, 0, 0.33, undefined, INK); x.strokeStyle = f.act === 'lift' ? '#ffd23f' : '#ff4f5e'; x.lineWidth = 0.1; x.lineCap = 'butt'; x.beginPath(); x.arc(0, 0, 0.255, -Math.PI / 2, -Math.PI / 2 + TAU * k); x.stroke(); words(x, '!', 0, 0.01, 0.38, '#fff', { edge: '' }); }
    x.restore();
  }
  /** The strip on the ground where a jump should start. It fades away once the child has the hang of it. */
  function drawMarks(x, g, seen) {
    const { s, clock } = g; if (!g.marks || s.phase !== 'play') return;
    const v = Math.max(2, s.hero.vx), back = v * (s.lag + 0.35);
    for (const q of E.ahead(s)) {
      if ((q.what !== 'gap' && q.what !== 'block' && q.what !== 'step') || q.d > 9 || q.d < -0.4 || !seen(q.x - 3, q.x)) continue;
      const len = 1.5, a = q.x - (q.what === 'gap' ? 0.15 : 0.9) - back - len * 0.4, h = E.groundAt(s, a + 0.4, 99); if (h === null) continue;
      x.save(); x.globalAlpha = g.marks * (0.65 + 0.35 * Math.sin(clock * 7)); for (let i = 0; i < 3; i++) stroke(x, [[a + i * 0.5, -h + 0.34], [a + 0.24 + i * 0.5, -h + 0.21], [a + i * 0.5, -h + 0.08]], 0.12, '#fff'); x.restore();
      break;
    }
  }
  function drawHero(x, g) {
    const { s, clock, live } = g, p = s.hero;
    if (s.phase === 'fallen' && p.h < -6) return;
    if (p.ground || p.vy !== undefined) { const h = E.floorUnder(s, p.x, p.h + 0.05); if (h !== null) { x.save(); x.translate(p.x, -h); A.shadow(x, 0.42, clamp(1 - (p.h - h) / 4, 0.25, 1)); x.restore(); } }
    x.save(); x.translate(p.x, -p.h);
    if (p.safe > 0 && s.phase === 'play' && Math.sin(clock * 34) > 0.25) x.globalAlpha = 0.45;
    const fist = s.fist && s.t - s.fist.t < 0.26 ? { hand: s.fist.hand, k: (s.t - s.fist.t) / 0.26 } : null;
    const box = s.fight >= 0 || s.phase === 'gong', air = !p.ground && !(p.hang > 0);
    if (g.fast > 0.05) for (let i = 0; i < 4; i++) { const q = (clock * 3 + i * 0.27) % 1; x.save(); x.globalAlpha *= g.fast * (1 - q) * 0.8; stroke(x, [[-0.5 - q * 0.9, -0.35 - i * 0.32], [-0.95 - q * 1.2, -0.35 - i * 0.32]], 0.05, '#fff'); x.restore(); }
    A.hero(x, { t: clock, v: box ? 0 : p.vx, run: p.runT * 2.35, air, vy: p.vy, hang: p.hang > 0, teeter: p.teeter, skid: p.skids, box: box && !air, fist, hurt: s.phase === 'fallen' || s.phase === 'out' || (p.safe > E.HEARTS * 0 + 1.25), happy: s.phase === 'won', land: live.land });
    x.restore();
  }

  // ---- what stands on top of it all ----------------------------------------------------------------------------
  function pill(x, a, b, w, h, u, r) { x.fillStyle = 'rgba(42,31,61,.76)'; x.strokeStyle = 'rgba(255,255,255,.34)'; x.lineWidth = u * 0.07; x.beginPath(); x.roundRect(a, b, w, h, r ? u * r : h / 2); x.fill(); x.stroke(); }
  function drawHud(x, g) {
    const { L, s, clock } = g, u = L.hud, W = L.W, gap = u * 0.28;
    x.save();
    // hearts and bells
    const n = Math.max(E.HEARTS, s.hearts);
    for (let i = 0; i < n; i++) { x.save(); x.translate(gap + u * (0.62 + i * 1.12), gap + u * 0.62); A.heart(x, u * 0.42, i < s.hearts, i < s.hearts && s.hearts === 1 ? clock * 2 : undefined); x.restore(); }
    const bx = L.tall ? gap : gap + u * (n * 1.12 + 0.5), by = L.tall ? gap + u * 1.4 : gap;
    pill(x, bx, by + u * 0.08, u * 3.1, u * 1.08, u);
    x.save(); x.translate(bx + u * 0.68, by + u * 0.62); const pop = 1 + 0.35 * clamp(1 - (clock - g.bellAt) * 5, 0, 1); x.scale(pop, pop); A.bell(x, 0, u * 0.34, { flat: true }); x.restore();
    words(x, String(s.got), bx + u * 1.25, by + u * 0.62, u * 0.78, '#fff', { align: 'left', edge: '' });
    // how far along
    const px0 = bx + u * 4.1, room = W - L.corner - u * 0.9 - px0; // clear of the round buttons in the corner
    const pw = L.tall ? room : Math.min(W * 0.36, u * 11, room), px = L.tall ? px0 : clamp(W / 2 - pw / 2, px0, px0 + room - pw), py = L.tall ? by + u * 0.62 : gap + u * 0.62, at = clamp((s.hero.x - s.lv.start) / (s.lv.goal - s.lv.start), 0, 1);
    pill(x, px - u * 0.2, py - u * 0.26, pw + u * 0.4, u * 0.52, u);
    x.fillStyle = C.LIME; x.beginPath(); x.roundRect(px - u * 0.08, py - u * 0.14, Math.max(u * 0.28, pw * at + u * 0.16), u * 0.28, u * 0.14); x.fill();
    const spot = (q) => px + pw * clamp((q - s.lv.start) / (s.lv.goal - s.lv.start), 0, 1);
    s.lv.flags.forEach((q, i) => dab(x, spot(q.x), py, u * 0.13, undefined, s.flags[i] ? '#fff' : '#ff9ac0'));
    for (const f of s.foes) if (f.alive) { dab(x, spot(f.x), py, u * (f.big ? 0.27 : 0.18), undefined, INK); dab(x, spot(f.x), py, u * (f.big ? 0.2 : 0.12), undefined, '#ff5d6e'); }
    x.save(); x.translate(px + pw + u * 0.05, py); A.bell(x, 0, u * 0.36, { flat: true }); x.restore();
    x.save(); x.translate(px + pw * at, py); dab(x, 0, 0, u * 0.42, undefined, INK); dab(x, 0, 0, u * 0.35, undefined, '#fff3df'); dab(x, u * 0.07, -u * 0.05, u * 0.07, u * 0.09, INK); solid(x, poly([[-u * 0.22, -u * 0.26], [-u * 0.16, -u * 0.62], [u * 0.0, -u * 0.32]]), '#b98a5e', { line: u * 0.05 }); x.restore();
    drawShoe(x, g, gap + u * 0.95, L.H - gap - u * 1.05, u * 1.05);
    x.restore();
  }
  /** How fast the camera sees the child's legs going: a shoe, and three bars that fill up. */
  function drawShoe(x, g, cx, cy, r) {
    const { s, clock } = g, v = s.legs.want, gait = E.gaitOf(v), n = { still: 0, walk: 1, jog: 2, run: 3 }[gait];
    x.save(); x.translate(cx, cy);
    pill(x, -r * 0.92, -r * 0.92, r * 3.5, r * 1.84, r, 0.5);
    x.save(); x.translate(0, n ? Math.sin(clock * (5 + n * 5)) * r * 0.08 : 0); x.rotate(n ? Math.sin(clock * (5 + n * 5)) * 0.2 : 0); x.scale(r * 1.5, r * 1.5); x.translate(-0.05, 0.12); solid(x, A.soft([[-0.32, -0.42], [0.02, -0.42], [0.06, -0.18], [0.4, -0.08], [0.44, 0.14], [-0.34, 0.14], [-0.36, -0.1]]), n ? '#ffb52e' : '#a59cc0', { line: 0.045, shade: 0.07 }); solid(x, rounded(-0.36, 0.08, 0.82, 0.12, 0.05), '#fff', { line: 0.045 }); x.restore();
    ['#8fe388', '#ffd23f', '#ff7b4f'].forEach((c, i) => { const h = r * (0.5 + i * 0.36); x.fillStyle = i < n ? c : 'rgba(255,255,255,.2)'; x.beginPath(); x.roundRect(r * (0.92 + i * 0.5), r * 0.62 - h, r * 0.36, h, r * 0.12); x.fill(); });
    x.restore();
  }
  /** One big word near the top: what to do now. */
  function drawCue(x, g) {
    const { L, cue, clock } = g; if (!cue || !cue.text) return;
    const age = clock - cue.at, k = age < 0.12 ? 0.6 + (age / 0.12) * 0.5 : 1.1 - Math.min(0.1, (age - 0.12) * 0.8), size = Math.min(L.H * (L.tall ? 0.075 : 0.15), L.W * 0.13) * (cue.small ? 0.6 : 1);
    words(x, cue.text, L.W / 2, L.H * (L.tall ? 0.24 : 0.27), size * k * (cue.small ? 1 : 1 + 0.03 * Math.sin(clock * 14)), cue.color || '#fff', { max: L.W * 0.9, thick: 0.24 });
  }
  function drawBanner(x, g) {
    const { L, s } = g, t = s.t; if (t > 3.4 || s.again && t > 2.2) return;
    const k = Math.min(smooth(t / 0.35), smooth((3.4 - t) / 0.4)), y = L.H * (L.tall ? 0.3 : 0.32) - (1 - k) * L.H * 0.1, z = Math.min(L.H * 0.12, L.W * 0.085);
    x.save(); x.globalAlpha = k; words(x, `${s.n}. ${s.lv.name}`, L.W / 2, y, z, C.GOLD, { max: L.W * 0.92 }); words(x, s.def.teach, L.W / 2, y + z * 0.95, z * 0.46, '#fff', { max: L.W * 0.92 }); x.restore();
  }

  root.BopScene = { C, layout, newView, follow, createFx, drawStage, drawHud, drawShoe, drawCue, drawBanner };
})(typeof window !== 'undefined' ? window : globalThis);
