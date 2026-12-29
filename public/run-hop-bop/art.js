/* Run Hop Bop: everything that moves or can be touched, drawn in code. One unit is a tile, y grows
   downward, and 0 is the ground the thing stands on. Light comes from the upper left. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const INK = '#2a1f3d';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const hash = (a, b) => { let h = (a * 374761393 + (b || 0) * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const makeCanvas = (w, h) => {
    if (root.BOP_CANVAS) return root.BOP_CANVAS(w, h);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  };
  const Path = () => new root.Path2D();

  // ---- shapes -------------------------------------------------------------------------------------
  function oval(cx, cy, rx, ry, turn) { const p = Path(); p.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), turn || 0, 0, TAU); return p; }
  function rounded(a, b, w, h, r) { const p = Path(); p.roundRect(a, b, w, h, r); return p; }
  function poly(pts) { const p = Path(); pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); return p; }
  /** A closed, soft shape through the given points. */
  function soft(pts) {
    const p = Path(), n = pts.length, m = (i) => { const a = pts[i % n], b = pts[(i + 1) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    p.moveTo(...m(n - 1));
    for (let i = 0; i < n; i++) p.quadraticCurveTo(pts[i][0], pts[i][1], ...m(i));
    p.closePath();
    return p;
  }
  /** A limb from a to b that is `w1` thick at one end and `w2` at the other. */
  function limb(a, b, w1, w2) {
    const an = Math.atan2(b[1] - a[1], b[0] - a[0]), p = Path();
    p.arc(a[0], a[1], w1 / 2, an + Math.PI / 2, an - Math.PI / 2);
    p.arc(b[0], b[1], w2 / 2, an - Math.PI / 2, an + Math.PI / 2);
    p.closePath();
    return p;
  }
  function starPath(cx, cy, r, n, inner, turn) {
    const p = Path();
    for (let i = 0; i < n * 2; i++) { const a = (turn || -Math.PI / 2) + (i / n) * Math.PI, k = i % 2 ? inner : 1; p[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k); }
    p.closePath();
    return p;
  }
  /** Fills and outlines, with a darker rim on the side away from the light. o: { line, ink, shade, light } */
  function solid(x, path, color, o) {
    o = o || {};
    const line = o.line === undefined ? 0.035 : o.line;
    if (line) { x.strokeStyle = o.ink || INK; x.lineWidth = line * 2; x.lineJoin = 'round'; x.stroke(path); }
    x.fillStyle = color;
    x.fill(path);
    if (o.shade || o.light) {
      x.save();
      x.clip(path);
      if (o.shade) { x.save(); x.strokeStyle = o.dark || 'rgba(50,15,80,.22)'; x.lineWidth = o.shade * 2; x.translate(-o.shade * 0.55, -o.shade * 0.6); x.stroke(path); x.restore(); }
      if (o.light) { x.save(); x.strokeStyle = o.glow || 'rgba(255,255,255,.4)'; x.lineWidth = o.light * 1.2; x.translate(o.light * 0.5, o.light * 0.5); x.stroke(path); x.restore(); }
      x.restore();
    }
  }
  const dab = (x, cx, cy, rx, ry, color, turn) => { x.fillStyle = color; x.beginPath(); x.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry === undefined ? rx : ry), turn || 0, 0, TAU); x.fill(); };
  function stroke(x, pts, w, color, curve) {
    x.strokeStyle = color; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
    if (curve && pts.length === 3) x.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]); else for (const p of pts.slice(1)) x.lineTo(p[0], p[1]);
    x.stroke();
  }
  function fade(x, x0, y0, x1, y1, stops) { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => (Array.isArray(c) ? g.addColorStop(c[0], c[1]) : g.addColorStop(i / (stops.length - 1), c))); return g; }
  function glow(x, cx, cy, r, color, k) {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    x.save(); if (k !== undefined) x.globalAlpha *= k; x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); x.restore();
  }
  /** Big words with an outline, readable from across a room. */
  function words(x, text, px, py, size, color, o) {
    o = o || {};
    x.save();
    x.translate(px, py);
    if (o.tilt) x.rotate(o.tilt);
    // the letters are always set 100 high and then scaled: browsers round very small ones badly
    x.scale(size / 100, size / 100);
    x.font = '100px "Lilita One", "Arial Rounded MT Bold", sans-serif';
    x.textAlign = o.align || 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    if (o.max) { const w = (x.measureText(text).width * size) / 100; if (w > o.max) x.scale(o.max / w, o.max / w); }
    if (o.edge !== '') { x.strokeStyle = o.edge || INK; x.lineWidth = 100 * (o.thick || 0.22); x.strokeText(text, 0, 4); }
    x.fillStyle = color; x.fillText(text, 0, 0);
    x.restore();
  }
  /** Two bones from a to b; the joint bends to `side`. Answers the joint and where the end really is. */
  function joint(a, b, l1, l2, side) {
    const dx = b[0] - a[0], dy = b[1] - a[1], far = Math.hypot(dx, dy) || 1e-6, d = Math.min(far, l1 + l2 - 0.001), ux = dx / far, uy = dy / far;
    const m = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - m * m)) * side;
    return { k: [a[0] + ux * m - uy * h, a[1] + uy * m + ux * h], e: [a[0] + ux * d, a[1] + uy * d] };
  }

  // ---- Bramble, a goat kid in boots and boxing mitts ----------------------------------------------------
  const FUR = '#fff3df', FURDARK = '#e2a866', VEST = '#1fa7a0', BOOT = '#ffb52e', MITT = '#f2453d', HORN = '#b98a5e';
  function mitt(x, p, r, turn, color, flip) {
    x.save(); x.translate(p[0], p[1]); x.rotate(turn || 0); if (flip) x.scale(1, -1);
    solid(x, rounded(-r * 1.35, -r * 0.55, r * 0.75, r * 1.1, r * 0.22), '#fff', { line: 0.03 });
    solid(x, soft([[-r * 0.9, -r * 0.75], [r * 0.2, -r * 1.1], [r * 1.15, -r * 0.6], [r * 1.15, r * 0.6], [r * 0.2, r * 1.0], [-r * 0.9, r * 0.75]]), color || MITT, { shade: r * 0.35 });
    stroke(x, [[r * 0.75, r * 0.05], [r * 0.1, r * 0.35], [-r * 0.45, r * 0.15]], r * 0.16, 'rgba(90,0,30,.45)', true);
    dab(x, r * 0.1, -r * 0.55, r * 0.42, r * 0.17, 'rgba(255,255,255,.55)', -0.1);
    x.restore();
  }
  function boot(x, p, turn, dark) {
    x.save(); x.translate(p[0], p[1]); x.rotate(turn || 0);
    solid(x, soft([[-0.13, -0.2], [0.09, -0.2], [0.1, -0.1], [0.27, -0.06], [0.28, 0.05], [-0.14, 0.05], [-0.15, -0.05]]), dark ? '#e0901c' : BOOT, { shade: 0.05 });
    solid(x, rounded(-0.145, 0.0, 0.41, 0.07, 0.03), '#6b4028', { line: 0.03 });
    x.restore();
  }
  /**
   * g: { t, run (phase), v (speed), air, vy, fist: {hand, k}, box, teeter, skid, hurt, happy, bump, wave }
   * Stands at 0,0 and looks to the right.
   */
  function hero(x, g) {
    const v = g.v || 0, moving = !g.air && v > 0.15, ph = g.run || 0, fast = clamp(v / 6, 0, 1), t = g.t;
    let lean = moving ? 0.03 + fast * 0.2 : 0, bob = moving ? -Math.abs(Math.sin(ph)) * (0.03 + 0.07 * fast) : Math.sin(t * 2.6) * 0.012, squat = 0, headUp = 0;
    const feet = [];
    for (const i of [0, 1]) {
      const a = ph + i * Math.PI;
      if (g.air) feet.push(g.vy > 1 ? (i ? [0.3, -0.36, -0.25] : [-0.32, -0.12, 0.7]) : i ? [0.28, -0.14, -0.35] : [-0.2, -0.2, 0.35]);
      else if (moving) { const S = 0.17 + 0.2 * fast, up = Math.max(0, Math.sin(a)); feet.push([Math.cos(a) * -S * 1 + 0.03, -up * (0.13 + 0.2 * fast), up > 0.05 ? 0.6 * Math.max(0, Math.cos(a + 0.6)) : -0.12 * Math.max(0, -Math.cos(a))]); } else feet.push(i ? [0.15, 0, 0] : [-0.15, 0, 0]);
    }
    if (g.box) { feet[0] = [-0.24, 0, 0]; feet[1] = [0.2, 0, 0]; squat = 0.05 + Math.sin(t * 7) * 0.015; lean = 0.08; }
    if (g.teeter) { lean = 0.2 * Math.sin(t * 11); feet[0] = [-0.1, 0, 0]; feet[1] = [0.16, 0, 0]; }
    if (g.skid) { lean = -0.3; feet[0] = [0.02, 0, -0.1]; feet[1] = [0.34, 0, -0.3]; squat = 0.09; }
    if (g.air) { lean = g.vy > 0 ? 0.12 : -0.02; bob = 0; }
    if (g.hang) { const q = t * 34; feet[0] = [Math.cos(q) * 0.3, -0.12 + Math.sin(q) * 0.14, 0]; feet[1] = [-Math.cos(q) * 0.3, -0.12 - Math.sin(q) * 0.14, 0]; lean = 0.05; }
    if (g.hurt) { lean = -0.35; }
    if (g.land > 0) squat += g.land * 0.16;
    const hip = [0, -0.55 + bob + squat];
    const st = clamp(g.air ? 1 + g.vy * 0.008 : 1 - squat * 0.4, 0.86, 1.1);
    const legs = (i) => { const f = [feet[i][0], feet[i][1] - 0.13], q = joint([hip[0] + (i ? 0.06 : -0.06), hip[1] + 0.04], f, 0.25, 0.25, 1); solid(x, limb([hip[0] + (i ? 0.06 : -0.06), hip[1] + 0.04], q.k, 0.2, 0.16), i ? FUR : '#ecd9bd', { shade: 0.03 }); solid(x, limb(q.k, q.e, 0.16, 0.13), i ? FUR : '#ecd9bd', { shade: 0.03 }); boot(x, [q.e[0], q.e[1] + 0.08], feet[i][2], !i); };

    // hands: swing with the legs, up in a jump, up at the chin in a fight
    const punch = g.fist && g.fist.k > 0 ? g.fist : null, sw = moving ? Math.cos(ph) : 0;
    const shoulder = [0.02, -0.92 + bob + squat], H = [[-0.05 - sw * 0.3 * (0.4 + fast), -0.68 + bob - Math.abs(sw) * 0.08], [0.12 + sw * 0.3 * (0.4 + fast), -0.68 + bob - Math.abs(sw) * 0.08]];
    if (g.air) { H[0] = g.vy > 0 ? [-0.34, -1.05] : [-0.42, -1.25]; H[1] = g.vy > 0 ? [0.58, -1.02] : [0.6, -0.92]; }
    if (g.teeter || g.hang) { H[0] = [-0.45, -1.05 + Math.sin(t * 19) * 0.16]; H[1] = [0.58, -0.88 - Math.sin(t * 19) * 0.12]; }
    if (g.skid) { H[0] = [-0.42, -1.0]; H[1] = [0.56, -0.9]; }
    if (g.hurt) { H[0] = [-0.4, -1.2]; H[1] = [0.56, -0.95]; }
    if (g.box) { const w = Math.sin(t * 7) * 0.02; H[0] = [0.5, -0.88 + w]; H[1] = [0.34, -0.7 - w]; }
    if (g.happy) { const w = Math.sin(t * 10) * 0.06; H[0] = [-0.36, -1.5 + w]; H[1] = [0.6, -1.12 - w]; }
    let twist = 0;
    if (punch) { const i = punch.hand === 'L' ? 0 : 1, k = Math.sin(Math.PI * clamp(punch.k, 0, 1) ** 0.7); H[i] = [lerp(H[i][0], 1.02, k), lerp(H[i][1], -0.95, k)]; twist = k * 0.12; lean += k * 0.1; }

    x.save();
    x.rotate(lean * 0.55);
    x.scale(2 - st, st);
    const arm = (i) => { const s = [shoulder[0] + (i ? 0.08 : -0.08) + twist, shoulder[1] + 0.05], q = joint(s, H[i], 0.26, 0.26, i ? 1 : 1); const e = Math.hypot(H[i][0] - s[0], H[i][1] - s[1]) > 0.52 ? H[i] : q.e; solid(x, limb(s, q.k, 0.15, 0.13), i ? FUR : '#ecd9bd', { shade: 0.03 }); solid(x, limb(q.k, e, 0.13, 0.11), i ? FUR : '#ecd9bd', { shade: 0.03 }); mitt(x, e, 0.165, Math.atan2(e[1] - q.k[1], e[0] - q.k[0]), i ? MITT : '#cf3037'); };
    arm(0);
    legs(0);
    // a small tail, up in the air
    const wag = Math.sin(t * 9 + ph) * 0.05;
    solid(x, soft([[-0.2, hip[1] - 0.02], [-0.33, hip[1] - 0.1 + wag], [-0.42, hip[1] - 0.26 + wag], [-0.28, hip[1] - 0.24 + wag], [-0.16, hip[1] - 0.16]]), FUR, { shade: 0.03 });
    legs(1);
    // body and vest
    const by = (hip[1] + shoulder[1]) / 2 + 0.02;
    solid(x, soft([[-0.2, shoulder[1] - 0.03], [0.17, shoulder[1] - 0.05], [0.29, by + 0.02], [0.21, hip[1] + 0.13], [-0.2, hip[1] + 0.13], [-0.27, by + 0.03]]), FUR, { shade: 0.06 });
    x.save(); x.clip(soft([[-0.2, shoulder[1] - 0.03], [0.17, shoulder[1] - 0.05], [0.29, by + 0.02], [0.21, hip[1] + 0.13], [-0.2, hip[1] + 0.13], [-0.27, by + 0.03]]));
    solid(x, soft([[-0.4, shoulder[1] - 0.2], [0.1, shoulder[1] - 0.2], [0.06, by], [0.13, hip[1] + 0.02], [-0.4, hip[1] + 0.04]]), VEST, { line: 0.025, shade: 0.05 });
    stroke(x, [[-0.3, hip[1] - 0.06], [0.11, hip[1] - 0.07]], 0.045, '#ffe08a');
    x.restore();

    // head
    x.save();
    x.translate(0.1 + lean * 0.12, shoulder[1] - 0.24 + headUp);
    x.rotate(-lean * 0.45 + (moving ? Math.sin(ph * 2) * 0.03 : Math.sin(t * 1.7) * 0.03) + (g.air && g.vy > 0 ? -0.12 : 0));
    const flap = clamp((g.air ? -g.vy * 0.06 : 0) + (moving ? Math.sin(ph * 2) * 0.14 * (0.4 + fast) : 0), -0.6, 0.6);
    // far ear and far horn
    solid(x, soft([[0.05, -0.2], [0.17, -0.38], [0.2, -0.5], [0.09, -0.46], [-0.02, -0.26]]), '#9c7146', { line: 0.03 });
    // skull and snout
    solid(x, soft([[-0.27, -0.15], [-0.12, -0.33], [0.13, -0.3], [0.24, -0.12], [0.43, 0.0], [0.45, 0.13], [0.3, 0.2], [0.05, 0.2], [-0.2, 0.15], [-0.3, 0.02]]), FUR, { shade: 0.07 });
    x.save(); x.clip(soft([[-0.27, -0.15], [-0.12, -0.33], [0.13, -0.3], [0.24, -0.12], [0.43, 0.0], [0.45, 0.13], [0.3, 0.2], [0.05, 0.2], [-0.2, 0.15], [-0.3, 0.02]]));
    dab(x, -0.16, -0.26, 0.23, 0.2, FURDARK, 0.3); dab(x, 0.4, 0.1, 0.13, 0.13, '#ffd9c4');
    x.restore();
    // beard, nose, mouth
    solid(x, soft([[0.19, 0.17], [0.3, 0.17], [0.3, 0.27], [0.21, 0.36], [0.17, 0.27]]), FUR, { line: 0.03 });
    dab(x, 0.42, 0.015, 0.045, 0.032, '#5b2f3f', 0.4);
    if (g.hurt) dab(x, 0.32, 0.125, 0.05, 0.04, '#7a2238'); else if (g.happy || g.air) { x.fillStyle = '#7a2238'; x.beginPath(); x.arc(0.31, 0.095, 0.075, 0, Math.PI); x.fill(); dab(x, 0.31, 0.15, 0.04, 0.02, '#ff8a9a'); } else stroke(x, [[0.38, 0.1], [0.31, 0.15], [0.22, 0.11]], 0.022, '#5b2f3f', true);
    // eye
    if (g.hurt) { stroke(x, [[0.05, -0.12], [0.16, -0.02]], 0.035, INK); stroke(x, [[0.16, -0.12], [0.05, -0.02]], 0.035, INK); } else if (g.happy || (t % 3.7) < 0.12) stroke(x, [[0.03, -0.06], [0.1, -0.13], [0.17, -0.06]], 0.035, INK, true); else {
      dab(x, 0.1, -0.08, 0.085, 0.108, '#fff'); x.strokeStyle = INK; x.lineWidth = 0.022; x.stroke(oval(0.1, -0.08, 0.085, 0.108));
      dab(x, 0.125 + (g.air ? 0 : 0.008), -0.07 + (g.air ? (g.vy > 0 ? -0.025 : 0.03) : 0), 0.05, 0.068, '#241a33'); dab(x, 0.145, -0.1, 0.019, 0.022, '#fff');
      if (g.box) stroke(x, [[0.0, -0.21], [0.19, -0.16]], 0.04, '#9c5f2e'); else stroke(x, [[0.02, -0.215], [0.1, -0.245], [0.17, -0.215]], 0.03, '#9c5f2e', true);
    }
    dab(x, 0.2, 0.05, 0.05, 0.032, 'rgba(255,110,120,.5)');
    // near horn, tuft, ear
    solid(x, soft([[-0.11, -0.25], [0.0, -0.44], [0.0, -0.6], [-0.13, -0.55], [-0.24, -0.34]]), HORN, { shade: 0.035, line: 0.03 });
    stroke(x, [[-0.16, -0.38], [-0.02, -0.42]], 0.02, 'rgba(70,35,20,.5)'); stroke(x, [[-0.12, -0.47], [0.0, -0.5]], 0.02, 'rgba(70,35,20,.5)');
    solid(x, soft([[0.0, -0.27], [0.06, -0.4], [0.13, -0.33], [0.17, -0.38], [0.18, -0.25]]), FURDARK, { line: 0.028 });
    x.save(); x.translate(-0.18, -0.12); x.rotate(0.35 + flap); solid(x, soft([[0.02, -0.08], [0.05, 0.06], [-0.12, 0.13], [-0.34, 0.1], [-0.38, 0.0], [-0.2, -0.09]]), FURDARK, { shade: 0.03, line: 0.03 }); dab(x, -0.2, 0.02, 0.1, 0.045, '#f3b8a4', 0.1); x.restore();
    x.restore();

    // a collar with a bell of their own
    stroke(x, [[-0.1, shoulder[1] + 0.0], [0.06, shoulder[1] + 0.07], [0.2, shoulder[1] - 0.01]], 0.07, '#7b3fa0', true);
    dab(x, 0.12, shoulder[1] + 0.09, 0.058, 0.06, INK); dab(x, 0.12, shoulder[1] + 0.085, 0.043, 0.045, '#ffd23f');
    arm(1);
    x.restore();
  }

  // ---- the Snaggles, who took the bells ----------------------------------------------------------------
  const KINDS = {
    tuft: { body: '#7cc04a', dark: '#4f8f35', belly: '#d6ef9e', fist: '#5b9c3c', top: 'leaves' },
    crab: { body: '#ff7d5c', dark: '#d14c3c', belly: '#ffd3a8', fist: '#ff5f4a', top: 'stalks', claws: true },
    spike: { body: '#8a5fc7', dark: '#5f3c99', belly: '#d9c1f5', fist: '#6d45ad', top: 'spikes' },
    snow: { body: '#eaf6ff', dark: '#a9cdea', belly: '#ffffff', fist: '#8fc3ea', top: 'ice' },
    rock: { body: '#7f8aa3', dark: '#55607c', belly: '#b9c4d8', fist: '#606c8a', top: 'gems' },
    vine: { body: '#2f9d7a', dark: '#1f6f5c', belly: '#a8e6c0', fist: '#23805f', top: 'vines' },
    boss: { body: '#c2447a', dark: '#852457', belly: '#ffc1d6', fist: '#a32e66', top: 'crown' },
  };
  /**
   * One Snaggle, facing left. g: { t, act, k (0..1 through the act), hit (0..1 just been hit), side, mood, gone }
   */
  function foe(x, kind, g) {
    const C = KINDS[kind], t = g.t, big = kind === 'boss', act = g.act, k = clamp(g.k || 0, 0, 1);
    const hit = g.hit || 0, wob = Math.sin(t * 3.2) * 0.02;
    let lean = 0, up = 0, sq = 1 + wob, face = 'mad', L = [-0.62, -0.72], R = [0.66, -0.72], footUp = 0;
    if (act === 'guard') { L = [-0.86, -0.52 + Math.sin(t * 5) * 0.04]; R = [0.62, -0.8 - Math.sin(t * 5) * 0.04]; }
    if (act === 'wind') { const q = smooth(k * 1.4), sh = Math.sin(t * 50) * 0.012 * k; lean = 0.14 * q + sh; L = [lerp(-0.86, -0.5, q), lerp(-0.52, -1.66, q)]; R = [0.7, -0.7]; face = 'grr'; }
    if (act === 'swing') { const q = smooth(k * 3); lean = lerp(0.14, -0.3, q); L = [lerp(-0.5, -1.5, q), lerp(-1.66, -0.75, q)]; face = 'grr'; }
    if (act === 'lift') { const q = smooth(k * 1.6); lean = 0.12 * q; footUp = q; up = 0.06 * q; L = [-0.95, -1.2 * q - 0.6 * (1 - q)]; R = [0.75, -1.3 * q - 0.7 * (1 - q)]; face = 'grr'; }
    if (act === 'stamp') { lean = -0.1 * (1 - k); sq = 1 - 0.14 * (1 - k); face = 'grr'; }
    if (act === 'dizzy') { lean = Math.sin(t * 5) * 0.13; L = [-0.72, -0.2]; R = [0.66, -0.25]; face = 'dizzy'; }
    if (act === 'laugh') { up = Math.abs(Math.sin(t * 9)) * 0.06; face = 'laugh'; }
    if (g.gone) { face = 'dizzy'; L = [-0.7, -1.4]; R = [0.7, -1.4]; }
    if (hit > 0) { lean += 0.24 * hit; sq *= 1 - 0.12 * hit; if (face !== 'dizzy') face = 'hit'; }
    x.save();
    // feet
    for (const s of [-1, 1]) { const fy = s < 0 ? -footUp * 0.42 : 0; solid(x, soft([[s * 0.3 - 0.24, -0.12 + fy], [s * 0.3 + 0.02, -0.22 + fy], [s * 0.3 + 0.2, -0.12 + fy], [s * 0.3 + 0.2, 0.0 + fy], [s * 0.3 - 0.28, 0.0 + fy]]), C.dark, { shade: 0.04 }); for (const j of [0, 1, 2]) dab(x, s * 0.3 - 0.22 + j * 0.1, -0.03 + fy, 0.035, 0.035, '#fff2cf'); }
    x.translate(0, -0.12 - up); x.rotate(lean * 0.7); x.scale(2 - sq, sq);
    const shoulder = (s) => [s * 0.54, -0.66];
    const arm = (s, to) => { const a = shoulder(s), q = joint(a, to, 0.42, 0.42, s < 0 ? -1 : 1); const e = Math.hypot(to[0] - a[0], to[1] - a[1]) > 0.84 ? to : q.e; solid(x, limb(a, q.k, 0.22, 0.18), C.body, { shade: 0.04 }); solid(x, limb(q.k, e, 0.18, 0.17), C.body, { shade: 0.04 }); const r = act === 'swing' && s < 0 ? 0.36 : act === 'wind' && s < 0 ? 0.28 + 0.08 * k : 0.25;
      if (C.claws) { x.save(); x.translate(e[0], e[1]); x.rotate(s < 0 ? Math.PI + (act === 'wind' ? 1.6 : 0) : -0.4); solid(x, soft([[-0.1, -r * 0.6], [r * 0.6, -r * 1.1], [r * 1.5, -r * 0.35], [r * 0.7, -r * 0.12], [r * 1.35, r * 0.5], [r * 0.5, r * 0.95], [-0.1, r * 0.55]]), C.fist, { shade: 0.06 }); x.restore(); } else { solid(x, oval(e[0], e[1], r, r * 0.92), C.fist, { shade: r * 0.3 }); for (const j of [-1, 0, 1]) stroke(x, [[e[0] + s * r * 0.35 * -1 - r * 0.25, e[1] + j * r * 0.32], [e[0] - r * 0.7, e[1] + j * r * 0.36]], 0.03, 'rgba(30,10,50,.45)'); } };
    arm(1, R);
    // body: a round, top-heavy lump
    const shape = kind === 'rock' ? poly([[-0.5, 0.02], [-0.66, -0.42], [-0.52, -1.02], [-0.2, -1.36], [0.26, -1.38], [0.56, -1.0], [0.66, -0.4], [0.46, 0.02]]) : kind === 'spike' ? soft([[-0.46, 0.05], [-0.72, -0.4], [-0.56, -1.05], [0, -1.6], [0.56, -1.05], [0.72, -0.4], [0.46, 0.05]]) : kind === 'crab' ? soft([[-0.55, 0.02], [-0.86, -0.42], [-0.62, -1.02], [0, -1.18], [0.62, -1.02], [0.86, -0.42], [0.55, 0.02]]) : soft([[-0.46, 0.06], [-0.76, -0.36], [-0.66, -1.05], [-0.24, -1.5], [0.24, -1.5], [0.66, -1.05], [0.76, -0.36], [0.46, 0.06]]);
    // what grows on top, behind the head
    if (C.top === 'leaves') for (const [a, s] of [[-0.5, 0.34], [0, 0.44], [0.5, 0.34]]) { x.save(); x.translate(a * 0.3, -1.32); x.rotate(a + Math.sin(t * 3 + a) * 0.08); solid(x, soft([[0, 0.05], [-0.14, -0.2], [0, -s - 0.1], [0.14, -0.2]]), '#a3d95b', { shade: 0.03 }); stroke(x, [[0, 0], [0, -s * 0.8]], 0.02, 'rgba(40,90,20,.5)'); x.restore(); }
    if (C.top === 'spikes') for (let i = -3; i <= 3; i++) { const a = i * 0.36, cx = Math.sin(a) * 0.6, cy = -0.86 - Math.cos(a) * 0.52; x.save(); x.translate(cx, cy); x.rotate(a); solid(x, poly([[-0.1, 0.1], [0, -0.26], [0.1, 0.1]]), '#f7d154', { shade: 0.03 }); x.restore(); }
    if (C.top === 'ice') for (const [px, a, s] of [[-0.42, -0.5, 0.36], [-0.14, -0.15, 0.5], [0.18, 0.18, 0.44], [0.44, 0.55, 0.32]]) { x.save(); x.translate(px, -1.2); x.rotate(a); solid(x, poly([[-0.11, 0.06], [-0.05, -s], [0.03, -s - 0.06], [0.12, 0.06]]), '#8fd3f7', { shade: 0.04, light: 0.03 }); x.restore(); }
    if (C.top === 'gems') for (const [px, a, s, c] of [[-0.34, -0.4, 0.3, '#6ff0e0'], [0.02, 0.02, 0.44, '#c08bff'], [0.36, 0.45, 0.3, '#ff9bd2']]) { x.save(); x.translate(px, -1.2); x.rotate(a); solid(x, poly([[-0.12, 0.08], [-0.13, -s * 0.6], [0, -s], [0.13, -s * 0.6], [0.12, 0.08]]), c, { shade: 0.05, light: 0.03 }); x.restore(); }
    if (C.top === 'vines') for (let i = 0; i < 5; i++) { const a = -0.44 + i * 0.22, w = Math.sin(t * 3 + i) * 0.07; stroke(x, [[a, -1.35], [a * 1.6 + w, -1.74], [a * 2.3 + w * 2, -1.55]], 0.09, INK, true); stroke(x, [[a, -1.35], [a * 1.6 + w, -1.74], [a * 2.3 + w * 2, -1.55]], 0.05, '#7be08a', true); dab(x, a * 2.3 + w * 2, -1.55, 0.07, 0.07, '#ff7fb0'); }
    if (C.top === 'stalks') for (const s of [-1, 1]) { stroke(x, [[s * 0.2, -1.05], [s * 0.26, -1.36 + wob]], 0.11, INK); stroke(x, [[s * 0.2, -1.05], [s * 0.26, -1.36 + wob]], 0.06, C.body); }
    solid(x, shape, C.body, { shade: 0.13, light: 0.05 });
    x.save(); x.clip(shape); dab(x, -0.08, -0.22, 0.44, 0.4, C.belly);
    if (kind === 'spike') for (let i = 0; i < 6; i++) dab(x, 0.25 + 0.2 * hash(i, 3), -0.3 - i * 0.17, 0.05, 0.05, C.dark);
    if (kind === 'snow') for (let i = 0; i < 7; i++) { const a = -0.6 + i * 0.2; solid(x, soft([[a - 0.12, -0.02], [a, 0.14], [a + 0.12, -0.02], [a, -0.1]]), '#d3eafb', { line: 0 }); }
    if (kind === 'vine') for (const yy of [-0.95, -0.62]) stroke(x, [[-0.8, yy], [0, yy + 0.16], [0.8, yy]], 0.05, C.dark, true);
    x.restore();
    if (C.top === 'crown') { solid(x, poly([[-0.42, -1.28], [-0.5, -1.72], [-0.24, -1.5], [0, -1.86], [0.24, -1.5], [0.5, -1.72], [0.42, -1.28]]), '#ffd23f', { shade: 0.06, light: 0.04 }); for (const [a, b] of [[-0.24, -1.4], [0, -1.42], [0.24, -1.4]]) dab(x, a, b, 0.055, 0.055, '#e8396b'); }
    // face, turned to the left
    const ex = -0.16, ey = C.top === 'stalks' ? -1.42 + wob : -0.98, gap = C.top === 'stalks' ? 0.26 : 0.21, er = C.top === 'stalks' ? 0.17 : 0.175, ox = C.top === 'stalks' ? 0 : ex;
    for (const s of [-1, 1]) {
      const px = ox + s * gap;
      if (face === 'dizzy') { solid(x, oval(px, ey, er, er), '#fff', { line: 0.028 }); x.strokeStyle = '#5b2f7f'; x.lineWidth = 0.03; x.beginPath(); for (let i = 0; i < 22; i++) { const a = i * 0.55 + t * 8 * s, r = i * er * 0.036; x.lineTo(px + Math.cos(a) * r, ey + Math.sin(a) * r); } x.stroke(); } else if (face === 'hit') { stroke(x, [[px - 0.1, ey - 0.08], [px + 0.08, ey], [px - 0.1, ey + 0.08]], 0.05, INK); } else {
        solid(x, oval(px, ey, er, er * 1.05), '#fff', { line: 0.028 }); dab(x, px - 0.05, ey + 0.02, 0.075, 0.09, '#241a33'); dab(x, px - 0.075, ey - 0.02, 0.024, 0.024, '#fff');
        if (face === 'laugh') { stroke(x, [[px - 0.15, ey + 0.05], [px, ey - 0.12], [px + 0.15, ey + 0.05]], 0.05, INK, true); } else { x.save(); x.beginPath(); x.ellipse(px, ey, er + 0.02, er * 1.08, 0, 0, TAU); x.clip(); x.fillStyle = C.dark; const d = s * 0.12; x.beginPath(); x.moveTo(px - 0.3, ey - 0.07 - d); x.lineTo(px + 0.3, ey - 0.07 + d * -1 + (s > 0 ? 0 : 0)); x.lineTo(px + 0.3, ey - 0.4); x.lineTo(px - 0.3, ey - 0.4); x.fill(); x.restore(); stroke(x, [[px - s * 0.19, ey - 0.2 + (s < 0 ? 0.13 : 0.13)], [px + s * 0.17, ey - 0.22]], 0.065, INK); }
      }
    }
    // the mouth, with teeth that don't fit
    const my = C.top === 'stalks' ? -0.72 : -0.6, open = face === 'grr' ? 0.17 : face === 'laugh' ? 0.2 : face === 'hit' || face === 'dizzy' ? 0.13 : 0.07;
    solid(x, soft([[ex - 0.28, my - 0.06], [ex, my - open * 0.4], [ex + 0.28, my - 0.06], [ex + 0.2, my + open], [ex, my + open * 1.25], [ex - 0.2, my + open]]), '#4a1230', { line: 0.03 });
    solid(x, poly([[ex - 0.2, my - 0.07], [ex - 0.13, my + 0.1], [ex - 0.05, my - 0.05]]), '#fff7dc', { line: 0.018 });
    solid(x, poly([[ex + 0.02, my + open * 1.05], [ex + 0.09, my - 0.12], [ex + 0.17, my + open * 0.95]]), '#fff7dc', { line: 0.018 });
    if (big) solid(x, poly([[ex - 0.14, my + open * 1.05], [ex - 0.09, my - 0.1], [ex - 0.01, my + open]]), '#fff7dc', { line: 0.018 });
    arm(-1, L);
    if (act === 'dizzy' && !g.gone) for (let i = 0; i < 4; i++) { const a = t * 4 + (i * TAU) / 4; solid(x, starPath(Math.cos(a) * 0.62, -1.72 + Math.sin(a) * 0.14, 0.12, 5, 0.45, a), '#ffe14d', { line: 0.02 }); }
    x.restore();
  }

  // ---- things ---------------------------------------------------------------------------------------------
  /** A small bell to gather. */
  function bell(x, t, r, o) {
    o = o || {}; const sw = Math.sin(t * 4) * 0.22;
    if (!o.flat) { dab(x, 0, 0, r * 1.75, r * 1.75, 'rgba(30,20,60,.2)'); glow(x, 0, 0, r * 2.6, 'rgba(255,240,150,.5)'); }
    x.save(); x.rotate(sw * (o.flat ? 0 : 1));
    dab(x, 0, r * 0.86, r * 0.3, r * 0.3, INK); dab(x, 0, r * 0.84, r * 0.2, r * 0.2, '#c8791b');
    solid(x, soft([[-r * 0.3, -r * 0.9], [r * 0.3, -r * 0.9], [r * 0.72, -r * 0.2], [r * 0.8, r * 0.45], [r * 1.12, r * 0.86], [-r * 1.12, r * 0.86], [-r * 0.8, r * 0.45], [-r * 0.72, -r * 0.2]]), o.color || '#ffcc2e', { line: r * 0.16, ink: '#6b3a10', shade: r * 0.3, dark: 'rgba(200,90,0,.45)' });
    stroke(x, [[-r * 0.72, r * 0.42], [0, r * 0.55], [r * 0.72, r * 0.42]], r * 0.13, '#c8791b', true);
    dab(x, -r * 0.3, -r * 0.2, r * 0.13, r * 0.34, 'rgba(255,255,255,.85)', 0.2);
    x.strokeStyle = '#6b3a10'; x.lineWidth = r * 0.16; x.beginPath(); x.arc(0, -r * 0.98, r * 0.2, 0, TAU); x.stroke();
    x.restore();
  }
  function heart(x, r, full, t) {
    const b = 1 + (t !== undefined ? Math.sin(t * 5) * 0.06 : 0); x.save(); x.scale(b, b);
    const p = Path(); p.moveTo(0, r); p.bezierCurveTo(-r * 1.6, -r * 0.1, -r * 0.75, -r * 1.35, 0, -r * 0.45); p.bezierCurveTo(r * 0.75, -r * 1.35, r * 1.6, -r * 0.1, 0, r); p.closePath();
    solid(x, p, full ? '#ff4668' : 'rgba(30,20,60,.55)', { line: r * 0.15, ink: full ? '#fff' : 'rgba(255,255,255,.55)', shade: full ? r * 0.26 : 0 });
    if (full) dab(x, -r * 0.45, -r * 0.4, r * 0.2, r * 0.13, 'rgba(255,255,255,.85)', -0.6);
    x.restore();
  }
  function shadow(x, w, k) { dab(x, 0, 0.02, w * (0.5 + 0.5 * k), 0.07 * (0.5 + 0.5 * k), `rgba(20,10,40,${(0.28 * k).toFixed(3)})`); }

  const BLOCKS = { hills: 'log', beach: 'crate', wood: 'log', canyon: 'stone', snow: 'ice', cave: 'gem', jungle: 'log', roofs: 'crate', clouds: 'crate', ember: 'lava' };
  /** What lies in the way: w wide, tall high, its left foot at 0,0. */
  function block(x, place, w, tall, v) {
    const kind = BLOCKS[place];
    x.save();
    dab(x, w / 2, 0.03, w * 0.62, 0.08, 'rgba(20,10,40,.3)');
    if (kind === 'log') {
      const n = w > 1 ? 2 : 1;
      for (let i = 0; i < n; i++) { const cx = n === 1 ? w / 2 : 0.38 + i * (w - 0.76), r = Math.min(tall / 2, 0.41); solid(x, oval(cx, -r, r, r), '#8a5532', { shade: 0.1, line: 0.045 }); dab(x, cx, -r, r * 0.74, r * 0.74, '#e9bd83'); for (const q of [0.55, 0.36, 0.17]) { x.strokeStyle = 'rgba(138,85,50,.75)'; x.lineWidth = 0.03; x.stroke(oval(cx, -r, r * q, r * q)); } dab(x, cx - r * 0.35, -r * 1.75, r * 0.4, 0.05, '#7cc04a', -0.3); }
    } else if (kind === 'crate') {
      const n = w > 1 ? 2 : 1, c = w / n, col = place === 'clouds' ? ['#f7c948', '#c98a1b'] : ['#d08b4c', '#93572b'];
      for (let i = 0; i < n; i++) { const a = i * c + 0.02, s = c - 0.04; solid(x, rounded(a, -tall, s, tall, 0.06), col[0], { shade: 0.08, line: 0.045 }); x.strokeStyle = col[1]; x.lineWidth = 0.07; x.strokeRect(a + 0.08, -tall + 0.08, s - 0.16, tall - 0.16); stroke(x, [[a + 0.12, -0.12], [a + s - 0.12, -tall + 0.12]], 0.07, col[1]); dab(x, a + 0.2, -tall + 0.05, 0.12, 0.02, 'rgba(255,255,255,.5)'); }
    } else {
      const pal = { stone: ['#d9734a', '#ffb488'], ice: ['#a5dcf7', '#ffffff'], gem: ['#6d63b8', '#b9a8ff'], lava: ['#4a3448', '#ff9a4d'] }[kind];
      const p = w > 1 ? poly([[0.02, 0], [-0.03, -tall * 0.5], [0.25, -tall * 0.95], [0.62, -tall * 0.8], [0.85, -tall], [1.3, -tall * 0.92], [w + 0.03, -tall * 0.4], [w - 0.02, 0]]) : poly([[0.02, 0], [-0.03, -tall * 0.55], [0.2, -tall * 0.98], [0.55, -tall], [w + 0.03, -tall * 0.5], [w - 0.02, 0]]);
      solid(x, p, pal[0], { shade: 0.14, line: 0.045 });
      x.save(); x.clip(p); x.fillStyle = pal[1]; x.globalAlpha = kind === 'lava' ? 0 : 0.55; x.beginPath(); x.moveTo(0, -tall * 0.4); x.lineTo(0.2, -tall); x.lineTo(0.5, -tall); x.lineTo(0.3, -tall * 0.55); x.fill(); if (w > 1) { x.beginPath(); x.moveTo(0.75, -tall * 0.5); x.lineTo(0.86, -tall); x.lineTo(1.2, -tall); x.lineTo(1.05, -tall * 0.55); x.fill(); } x.globalAlpha = 1;
      if (kind === 'lava') { stroke(x, [[0.15, -0.1], [0.32, -0.38], [0.28, -0.62]], 0.045, '#ff7a2f'); stroke(x, [[0.32, -0.38], [0.6, -0.5]], 0.04, '#ffb347'); if (w > 1) stroke(x, [[1.3, -0.08], [1.05, -0.35], [1.1, -0.65]], 0.045, '#ff7a2f'); }
      x.restore();
      if (kind === 'gem') for (const [a, h, c] of [[0.2, 0.34, '#7ff0e6'], [w - 0.24, 0.26, '#ff9bd2']]) { x.save(); x.translate(a, -tall * 0.82); x.rotate((a - w / 2) * 0.6); solid(x, poly([[-0.09, 0.08], [-0.1, -h * 0.6], [0, -h], [0.1, -h * 0.6], [0.09, 0.08]]), c, { line: 0.03, shade: 0.04 }); x.restore(); }
    }
    void v;
    x.restore();
  }

  const ROLLS = { hills: 'log', beach: 'nut', wood: 'acorn', canyon: 'rock', snow: 'snow', cave: 'rock', jungle: 'nut', roofs: 'barrel', clouds: 'thunder', ember: 'fire' };
  /** Something that rolls at the hero. Its middle is at 0,0. */
  function roller(x, place, r, spin, t) {
    const kind = ROLLS[place];
    if (kind === 'fire') { glow(x, 0, 0, r * 2.6, 'rgba(255,150,40,.7)'); for (let i = 0; i < 5; i++) { const a = t * 9 + i * 1.3; dab(x, r * 0.7 + Math.sin(a) * 0.06 + i * 0.07, -0.05 + Math.cos(a) * r * 0.5, r * (0.6 - i * 0.09), r * (0.45 - i * 0.06), i % 2 ? '#ffb347' : '#ff7a2f'); } }
    x.save(); x.rotate(spin);
    if (kind === 'acorn') { solid(x, soft([[-r * 0.9, -r * 0.1], [r * 0.9, -r * 0.1], [r * 0.7, r * 0.7], [0, r * 1.15], [-r * 0.7, r * 0.7]]), '#d98b3a', { shade: 0.08, line: 0.045 }); solid(x, soft([[-r, 0], [-r * 0.9, -r * 0.7], [0, -r * 1.05], [r * 0.9, -r * 0.7], [r, 0], [0, r * 0.18]]), '#7a4a2b', { shade: 0.06, line: 0.045 }); stroke(x, [[0, -r * 0.9], [r * 0.12, -r * 1.25]], 0.08, INK); } else {
      const c = { log: '#a66a3c', nut: '#8a5a37', rock: place === 'cave' ? '#7d76b5' : '#c96a45', snow: '#f4fbff', barrel: '#b5673a', thunder: '#7f7bd0', fire: '#5a2c33' }[kind];
      solid(x, oval(0, 0, r, r), c, { shade: 0.11, line: 0.045 });
      if (kind === 'nut') { for (const [a, b] of [[-0.13, -0.12], [0.1, -0.15], [0, 0.06]]) dab(x, a, b, 0.05, 0.06, '#40261a'); stroke(x, [[-r * 0.8, r * 0.3], [0, r * 0.62], [r * 0.8, r * 0.3]], 0.025, 'rgba(50,25,15,.6)', true); }
      if (kind === 'barrel') { for (const a of [-0.2, 0.2]) stroke(x, [[a, -r * 0.85], [a, r * 0.85]], 0.06, '#5b3a52'); stroke(x, [[-r * 0.9, 0], [r * 0.9, 0]], 0.025, 'rgba(60,25,20,.6)'); }
      if (kind === 'rock' || kind === 'fire') { stroke(x, [[-0.25, -0.1], [-0.05, 0.02], [0.02, 0.26]], 0.04, kind === 'fire' ? '#ff9a4d' : 'rgba(60,20,40,.5)'); stroke(x, [[-0.05, 0.02], [0.2, -0.16]], 0.035, kind === 'fire' ? '#ffce5b' : 'rgba(60,20,40,.5)'); }
      if (kind === 'snow') { dab(x, 0.12, 0.1, 0.08, 0.05, '#c9e2f5'); dab(x, -0.14, -0.05, 0.06, 0.04, '#c9e2f5'); stroke(x, [[0.05, -0.2], [0.22, -0.36]], 0.04, '#7a4a2b'); }
      if (kind === 'thunder') { solid(x, poly([[0.04, -0.27], [-0.16, 0.05], [-0.02, 0.05], [-0.06, 0.28], [0.16, -0.06], [0.02, -0.06]]), '#ffe14d', { line: 0.025 }); }
      if (kind === 'log') { dab(x, 0, 0, r * 0.7, r * 0.7, '#e9bd83'); x.strokeStyle = 'rgba(138,85,50,.8)'; x.lineWidth = 0.03; x.stroke(oval(0, 0, r * 0.4, r * 0.4)); }
    }
    x.restore();
    dab(x, -r * 0.35, -r * 0.45, r * 0.26, r * 0.15, 'rgba(255,255,255,.5)', -0.6);
  }
  /** The Snaggles' shooter: a fat pipe with teeth. k: 0..1 just after a shot. Its mouth points left. */
  function shooter(x, t, k, soon) {
    x.save(); shadow(x, 0.8, 1); const sq = 1 + (k > 0 ? Math.sin(k * Math.PI * 3) * 0.12 * k : soon * 0.07 * Math.sin(t * 30));
    for (const a of [-0.35, 0.35]) { solid(x, oval(a, -0.16, 0.2, 0.2), '#6b4028', { line: 0.04, shade: 0.05 }); dab(x, a, -0.16, 0.07, 0.07, '#ffcc6b'); }
    x.translate(0, -0.62); x.rotate(0.08); x.scale(2 - sq, sq);
    solid(x, rounded(-0.55, -0.42, 1.25, 0.84, 0.3), '#5c4aa8', { line: 0.045, shade: 0.12, light: 0.05 }); for (const a of [-0.05, 0.38]) { x.fillStyle = '#ffcc2e'; x.fillRect(a, -0.42, 0.1, 0.84); }
    solid(x, oval(-0.58, 0, 0.2, 0.5), '#7f6ad0', { line: 0.045 }); dab(x, -0.6, 0, 0.13, 0.4, '#24143d');
    for (const [a, b] of [[-0.3, 0.1], [-0.05, 0.12], [0.2, 0.1]]) solid(x, poly([[-0.64, a - 0.08], [-0.64 + b, a], [-0.64, a + 0.08]]), '#fff7dc', { line: 0.02 });
    for (const s of [-0.16, 0.12]) { dab(x, -0.3 + s, -0.47, 0.13, 0.14, INK); dab(x, -0.3 + s, -0.47, 0.105, 0.115, '#fff'); dab(x, -0.34 + s, -0.46, 0.045, 0.055, '#241a33'); }
    x.restore();
  }
  const SPOUTS = { hills: ['#dff5ff', '#8fd0f5'], beach: ['#e8fbff', '#59c7e8'], wood: ['#dff5ff', '#8fd0f5'], canyon: ['#ffe3b8', '#e8a25c'], snow: ['#ffffff', '#a9dcf7'], cave: ['#e3fff6', '#5fe3cf'], jungle: ['#e4fff0', '#58d6c0'], roofs: ['#f2f0ff', '#b3b6e0'], clouds: ['#fff6d6', '#ffcf6b'], ember: ['#fff0a8', '#ff7a2f'] };
  /** A spout. on: how high it stands (0..1), soon: 0..1 just before it goes. w wide, from 0. */
  function vent(x, place, w, on, soon, t) {
    const [a, b] = SPOUTS[place], rim = place === 'ember' ? '#3a2433' : place === 'snow' || place === 'clouds' ? '#8fa9d6' : place === 'roofs' ? '#494f7d' : '#6f5748';
    if (on > 0) {
      const H = 3.5 * on; glow(x, w / 2, -H * 0.45, H * 0.8, place === 'ember' ? 'rgba(255,140,50,.5)' : 'rgba(255,255,255,.4)');
      const side = (s, k) => { const pts = []; for (let i = 0; i <= 9; i++) { const q = i / 9; pts.push([w / 2 + s * (w * k * (0.5 + 0.1 * Math.sin(q * 9 - t * 16 + s))) * (1 - 0.12 * q), -q * H]); } return pts; };
      for (const [k, c, al] of [[1, b, 0.85], [0.66, a, 0.9], [0.3, '#fff', 0.85]]) { const p = Path(), l = side(-1, k), r = side(1, k).reverse(); [...l, ...r].forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); x.globalAlpha = al; x.fillStyle = c; x.fill(p); x.globalAlpha = 1; }
      for (let i = 0; i < 7; i++) { const q = (t * 1.7 + i / 7) % 1; dab(x, w / 2 + (hash(i, 5) - 0.5) * w * 1.5 * q, -H * (0.86 + 0.18 * Math.sin(q * 3)) + q * 0.35, 0.17 * (1 - q * 0.6), 0.15 * (1 - q * 0.6), i % 2 ? a : '#fff'); }
    }
    if (soon > 0) for (let i = 0; i < 6; i++) { const q = (t * 2.4 + i / 6) % 1; dab(x, w * (0.2 + 0.6 * hash(i, 9)), -0.08 - q * (0.3 + 0.6 * soon), 0.09 * (1 - q) + 0.02, 0.09 * (1 - q) + 0.02, a); }
    solid(x, soft([[-0.16, 0.05], [-0.06, -0.16], [w * 0.3, -0.12], [w * 0.7, -0.12], [w + 0.06, -0.16], [w + 0.16, 0.05]]), rim, { line: 0.04, shade: 0.05 });
    dab(x, w / 2, -0.1, w * 0.38, 0.05, on > 0 ? '#fff' : soon > 0 ? b : 'rgba(20,10,40,.7)');
  }
  /** A bouncy pad, w wide, from 0. k: 0..1 just jumped on. */
  function pad(x, w, k, t) {
    const d = k > 0 ? Math.sin(k * Math.PI * 4) * 0.12 * k : 0;
    for (const a of [0.24, w - 0.24]) solid(x, rounded(a - 0.12, -0.14, 0.24, 0.2, 0.05), '#6b4028', { line: 0.035 });
    solid(x, soft([[-0.02, -0.06], [0.04, -0.26], [w * 0.3, -0.36 + d], [w * 0.7, -0.36 + d], [w - 0.04, -0.26], [w + 0.02, -0.06], [w / 2, -0.02]]), '#ff5d8f', { line: 0.045, shade: 0.07, light: 0.04 });
    for (const [q, r] of [[0.2, 0.09], [0.5, 0.12], [0.8, 0.09]]) dab(x, w * q, -0.24 + d * (q === 0.5 ? 1 : 0.6), r * 1.3, r * 0.62, '#fff');
    x.save(); x.globalAlpha = 0.6 + 0.4 * Math.sin(t * 6); for (const i of [0, 1]) stroke(x, [[w / 2 - 0.22, -0.72 - i * 0.24], [w / 2, -0.9 - i * 0.24], [w / 2 + 0.22, -0.72 - i * 0.24]], 0.09, '#fff'); x.restore();
  }
  function flag(x, on, t, k) {
    solid(x, rounded(-0.05, -2.2, 0.1, 2.2, 0.05), '#fff3df', { line: 0.035 }); dab(x, 0, -2.25, 0.12, 0.12, INK); dab(x, 0, -2.25, 0.09, 0.09, '#ffcc2e');
    const w = (q) => Math.sin(t * 5 - q * 4) * 0.07 * q, up = on ? smooth(k) : 0, y0 = lerp(-1.0, -2.1, up), c = on ? '#ff5d8f' : '#a9a6c4', p = Path();
    p.moveTo(0.05, y0); for (let i = 1; i <= 6; i++) p.lineTo(0.05 + i * 0.17, y0 + w(i / 6) + i * 0.015); p.lineTo(0.85, y0 + 0.35 + w(0.85)); for (let i = 6; i >= 0; i--) p.lineTo(0.05 + i * 0.17, y0 + 0.7 + w(i / 6) - i * 0.015); p.closePath();
    solid(x, p, c, { line: 0.04, shade: 0.06 });
    if (on) { x.save(); x.translate(0.42, y0 + 0.36 + w(0.4)); bell(x, 0, 0.16, { flat: true }); x.restore(); }
  }
  /** The big bell at the end. swing: how far it is swinging now. */
  function gong(x, t, swing, lit) {
    dab(x, 0, 0.03, 1.4, 0.1, 'rgba(20,10,40,.25)');
    for (const s of [-1, 1]) solid(x, limb([s * 1.12, 0], [s * 0.86, -3.15], 0.26, 0.2), '#b06a3b', { line: 0.045, shade: 0.06 });
    if (lit) glow(x, 0, -1.7, 2.6, 'rgba(255,235,140,.75)');
    x.save(); x.translate(0, -3.0); x.rotate(swing); x.scale(1, 1);
    x.strokeStyle = INK; x.lineWidth = 0.16; x.beginPath(); x.arc(0, 0.16, 0.17, 0, TAU); x.stroke(); x.strokeStyle = '#d99a2b'; x.lineWidth = 0.09; x.stroke();
    dab(x, -swing * 1.2, 1.98, 0.22, 0.22, INK); dab(x, -swing * 1.2, 1.97, 0.17, 0.17, '#a85c18');
    solid(x, soft([[-0.3, 0.26], [0.3, 0.26], [0.66, 0.8], [0.72, 1.3], [1.02, 1.86], [-1.02, 1.86], [-0.72, 1.3], [-0.66, 0.8]]), '#ffcc2e', { line: 0.05, ink: '#6b3a10', shade: 0.22, dark: 'rgba(205,100,0,.45)' });
    stroke(x, [[-0.72, 1.42], [0, 1.56], [0.72, 1.42]], 0.07, '#c8791b', true); stroke(x, [[-0.6, 0.78], [0, 0.88], [0.6, 0.78]], 0.05, '#e2a01e', true);
    dab(x, -0.34, 0.92, 0.1, 0.34, 'rgba(255,255,255,.85)', 0.2); solid(x, starPath(0.02, 1.16, 0.2, 5, 0.46), '#fff3c4', { line: 0 });
    x.restore();
    solid(x, limb([-1.12, -3.12], [1.12, -3.12], 0.27, 0.27), '#c67d47', { line: 0.045, shade: 0.06 }); solid(x, poly([[-1.35, -3.2], [0, -3.75], [1.35, -3.2]]), '#e8396b', { line: 0.045, shade: 0.08 });
    void t;
  }

  root.BopArt = { TAU, INK, clamp, lerp, smooth, hash, makeCanvas, Path, oval, rounded, poly, soft, limb, starPath, solid, dab, stroke, fade, glow, words, joint, hero, mitt, foe, KINDS, bell, heart, shadow, block, roller, shooter, vent, pad, flag, gong };
})(typeof window !== 'undefined' ? window : globalThis);
