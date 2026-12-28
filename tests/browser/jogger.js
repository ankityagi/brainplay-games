// test only: a drawn child who jogs on the spot, jumps and punches. A body in three dimensions (torso = 1).
(function (root) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mj = (k) => { k = clamp(k, 0, 1); return k * k * k * (10 - 15 * k + 6 * k * k); };
  const L = (a, b, k) => a + (b - a) * k, mix = (a, b, k) => ({ x: L(a.x, b.x, k), y: L(a.y, b.y, k), z: L(a.z, b.z, k) });
  const G = 25; // torsos a second a second, for a torso of about 39 cm
  /** two bones from s to w that bend toward the hint */
  function bend(s, w, l1, l2, hint) {
    let d = { x: w.x - s.x, y: w.y - s.y, z: w.z - s.z }, n = Math.hypot(d.x, d.y, d.z) || 1e-6; const D = Math.min(n, l1 + l2 - 0.005); d = { x: d.x / n, y: d.y / n, z: d.z / n };
    const a = (l1 * l1 + D * D - l2 * l2) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), q = hint.x * d.x + hint.y * d.y + hint.z * d.z; const o = { x: hint.x - q * d.x, y: hint.y - q * d.y, z: hint.z - q * d.z }, m = Math.hypot(o.x, o.y, o.z) || 1;
    return { m: { x: s.x + d.x * a + (o.x / m) * h, y: s.y + d.y * a + (o.y / m) * h, z: s.z + d.z * a + (o.z / m) * h }, e: { x: s.x + d.x * D, y: s.y + d.y * D, z: s.z + d.z * D } };
  }
  const STYLES = { knees: { lift: 0.42, fwd: 0.42, back: 0.02, bob: 0.07, pump: 0.9 }, jog: { lift: 0.3, fwd: 0.12, back: 0.22, bob: 0.08, pump: 0.8 }, heels: { lift: 0.5, fwd: -0.05, back: 0.5, bob: 0.08, pump: 0.6 }, shuffle: { lift: 0.13, fwd: 0.06, back: 0.05, bob: 0.03, pump: 0.3 }, march: { lift: 0.3, fwd: 0.35, back: 0, bob: 0.02, pump: 0.6 }, wild: { lift: 0.5, fwd: 0.4, back: 0.15, bob: 0.17, pump: 1.25 } };
  /** One child. want: cadence in steps a second; jump(h); punch(side, kind). Call tick(dt) and then joints(). */
  function make(o) {
    const r = (() => { let a = (o.seed || 5) * 7919 % 2147483647; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
    const k = { t: 0, ph: 0, amp: 0, cad: 0, want: 0, style: o.style || 'jog', jumpAt: -9, jumpH: 0.5, land: -9, air: 0, dip: 0, swing: 0, punches: [], guard: o.guard || 'jog', sway: o.sway ?? 0.03, x: 0, z: 0, gather: o.gather ?? 0.24, offT: null };
    k.busy = () => k.t < k.jumpAt + k.gather + 2 * Math.sqrt(2 * k.jumpH / G) + 0.22;
    k.jump = (h, gather) => { if (k.busy()) return false; k.jumpH = h ?? o.jumpH ?? 0.5; k.gather = gather ?? o.gather ?? 0.24; k.jumpAt = k.t; return true; };
    k.liftoff = () => k.jumpAt + k.gather;
    k.punch = (side, kind, T, back) => { k.punches.push({ side, kind: kind || 'straight', at: k.t, T: T || 0.19, back: back || 0.22, hold: 0.04 }); };
    k.tick = (dt) => {
      k.t += dt; const u = k.t - k.jumpAt, fly = 2 * Math.sqrt(2 * k.jumpH / G), g = k.gather;
      const jumping = u < g + fly + 0.16; const want = jumping ? 0 : k.want;
      k.cad += (want - k.cad) * (1 - Math.exp(-dt / 0.12)); if (want && k.cad < 1) k.cad = Math.min(want, 1);
      k.amp += ((want ? 1 : 0) - k.amp) * (1 - Math.exp(-dt / (jumping ? 0.05 : 0.09)));
      k.ph += Math.PI * k.cad * dt; k.air = 0; k.dip = 0; k.swing = 0;
      if (u < g) { k.dip = 0.3 * Math.sin(Math.PI * clamp(u / g, 0, 1)) * (g > 0.1 ? 1 : 0.4); k.swing = -0.4 * mj(u / g); k.air = -0; if (u > g * 0.75) k.toes = mj((u - g * 0.75) / (g * 0.25)); } else k.toes = 0;
      if (u >= g && u < g + fly) { const q = u - g; k.air = Math.sqrt(2 * k.jumpH * G) * q - G * q * q / 2; k.swing = mj((q / fly) * 2.5) * (1 - 0.7 * mj(q / fly * 1.3 - 0.3)); }
      if (u >= g + fly && u < g + fly + 0.24) k.dip = 0.24 * Math.sin(Math.PI * (u - g - fly) / 0.24);
      k.punches = k.punches.filter((p) => k.t < p.at + 1.2);
    };
    k.joints = () => {
      const S = STYLES[k.style], A = k.amp * (o.effort ?? 1), t = k.t, s1 = Math.sin(k.ph), c2 = Math.cos(k.ph) ** 2;
      const bob = S.bob * A * (k.cad > 2.2 ? c2 : c2 * 0.4), up = bob + k.air + (k.toes || 0) * 0.1, down = k.dip + 0.02 * A, sx = k.sway * Math.sin(t * 1.7) + k.x + A * 0.05 * -s1;
      const Y = (y) => y - up + down; const P = Array(17), tw = 0.12 * s1 * A * S.pump; let lean = 0.06 * A;
      const at = (x, y, z) => ({ x: sx + x, y: Y(y), z: k.z + z + lean * Math.max(0, 1 - y) });
      const hands = {}, hints = {}; let twist = tw;
      for (const s of [-1, 1]) { // arms: guard, or swinging with the legs (the other arm goes with each leg)
        const w = s * s1 * A * S.pump; const hang = { x: s * 0.5, y: 0.95, z: 0.08 }, run = { x: s * (0.4 - 0.12 * Math.max(0, w)), y: 0.42 - 0.34 * w, z: 0.42 + 0.3 * w }, high = { x: s * 0.22, y: -0.08, z: 0.4 };
        let h = mix(hang, run, A); if (k.guard === 'box') h = mix(high, { ...high, y: 0.05 - 0.1 * w }, A); hints[s] = { x: s * 0.35, y: 0.8, z: -0.7 * A }; if (k.guard === 'box') hints[s] = { x: s * 0.5, y: 1, z: 0 };
        const sw = k.swing; if (sw > 0) { h = mix(h, { x: s * 0.62, y: -0.55, z: 0.45 }, sw * (o.armSwing ?? 0.8)); hints[s] = { x: s, y: 0.4, z: 0 }; } else if (sw < 0) h = mix(h, { x: s * 0.55, y: 0.75, z: -0.4 }, -sw * 1.6); hands[s] = h; }
      for (const p of k.punches) { const u = t - p.at, s = p.side, go = u < p.T ? mj(u / p.T) : u < p.T + p.hold ? 1 : 1 - mj((u - p.T - p.hold) / p.back); if (go <= 0) continue; let to = { x: s * 0.14, y: -0.08, z: 1.17 }, hn = { x: s * 0.6, y: 0.8, z: 0 }; if (p.kind === 'hook') { to = { x: -s * 0.1, y: -0.1, z: 0.75 }; hn = { x: s, y: 0.1, z: 0.2 }; } else if (p.kind === 'low') to = { x: s * 0.16, y: 0.25, z: 1.1 }; else if (p.kind === 'upper') to = { x: s * 0.15, y: -0.45, z: 0.75 }; const q = mix(hands[s], to, go); if (p.kind === 'hook') q.x += s * 0.55 * Math.sin(Math.PI * go); hands[s] = q; hints[s] = mix(hints[s], hn, go); twist += -s * go * 0.25; }
      const sh = { [-1]: at(-0.36 * Math.cos(twist), 0, -0.36 * Math.sin(-twist)), 1: at(0.36 * Math.cos(twist), 0, 0.36 * Math.sin(-twist)) };
      P[0] = at(0, -0.62, 0.22); P[1] = at(-0.1, -0.7, 0.18); P[2] = at(0.1, -0.7, 0.18); P[3] = at(-0.2, -0.64, 0); P[4] = at(0.2, -0.64, 0); P[5] = sh[-1]; P[6] = sh[1]; P[11] = at(-0.24, 1, 0); P[12] = at(0.24, 1, 0);
      for (const [s, e, w] of [[-1, 7, 9], [1, 8, 10]]) { const h = hands[s], a = bend(sh[s], { x: sh[s].x + h.x - s * 0.36, y: sh[s].y + h.y, z: sh[s].z + h.z }, 0.62, 0.6, hints[s]); P[e] = a.m; P[w] = a.e; }
      const tuck = k.air > 0 ? Math.min(0.14, k.air * 0.4) : 0;
      for (const [s, h, kn, an] of [[-1, 11, 13, 15], [1, 12, 14, 16]]) { const f = Math.max(0, s * s1), lift = Math.max(S.lift * f * A, 0) + Math.max(0, up - (k.toes || 0) * 0.02) + tuck * (s > 0 ? 1 : 0.8); const foot = { x: sx * 0.75 + s * 0.27 + k.x * 0.25, y: 2.5 - lift, z: k.z + (S.fwd - S.back) * f * A - tuck * 0.5 }; const b = bend(P[h], foot, 0.76, 0.76, { x: s * 0.12, y: 0, z: 1 }); P[kn] = b.m; P[an] = b.e; }
      return P;
    };
    k.rnd = r; return k;
  }
  /** camera: o.far (torsos), o.high (camera over standing shoulders, torsos), o.u (pixels a torso) ; the picture is not mirrored */
  function view(o, P) { const D = o.far || 6, up = o.high ?? 0.2, f = o.u * D, cx = o.cx ?? o.W / 2, cy = o.cy ?? o.H * 0.32; return P.map((p) => { const q = f / Math.max(0.6, D - p.z); return { x: o.W - (cx + p.x * q), y: cy + up * o.u + (p.y - up) * q, k: q, z: p.z }; }); }
  root.Jogger = { make, view, STYLES, G };
})(typeof window !== 'undefined' ? window : globalThis);
