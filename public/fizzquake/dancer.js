/* Fizzquake: a make-believe body that dances the moves. It shows the moves on the start screen, and
   the tests use the same body as a pretend child. Points are in torsos from the middle of the
   shoulders (x right, y down), in the same order as the camera's 17 body points. */
(function (root) {
  'use strict';
  const M = root.FizzMoves;
  const mix = (a, b, k) => a + (b - a) * k;
  const smooth = (k) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
  const ARM = 0.66;

  /** Elbow that joins a shoulder and a wrist with two arm bones, bent outward. */
  function elbow(s, w, side) {
    const dx = w.x - s.x, dy = w.y - s.y;
    const d = Math.min(ARM * 2 * 0.995, Math.hypot(dx, dy)) || 0.01;
    const out = Math.sqrt(Math.max(0, ARM * ARM - (d * d) / 4));
    const nx = -dy / Math.hypot(dx, dy || 1e-6), ny = dx / Math.hypot(dx || 1e-6, dy);
    const flip = nx * side + ny * 0.4 >= 0 ? 1 : -1;
    return { x: (s.x + w.x) / 2 + nx * out * flip, y: (s.y + w.y) / 2 + ny * out * flip };
  }

  /** Where the hand has to be so that the palm (a bit past the wrist) lands on a target. */
  function wristFor(shoulder, target) {
    const dx = target.x - shoulder.x, dy = target.y - shoulder.y;
    const d = Math.hypot(dx, dy);
    const reach = Math.min(d - 0.13, ARM * 2 * 0.98);
    return { x: shoulder.x + (dx / d) * reach, y: shoulder.y + (dy / d) * reach };
  }

  /**
   * The body at time t. notes: the round's bubbles; o.beat: seconds a beat; o.boss: swing wildly;
   * o.clapAt: a time to clap; o.late: seconds of slowness; o.skip(note): moves to leave out.
   */
  function pose(t, notes, o) {
    const beat = o.beat || 0.6;
    const late = o.late || 0;
    const groove = Math.sin((t / beat) * Math.PI * 2);
    const sway = Math.sin((t / beat) * Math.PI) * 0.05;
    let lift = Math.max(0, groove) * 0.035;
    let squat = 0;
    const wrist = {};
    for (const [k, side] of [['L', -1], ['R', 1]]) {
      const sh = { x: side * 0.4, y: 0 };
      let w = { x: side * (0.62 + 0.05 * groove), y: 0.72 + 0.07 * Math.sin((t / beat) * Math.PI * 2 + side) };
      let bestK = 0;
      for (const n of notes) {
        if (n.kind !== 'hand' || n.lane[1] !== k || (o.skip && o.skip(n))) continue;
        const d = t - (n.t + late);
        if (d < -0.34 || d > 0.34) continue;
        const go = d < 0 ? smooth(1 + d / 0.3) : smooth(1 - (d - 0.06) / 0.26);
        if (go <= bestK) continue;
        bestK = go;
        const home = { x: side * 0.6, y: 0.5 };
        const to = wristFor(sh, M.PADS[n.lane]);
        w = { x: mix(home.x, to.x, go), y: mix(home.y, to.y, go) };
      }
      if (o.boss) {
        const a = (t * 2.4 + (side > 0 ? 0.25 : 0)) * Math.PI * 2;
        w = { x: side * (0.75 + 0.35 * Math.cos(a)), y: -0.25 + 0.75 * Math.sin(a) };
      }
      if (o.handsUp) w = { x: side * (0.62 + 0.06 * groove), y: -1.12 };
      if (o.clapAt !== undefined) {
        const d = t - o.clapAt;
        if (d > -0.5 && d < 0.35) {
          const open = d < 0 ? smooth(-d / 0.28) : smooth(d / 0.25);
          w = { x: side * mix(0.06, 1.15, open), y: mix(0.1, -0.1, open) };
        }
      }
      wrist[k] = w;
    }
    for (const n of notes) {
      if (o.skip && o.skip(n)) continue;
      const d = t - (n.t + late);
      if (n.kind === 'jump') {
        if (d > -0.42 && d < -0.2) squat = Math.max(squat, 0.16 * Math.sin(((d + 0.42) / 0.22) * Math.PI));
        const a = (d + 0.2) / 0.5;
        if (a > 0 && a < 1) lift += 0.5 * 4 * a * (1 - a);
      }
      if (n.kind === 'duck' && d > -0.5 && d < 0.55) squat = Math.max(squat, 0.72 * (d < 0 ? smooth(1 + d / 0.42) : smooth(1 - (d - 0.18) / 0.36)));
    }
    const up = { x: sway, y: -lift + squat };
    const at = (x, y) => ({ x: x + up.x, y: y + up.y, score: 0.9 });
    const L = { x: -0.4, y: 0 }, R = { x: 0.4, y: 0 };
    const eL = elbow(L, wrist.L, -1), eR = elbow(R, wrist.R, 1);
    const foot = 2.55 - lift;
    const knee = (side) => ({ x: side * (0.27 + squat * 0.45) + sway * 0.4, y: mix(1.78, 1.86, squat) - lift, score: 0.8 });
    const pts = [
      at(0, -0.6), at(-0.09, -0.69), at(0.09, -0.69), at(-0.2, -0.64), at(0.2, -0.64),
      at(L.x, L.y), at(R.x, R.y), at(eL.x, eL.y), at(eR.x, eR.y),
      at(wrist.L.x, wrist.L.y), at(wrist.R.x, wrist.R.y),
      at(-0.24, 1), at(0.24, 1), knee(-1), knee(1),
      { x: -0.3, y: foot, score: 0.7 }, { x: 0.3, y: foot, score: 0.7 },
    ];
    return pts;
  }
  /** The same body placed in a picture: middle of the shoulders at (x, y), torso u long. */
  const place = (pts, x, y, u) => pts.map((p) => ({ x: x + p.x * u, y: y + p.y * u, score: p.score }));

  root.FizzDancer = { pose, place };
})(typeof window !== 'undefined' ? window : globalThis);
