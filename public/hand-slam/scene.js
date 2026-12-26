/* Hand Slam: one picture of the match. Puts the court, the opponent, the net, the ball, the child's
   player and the score on the screen in the right order. No rules here: it only reads the match. */
(function (root) {
  'use strict';
  const { blob, box } = root.SlamCourt;
  const Court = root.SlamCourt, P = root.SlamPlayers, E = root.SlamEngine;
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
  /** Joints for the player on the screen: a calm copy of the child's own. `was` is the last answer. */
  function joints(body, hand, clock, dt, was) {
    const rest = P.readyPose(clock, hand);
    const J = {};
    const live = body && body.seen && body.raw && body.unit;
    const of = (i) => { const p = body.raw[i]; return p.score > 0.2 ? { x: (p.x - body.anchor.x) / body.unit, y: (p.y - body.anchor.y) / body.unit } : null; };
    const put = (key, p, reach) => {
      let q = p || rest[key];
      const d = Math.hypot(q.x, q.y);
      if (reach && d > reach) q = { x: (q.x * reach) / d, y: (q.y * reach) / d };
      const old = was && was[key];
      if (!old) { J[key] = { x: q.x, y: q.y }; return; }
      const far = Math.hypot(q.x - old.x, q.y - old.y);
      const k = 1 - Math.exp(-dt / (p ? (far > 0.3 ? 0.03 : 0.07) : 0.2)); // quick for real moves, calm for shivers
      J[key] = { x: lerp(old.x, q.x, k), y: lerp(old.y, q.y, k) };
    };
    const L = live && of(5), R = live && of(6), n = live && of(0);
    put('sL', L && { x: clamp(L.x, -0.5, -0.24), y: clamp(L.y, -0.2, 0.2) });
    put('sR', R && { x: clamp(R.x, 0.24, 0.5), y: clamp(R.y, -0.2, 0.2) });
    put('head', n && { x: clamp(n.x, -0.35, 0.35), y: clamp(n.y, -0.75, -0.45) });
    put('eL', live && of(7), 1.15); put('eR', live && of(8), 1.15);
    for (const k of ['L', 'R']) { const h = live && body.hands[k]; put(`h${k}`, h && (h.seen || body.lastT - h.t < 0.25) ? h : null, 1.75); }
    return J;
  }

  // ---- marks that help the child -------------------------------------------------------------------
  /** The target beside the player: a ring that closes in on the ball's meeting point. */
  function target(x, L, s, clock, hint) {
    const c = s.coming;
    if (!c) return;
    const p = L.put(c.at.x, c.at.y, c.at.z), r = 0.3 * p.k;
    const left = c.tHit - s.t, w = E.windowOf(s);
    if (left < -w) return;
    const now = Math.abs(left) < w * 0.75;
    x.save();
    blob(x, p.x, p.y, r, r, now ? 'rgba(217,242,46,.42)' : 'rgba(255,255,255,.2)');
    x.strokeStyle = now ? LIME : '#fff'; x.lineWidth = r * 0.17;
    x.beginPath(); x.arc(p.x, p.y, r, 0, TAU); x.stroke();
    if (left > 0) { x.globalAlpha = clamp((c.tHit - c.t0 - left) * 2, 0, 0.95); x.beginPath(); x.arc(p.x, p.y, r * (1 + clamp(left, 0, 1.3) * 2), 0, TAU); x.strokeStyle = INK; x.lineWidth = r * 0.38; x.stroke(); x.strokeStyle = now ? LIME : '#fff'; x.lineWidth = r * 0.22; x.stroke(); x.globalAlpha = 1; }
    if (hint && left > 0.15) {
      // which way to swing
      const k = (clock * 1.5) % 1, way = -c.side;
      x.fillStyle = LIME; x.strokeStyle = INK; x.lineJoin = 'round';
      for (let i = 0; i < 3; i++) {
        const q = (k + i) / 3, a = Math.sin(q * Math.PI);
        x.globalAlpha = a;
        const ax = c.high ? p.x : p.x + way * (q - 0.5) * r * 5, ay = c.high ? p.y + (q - 0.3) * r * 4 : p.y - r * 1.75;
        x.save(); x.translate(ax, ay); x.rotate(c.high ? Math.PI / 2 : way > 0 ? 0 : Math.PI);
        x.beginPath(); x.moveTo(r * 0.45, 0); x.lineTo(-r * 0.3, -r * 0.45); x.lineTo(-r * 0.05, 0); x.lineTo(-r * 0.3, r * 0.45); x.closePath();
        x.lineWidth = r * 0.22; x.stroke(); x.fill(); x.restore();
      }
    }
    x.restore();
  }

  const STROKE = { fore: 'Forehand!', back: 'Backhand!', smash: 'Smash it!' };

  /**
   * g: { L (lens), bg, net, s (match), body, hand, kit, clock, dt, fx, J (joints), swing: { k, stroke,
   * side, from } or null, mood (the opponent's), shake, hud (false on the title screen), hints }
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

    const me = L.put(s.you.x, 0, 0);
    let J = g.J, ang = null;
    if (g.swing) { const sp = P.swingPose(J, g.hand, g.swing.stroke, g.swing.side, g.swing.k, g.swing.from); J = sp.J; ang = sp.ang; }
    P.hero(x, me.x, me.y, me.k, J, { kit: g.kit, clock, run: s.you.running || 0, hand: g.hand, ang });
    if (g.hud !== false) target(x, L, s, clock, g.hints);
    if (b && !far) drawBall(b);
    fx.draw(x, g.dt);
    if (g.hud !== false) hud(x, g);
    x.restore();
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
      const c = s.coming, p = g.L.put(c.at.x, c.at.y, c.at.z);
      const old = s.t - c.t0;
      if (old < 1.15 || g.hints) words(x, STROKE[c.stroke], clamp(p.x, big * 2.4, w - big * 2.4), h * 0.5, big * 0.85 * Math.min(1, 0.5 + old * 3), c.stroke === 'fore' ? LIME : c.stroke === 'back' ? '#7de3ff' : '#ffd23f');
    } else if (s.phase === 'serve') words(x, 'Reach up and swing down!', w / 2, h * 0.52, big * 0.85 * beat, LIME, { max: w * 0.92 });
    else if (s.phase === 'ready' && s.shots === 0 && !s.said) words(x, 'Ready?', w / 2, h * 0.5, big * 1.3, CREAM);
    if (g.near) words(x, 'Step back!', w / 2, h * 0.86, big * 1.2 * beat, CORAL);
    else if (g.drift) words(x, g.drift === 'left' ? '⬅ This way' : 'This way ➡', w / 2, h * 0.86, big * beat, CORAL);
  }

  root.SlamScene = { draw, joints, createFx, words, STROKE, C: { INK, LIME, CORAL, CREAM }, Court };
})(typeof window !== 'undefined' ? window : globalThis);
