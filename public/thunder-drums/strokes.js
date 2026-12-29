/* Thunder Drums: turns hand positions into drum strokes. A stroke is called while the hand is still on
   its way down, because the camera picture is already old when it gets here: waiting for the hand to
   stop would make every drum sound late. Sizes are in torsos (shoulder to hip = 1), like Fizzquake's
   moves.js, which finds the body. No drawing and no camera here: tests feed it made-up hands. */
(function (root) {
  'use strict';
  const SURE = 0.22;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /**
   * Where the drums hang: x in torsos from the middle of the shoulders, y down from the shoulders.
   * Two at the waist, and for harder songs two cymbals up beside the head. A side and a height are what
   * the camera tells apart best: hands in front of the tummy get mixed up.
   */
  const KIT = [
    { id: 'splash', side: 'L', high: true, x: -1.22, y: -0.34 },
    { id: 'boom', side: 'L', high: false, x: -0.78, y: 0.84 },
    { id: 'crack', side: 'R', high: false, x: 0.78, y: 0.84 },
    { id: 'crash', side: 'R', high: true, x: 1.22, y: -0.34 },
  ];

  /**
   * What makes a stroke: this fast downward (torsos a second), after coming down this far from the
   * highest point, with a lift this big before it. With a beat due on that side, the first sign is
   * enough, and early is what makes the drum sound on time. With none due there is no hurry, so only a
   * clear stroke counts: the points tremble a little, and a tremble must never be a mistake.
   */
  const DUE = { fast: 2, fallen: 0.13, lift: 0.13 };
  const FREE = { fast: 3, fallen: 0.42, lift: 0.3 };
  const HAND = { due: DUE, free: FREE, sure: [0.22, 0.6] };
  // a stomp is a smaller move than a stroke, and ankles are followed more steadily than hands
  const FOOT = { due: { fast: 0.9, fallen: 0.07, lift: 0.09 }, free: { fast: 1.5, fallen: 0.15, lift: 0.15 }, sure: [0.13, 0.25] };
  // this much time passes before the same hand can strike again
  const REST = 0.13;
  /** From the moment a stroke is certain to the moment the hand lands, in seconds, at the usual speed. */
  const TO_LAND = 0.05;

  // `base` is the low point before the last lift, `top` the highest point since, `low` the lowest since that
  const hand = () => ({ seen: false, t: -9, x: 0, y: 0, vx: 0, vy: 0, base: 0, top: 0, low: 0, struck: false, struckT: -9, falling: false, odd: null, doubt: 2 });
  const create = () => ({ L: hand(), R: hand(), events: [], landings: [] });
  /** Forgets the way here: whatever comes next starts from this place, with no lift. */
  const settle = (h, y) => { h.base = h.top = h.low = y; h.struck = false; };

  function move(h, side, x, y, t, events, landings, due, limb) {
    const kind = limb || HAND;
    const need = due ? kind.due : kind.free;
    const dt = t - h.t;
    // a long gap, or a clock that went back to the start of a new song: begin afresh
    if (!h.seen || dt > 0.3 || dt < -0.05) {
      Object.assign(h, { seen: true, t, x, y, vx: 0, vy: 0, struckT: -9, falling: false, odd: null });
      settle(h, y);
      return;
    }
    if (dt < 0.004) return;
    // the tracker now and then puts a hand where the other one is, for a picture or two. A hand can't
    // cross over that fast: wait for a second picture that says the same before believing it
    const wx = x - h.x, wy = y - h.y;
    if ((Math.abs(wx) > 0.45 && Math.abs(wx) / dt > 9) || Math.abs(wy) / dt > 17) {
      const same = h.odd && t - h.odd.t < 0.2 && Math.hypot(x - h.odd.x, y - h.odd.y) < 0.4;
      h.odd = { x, y, t };
      if (!same || --h.doubt > 0) return;
      Object.assign(h, { t, x, y, vx: 0, vy: 0, odd: null, doubt: 2 });
      settle(h, y);
      return;
    }
    const before = h.vy;
    const vx = wx / dt, vy = wy / dt;
    Object.assign(h, { t, x, y, vx, vy, odd: null, doubt: 2 });

    // the hand has stopped: when that was tells how late the drum sounded
    if (h.falling && (vy < 0.8 || t - h.struckT > 0.3)) {
      h.falling = false;
      if (vy < 0.8) landings.push({ hand: side, struckT: h.struckT, t: t - dt * 0.5 });
    }

    if (y < h.top) { h.top = h.low = y; return; }
    if (y < h.low - kind.due.lift * 0.62) {
      // on its way up again: a new lift, unless this is only the bounce right after a stroke
      if (h.struck && t - h.struckT < REST * 0.6) return;
      h.base = h.low;
      h.top = h.low = y;
      h.struck = false;
      return;
    }
    h.low = Math.max(h.low, y);
    if (h.struck) {
      // going on down with no lift, as from a cymbal to a low drum, or just back to rest
      if (t - h.struckT > 0.2) settle(h, y);
      return;
    }
    const soft = h.base - h.top < kind.due.lift;
    // no lift and nothing due: just a hand on its way somewhere
    if (soft && !due) { settle(h, y); return; }
    // a slow sink is not the start of a stroke: the highest point sinks along with a resting hand
    if (vy < 0.7) h.top += (y - h.top) * clamp(dt / 0.25, 0, 1);
    const fell = y - h.top;
    // one picture alone can be a tremble, unless the hand came down a long way in it
    const sure = before > (due ? 0.2 : 0.5) || fell > kind.sure[due ? 0 : 1];
    if (vy < need.fast || fell < need.fallen || !sure || (!soft && h.base - h.top < need.lift) || t - h.struckT < REST) return;
    h.struck = h.falling = true;
    h.struckT = t;
    // seen late in its fall (few pictures a second): less of the way is left
    const left = clamp(TO_LAND + 0.045 - fell * 0.09, 0.005, 0.09);
    events.push({ hand: side, t: t + left, seenT: t, x: x + clamp(vx * left * 1.4, -0.35, 0.35), y, speed: vy, soft });
  }

  /** b: a body from FizzMoves.update for the picture taken at t. Hands are
      measured from the shoulders in that same picture. due: { L, R }, whether a beat is due on that side. */
  function update(s, b, t, due) {
    if (!b.seen || !b.raw || !b.unit) { s.L.seen = s.R.seen = false; return; }
    const p = b.raw, U = b.unit;
    const cy = (p[5].y + p[6].y) / 2, cx = (p[5].x + p[6].x) / 2;
    for (const [side, w, e] of [['L', 9, 7], ['R', 10, 8]]) {
      if (p[w].score < SURE) continue; // blurred for a picture: the next one carries on from the last place
      let { x, y } = p[w];
      if (p[e].score > SURE) { x += (x - p[e].x) * 0.12; y += (y - p[e].y) * 0.12; }
      move(s[side], side, (x - cx) / U, (y - cy) / U, t, s.events, s.landings, !due || due[side]);
    }
  }
  /**
   * The floor keyboard: `n` keys side by side, x in torsos from its middle. It stays where it was laid
   * when the song began: a keyboard that followed the player's feet could never be stepped on.
   */
  const KEY_WIDE = 0.62;
  const KEYS = 4;
  const keyX = (i) => (i - (KEYS - 1) / 2) * KEY_WIDE;
  /** Lays the keyboard under a player: { x, y, unit } in picture pixels. */
  function layKeys(b) {
    const p = b.raw;
    return { x: b.anchor.x, y: Math.max(p[15].y, p[16].y), unit: b.unit };
  }
  /** The same as update, for the feet of the player on the keyboard. due: whether a beat is due. */
  function updateFeet(s, b, board, t, due) {
    if (!b.seen || !b.raw) { s.L.seen = s.R.seen = false; return; }
    const p = b.raw;
    for (const [side, i] of [['L', 15], ['R', 16]]) {
      if (p[i].score < SURE) continue;
      move(s[side], side, (p[i].x - board.x) / board.unit, (p[i].y - board.y) / board.unit, t, s.events, s.landings, due, FOOT);
    }
  }
  /** Which key is under this foot? Near the line between two, the one with a beat due wins. Null: beside the keyboard. */
  function keyAt(x, wanted) {
    let best = null, least = 1e9;
    for (let i = 0; i < KEYS; i++) {
      const away = Math.abs(keyX(i) - x) - (wanted && wanted.includes(`k${i}`) ? 0.2 : 0);
      if (away < least) { least = away; best = `k${i}`; }
    }
    return least < KEY_WIDE * 0.95 ? best : null;
  }

  /** A soft stroke (no lift before it) counts only when a beat is due, and is never a mistake. */
  function takeEvents(s) { const e = s.events; s.events = []; return e; }
  /** When the hands of earlier strokes came to a stop: { hand, struckT, t }. */
  function takeLandings(s) { const l = s.landings; s.landings = []; return l; }

  /**
   * Which drum was struck? The side of the body and the height of the hand say. A child who lifts a hand
   * right over their head to hit a low drum isn't punished: near the line between the two heights, the
   * drum with a beat due (`wanted`: ids) wins.
   */
  function drumAt(e, wanted, onlyLow) {
    const side = e.x < 0 ? 'L' : 'R';
    const [high, low] = side === 'L' ? ['splash', 'boom'] : ['crash', 'crack'];
    if (onlyLow) return low;
    const w = wanted || [];
    const lean = (w.includes(high) ? 0.42 : 0) - (w.includes(low) ? 0.42 : 0);
    return e.y < -0.22 + lean ? high : low;
  }

  root.DrumStrokes = { KIT, KEYS, KEY_WIDE, keyX, layKeys, updateFeet, keyAt, create, update, move, hand, takeEvents, takeLandings, drumAt, TO_LAND };
})(typeof window !== 'undefined' ? window : globalThis);
