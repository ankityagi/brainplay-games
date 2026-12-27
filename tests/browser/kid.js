// test only: a child who watches the screen, steps to the ball and swings. Plain script: gives makeKid.
function makeKid(E, o) {
  // u0: pixels in a torso at home; W: picture width; hand 1 or -1; walk: torsos a second; sd: timing error; idle: 'still' | 'walks' | 'fidgets' | ''
  const r = E.rng(o.seed || 3), away0 = (1.1 * o.H) / o.u0, k = { x: 0, f: 0, gx: 0, gf: 0, cur: null, key: null, t: null };
  const g = () => (r() + r() + r() + r() - 2) * 0.87, walk = o.walk || 2.5, T = o.T || 0.36;
  k.look = (s) => {
    const t = s.t, dt = k.t === null ? 0 : Math.max(0, Math.min(0.1, t - k.t)); k.t = t;
    const f = o.hand;
    if (o.idle === 'walks') { if (r() < dt * 0.9) { k.gx = (r() * 2 - 1) * 1.6; k.gf = r() * 1.4 - 0.5; } } else if (!o.idle) {
      const key = s.coming ? s.coming.tHit : s.phase === 'serve' ? 'v' + s.serveFrom : null;
      if (key !== k.key) { k.key = key; k.cur = null; k.done = false; k.err = g() * (o.sd ?? 0.07); k.aim = [g() * (o.pos ?? 0.12), g() * (o.pos ?? 0.12)]; if (!s.coming) { k.gx *= 0.5; k.gf = 0; } if (s.phase === 'serve') k.cur = { kind: 'smash', at: t + 1.2 }; }
      if (s.phase === 'serve' && k.cur && t > k.cur.at + 1.6) k.cur = { kind: 'smash', at: t + 0.7 };
      const c = s.coming;
      if (c && t > c.t0 + 0.35) {
        const roomX = (o.W / 2) / (o.u0) - 1.2;
        k.gx = Math.max(-roomX, Math.min(roomX, c.stand.x / E.YOU.step + k.aim[0])); k.gf = Math.max(-0.5, Math.min(1.0, (c.stand.y - E.YOU.home) / E.YOU.stride + k.aim[1]));
        const p = E.passing(s);
        if (!k.done && p && !p.gone && t > p.best - 0.62) { k.done = true; const side = Math.sign(p.at.x - s.you.x) || 1; k.cur = { kind: p.at.z > 1.55 || c.high ? 'smash' : side === f ? 'fore' : 'back', at: p.best + (o.sees || 0) - 0.42 * T + k.err }; if (o.skip) k.cur = null; }
      }
    }
    for (const [a, b] of [['x', 'gx'], ['f', 'gf']]) { const d = k[b] - k[a], m = walk * dt; k[a] += Math.max(-m, Math.min(m, d)); }
    const u = (o.u0 * away0) / (away0 - k.f);
    return { W: o.W, H: o.H, u, hand: f, T, kind: 'fore', at: t + 99, cx: o.W / 2 + k.x * u, cy: o.H * (o.cy || 0.4) + (u - o.u0) * -0.4, ...(k.cur || {}) };
  };
  return k;
}
if (typeof globalThis !== 'undefined') globalThis.makeKid = makeKid;
