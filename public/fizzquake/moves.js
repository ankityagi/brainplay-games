/* Fizzquake: turns body points into moves (where the hands are, a jump, a duck, a clap).
   Everything is measured in "torsos" (shoulder to hip = 1), so it works the same for a small child
   and a tall one, near or far. No drawing, no camera: tests feed it made-up bodies. */
(function (root) {
  'use strict';
  const SURE = 0.22;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  /** How far to move toward a new value in dt seconds, for a given settling time. */
  const ease = (dt, tau) => 1 - Math.exp(-dt / tau);

  const JUMP_RISE = 0.17;
  const JUMP_SPEED = 0.7;
  const DUCK_DROP = 0.36;
  /** How big a torso may be in the camera picture (1 = the picture's height): to start, in play, and at most. */
  const NEAR = { start: 0.25, nudge: 0.275, stop: 0.31 };

  /**
   * Where the targets hang, in torsos from the middle of the shoulders. x grows to the right of the
   * screen, y grows downward. The picture is a mirror, so the child's left hand is on the left.
   */
  const PADS = {
    HL: { x: -0.97, y: -0.93 },
    ML: { x: -1.5, y: 0.02 },
    LL: { x: -1.25, y: 1.14 },
    HR: { x: 0.97, y: -0.93 },
    MR: { x: 1.5, y: 0.02 },
    LR: { x: 1.25, y: 1.14 },
  };

  function createBody() {
    return {
      seen: false, lostFor: 0, lastT: null,
      unit: 0, size: 0, arm: 1.1, armWas: 0, anchor: null, baseHip: null, baseNose: null,
      hands: { L: null, R: null },
      rise: 0, riseV: 0, hop: false, inAir: false, landT: -9, jumpT: -9,
      drop: 0, ducking: false, duckT: -9,
      apartT: -9, clapT: -9, clapArmed: false,
      fence: null, handsUpFor: 0, head: null, raw: null, events: [],
    };
  }

  function smoothHand(b, side, wrist, elbow, t, dt) {
    const old = b.hands[side];
    if (!(wrist.score > SURE)) {
      // a fast hand blurs for a picture or two: keep the last place for a moment
      if (old && t - old.t > 0.22) b.hands[side] = null;
      else if (old) { old.px = old.x; old.py = old.y; old.speed *= 0.6; old.fresh = false; }
      return;
    }
    let x = wrist.x, y = wrist.y;
    if (elbow.score > SURE) { x += (wrist.x - elbow.x) * 0.32; y += (wrist.y - elbow.y) * 0.32; }
    if (!old) {
      b.hands[side] = { x, y, px: x, py: y, vx: 0, vy: 0, speed: 0, t, fresh: true };
      return;
    }
    const since = Math.max(0.008, t - old.t);
    const moved = Math.hypot(x - old.x, y - old.y);
    // steady when still, no lag when fast
    const k = clamp(moved / (0.12 * b.unit), 0.35, 1);
    const nx = old.x + (x - old.x) * k, ny = old.y + (y - old.y) * k;
    const vx = (nx - old.x) / since / b.unit, vy = (ny - old.y) / since / b.unit;
    b.hands[side] = { x: nx, y: ny, px: old.x, py: old.y, vx, vy, speed: Math.hypot(vx, vy), t, fresh: true, dt };
  }

  /**
   * The model sometimes takes a child's front for their back and trades left for right, for a picture
   * or two and not always for the whole body. That would look like very fast hands. Players face the
   * screen, so shoulders, hips and elbows go back to their own sides, and each hand to its nearer elbow.
   */
  function facing(pts) {
    const out = pts.slice();
    const swap = (i) => { [out[i], out[i + 1]] = [out[i + 1], out[i]]; };
    for (const i of [1, 3, 5, 7, 11, 13, 15]) if (out[i].x > out[i + 1].x) swap(i);
    const gap = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
    if (gap(out[9], out[7]) + gap(out[10], out[8]) > gap(out[10], out[7]) + gap(out[9], out[8])) swap(9);
    return out;
  }

  /** Takes the 17 points of one picture (already mirrored, any pixel size) seen at time t. */
  function update(b, seen, t) {
    const pts = facing(seen);
    const dt = b.lastT === null ? 0.033 : clamp(t - b.lastT, 0.001, 0.25);
    b.lastT = t;
    b.raw = pts;
    const [nose] = pts;
    const sL = pts[5], sR = pts[6], hL = pts[11], hR = pts[12];
    const shouldersSeen = sL.score > SURE && sR.score > SURE;
    if (!shouldersSeen) {
      b.lostFor += dt;
      if (b.lostFor > 0.4) b.seen = false;
      b.hands.L = b.hands.R = null;
      b.riseV = 0;
      b.hop = false;
      return b;
    }
    const S = mid(sL, sR);
    const hipsSeen = hL.score > SURE && hR.score > SURE;
    const H = hipsSeen ? mid(hL, hR) : null;
    const width = Math.abs(sL.x - sR.x);
    let size = hipsSeen ? Math.hypot(S.x - H.x, S.y - H.y) : Math.max(width * 1.55, b.unit || 0);
    size = Math.max(size, width * 0.95);
    if (!b.seen || !b.unit || b.lostFor > 1.5) {
      // someone just stepped in: measure afresh
      Object.assign(b, { unit: size, size, arm: 1.1, armWas: 0, anchor: { x: S.x, y: S.y }, baseHip: H ? H.y : null, baseNose: nose.score > SURE ? nose.y : null, inAir: false, ducking: false, rise: 0, drop: 0 });
      b.seen = true;
    }
    b.lostFor = 0;
    b.hipsSeen = hipsSeen;
    // how near the child is right now; `unit` is the same thing, but calmer
    if (!b.ducking && !b.inAir) b.size += (size - b.size) * ease(dt, 0.25);

    const U = b.unit;
    const upS = (b.anchor.y - S.y) / U;
    const upH = H && b.baseHip !== null ? (b.baseHip - H.y) / U : null;
    const upN = nose.score > SURE && b.baseNose !== null ? (b.baseNose - nose.y) / U : null;
    // lifting the arms lifts the shoulders a little, so a jump must lift the hips (or the head) as well
    const second = upH !== null ? upH : upN !== null ? upN - 0.08 : upS - 0.12;
    const rise = (upS + second) / 2;
    const v = (rise - b.rise) / dt;
    b.riseV = b.riseV * 0.4 + v * 0.6;
    b.rise = rise;

    // a small hop: too little to count as a jump by itself, enough when a jump is asked for
    b.hop = rise > 0.11 && Math.min(upS, second) > 0.07 && b.riseV > 0.5;
    if (!b.inAir && rise > JUMP_RISE && Math.min(upS, second) > JUMP_RISE * 0.6 && b.riseV > JUMP_SPEED && t - b.landT > 0.12) {
      b.inAir = true;
      b.jumpT = t;
      b.events.push({ type: 'jump', t, height: rise });
    } else if (b.inAir && (rise < JUMP_RISE * 0.55 || t - b.jumpT > 1.1)) {
      b.inAir = false;
      b.landT = t;
      b.events.push({ type: 'land', t });
    }

    const drops = [-upS];
    if (upN !== null) drops.push(-upN);
    b.drop = Math.min(...drops);
    if (!b.ducking && b.drop > DUCK_DROP) {
      b.ducking = true;
      b.duckT = t;
      b.events.push({ type: 'duck', t });
    } else if (b.ducking && b.drop < DUCK_DROP * 0.6) b.ducking = false;

    // the middle of the body drifts with the child; it holds still through a jump or a duck
    const still = !b.inAir && !b.ducking && Math.abs(rise) < 0.12 && Math.abs(b.riseV) < 1.2;
    const tauY = still ? 0.5 : t - Math.max(b.jumpT, b.duckT) > 2.5 ? 0.8 : 6;
    b.anchor.x += (S.x - b.anchor.x) * ease(dt, 0.45);
    b.anchor.y += (S.y - b.anchor.y) * ease(dt, tauY);
    if (H) b.baseHip = b.baseHip === null ? H.y : b.baseHip + (H.y - b.baseHip) * ease(dt, tauY);
    if (nose.score > SURE) b.baseNose = b.baseNose === null ? nose.y : b.baseNose + (nose.y - b.baseNose) * ease(dt, tauY);
    if (hipsSeen && !b.ducking) b.unit += (size - b.unit) * ease(dt, still ? 0.7 : 1.6);
    b.head = nose.score > SURE ? { x: nose.x, y: nose.y } : { x: S.x, y: S.y - 0.6 * U };

    // shoulders on top of each other: the model is in two minds, or the child has turned. Don't trust the hands.
    const muddled = width < 0.3 * b.unit;
    const gone = { x: 0, y: 0, score: 0 };
    smoothHand(b, 'L', muddled ? gone : pts[9], pts[7], t, dt);
    smoothHand(b, 'R', muddled ? gone : pts[10], pts[8], t, dt);

    // how far this child can reach: short arms get nearer bubbles, so nobody has to walk to them
    for (const [h, s, w, e] of [[b.hands.L, sL, 9, 7], [b.hands.R, sR, 10, 8]]) {
      if (!h || !h.fresh || pts[w].score < 0.3 || pts[e].score < 0.3) continue;
      const far = Math.min(1.6, Math.hypot(h.x - s.x, h.y - s.y) / b.unit);
      if (Math.min(far, b.armWas) > b.arm) b.arm += (Math.min(far, b.armWas) - b.arm) * 0.5;
      b.armWas = far;
    }
    b.arm += (0.95 - b.arm) * ease(dt, 90);

    // a clap: hands wide apart, then together
    const { L, R } = b.hands;
    if (L && R) {
      const gap = Math.hypot(L.x - R.x, L.y - R.y) / b.unit;
      if (gap > 0.95) { b.apartT = t; b.clapArmed = true; }
      const high = (L.y + R.y) / 2 < b.anchor.y + 1.15 * b.unit;
      if (b.clapArmed && gap < 0.5 && high && t - b.apartT < 0.8) {
        b.clapArmed = false;
        b.clapT = t;
        b.events.push({ type: 'clap', t, x: (L.x + R.x) / 2, y: (L.y + R.y) / 2 });
      }
    }
    const up = (h) => h && h.y < b.anchor.y - 0.55 * b.unit;
    b.handsUpFor = up(L) && up(R) ? b.handsUpFor + dt : 0;
    return b;
  }

  function takeEvents(b) {
    const e = b.events;
    b.events = [];
    return e;
  }

  /** Where a target hangs for this child: PADS, pulled in toward the shoulder for shorter arms. */
  function hang(b, lane) {
    const p = PADS[lane];
    const s = p.x < 0 ? -0.4 : 0.4;
    const k = clamp((b.arm || 1.1) / 1.25, lane[0] === 'L' ? 0.92 : 0.76, 1);
    return { x: b.anchor.x + (s + (p.x - s) * k) * b.unit, y: b.anchor.y + p.y * k * b.unit };
  }
  /** The same, kept inside the child's own part of the picture (`fence`), where the hand can be seen. */
  function padAt(b, lane) {
    const p = hang(b, lane);
    if (b.fence) {
      const way = lane[1] === 'L' ? -1 : 1;
      const edge = way < 0 ? b.fence.x0 + 0.42 * b.unit : b.fence.x1 - 0.42 * b.unit;
      const least = b.anchor.x + way * (lane[0] === 'M' ? 0.95 : 0.6) * b.unit;
      if ((p.x - edge) * way > 0) p.x = (edge - least) * way > 0 ? edge : least;
    }
    return p;
  }

  /** Shortest distance from point p to the line a hand travelled since the last picture. */
  function sweep(h, p) {
    const dx = h.x - h.px, dy = h.y - h.py;
    const len = dx * dx + dy * dy;
    const k = len ? clamp(((p.x - h.px) * dx + (p.y - h.py) * dy) / len, 0, 1) : 1;
    return Math.hypot(h.px + dx * k - p.x, h.py + dy * k - p.y);
  }

  /**
   * Is the child standing in a good spot? view is the part of the picture that is theirs (the whole
   * shown picture, or one half of it for two players) and tall the height of the whole camera picture.
   * `head` is the room wanted above the shoulders, in torsos.
   * Answers 'nobody', 'back', 'closer', 'left', 'right' (the way to step on the screen), 'lower' or
   * 'higher' (the way to tip the camera) or 'good'.
   */
  function spot(b, view, tall, head) {
    if (!b.seen || !b.unit) return 'nobody';
    const U = b.unit;
    const w = view.x1 - view.x0, h = view.y1 - view.y0;
    const side = 0.32 + (hang(b, 'MR').x - b.anchor.x) / U;
    const top = b.anchor.y - (head || 1.3) * U, bottom = b.anchor.y + 1.35 * U;
    const left = b.anchor.x - side * U, right = b.anchor.x + side * U;
    if (Math.max(U, b.size) > NEAR.start * (tall || h) || U * 2.65 > h || U * side * 2 > w || !b.hipsSeen) return 'back';
    if (U < 0.08 * h) return 'closer';
    if (left < view.x0 - 0.15 * U) return 'right';
    if (right > view.x1 + 0.15 * U) return 'left';
    if (top < view.y0) return 'higher';
    if (bottom > view.y1) return 'lower';
    return 'good';
  }
  /** 0 when far enough back, 1 when it is time for a nudge, 2 when the game has to wait. */
  function tooNear(b, tall) {
    if (!b.seen) return 0;
    return b.size > NEAR.stop * tall ? 2 : b.size > NEAR.nudge * tall ? 1 : 0;
  }

  /**
   * Far enough back for the music to go on? Whoever came too close walks back to the starting line.
   * Anyone else only has to stand where the game would have left them alone.
   */
  function farBack(b, tall, came) {
    return b.seen && b.lostFor === 0 && b.size < (came ? NEAR.start : NEAR.nudge) * tall;
  }

  /**
   * Two children should look the same size, so that both have as far to jump and reach. The one who
   * looks bigger steps back, or the smaller one comes closer when they are already far away.
   * Answers { ok, ratio, who (0 or 1), way ('back' or 'closer'), unit (the size to match) }.
   */
  const SAME = { start: 1.17, keep: 1.25 };
  function level(a, b, tall, was) {
    const ratio = Math.max(a.unit, b.unit) / Math.max(1, Math.min(a.unit, b.unit));
    const big = a.unit > b.unit ? 0 : 1;
    const low = Math.min(a.unit, b.unit);
    const closer = low < 0.12 * tall;
    return { ok: ratio < (was ? SAME.keep : SAME.start), ratio, who: closer ? 1 - big : big, way: closer ? 'closer' : 'back', unit: closer ? Math.max(a.unit, b.unit) : low };
  }
  /** Is the child about to leave their part of the picture, or already half in someone else's? */
  function leaving(b, view) {
    if (!b.seen) return '';
    if (b.anchor.x - view.x0 < 0.75 * b.unit) return 'right';
    if (view.x1 - b.anchor.x < 0.75 * b.unit) return 'left';
    return '';
  }

  root.FizzMoves = { PADS, createBody, update, takeEvents, padAt, sweep, spot, tooNear, farBack, level, leaving, NEAR, SURE };
})(typeof window !== 'undefined' ? window : globalThis);
