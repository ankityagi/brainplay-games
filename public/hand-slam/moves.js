/* Hand Slam: turns body points into tennis moves (where the hands are, a swing, a raised hand).
   Everything is measured in "torsos" (shoulder to hip = 1), so a small child and a tall one have as
   far to swing, near or far. No drawing, no camera: tests feed it made-up bodies.

   What the camera can and can't do: a fast hand is followed well while it is out to the side, and gets
   mixed up with the other hand once it crosses the chest or the face. So a swing is decided on its
   first half, by whichever hand is moving, and nothing is read from the follow-through. */
(function (root) {
  'use strict';
  const SURE = 0.22;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const ease = (dt, tau) => 1 - Math.exp(-dt / tau);

  /** How big a torso may be in the camera picture (1 = the picture's height): to start, in play, and at most. */
  const NEAR = { start: 0.25, nudge: 0.275, stop: 0.31 };
  /** A swing: how fast (torsos a second), how far (torsos), and how long the arm rests before the next one. */
  const SWING = { fast: 3.4, far: 0.42, rest: 0.42, memory: 0.3 };
  /** A swing is felt as "now" a little after it has begun. */
  const FELT = 0.07;

  const newHand = () => ({ x: 0, y: 0, vx: 0, vy: 0, speed: 0, t: -9, seen: false, trail: [], peak: 0 });
  function createBody() {
    return {
      seen: false, lostFor: 0, lastT: null, unit: 0, size: 0, anchor: null, hipsSeen: false,
      hands: { L: newHand(), R: newHand() }, raw: null, up: { L: 0, R: 0 }, swungAt: -9, swung: null, events: [],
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

  function moveHand(b, side, wrist, elbow, t) {
    const h = b.hands[side];
    h.seen = wrist.score > SURE;
    if (!h.seen) { h.speed *= 0.6; return; }
    // the palm is a little further out than the wrist
    let x = wrist.x, y = wrist.y;
    if (elbow.score > SURE) { x += (wrist.x - elbow.x) * 0.3; y += (wrist.y - elbow.y) * 0.3; }
    x = (x - b.anchor.x) / b.unit;
    y = (y - b.anchor.y) / b.unit;
    const since = t - h.t;
    if (since > 0.4) { h.trail = []; h.speed = 0; } else {
      h.vx = (x - h.x) / Math.max(0.008, since);
      h.vy = (y - h.y) / Math.max(0.008, since);
      h.speed = Math.hypot(h.vx, h.vy);
    }
    h.x = x; h.y = y; h.t = t;
    h.trail.push({ x, y, t });
    while (h.trail.length > 1 && t - h.trail[0].t > SWING.memory + 0.12) h.trail.shift();
  }

  /**
   * Has this hand just begun a swing? Goes back along its trail for as long as it moved fast and in
   * one direction, and answers when it had covered SWING.far. A hand that only jumped across to the
   * other hand's place (the model mixing them up) doesn't count.
   */
  function findSwing(b, side) {
    const h = b.hands[side], o = b.hands[side === 'L' ? 'R' : 'L'];
    const tr = h.trail;
    const n = tr.length - 1;
    if (!h.seen || n < 1) return null;
    const end = tr[n];
    let i = n, dx = 0, dy = 0, peak = 0;
    while (i > 0) {
      const p = tr[i - 1], q = tr[i];
      const sx = q.x - p.x, sy = q.y - p.y, step = Math.hypot(sx, sy);
      const v = step / Math.max(0.008, q.t - p.t);
      if (v < SWING.fast || end.t - p.t > SWING.memory + 0.02) break;
      if (dx * sx + dy * sy < 0) break; // turned round: that was the wind-up
      dx += sx; dy += sy;
      peak = Math.max(peak, v);
      i--;
    }
    const far = Math.hypot(dx, dy);
    if (far < SWING.far || peak > 34) return null;
    const from = tr[i];
    // landed on top of the other hand's last place in one jump: the two were mixed up
    if (n - i === 1 && end.t - o.t < 0.2 && Math.hypot(end.x - o.x, end.y - o.y) < 0.22) return null;
    // the moment it had come far enough, between two pictures
    let went = 0, at = end.t;
    for (let k = i + 1; k <= n; k++) {
      const step = Math.hypot(tr[k].x - tr[k - 1].x, tr[k].y - tr[k - 1].y);
      if (went + step >= SWING.far) { at = tr[k - 1].t + (tr[k].t - tr[k - 1].t) * ((SWING.far - went) / step); break; }
      went += step;
    }
    return { type: 'swing', hand: side, t: at + FELT, from: { x: from.x, y: from.y }, dx: dx / far, dy: dy / far, speed: peak };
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
      if (b.lostFor > 0.5) { b.seen = false; b.up.L = b.up.R = 0; }
      b.hands.L.seen = b.hands.R.seen = false;
      return b;
    }
    const S = mid(sL, sR);
    b.hipsSeen = hL.score > SURE && hR.score > SURE;
    const width = Math.abs(sL.x - sR.x);
    let size = width * 1.55;
    if (b.hipsSeen) { const H = mid(hL, hR); size = Math.hypot(S.x - H.x, S.y - H.y); } else if (b.unit) size = Math.max(size, b.unit);
    size = Math.max(size, width * 0.95);
    if (!b.seen || !b.unit || b.lostFor > 1.5) Object.assign(b, { unit: size, size, anchor: { x: S.x, y: S.y }, seen: true, hands: { L: newHand(), R: newHand() } });
    b.lostFor = 0;
    b.size += (size - b.size) * ease(dt, 0.25);
    // the body turns and leans with a swing; the yardstick stays calm
    if (b.hipsSeen) b.unit += (size - b.unit) * ease(dt, 0.9);
    b.anchor.x += (S.x - b.anchor.x) * ease(dt, 0.18);
    b.anchor.y += (S.y - b.anchor.y) * ease(dt, 0.3);

    moveHand(b, 'L', pts[9], pts[7], t);
    moveHand(b, 'R', pts[10], pts[8], t);
    // the wind-up is a quick move too, so a move the other way may follow it at once
    const fresh = (e) => e && (t - b.swungAt > SWING.rest || (t - b.swungAt > 0.1 && e.dx * b.swung.dx + e.dy * b.swung.dy < -0.2));
    const found = [findSwing(b, 'L'), findSwing(b, 'R')].filter(fresh).sort((p, q) => q.speed - p.speed)[0];
    if (found) { b.swungAt = t; b.swung = found; b.events.push(found); }
    // one hand held up over the head and the other one down: that is the racquet hand
    for (const [k, o] of [['L', 'R'], ['R', 'L']]) {
      const h = b.hands[k], q = b.hands[o];
      const on = h.seen && h.y < -0.6 && h.speed < 3 && !(q.seen && q.y < -0.2);
      b.up[k] = on ? b.up[k] + dt : Math.max(0, b.up[k] - dt * 2);
    }
    return b;
  }

  function takeEvents(b) {
    const e = b.events;
    b.events = [];
    return e;
  }

  /**
   * Is the child standing in a good spot? view is the part of the picture that shows. Answers 'nobody',
   * 'back', 'closer', 'left', 'right' (the way to step on the screen), 'lower' or 'higher' (the way to
   * tip the camera) or 'good'.
   */
  function spot(b, view, tall) {
    if (!b.seen || !b.unit) return 'nobody';
    const U = b.unit;
    const side = 1.55, h = view.y1 - view.y0, w = view.x1 - view.x0;
    const left = b.anchor.x - side * U, right = b.anchor.x + side * U;
    if (Math.max(U, b.size) > NEAR.start * tall || U * side * 2 > w || !b.hipsSeen) return 'back';
    if (U < 0.08 * h) return 'closer';
    if (left < view.x0 - 0.15 * U) return 'right';
    if (right > view.x1 + 0.15 * U) return 'left';
    if (b.anchor.y - 1.3 * U < view.y0) return 'higher';
    if (b.anchor.y + 1.25 * U > view.y1) return 'lower';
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
    if (b.anchor.x - view.x0 < 0.75 * b.unit) return 'right';
    if (view.x1 - b.anchor.x < 0.75 * b.unit) return 'left';
    return '';
  }

  root.SlamMoves = { SURE, NEAR, SWING, createBody, update, takeEvents, spot, tooNear, leaving, facing };
})(typeof window !== 'undefined' ? window : globalThis);
