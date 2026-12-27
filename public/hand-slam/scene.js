/* Hand Slam: one picture of the match. Puts the court, the opponent, the net, the ball, the child's
   player and the score on the screen in the right order. No rules here: it only reads the match. */
(function (root) {
  'use strict';
  const { blob, box } = root.SlamCourt;
  const Court = root.SlamCourt, P = root.SlamPlayers, E = root.SlamEngine, M = root.SlamMoves;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const TAU = Math.PI * 2;
  const INK = '#12262f', LIME = '#d9f22e', CORAL = '#ff5c4d', CREAM = '#fffbe9';

  /** Big words with an outline, readable from across a room. */
  function words(x, text, px, py, size, color, o) {
    o = o || {};
    x.save();
    x.translate(px, py);
    if (o.tilt) x.rotate(o.tilt);
    x.font = `${size}px "Lilita One", "Arial Rounded MT Bold", sans-serif`;
    x.textAlign = o.align || 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    if (o.max) { const w = x.measureText(text).width; if (w > o.max) x.scale(o.max / w, o.max / w); }
    x.strokeStyle = o.edge || INK; x.lineWidth = size * 0.24; x.strokeText(text, 0, size * 0.03);
    x.fillStyle = color; x.fillText(text, 0, 0);
    x.restore();
  }

  function createFx() {
    let bits = [], notes = [], rings = [];
    return {
      clear() { bits = []; notes = []; rings = []; },
      burst(px, py, size, colors, n) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = (0.5 + Math.random()) * size * 5; bits.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: size * (0.08 + Math.random() * 0.14), c: colors[i % colors.length], t: 0, life: 0.45 + Math.random() * 0.3, g: size * 6 }); } },
      ring(px, py, size, color) { rings.push({ x: px, y: py, r: size, c: color, t: 0 }); },
      dust(px, py, size, color) { for (let i = 0; i < 6; i++) bits.push({ x: px, y: py, vx: (i - 2.5) * size * 1.3, vy: -Math.random() * size * 1.4, r: size * 0.22, c: color, t: 0, life: 0.35, g: size * 2, soft: true }); },
      text(text, px, py, size, color, life) { notes = notes.filter((n) => Math.abs(n.y - py) > size * 0.8); notes.push({ text, x: px, y: py, size, color, t: 0, life: life || 0.9 }); },
      confetti(w, h, n) { const c = [LIME, CORAL, '#5ad1ff', '#fff', '#ffd23f', '#c79bff']; for (let i = 0; i < n; i++) bits.push({ x: Math.random() * w, y: -Math.random() * h * 0.4, vx: (Math.random() - 0.5) * h * 0.15, vy: h * (0.25 + Math.random() * 0.3), r: h * 0.008 + Math.random() * h * 0.007, c: c[i % c.length], t: 0, life: 3, g: h * 0.05, flat: Math.random() * TAU }); },
      draw(x, dt) {
        for (const r of rings) { r.t += dt; const k = r.t / 0.35; if (k < 1) { x.strokeStyle = r.c; x.globalAlpha = 1 - k; x.lineWidth = r.r * 0.3 * (1 - k); x.beginPath(); x.arc(r.x, r.y, r.r * (0.6 + 1.9 * k), 0, TAU); x.stroke(); } }
        x.globalAlpha = 1;
        for (const b of bits) { b.t += dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; const k = clamp(1 - b.t / b.life, 0, 1); if (b.flat !== undefined) { x.save(); x.translate(b.x, b.y); x.rotate(b.flat + b.t * 5); x.fillStyle = b.c; x.fillRect(-b.r, -b.r * 0.6 * Math.cos(b.t * 9), b.r * 2, b.r * 1.2 * Math.cos(b.t * 9)); x.restore(); } else { x.globalAlpha = b.soft ? k * 0.6 : 1; blob(x, b.x, b.y, b.r * (b.soft ? 2 - k : k), b.r * (b.soft ? 2 - k : k), b.c); } }
        x.globalAlpha = 1;
        for (const n of notes) { n.t += dt; const k = n.t / n.life; if (k < 1) { const pop = n.t < 0.12 ? 0.6 + 3.3 * n.t : 1; x.globalAlpha = clamp((1 - k) * 4, 0, 1); const W = x.canvas.width; x.font = `${n.size}px "Lilita One", sans-serif`; const half = Math.min(W * 0.47, x.measureText(n.text).width / 2 + n.size * 0.2); words(x, n.text, clamp(n.x, half, W - half), n.y - n.size * 0.3 * k, n.size * pop, n.color, { max: W * 0.92 }); } }
        x.globalAlpha = 1;
        bits = bits.filter((b) => b.t < b.life); rings = rings.filter((r) => r.t < 0.35); notes = notes.filter((n) => n.t < n.life);
      },
    };
  }

  // ---- the child's arms, out of the camera's points ------------------------------------------------
  /** Joints for the player on the screen: the child's own, with the shivers taken out. `was` is the last answer. */
  function joints(body, hand, clock, dt, was) {
    const rest = P.readyPose(clock, hand);
    const J = {};
    const live = body && body.seen && body.raw && body.unit;
    const of = (i) => { const p = body.raw[i]; return p.score > 0.2 ? { x: (p.x - body.at.x) / body.unit, y: (p.y - body.at.y) / body.unit } : null; };
    const put = (key, p, reach) => {
      let q = p || rest[key];
      const d = Math.hypot(q.x, q.y);
      if (reach && d > reach) q = { x: (q.x * reach) / d, y: (q.y * reach) / d };
      const old = was && was[key];
      if (!old) { J[key] = { x: q.x, y: q.y }; return; }
      const far = Math.hypot(q.x - old.x, q.y - old.y);
      const k = 1 - Math.exp(-dt / (p ? (far > 0.25 ? 0.016 : 0.05) : 0.2)); // at once for real moves, calm for shivers
      J[key] = { x: lerp(old.x, q.x, k), y: lerp(old.y, q.y, k) };
    };
    const L = live && of(5), R = live && of(6), n = live && of(0);
    put('sL', L && { x: clamp(L.x, -0.5, -0.24), y: clamp(L.y, -0.2, 0.2) });
    put('sR', R && { x: clamp(R.x, 0.24, 0.5), y: clamp(R.y, -0.2, 0.2) });
    put('head', n && { x: clamp(n.x, -0.35, 0.35), y: clamp(n.y, -0.75, -0.45) });
    for (const k of ['L', 'R']) {
      const h = live && body.hands[k];
      put(`h${k}`, h && (h.seen || body.lastT - h.t < 0.25) ? h : null, 1.75);
      // an elbow that can't belong to this hand is put where it has to be
      const e = live && of(k === 'L' ? 7 : 8), a = J[`s${k}`], b = J[`h${k}`];
      const fits = e && Math.hypot(e.x - a.x, e.y - a.y) < 0.95 && Math.hypot(e.x - b.x, e.y - b.y) < 1.1;
      put(`e${k}`, fits ? e : P.bend(a, b, k === 'L' ? 1 : -1), 1.15);
    }
    return J;
  }

  // ---- marks that help the child -------------------------------------------------------------------
  const ARROW = { left: Math.PI, right: 0, closer: -Math.PI / 2, back: Math.PI / 2 };
  function arrow(x, px, py, r, way) {
    x.save(); x.translate(px, py); x.rotate(way);
    x.beginPath(); x.moveTo(r, 0); x.lineTo(0, -r * 0.85); x.lineTo(0, -r * 0.36); x.lineTo(-r * 0.9, -r * 0.36); x.lineTo(-r * 0.9, r * 0.36); x.lineTo(0, r * 0.36); x.lineTo(0, r * 0.85); x.closePath();
    x.lineJoin = 'round'; x.strokeStyle = INK; x.lineWidth = r * 0.32; x.stroke(); x.fillStyle = LIME; x.fill();
    x.restore();
  }
  /** On the ground: the spot to stand on for this ball, and the way there when it is out of reach. */
  function ground(x, L, s, clock) {
    const c = s.coming;
    if (!c) return;
    const p = L.put(c.stand.x, c.stand.y, 0), q = L.put(c.stand.x, c.stand.y + 0.3, 0), step = E.stepTo(s);
    const rx = 0.52 * p.k, ry = Math.max(3, Math.abs(p.y - q.y) * 1.7), old = clamp((s.t - c.t0) * 4, 0, 1);
    x.save();
    x.globalAlpha = old * (step ? 0.95 : 0.5);
    x.lineWidth = 0.09 * p.k; x.strokeStyle = step ? LIME : '#fff';
    blob(x, p.x, p.y, rx, ry, step ? 'rgba(217,242,46,.35)' : 'rgba(255,255,255,.16)');
    x.beginPath(); x.ellipse(p.x, p.y, rx, ry, 0, 0, TAU); x.stroke();
    if (step) {
      const me = L.put(s.you.x, s.you.y, 0), k = 0.5 + 0.5 * Math.sin(clock * 9), r = 0.3 * me.k;
      const sx = step === 'right' ? 1 : step === 'left' ? -1 : 0, sy = step === 'closer' ? -1 : step === 'back' ? 1 : 0;
      arrow(x, me.x + sx * (1.15 + 0.15 * k) * me.k, me.y + (sy < 0 ? -0.35 - 0.12 * k : sy > 0 ? 0.3 : -0.12) * me.k, r, ARROW[step]);
    }
    x.restore();
  }
  /** Where the ball can be met: a ring that closes in as the ball gets there, bright when it is in reach. */
  function target(x, L, s) {
    const c = s.coming, w = E.passing(s);
    if (!c || !w || w.gone || E.stepTo(s)) return;
    const p = L.put(w.at.x, w.at.y, w.at.z), r = 0.3 * p.k, left = w.best - s.t;
    if (s.t > w.last) return;
    const now = s.t > w.first;
    x.save();
    blob(x, p.x, p.y, r, r, now ? 'rgba(217,242,46,.42)' : 'rgba(255,255,255,.2)');
    x.strokeStyle = now ? LIME : '#fff'; x.lineWidth = r * 0.17;
    x.beginPath(); x.arc(p.x, p.y, r, 0, TAU); x.stroke();
    if (left > 0) { x.globalAlpha = clamp((w.best - c.t0 - left) * 2, 0, 0.95); x.beginPath(); x.arc(p.x, p.y, r * (1 + clamp(left, 0, 1.3) * 2), 0, TAU); x.strokeStyle = INK; x.lineWidth = r * 0.38; x.stroke(); x.strokeStyle = now ? LIME : '#fff'; x.lineWidth = r * 0.22; x.stroke(); }
    x.restore();
  }

  const STROKE = { fore: 'Forehand!', back: 'Backhand!', smash: 'Smash!' };
  const STEP = { left: 'Step left!', right: 'Step right!', closer: 'Step closer!', back: 'Step back!' };

  /**
   * g: { L (lens), bg, net, s (match), body, hand, kit, clock, dt, fx, J (joints), swing: { k, stroke,
   * side, from } or null (only for the player who isn't a child), mood (the opponent's), shake, hud (false on the title screen), hints }
   */
  function draw(x, g) {
    const { L, s, clock, fx } = g;
    const { w, h } = L;
    x.save();
    if (g.shake > 0) x.translate(Math.sin(clock * 70) * g.shake * h * 0.008, Math.cos(clock * 61) * g.shake * h * 0.008);
    x.drawImage(g.bg, 0, 0);

    const b = s.phase === 'serve' ? E.serveBall(s) : E.ballAt(s.ball, s.t);
    const toss = s.phase === 'foeServe' ? clamp(1 - (s.until - s.t) / 1.1, 0, 1) : -1;
    const f = L.put(s.them.x, s.them.y, 0);
    const since = s.t - s.them.swingAt;
    const look = b ? { x: clamp((b.x - s.them.x) / 3, -1, 1), y: 0.5 } : { x: 0, y: 0.35 };
    P.foe(x, s.foe.id, f.x, f.y, f.k, { clock, run: s.them.running || 0, swing: since >= 0 && since < 0.45 ? since / 0.45 : 0, side: toss >= 0 ? 1 : s.them.side, mood: g.mood || '', look });

    const drawBall = (p) => {
      const q = L.put(p.x, p.y, p.z), r = Math.max(0.135 * q.k, h * 0.0125), sh = L.put(p.x, p.y, 0);
      blob(x, sh.x, sh.y, r * 1.1, r * 0.36, 'rgba(0,0,0,.3)');
      if (s.ball && !s.ball.dead) for (let i = 5; i > 0; i--) { const o = E.ballAt(s.ball, Math.max(s.ball.path[0].t0, s.t - i * 0.025)); if (!o) continue; const oq = L.put(o.x, o.y, o.z), or = Math.max(0.135 * oq.k, h * 0.0125); blob(x, oq.x, oq.y, or * (1 - i * 0.13), or * (1 - i * 0.13), 'rgba(255,255,255,.2)'); }
      P.ball(x, q.x, q.y, r, p.spin);
    };
    if (toss >= 0) drawBall({ x: s.them.x + 0.3, y: s.them.y - 0.3, z: s.mode === 'rally' ? 1.2 : 1.3 + 1.6 * Math.sin(toss * Math.PI * 0.72), spin: clock * 4 });
    const far = b && b.y > E.COURT.net;
    if (far) drawBall(b);
    x.drawImage(g.net.picture, 0, g.net.y);

    if (g.hud !== false) ground(x, L, s, clock);
    const me = L.put(s.you.x, s.you.y, 0), lead = g.hand === 'R' ? 'hR' : 'hL';
    let J = g.J, ang;
    if (g.swing) { const sp = P.swingPose(J, g.hand, g.swing.stroke, g.swing.side, g.swing.k, g.swing.from); J = sp.J; ang = sp.ang; } else {
      // the racquet is drawn just where the rules have it
      const way = M.pointing(J[lead], g.hand);
      ang = Math.atan2(way.y, way.x);
      if (g.trail) smear(x, me, g.trail, clock);
    }
    P.hero(x, me.x, me.y, me.k, J, { kit: g.kit, clock, run: s.you.running || 0, hand: g.hand, ang });
    if (g.hud !== false) target(x, L, s);
    if (b && !far) drawBall(b);
    fx.draw(x, g.dt);
    if (g.hud !== false) hud(x, g);
    x.restore();
  }

  /** A bright streak behind a fast racquet. trail: [{ x, y, t }] the last places of its head, in torsos. */
  function smear(x, me, trail, clock) {
    const q = me.k * P.T;
    x.lineCap = 'round';
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i], k = 1 - (clock - b.t) / 0.22;
      if (k <= 0 || Math.hypot(b.x - a.x, b.y - a.y) < 0.08) continue;
      x.strokeStyle = `rgba(255,255,255,${(0.5 * k).toFixed(2)})`; x.lineWidth = 0.36 * me.k * k;
      x.beginPath(); x.moveTo(me.x + a.x * q, me.y + (a.y - 2.5) * q); x.lineTo(me.x + b.x * q, me.y + (b.y - 2.5) * q); x.stroke();
    }
  }

  function board(x, s, w, h) {
    const size = Math.min(h * 0.064, w * 0.052), pw = size * 7.4, ph = size * 2.75, px = w / 2 - pw / 2, py = h * 0.016;
    box(x, px, py, pw, ph, size * 0.4, 'rgba(18,38,47,.9)');
    const row = (i, name, pts, games, serving, color) => {
      const y = py + size * (0.78 + i * 1.2);
      x.font = `${size * 0.86}px "Lilita One", sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'left';
      x.fillStyle = color; x.fillText(name, px + size * 0.95, y);
      if (serving) blob(x, px + size * 0.52, y, size * 0.2, size * 0.2, LIME);
      if (s.foe.games > 1) for (let g = 0; g < s.foe.games; g++) blob(x, px + size * (4.75 + g * 0.55), y, size * 0.19, size * 0.19, g < games ? '#ffd23f' : 'rgba(255,255,255,.22)');
      x.textAlign = 'right'; x.font = `${size * 1.12}px "Lilita One", sans-serif`; x.fillStyle = '#fff'; x.fillText(E.SHOWN[pts], px + pw - size * 0.35, y);
    };
    row(0, 'You', s.you.points, s.you.games, s.server === 'you', LIME);
    row(1, s.foe.name, s.them.points, s.them.games, s.server === 'foe', '#ff9d8f');
  }
  function hud(x, g) {
    const { s, clock } = g, { w, h } = g.L;
    if (s.mode === 'rally') {
      const size = Math.min(h * 0.12, w * 0.1);
      words(x, String(s.hits), w / 2, size * 0.75, size, '#fff');
      for (let i = 0; i < E.LIVES; i++) { x.globalAlpha = i < s.lives ? 1 : 0.25; P.ball(x, w / 2 + (i - 1) * size * 0.45, size * 1.6, size * 0.17, 0); }
      x.globalAlpha = 1;
    } else board(x, s, w, h);
    const big = Math.min(h * 0.105, w * 0.095), beat = 1 + 0.05 * Math.sin(clock * 9);
    if (s.phase === 'in' && s.coming) {
      const step = E.stepTo(s), old = s.t - s.coming.t0;
      if (step && old > 0.25) words(x, STEP[step], w / 2, h * 0.455, big * 0.9 * beat, LIME, { max: w * 0.8 });
      else if (s.coming.high && old < 1.3) words(x, 'High ball!', w / 2, h * 0.455, big * 0.85, '#ffd23f');
    } else if (s.phase === 'serve') words(x, 'Reach up and swing down!', w / 2, h * 0.47, big * 0.8 * beat, LIME, { max: w * 0.92 });
    else if (s.phase === 'ready' && s.shots === 0 && !s.said) words(x, 'Ready?', w / 2, h * 0.5, big * 1.3, CREAM);
    if (g.near) words(x, 'Step back!', w / 2, h * 0.86, big * 1.2 * beat, CORAL);
    else if (g.drift) words(x, g.drift === 'left' ? '⬅ This way' : 'This way ➡', w / 2, h * 0.86, big * beat, CORAL);
  }

  root.SlamScene = { draw, joints, createFx, words, STROKE, C: { INK, LIME, CORAL, CREAM }, Court };
})(typeof window !== 'undefined' ? window : globalThis);
