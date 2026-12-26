/* Paws Up: turns body points into boxing (a punch, a duck, a lean to the side).
   Everything is measured in "torsos" (shoulder to hip = 1) and against the child's own way of standing,
   so a small child has no farther to duck than a tall one. No drawing, no camera: tests feed it made-up
   bodies.

   What the camera can and can't see: a fist that comes straight at it hardly moves in the picture, so
   fists alone tell nothing. But to punch, the elbow has to leave the ribs and come up to the shoulder,
   and the forearm looks shorter. Those two together are the punch, whatever its kind. How hard it was
   can't be seen, so the game never asks. Ducks and leans are plain to see. */
(function (root) {
  'use strict';
  const SURE = 0.2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const ease = (dt, tau) => 1 - Math.exp(-dt / tau);

  /** How big a torso may be in the camera picture (1 = the picture's height): to start, in play, and at most. */
  const NEAR = { start: 0.25, nudge: 0.275, stop: 0.31 };
  /** How long an arm looks in the picture when it lies flat across it. */
  const ARM = { upper: 0.62, fore: 0.6 };
  /** How far out an arm has to go to be a punch, how far back before it can punch again, and the shortest time between two. */
  const PUNCH = { out: 0.5, home: 0.28, rest: 0.26 };
  /** How far the head has to go, in torsos, for a duck and for a lean. */
  const DODGE = { duck: 0.36, lean: 0.38 };
  const STAND = { duck: 4, lean: 3 }; // seconds of standing that make up "where they usually are"

  const newArm = () => ({ out: 0, ready: false, firedAt: -9, seen: false, x: 0, y: 0, up: 0, looks: [] });
  function createBody() {
    return {
      seen: false, lostFor: 0, lastT: null, unit: 0, size: 0, anchor: null, hipsSeen: false, raw: null, down: { x: 0, y: 1 },
      arms: { L: newArm(), R: newArm() }, heads: [], stand: null, duck: 0, lean: 0, still: 0, dodgedAt: -9, events: [],
    };
  }

  /**
   * The model sometimes takes a child's front for their back and trades left for right. Players face
   * the screen, so shoulders, elbows and hips go back to their own sides, and each hand to its nearer elbow.
   */
  function facing(pts) {
    const out = pts.slice();
    const swap = (i) => { [out[i], out[i + 1]] = [out[i + 1], out[i]]; };
    for (const i of [1, 3, 5, 11, 13, 15]) if (out[i].x > out[i + 1].x) swap(i);
    const gap = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
    const { 5: sL, 6: sR } = out;
    if (gap(out[7], sL) + gap(out[8], sR) > gap(out[8], sL) + gap(out[7], sR)) swap(7);
    if (gap(out[9], out[7]) + gap(out[10], out[8]) > gap(out[10], out[7]) + gap(out[9], out[8])) swap(9);
    return out;
  }

  /** The value that `q` (0 to 1) of the numbers lie under. */
  function share(list, k, q) {
    const v = list.map((p) => p[k]).sort((p, r) => p - r);
    return v[Math.min(v.length - 1, Math.floor(q * v.length))];
  }

  /** How an arm looks: how far the elbow and the hand hang under the shoulder, and how much of the arm points at the camera. */
  function look(s, e, w, unit, down) {
    const under = (p) => ((p.x - s.x) * down.x + (p.y - s.y) * down.y) / unit; // along the body, so a lean changes nothing
    const upper = Math.hypot(e.x - s.x, e.y - s.y) / unit, fore = Math.hypot(w.x - e.x, w.y - e.y) / unit;
    return {
      elbow: under(e), hand: under(w), upper: Math.sqrt(Math.max(0, ARM.upper ** 2 - upper ** 2)),
      deep: Math.sqrt(Math.max(0, ARM.upper ** 2 - upper ** 2)) + Math.sqrt(Math.max(0, ARM.fore ** 2 - fore ** 2)),
    };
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
    a.x = (w.x - b.anchor.x) / b.unit;
    a.y = (w.y - b.anchor.y) / b.unit;
    if (a.out < PUNCH.home) a.ready = true;
    // on a quick camera a real punch takes more than one picture to go out: a lone odd picture is a mistake
    const odd = dt < 0.05 && was < 0.2 && e.score < 0.35;
    // while dodging the whole body moves, so only a clear punch counts
    const need = t - b.dodgedAt < 0.3 ? 0.78 : PUNCH.out;
    if (a.ready && !odd && a.out > need && t - a.firedAt > PUNCH.rest) {
      a.ready = false;
      a.firedAt = t;
      b.events.push({ type: 'punch', hand: side, t });
    }
  }

  /** Takes the 17 points of one picture (already mirrored, any pixel size) seen at time t. */
  function update(b, seen, t) {
    const pts = facing(seen);
    const dt = b.lastT === null ? 0.033 : clamp(t - b.lastT, 0.001, 0.25);
    b.lastT = t;
    b.raw = pts;
    const sL = pts[5], sR = pts[6], hL = pts[11], hR = pts[12];
    if (!(sL.score > SURE && sR.score > SURE)) {
      b.lostFor += dt;
      if (b.lostFor > 0.5) { b.seen = false; b.duck = b.lean = 0; b.heads = []; }
      b.arms.L.seen = b.arms.R.seen = false;
      return b;
    }
    const S = mid(sL, sR);
    b.hipsSeen = hL.score > SURE && hR.score > SURE;
    const width = Math.abs(sL.x - sR.x);
    let size = width * 1.55;
    if (b.hipsSeen) { const H = mid(hL, hR); size = Math.hypot(S.x - H.x, S.y - H.y); } else if (b.unit) size = Math.max(size, b.unit);
    size = Math.max(size, width * 0.95);
    if (!b.seen || !b.unit || b.lostFor > 1.5) Object.assign(b, { unit: size, size, anchor: { x: S.x, y: S.y }, seen: true, arms: { L: newArm(), R: newArm() }, heads: [] });
    b.lostFor = 0;
    b.size += (size - b.size) * ease(dt, 0.25);
    if (b.hipsSeen) b.unit += (size - b.unit) * ease(dt, size < b.unit ? 1.6 : 0.6); // bending forward looks like a shorter body
    b.anchor.x += (S.x - b.anchor.x) * ease(dt, 0.12);
    b.anchor.y += (S.y - b.anchor.y) * ease(dt, 0.12);

    // which way the body hangs, from the shoulders to the hips
    const H = b.hipsSeen ? mid(hL, hR) : { x: S.x, y: S.y + 1 }, long = Math.hypot(H.x - S.x, H.y - S.y) || 1;
    b.down = { x: (H.x - S.x) / long, y: (H.y - S.y) / long };

    // where the head is, against where it usually is
    const nose = pts[0].score > SURE ? pts[0] : { x: S.x, y: S.y - 0.62 * b.unit };
    const head = { t, x: nose.x * 0.7 + S.x * 0.3, y: nose.y * 0.5 + (S.y - 0.62 * b.unit) * 0.5 };
    b.heads.push(head);
    while (b.heads.length > 1 && t - b.heads[0].t > STAND.duck) b.heads.shift();
    const late = b.heads.filter((p) => t - p.t <= STAND.lean);
    b.stand = { x: share(late, 'x', 0.5), y: share(b.heads, 'y', 0.35) };
    b.duck = (head.y - b.stand.y) / b.unit;
    b.lean = (head.x - b.stand.x) / b.unit;
    if (Math.max(Math.abs(b.lean) / DODGE.lean, b.duck / DODGE.duck) > 0.6) b.dodgedAt = t;
    b.still = Math.abs(b.duck) < 0.15 && Math.abs(b.lean) < 0.15 ? b.still + dt : 0;

    moveArm(b, 'L', sL, pts[7], pts[9], t, dt);
    moveArm(b, 'R', sR, pts[8], pts[10], t, dt);
    // one hand held up over the head
    for (const [k, i] of [['L', 9], ['R', 10]]) {
      const on = pts[i].score > SURE && (pts[i].y - S.y) / b.unit < -0.75;
      b.arms[k].up = on ? b.arms[k].up + dt : Math.max(0, b.arms[k].up - dt * 2);
    }
    return b;
  }

  function takeEvents(b) {
    const e = b.events;
    b.events = [];
    return e;
  }
  /** What the child is doing about a punch right now: how far down (1 = a full duck) and to which side (-1 to 1 and beyond). */
  const dodge = (b) => ({ duck: b.seen ? b.duck / DODGE.duck : 0, lean: b.seen ? b.lean / DODGE.lean : 0 });

  /**
   * Is the child standing in a good spot? view is the part of the picture that shows. Answers 'nobody',
   * 'back', 'closer', 'left', 'right' (the way to step on the screen), 'lower' or 'higher' (the way to
   * tip the camera) or 'good'.
   */
  function spot(b, view, tall) {
    if (!b.seen || !b.unit) return 'nobody';
    const U = b.unit;
    const side = 1.3, h = view.y1 - view.y0, w = view.x1 - view.x0;
    if (Math.max(U, b.size) > NEAR.start * tall || U * side * 2 > w || !b.hipsSeen) return 'back';
    if (U < 0.08 * h) return 'closer';
    if (b.anchor.x - side * U < view.x0) return 'right';
    if (b.anchor.x + side * U > view.x1) return 'left';
    if (b.anchor.y - 1.1 * U < view.y0) return 'higher';
    if (b.anchor.y + 1.35 * U > view.y1) return 'lower'; // room to duck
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
    if (b.stand.x - view.x0 < 0.85 * b.unit) return 'right';
    if (view.x1 - b.stand.x < 0.85 * b.unit) return 'left';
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

  root.PawsMoves = { SURE, NEAR, PUNCH, DODGE, createBody, update, takeEvents, dodge, spot, tooNear, leaving, beside, someone, facing };
})(typeof window !== 'undefined' ? window : globalThis);
