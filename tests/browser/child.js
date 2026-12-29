// a drawn child who boxes: a body in three dimensions (torso = 1), seen by a camera in front. Test only.
// plan: list of { kind, side (+1 = right of the SCREEN), at, T }. kinds: straight, hip, short, hook, upper, duck, bend, weave, step
(function (root) {
  const mj = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * k * (10 - 15 * k + 6 * k * k); };
  const L = (a, b, k) => a + (b - a) * k, mix = (a, b, k) => ({ x: L(a.x, b.x, k), y: L(a.y, b.y, k), z: L(a.z, b.z, k) });
  const L1 = 0.62, L2 = 0.6;
  function elbow(s, w, hint) { // two-bone reach: the elbow bends toward the hint
    let d = { x: w.x - s.x, y: w.y - s.y, z: w.z - s.z }, n = Math.hypot(d.x, d.y, d.z) || 1e-6; const D = Math.min(n, L1 + L2 - 0.01); d = { x: d.x / n, y: d.y / n, z: d.z / n };
    const a = (L1 * L1 + D * D - L2 * L2) / (2 * D), h = Math.sqrt(Math.max(0, L1 * L1 - a * a)); const q = hint.x * d.x + hint.y * d.y + hint.z * d.z; let o = { x: hint.x - q * d.x, y: hint.y - q * d.y, z: hint.z - q * d.z }; const m = Math.hypot(o.x, o.y, o.z) || 1; 
    return { e: { x: s.x + d.x * a + (o.x / m) * h, y: s.y + d.y * a + (o.y / m) * h, z: s.z + d.z * a + (o.z / m) * h }, w: { x: s.x + d.x * D, y: s.y + d.y * D, z: s.z + d.z * D } };
  }
  /** 17 joints in torsos; x to the right of the screen, y down from standing shoulders, z toward the camera */
  function body(o, t) {
    let down = 0, bend = 0, lean = o.sway ? Math.sin(t * 2.1) * o.sway : 0, step = 0; const guard = o.guard || 'high';
    const hands = {}; for (const s of [-1, 1]) hands[s] = guard === 'high' ? { x: s * 0.24, y: -0.12, z: 0.42 } : guard === 'low' ? { x: s * 0.42, y: 0.42, z: 0.45 } : { x: s * 0.55, y: 0.95, z: 0.1 }; // high, low, hanging
    const hint = { [-1]: { x: -0.5, y: 1, z: 0 }, 1: { x: 0.5, y: 1, z: 0 } }; let twist = 0;
    for (const p of o.plan) { const T = p.T || 0.22, back = p.back || 0.26, hold = p.hold ?? 0.04; const u = t - p.at; if (u < -0.4 || u > T + hold + back + 1.5) continue; const s = p.side;
      const go = u < T ? mj(u / T) : u < T + hold ? 1 : 1 - mj((u - T - hold) / back); if (go <= 0 && p.kind !== 'hip') continue;
      if (p.kind === 'duck') down = Math.max(down, go * (p.deep || 0.75)); else if (p.kind === 'bend') { bend = Math.max(bend, go); down = Math.max(down, go * .25); } else if (p.kind === 'weave') lean += s * go * (p.deep || 0.6); else if (p.kind === 'step') step += s * go * (p.deep || 0.7);
      else { const g = hands[s]; let to, h = { x: s * 0.6, y: 0.8, z: 0 }; const f = Math.sin(Math.PI * Math.min(1, Math.max(0, u / T)));
        if (p.kind === 'straight' || p.kind === 'hip') to = { x: s * 0.36 + (p.aim ?? -0.22 * s), y: p.y ?? -0.08, z: 1.17 }; else if (p.kind === 'short') to = { x: s * 0.2, y: 0.02, z: 0.85 }; else if (p.kind === 'hook') { to = { x: -s * 0.1, y: -0.1, z: 0.75 }; h = { x: s, y: 0.1, z: 0.2 }; } else to = { x: s * 0.15, y: -0.45, z: 0.75 };
        let q = mix(g, to, go); if (p.kind === 'hook') q.x += s * 0.55 * Math.sin(Math.PI * go); if (p.kind === 'upper' && u < T) q.y += 0.45 * Math.sin(Math.PI * go);
        hands[s] = q; hint[s] = mix(hint[s], h, go); twist += -s * go * 0.25; } }
    const P = []; const cx = step, sway = (y) => lean * Math.max(0, Math.min(1.3, (1 - y))) ; // leaning turns about the hips
    const at = (x, y, z) => { const f = bend * Math.max(0, 1 - y); return { x: cx + x + sway(y), y: y + down + f * 0.45, z: z + f * 0.75 }; };
    const S = { [-1]: at(-0.36 * Math.cos(twist), 0, 0.36 * Math.sin(-twist) * -1), 1: at(0.36 * Math.cos(twist), 0, 0.36 * Math.sin(-twist)) };
    const arm = {}; for (const s of [-1, 1]) { const h = hands[s], w = { x: h.x + S[s].x - s * 0.36, y: h.y + S[s].y, z: h.z + S[s].z }; if (guard !== 'high' || 1) arm[s] = elbow(S[s], w, hint[s]); }
    P[0] = at(0, -0.62, 0.22); P[1] = at(-0.1, -0.7, 0.18); P[2] = at(0.1, -0.7, 0.18); P[3] = at(-0.2, -0.64, 0); P[4] = at(0.2, -0.64, 0);
    P[5] = S[-1]; P[6] = S[1]; P[7] = arm[-1].e; P[8] = arm[1].e; P[9] = arm[-1].w; P[10] = arm[1].w; P[11] = at(-0.24, 1, 0); P[12] = at(0.24, 1, 0);
    for (const [i, s] of [[13, -1], [14, 1]]) { P[i] = { x: cx + s * (0.3 + down * 0.15), y: 1.75 + down * 0.45, z: down * 0.7 }; P[i + 2] = { x: cx + s * 0.34, y: 2.5, z: 0.05 }; }
    return P;
  }
  /** camera: far (torsos), high (camera above standing shoulders, torsos), u: pixels a torso at the body */
  function view(o, P) { const D = o.far || 5.5, up = o.high ?? 0.3, f = o.u * D, cx = o.cx ?? o.W / 2, cy = o.cy ?? o.H * 0.4; return P.map((p) => { const k = f / Math.max(0.6, D - p.z); return { x: o.W - (cx + p.x * k), y: cy + up * o.u + (p.y - up) * k, k, z: p.z }; }); }
  function paint(x, o, q) {
    const c = Object.assign({ skin: '#c98f6b', shirt: '#3f6fb5', pants: '#3b3f4a', hair: '#2b1c14' }, o.look); x.lineCap = 'round'; x.lineJoin = 'round';
    const limb = (a, b, w, col) => { x.fillStyle = col; const ra = w * a.k / 2, rb = w * b.k / 2, an = Math.atan2(b.y - a.y, b.x - a.x); x.beginPath(); x.arc(a.x, a.y, ra, an + Math.PI / 2, an - Math.PI / 2); x.arc(b.x, b.y, rb, an - Math.PI / 2, an + Math.PI / 2); x.closePath(); x.fill(); };
    const shade = (a, col) => { x.fillStyle = col; };
    const legs = () => { for (const [h, k, a] of [[11, 13, 15], [12, 14, 16]]) { limb(q[h], q[k], 0.32, c.pants); limb(q[k], q[a], 0.25, c.pants); x.fillStyle = '#e8e8ea'; x.beginPath(); x.ellipse(q[a].x, q[a].y + 0.06 * q[a].k, 0.17 * q[a].k, 0.1 * q[a].k, 0, 0, 7); x.fill(); } };
    const trunk = () => { const [a, b, d, e] = [q[5], q[6], q[12], q[11]]; const s = Math.sign(b.x - a.x) || 1; x.fillStyle = c.shirt; x.beginPath(); x.moveTo(a.x - s * 0.08 * a.k, a.y - 0.07 * a.k); x.lineTo(b.x + s * 0.08 * b.k, b.y - 0.07 * b.k); x.lineTo(d.x + s * 0.08 * d.k, d.y + 0.08 * d.k); x.lineTo(e.x - s * 0.08 * e.k, e.y + 0.08 * e.k); x.closePath(); x.fill(); limb(a, b, 0.2, c.shirt); x.fillStyle = 'rgba(0,0,0,.08)'; x.beginPath(); x.ellipse((d.x + e.x) / 2, (d.y + e.y) / 2 - 0.3 * d.k, 0.12 * d.k, 0.4 * d.k, 0, 0, 7); x.fill(); };
    const head = () => { const h = q[0], k = h.k, n = { x: (q[5].x + q[6].x) / 2, y: (q[5].y + q[6].y) / 2, k: q[5].k }; limb(n, { x: h.x, y: h.y + 0.2 * k, k }, 0.2, c.skin); x.fillStyle = c.skin; x.beginPath(); x.ellipse(h.x, h.y - 0.04 * k, 0.25 * k, 0.32 * k, 0, 0, 7); x.fill(); x.fillStyle = c.hair; x.beginPath(); x.ellipse(h.x, h.y - 0.18 * k, 0.27 * k, 0.2 * k, 0, Math.PI, 7); x.fill();
      for (const s of [-1, 1]) { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(h.x + s * 0.095 * k, h.y - 0.07 * k, 0.045 * k, 0.03 * k, 0, 0, 7); x.fill(); x.fillStyle = '#20140f'; x.beginPath(); x.arc(h.x + s * 0.095 * k, h.y - 0.07 * k, 0.024 * k, 0, 7); x.fill(); } x.strokeStyle = '#a06a4c'; x.lineWidth = 0.03 * k; x.beginPath(); x.moveTo(h.x, h.y - 0.03 * k); x.lineTo(h.x - 0.02 * k, h.y + 0.05 * k); x.stroke(); x.strokeStyle = '#8a3f38'; x.beginPath(); x.moveTo(h.x - 0.07 * k, h.y + 0.13 * k); x.quadraticCurveTo(h.x, h.y + 0.18 * k, h.x + 0.07 * k, h.y + 0.13 * k); x.stroke(); };
    const arm = (s, e, w) => () => { limb(q[s], q[e], 0.2, o.sleeves === false ? c.skin : c.shirt); limb(q[e], q[w], 0.145, c.skin); const k = q[w].k; x.fillStyle = c.skin; x.beginPath(); x.arc(q[w].x + (q[w].x - q[e].x) * 0.12, q[w].y + (q[w].y - q[e].y) * 0.12, 0.13 * k, 0, 7); x.fill(); x.strokeStyle = 'rgba(80,40,20,.45)'; x.lineWidth = 0.016 * k; x.beginPath(); x.arc(q[w].x, q[w].y, 0.128 * k, 0, 7); x.stroke(); };
    const parts = [[-9, legs], [0, trunk], [q[0].z, head], [(q[7].z + q[9].z) / 2 + 0.05, arm(5, 7, 9)], [(q[8].z + q[10].z) / 2 + 0.05, arm(6, 8, 10)]].sort((a, b) => a[0] - b[0]); for (const p of parts) p[1]();
  }
  function room(x, w, h, plain) { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#cfc6b8'); g.addColorStop(1, '#b8ac9a'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#8d7358'; x.fillRect(0, h * 0.84, w, h * 0.16); x.fillStyle = '#5d7f8f'; x.fillRect(w * 0.04, h * 0.5, w * 0.2, h * 0.36); x.fillStyle = '#e9e4da'; x.fillRect(w * 0.74, h * 0.08, w * 0.18, h * 0.3); x.fillStyle = '#87b3cc'; x.fillRect(w * 0.755, h * 0.1, w * 0.15, h * 0.26); x.fillStyle = '#6b4f36'; x.fillRect(w * 0.8, h * 0.58, w * 0.17, h * 0.3); }
  root.Child = { body, view, paint, room };
})(typeof window !== 'undefined' ? window : globalThis);
