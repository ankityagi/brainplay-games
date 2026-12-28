/* Run Hop Bop: turns body points into the hero's moves (how fast the child jogs on the spot, a real jump,
   a punch). Everything is measured in "torsos" (shoulder to hip = 1) and against the child's own way of
   standing, so it works the same for small and tall. No drawing, no camera: tests feed it made-up bodies.

   Steps: the only thing looked at is how much higher one leg is than the other. That goes left, right,
   left, right when somebody jogs, and stays flat when the whole body bobs, bends, sways or jumps.
   Jumps: the body goes up and BOTH feet go up with it. Jogging always leaves one foot near the floor.
   Punches: the elbow leaves the ribs and comes up to the shoulder (a fist that comes straight at the camera
   hardly moves in the picture). Arms swing while jogging too, so a running child has to show a clear, full
   punch. */
(function (root) {
  'use strict';
  const SURE = 0.2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const ease = (dt, tau) => 1 - Math.exp(-dt / tau);

  /** How big a torso may be in the camera picture (1 = the picture's height): to start, in play, and at most. The feet have to show too. */
  const NEAR = { start: 0.235, nudge: 0.255, stop: 0.29 };
  const STEP = { least: 0.075, share: 0.34, memory: 2.6, first: 0.95 };
  const JUMP = { body: 0.17, foot: 0.1, speed: 0.6, rest: 0.18 };
  const ARM = { upper: 0.62, fore: 0.6 };
  const PUNCH = { out: 0.5, home: 0.28, rest: 0.24 };

  const newArm = () => ({ out: 0, ready: false, firedAt: -9, seen: false, x: 0, y: 0, up: 0, looks: [] });
  function createBody() {
    return {
      seen: false, lostFor: 0, lastT: null, unit: 0, size: 0, anchor: null, hipsSeen: false, feetSeen: false, kneesSeen: false, raw: null, down: { x: 0, y: 1 },
      trail: [], base: null, rise: 0, riseV: 0, low: 0, bob: 0, inAir: false, jumpT: -9, landT: -9,
      tilt: 0, swing: 0, side: '', steps: [], cadence: 0, stepT: -9,
      arms: { L: newArm(), R: newArm() }, events: [],
    };
  }

  /**
   * The model sometimes takes a child's front for their back and trades left for right. Players face the
   * screen, so shoulders, elbows and hips go back to their own sides, each hand to its nearer elbow, and
   * each knee and foot to where that knee and foot just were (feet can cross for a moment).
   */
  function facing(pts, was) {
    const out = pts.slice();
    const swap = (i) => { [out[i], out[i + 1]] = [out[i + 1], out[i]]; };
    for (const i of [1, 3, 5, 11]) if (out[i].x > out[i + 1].x) swap(i);
    const gap = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
    if (gap(out[7], out[5]) + gap(out[8], out[6]) > gap(out[8], out[5]) + gap(out[7], out[6])) swap(7);
    if (gap(out[9], out[7]) + gap(out[10], out[8]) > gap(out[10], out[7]) + gap(out[9], out[8])) swap(9);
    const wide = Math.abs(out[5].x - out[6].x) || 1;
    for (const i of [13, 15]) {
      const apart = (out[i + 1].x - out[i].x) / wide;
      if (Math.abs(apart) > 0.22 || !was) { if (apart < 0) swap(i); } else if (Math.abs(out[i].x - was[i].x) + Math.abs(out[i + 1].x - was[i + 1].x) > Math.abs(out[i + 1].x - was[i].x) + Math.abs(out[i].x - was[i + 1].x) + 0.05 * wide) swap(i);
    }
    return out;
  }

  /** The value that `q` (0 to 1) of the numbers lie under. */
  function share(list, k, q) {
    const v = [];
    for (const p of list) if (p[k] !== null) v.push(p[k]);
    if (!v.length) return null;
    v.sort((p, r) => p - r);
    return v[Math.min(v.length - 1, Math.floor(q * v.length))];
  }

  // ---- arms (as in Paws Up) --------------------------------------------------------------------
  /** How an arm looks: how far the elbow and the hand hang under the shoulder, and how much of the arm points at the camera. */
  function look(s, e, w, unit, down) {
    const under = (p) => ((p.x - s.x) * down.x + (p.y - s.y) * down.y) / unit;
    const upper = Math.hypot(e.x - s.x, e.y - s.y) / unit, fore = Math.hypot(w.x - e.x, w.y - e.y) / unit;
    const u = Math.sqrt(Math.max(0, ARM.upper ** 2 - upper ** 2));
    return { elbow: under(e), hand: under(w), upper: u, deep: u + Math.sqrt(Math.max(0, ARM.fore ** 2 - fore ** 2)) };
  }
  /** 0 for an arm that is where this child usually holds it, about 1 for one punched out at the camera. */
  function reach(now, rest) {
    if (now.hand < -0.85) return 0; // up in the air
    const lift = clamp((rest.elbow - now.elbow) / 0.2, 0, 1.3), rise = clamp((rest.hand - now.hand) / 0.28, 0, 1), deep = clamp((now.deep - rest.deep) / 0.3, 0, 1);
    const out = lift < 0.3 ? 0 : lift * 0.5 + rise * 0.25 + deep * 0.25;
    if (rest.hand < 0.55) return out;
    // arms that hang down: the hand comes up a long way, and the upper arm points at the camera
    return Math.max(out, clamp((0.45 - now.hand) / 0.25, 0, 1) * clamp((now.upper - 0.3) / 0.14, 0, 1));
  }
  function moveArm(b, side, s, e, w, t, dt) {
    const a = b.arms[side];
    a.seen = e.score > 0.12 && s.score > SURE;
    if (!a.seen) return;
    const now = look(s, e, w, b.unit, b.down);
    now.t = t;
    a.looks.push(now);
    while (a.looks.length > 1 && t - a.looks[0].t > 2.5) a.looks.shift();
    const rest = { elbow: Math.max(0.3, share(a.looks, 'elbow', 0.65)), hand: share(a.looks, 'hand', 0.65), deep: share(a.looks, 'deep', 0.35) };
    const was = a.out;
    a.out = reach(now, rest);
    // legs still going (or only just stopped): the whole arm has to point at the camera with the hand up, which a jogging arm never does
    const busy = t - b.stepT < 0.55;
    if (a.busy && !busy) { a.looks = [now]; a.ready = false; } // from jogging to standing: learn afresh how the arms are held
    a.busy = busy;
    if (busy) a.out = Math.max(0, Math.min((0.52 - now.elbow) / 0.12, (now.deep - 0.7) / 0.22, (0.52 - now.hand) / 0.14, 1));
    a.x = (w.x - b.anchor.x) / b.unit;
    a.y = (w.y - b.anchor.y) / b.unit;
    if (a.out < PUNCH.home) a.ready = true;
    // on a quick camera a real punch takes more than one picture to go out: a lone odd picture is a mistake
    const odd = dt < 0.05 && was < 0.2 && e.score < 0.35;
    // arms fly up in a jump: that is no punch
    const flying = b.inAir || t - b.landT < 0.3 || b.riseV > 1.6 || b.rise > 0.15 || b.rise < -0.24;
    if (a.ready && !odd && !flying && a.out > PUNCH.out && t - a.firedAt > PUNCH.rest) {
      a.ready = false;
      a.firedAt = t;
      b.events.push({ type: 'punch', hand: side, t });
    } else if (flying) a.ready = false;
  }

  // ---- legs -------------------------------------------------------------------------------------
  function moveLegs(b, pts, S, H, t, dt) {
    const [kL, kR, aL, aR] = [pts[13], pts[14], pts[15], pts[16]], U = b.unit;
    b.kneesSeen = kL.score > SURE && kR.score > SURE;
    b.feetSeen = aL.score > SURE && aR.score > SURE;
    const mark = {
      t, body: (S.y + H.y) / 2, air: b.inAir,
      kL: b.kneesSeen ? kL.y : null, kR: b.kneesSeen ? kR.y : null, aL: b.feetSeen ? aL.y : null, aR: b.feetSeen ? aR.y : null,
      gap: b.feetSeen ? (aR.y - aL.y) / U + (b.kneesSeen ? 0.5 * (kR.y - kL.y) / U : 0) : b.kneesSeen ? 1.7 * (kR.y - kL.y) / U : null, // above 0: the left leg is higher
    };
    b.trail.push(mark);
    while (b.trail.length > 1 && t - b.trail[0].t > STEP.memory) b.trail.shift();
    const down = b.trail.filter((m) => !m.air), use = down.length > 4 ? down : b.trail;

    // where the body, the knees and the feet are when this child stands
    const base = { body: share(use, 'body', 0.6), kL: share(use, 'kL', 0.8), kR: share(use, 'kR', 0.8), aL: share(use, 'aL', 0.8), aR: share(use, 'aR', 0.8) };
    b.base = base;
    const up = (k) => (mark[k] === null || base[k] === null ? null : (base[k] - mark[k]) / U);
    const rise = up('body');
    b.riseV = b.riseV * 0.35 + ((rise - b.rise) / dt) * 0.65;
    b.rise = rise;
    const feet = Math.min(up('aL') ?? 9, up('aR') ?? 9), knees = Math.min(up('kL') ?? 9, up('kR') ?? 9);
    b.low = feet < 9 ? (knees < 9 ? Math.max(feet, Math.min(knees, feet + 0.06)) : feet) : knees < 9 ? knees * 0.8 : rise * 0.5;
    // how much this child bobs while jogging: a jump has to beat that
    if (!b.inAir && t - b.landT > 0.35 && t - b.stepT < 0.6) b.bob += (Math.max(0, rise) * 2 - b.bob) * ease(dt, 0.8);
    else if (!b.inAir) b.bob *= 1 - ease(dt, 1.2);
    const need = JUMP.body + clamp(b.bob * 0.45, 0, 0.08);
    if (!b.inAir) {
      if (rise > need && b.low > JUMP.foot && b.riseV > JUMP.speed && t - b.landT > JUMP.rest) {
        b.inAir = true;
        b.jumpT = t;
        mark.air = true;
        b.events.push({ type: 'jump', t, high: rise });
      }
    } else if ((b.low < 0.05 && rise < need) || t - b.jumpT > 1) {
      b.inAir = false;
      b.landT = t;
      b.events.push({ type: 'land', t });
    }

    // steps
    if (mark.gap !== null) {
      const even = share(use, 'gap', 0.5) ?? 0, hi = share(use, 'gap', 0.9) ?? 0, lo = share(use, 'gap', 0.1) ?? 0;
      // someone who stands with one foot forward is not in the middle: trust the middle only once both sides showed
      b.tilt = hi - lo > 0.16 ? (hi + lo) / 2 : even;
      const wide = (hi - lo) / 2;
      b.swing = mark.gap - b.tilt;
      const need = Math.max(STEP.least, wide * STEP.share);
      const side = b.swing > need ? 'L' : b.swing < -need ? 'R' : '';
      if (side && side !== b.side && !b.inAir && t - b.landT > 0.08) {
        b.side = side;
        b.stepT = t;
        b.steps.push(t);
        if (b.steps.length > 5) b.steps.shift();
        b.events.push({ type: 'step', side, t });
      }
    }
    pace(b, t);
  }

  /** Steps a second right now: 0 until two steps came close together, and 0 again soon after the last one. */
  function pace(b, t) {
    const s = b.steps, n = s.length;
    if (n < 2 || s[n - 1] - s[n - 2] > STEP.first) { b.cadence = 0; return; }
    let from = n - 2;
    while (from > 0 && s[from] - s[from - 1] < STEP.first * 0.8 && n - from < 4) from--;
    const each = (s[n - 1] - s[from]) / (n - 1 - from), since = t - s[n - 1];
    b.cadence = since > Math.max(0.36, each * 1.6) ? 0 : 1 / Math.max(each, since * 0.75, 0.1);
  }

  /** Takes the 17 points of one picture (already mirrored, any pixel size) seen at time t. */
  function update(b, seen, t) {
    const pts = facing(seen, b.raw);
    const dt = b.lastT === null ? 0.033 : clamp(t - b.lastT, 0.001, 0.25);
    b.lastT = t;
    const sL = pts[5], sR = pts[6], hL = pts[11], hR = pts[12];
    if (!(sL.score > SURE && sR.score > SURE)) {
      b.lostFor += dt;
      if (b.lostFor > 0.5) { b.seen = false; b.cadence = 0; b.inAir = false; }
      b.arms.L.seen = b.arms.R.seen = false;
      return b;
    }
    b.raw = pts;
    const S = mid(sL, sR);
    b.hipsSeen = hL.score > SURE && hR.score > SURE;
    const width = Math.abs(sL.x - sR.x);
    let size = width * 1.55;
    if (b.hipsSeen) { const H = mid(hL, hR); size = Math.hypot(S.x - H.x, S.y - H.y); } else if (b.unit) size = Math.max(size, b.unit);
    size = Math.max(size, width * 0.95);
    if (!b.seen || !b.unit || b.lostFor > 1.5) {
      Object.assign(b, { unit: size, size, anchor: { x: S.x, y: S.y }, seen: true, arms: { L: newArm(), R: newArm() }, trail: [], steps: [], cadence: 0, side: '', inAir: false, rise: 0, riseV: 0, bob: 0 });
    }
    b.lostFor = 0;
    b.size += (size - b.size) * ease(dt, 0.3);
    if (b.hipsSeen && !b.inAir) b.unit += (size - b.unit) * ease(dt, size < b.unit ? 1.6 : 0.6); // bending forward looks like a shorter body
    b.anchor.x += (S.x - b.anchor.x) * ease(dt, 0.12);
    b.anchor.y += (S.y - b.anchor.y) * ease(dt, 0.12);
    const H = b.hipsSeen ? mid(hL, hR) : { x: S.x, y: S.y + b.unit }, long = Math.hypot(H.x - S.x, H.y - S.y) || 1;
    b.down = { x: (H.x - S.x) / long, y: (H.y - S.y) / long };

    moveLegs(b, pts, S, H, t, dt);
    moveArm(b, 'L', sL, pts[7], pts[9], t, dt);
    moveArm(b, 'R', sR, pts[8], pts[10], t, dt);
    // one hand held up over the head
    for (const [k, i] of [['L', 9], ['R', 10]]) {
      const on = !b.inAir && pts[i].score > SURE && (pts[i].y - S.y) / b.unit < -0.75;
      b.arms[k].up = on ? b.arms[k].up + dt : Math.max(0, b.arms[k].up - dt * 2);
    }
    return b;
  }

  function takeEvents(b) {
    const e = b.events;
    b.events = [];
    return e;
  }

  /**
   * Is the child standing in a good spot? view is the camera's picture, tall its height. Answers 'nobody',
   * 'back', 'closer', 'left', 'right' (the way to step on the screen), 'higher' or 'feet' (the way to tip
   * the camera) or 'good'.
   */
  function spot(b, view, tall) {
    if (!b.seen || !b.unit) return 'nobody';
    const U = b.unit, h = view.y1 - view.y0;
    if (Math.max(U, b.size) > NEAR.start * tall || !b.hipsSeen) return 'back';
    if (U < 0.075 * h) return 'closer';
    if (b.anchor.x - 1.2 * U < view.x0) return 'right';
    if (b.anchor.x + 1.2 * U > view.x1) return 'left';
    if (b.anchor.y - 1.15 * U < view.y0) return 'higher'; // room to jump
    const foot = Math.max(b.raw[15].y, b.raw[16].y);
    if (!b.feetSeen || foot > view.y1 - 0.02 * h) return 'feet';
    return 'good';
  }
  /** 0 when far enough back, 1 when it is time for a nudge, 2 when the game has to wait. */
  function tooNear(b, tall) {
    if (!b.seen) return 0;
    return b.size > NEAR.stop * tall ? 2 : b.size > NEAR.nudge * tall ? 1 : 0;
  }
  /** Is the child about to walk out of the picture? Answers the way back. */
  function leaving(b, view) {
    if (!b.seen) return '';
    if (b.anchor.x - view.x0 < 0.85 * b.unit) return 'right';
    if (view.x1 - b.anchor.x < 0.85 * b.unit) return 'left';
    return '';
  }
  /** The part of the picture beside the child (side -1 or 1), where nobody should be. null when there is none. */
  function beside(b, side, w) {
    if (!b.seen || !b.unit) return null;
    const edge = b.anchor.x + side * 1.35 * b.unit;
    const from = side < 0 ? Math.max(0, edge - 2.6 * b.unit) : edge, to = side < 0 ? edge : Math.min(w, edge + 2.6 * b.unit);
    return to - from > 0.9 * b.unit ? { from, to } : null;
  }
  /** Is that a second person, about as far from the camera as the child? pts: what was found beside the child. */
  function someone(pts, b) {
    const sure = [0, 5, 6, 11, 12].map((i) => pts[i].score);
    if (Math.min(...sure) < 0.3 || sure.reduce((n, v) => n + v, 0) / 5 < 0.5) return false;
    const S = mid(pts[5], pts[6]), H = mid(pts[11], pts[12]), long = Math.hypot(S.x - H.x, S.y - H.y) / b.unit;
    return H.y > S.y && pts[0].y < S.y && long > 0.55 && long < 1.8;
  }

  root.BopMoves = { SURE, NEAR, STEP, JUMP, PUNCH, createBody, update, takeEvents, pace, spot, tooNear, leaving, beside, someone, facing };
})(typeof window !== 'undefined' ? window : globalThis);
