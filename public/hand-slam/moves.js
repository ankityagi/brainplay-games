/* Hand Slam: turns body points into tennis moves: where the child stands, where the racquet hand is,
   and the path of each swing. Everything is measured in "torsos" (shoulder to hip = 1), so a small
   child and a tall one have as far to swing and step. No drawing, no camera: tests feed it made-up bodies.

   What the camera can and can't do: a fast hand is followed well while it is out to the side, and its
   name (left or right) gets lost when it crosses the chest or the face. So the racquet hand is followed
   by where it was going, not by the name the model gives it, and it glides on for a moment when lost. */
(function (root) {
  'use strict';
  const SURE = 0.22;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const gap = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const ease = (dt, tau) => 1 - Math.exp(-dt / tau);

  /** How big a torso may be in the camera picture (1 = the picture's height): to start, in play, and at most. */
  const NEAR = { start: 0.225, nudge: 0.285, stop: 0.32 };
  /** The picture's height in torsos at a distance of one torso: how a usual front camera sees. */
  const LENS = 1.1;
  /**
   * A swing: the slowest it may be (torsos a second), how fast it must get, how far it must go in one
   * sweep (torsos), and the speed above which it was no hand but a mix-up.
   */
  const SWING = { slow: 3.6, fast: 5, far: 0.5, wild: 19 };
  const COAST = 0.16; // seconds a lost hand glides on

  const newHand = (x) => ({ x, y: 0.5, vx: 0, vy: 0, speed: 0, sx: x, sy: 0.5, t: -9, seen: false, lostT: -9, run: null, maybe: null });
  function createBody() {
    return {
      seen: false, lostFor: 0, lastT: null, unit: 0, size: 0, anchor: null, hipsSeen: false, raw: null,
      hands: { L: newHand(-0.6), R: newHand(0.6) }, up: { L: 0, R: 0 }, grip: 'R', swapped: 0,
      cx: 0, sizes: [], calm: 0, every: 0.04, home: null, busyT: -9, mixedT: -9, runs: 0, events: [],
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
    if (gap(out[7], out[5]) + gap(out[8], out[6]) > gap(out[8], out[5]) + gap(out[7], out[6])) swap(7);
    if (gap(out[9], out[7]) + gap(out[10], out[8]) > gap(out[10], out[7]) + gap(out[9], out[8])) swap(9);
    return out;
  }

  /** The palm, a little further out than the wrist, in torsos from the middle of the shoulders. */
  function palm(b, S, wrist, elbow) {
    if (!(wrist.score > SURE)) return null;
    let { x, y } = wrist;
    if (elbow.score > SURE) { x += (wrist.x - elbow.x) * 0.3; y += (wrist.y - elbow.y) * 0.3; }
    return { x: (x - S.x) / b.unit, y: (y - S.y) / b.unit };
  }

  /** Gives the two palms in this picture to the two hands: by where each hand was heading, not by name. */
  function whose(b, named, t) {
    const heading = (h) => { const dt = t - h.t; return dt < 0.35 ? { x: h.x + h.vx * Math.min(dt, 0.1) * 0.7, y: h.y + h.vy * Math.min(dt, 0.1) * 0.7 } : null; };
    const pL = heading(b.hands.L), pR = heading(b.hands.R);
    if (!pL || !pR) return named;
    const far = (p, q) => (p && q ? gap(p, q) : 0.5);
    const asNamed = far(named.L, pL) + far(named.R, pR);
    const traded = far(named.R, pL) + far(named.L, pR) + 0.25;
    if (asNamed <= traded) { b.swapped = 0; return named; }
    // still the other way round while both hands hang still and apart: the names are right after all
    if (named.L && named.R && gap(named.L, named.R) > 0.5 && b.hands.L.speed < 3 && b.hands.R.speed < 3) { if (!b.swapped) b.swapped = t; else if (t - b.swapped > 0.15) { b.swapped = 0; b.hands = { L: b.hands.R, R: b.hands.L }; return named; } } else b.swapped = 0;
    return { L: named.R, R: named.L };
  }

  /**
   * Moves a hand to where this picture shows it, and answers the places it has been: none, one or two.
   * The model often takes the elbow or the other hand for this hand, for just one picture. So a sudden
   * jump has to wait for the next picture: when the hand is back where it was, it never happened.
   */
  function moveHand(h, p, t, dt) {
    const been = [];
    const step = (q) => { const s = Math.max(0.008, q.t - h.t); return { s, x: q.x - h.sx, y: q.y - h.sy, v: Math.hypot(q.x - h.sx, q.y - h.sy) / s }; };
    const go = (q) => {
      const m = step(q), fresh = q.t - h.t > 0.35;
      h.vx = fresh ? 0 : m.x / m.s; h.vy = fresh ? 0 : m.y / m.s; h.speed = fresh ? 0 : m.v;
      h.x = h.sx = q.x; h.y = h.sy = q.y; h.t = q.t;
      been.push({ x: q.x, y: q.y, t: q.t });
    };
    const m = h.maybe;
    h.seen = !!p;
    if (!p) {
      if (t - h.t > 0.05) h.lostT = t;
      if (m && t - m.t > 0.09) { h.maybe = null; if (step(m).v < SWING.wild) { go(m); h.seen = true; return been; } }
      if (t - h.t < COAST) { h.x += h.vx * dt * 0.7; h.y += h.vy * dt * 0.7; h.vx *= 0.75; h.vy *= 0.75; } else { h.vx = h.vy = 0; h.speed = 0; }
      return been;
    }
    const q = { x: p.x, y: p.y, t };
    if (m) {
      h.maybe = null;
      const old = { x: h.sx, y: h.sy };
      if (gap(q, old) > 0.5 * gap(m, old) && (step(m).v < SWING.wild || gap(q, m) < 0.5 || (q.x - m.x) * (m.x - old.x) + (q.y - m.y) * (m.y - old.y) > 0)) go(m);
    }
    const n = step(q), on = h.speed > 3 && n.x * h.vx + n.y * h.vy > 0.5 * n.v * n.s * h.speed;
    if (t - h.t < 0.35 && n.v > (on ? SWING.wild : 6)) { h.maybe = q; h.seen = been.length > 0; } else go(q);
    return been;
  }

  const open = (p) => p.y < 0.42 || Math.abs(p.x) > 0.95; // not just the two hanging hands taken for each other
  /**
   * Follows the sweeps of one hand. The racquet hand's are reported while they go on, then once more
   * when they end. The other hand's are not, unless the two hands were so close a moment ago that they
   * may have been mixed up: then the one that swings is the racquet hand.
   */
  function followSwing(b, k, was, now, t) {
    const h = b.hands[k], other = b.hands[k === 'L' ? 'R' : 'L'];
    const tell = (r, done, lost) => {
      if (k !== b.grip) {
        if (t - b.mixedT > 1.2 || other.speed > SWING.slow) return;
        b.hands = { L: b.hands.R, R: b.hands.L };
        k = b.grip;
      }
      b.events.push({ type: 'swing', id: r.id, pts: r.pts.slice(), speed: r.peak, blind: r.blind, done, lost });
    };
    const end = (lost) => { const r = h.run; h.run = null; if (r && r.told) tell(r, true, lost); };
    if (!now) { if (h.run && t - h.t > 0.1) end(true); return; }
    const since = now.t - was.t;
    // a picture or two without the hand is fine in the middle of a swing, but no swing begins or turns in one
    const apart = since > b.every * 1.7;
    if (since > 0.2 || (apart && !h.run)) { end(true); return; }
    const sx = now.x - was.x, sy = now.y - was.y, step = Math.hypot(sx, sy), v = step / Math.max(0.008, since);
    const r = h.run;
    if (v < SWING.slow || (r && (r.sx * sx + r.sy * sy) < (apart ? 0.7 : 0.1) * step * Math.hypot(r.sx, r.sy))) { end(false); if (v < SWING.slow || apart) return; }
    if (!h.run) h.run = { id: ++b.runs, pts: [{ t: was.t, x: was.x, y: was.y }], went: 0, peak: 0, told: false, open: open(was), blind: now.t - h.lostT < 0.45 || Math.abs(was.x) < 0.45 };
    const q = h.run;
    q.open = q.open || open(now);
    q.pts.push({ t: now.t, x: now.x, y: now.y });
    q.sx = sx; q.sy = sy;
    q.went += step;
    q.peak = Math.max(q.peak, v);
    const from = q.pts[0], net = Math.hypot(now.x - from.x, now.y - from.y);
    if (q.open && net >= SWING.far && net > q.went * 0.7 && q.peak >= SWING.fast) q.told = true;
    if (q.told) tell(q, false, false);
  }

  /** Takes the 17 points of one picture (already mirrored, any pixel size) seen at time t. */
  function update(b, seen, t) {
    const pts = facing(seen);
    const dt = b.lastT === null ? 0.033 : clamp(t - b.lastT, 0.001, 0.25);
    b.lastT = t;
    b.every += (Math.min(dt, 0.1) - b.every) * 0.1;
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
    const H = b.hipsSeen ? mid(hL, hR) : null;
    const width = Math.abs(sL.x - sR.x);
    let size = width * 1.55;
    if (H) size = gap(S, H); else if (b.unit) size = Math.max(size, b.unit);
    size = Math.max(size, width * 0.95);
    const middle = H ? (S.x + H.x) / 2 : S.x;
    if (!b.seen || !b.unit || b.lostFor > 1.5) Object.assign(b, { unit: size, size, anchor: { x: S.x, y: S.y }, at: { x: S.x, y: S.y }, cx: middle, sizes: [], calm: 0, seen: true, hands: { L: newHand(-0.6), R: newHand(0.6) } });
    b.lostFor = 0;
    // a lean or a turn makes the back look shorter for a moment: take the middle one of the last few
    b.sizes.push(size);
    if (b.sizes.length > 5) b.sizes.shift();
    const typical = b.sizes.slice().sort((p, q) => p - q)[b.sizes.length >> 1];
    // a swing bends the back and a raised arm lifts the shoulder, which is no step forward: wait till it's over
    const lifted = b.up.L > 0 || b.up.R > 0 || [b.hands.L, b.hands.R].some((h) => t - h.t < 0.3 && h.y < -0.35);
    if (lifted || b.hands.L.speed > 5 || b.hands.R.speed > 5) b.busyT = t;
    const busy = t - b.busyT < 0.25;
    if (!busy) b.calm = b.sizes.length > 4 ? b.size : b.calm;
    b.size += (typical - b.size) * ease(dt, busy ? 2.5 : 0.16);
    if (b.hipsSeen) b.unit += (typical - b.unit) * ease(dt, busy ? 1.2 : 0.3);
    b.cx += (middle - b.cx) * ease(dt, 0.07);
    b.anchor.x += (S.x - b.anchor.x) * ease(dt, 0.18);
    b.anchor.y += (S.y - b.anchor.y) * ease(dt, 0.3);
    // hands are measured from where the shoulders are now, or a step sideways would look like a swing
    b.at.x += (S.x - b.at.x) * ease(dt, 0.03);
    b.at.y += (S.y - b.at.y) * ease(dt, 0.05);

    const got = whose(b, { L: palm(b, b.at, pts[9], pts[7]), R: palm(b, b.at, pts[10], pts[8]) }, t);
    const { L, R } = b.hands, moved = [['L', L], ['R', R]].map(([k, h]) => {
      const was = { x: h.sx, y: h.sy, t: h.t };
      return { k, h, way: [was, ...moveHand(h, got[k], t, dt)] };
    });
    if (gap(L, R) < 0.6) b.mixedT = t;
    for (const { k, h, way } of moved) {
      if (way.length === 1) { if (b.hands[k] === h) followSwing(b, k, way[0], null, t); }
      for (let i = 1; i < way.length && b.hands[k] === h; i++) followSwing(b, k, way[i - 1], way[i], t);
    }

    // one hand held up over the head and the other one down: that is the racquet hand
    for (const [k, o] of [['L', 'R'], ['R', 'L']]) {
      const a = b.hands[k], q = b.hands[o];
      const on = a.seen && a.y < -0.6 && a.speed < 3 && !(q.seen && q.y < -0.2);
      b.up[k] = on ? b.up[k] + dt : Math.max(0, b.up[k] - dt * 2);
    }
    return b;
  }

  function takeEvents(b) {
    const e = b.events;
    b.events = [];
    return e;
  }

  /** The spot where the child stands now becomes the middle of their end of the court. */
  function setHome(b, w, h) {
    const size = b.calm || b.size;
    b.home = { side: (b.cx - w / 2) / size, away: (LENS * h) / size };
  }
  /** Between the points, home slowly moves (forward or back only) to where the child has settled. */
  function settle(b, w, h, dt) {
    if (b.home && b.seen && b.lostFor === 0 && b.lastT - b.busyT > 0.3) b.home.away += ((LENS * h) / b.size - b.home.away) * ease(dt, 3);
  }
  /**
   * Where the child is, in torsos from home: x to the right of the screen, y toward the camera. How far
   * away they are is read from how big they look, so it is a little slower and rougher than x.
   */
  function place(b, w, h) {
    if (!b.home || !b.size) return { x: 0, y: 0 };
    return { x: (b.cx - w / 2) / b.size - b.home.side, y: b.home.away - (LENS * h) / b.size };
  }
  /** How far the child can step each way (torsos) and still be seen whole, and not too close. */
  function space(b, w) {
    const half = w / 2 / b.size, side = b.home ? b.home.side : 0;
    return { left: Math.max(0, half + side - 1.25), right: Math.max(0, half - side - 1.25), forward: Math.max(0, (b.home ? b.home.away : 5) - LENS / NEAR.nudge) };
  }

  /** Which way the racquet points: on from the arm, or up when the hand is in front of the body. */
  function pointing(h, side) {
    const dx = h.x - (side === 'R' ? 0.36 : -0.36), dy = h.y;
    const far = Math.hypot(dx, dy), k = clamp((far - 0.1) / 0.35, 0, 1);
    const x = far ? (dx / far) * k : 0, y = (far ? (dy / far) * k : 0) - (1 - k) - 0.04;
    const n = Math.hypot(x, y) || 1;
    return { x: x / n, y: y / n };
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

  root.SlamMoves = { SURE, NEAR, SWING, LENS, createBody, update, takeEvents, setHome, settle, place, space, pointing, spot, tooNear, leaving, facing };
})(typeof window !== 'undefined' ? window : globalThis);
