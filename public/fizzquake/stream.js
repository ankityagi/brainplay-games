/* Fizzquake: places the round on the screen: the stream of bubbles around the child, the gloves on
   their hands, the score. Positions come in camera-picture pixels and `map` turns them into screen pixels. */
(function (root) {
  'use strict';
  const A = root.FizzArt, M = root.FizzMoves, E = root.FizzEngine;
  const DIR = { H: -0.1, M: 0, L: 0.2 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /** How the camera picture (vw by vh) fills a w by h screen, and which part of it shows. */
  function fit(vw, vh, w, h) {
    const k = Math.max(w / vw, h / vh);
    const ox = (w - vw * k) / 2, oy = (h - vh * k) / 2;
    return { k, ox, oy, w, h, view: { x0: -ox / k, y0: -oy / k, x1: (w - ox) / k, y1: (h - oy) / k } };
  }
  const put = (map, p) => ({ x: map.ox + p.x * map.k, y: map.oy + p.y * map.k });

  function lanePath(lane, p, u, w) {
    const side = lane[1] === 'L' ? -1 : 1;
    const room = side < 0 ? p.x : w - p.x;
    const dy = DIR[lane[0]];
    const poke = Math.min(0.55 * u, room * 0.3);
    const hasStraw = room > 1.1 * u;
    const len = hasStraw ? room - poke : 2.3 * u;
    return { side, hasStraw, from: { x: p.x + side * len, y: p.y + dy * len }, ang: Math.atan2(-dy, -side) };
  }

  /**
   * One picture of the game. g: { state, body, map, t (song seconds), clock (for wobbles), fx, dt,
   * quake (0 to 1), hint }. body.anchor must be known.
   */
  function draw(x, g) {
    const { state: s, body: b, map, t, clock, fx } = g;
    const { w, h } = map;
    const sp = s.chart.speed, beat = s.chart.beat;
    const pulse = Math.pow(1 - (((t / beat) % 1) + 1) % 1, 2);
    const u = b.unit * map.k;
    const c = put(map, b.anchor);
    const r = u * 0.36;
    const span = E.FLIGHT * beat;
    x.save();
    if (g.quake > 0) x.translate(Math.sin(clock * 71) * g.quake * h * 0.012, Math.sin(clock * 57) * g.quake * h * 0.016);

    const waiting = s.notes.filter((n) => n.state === 'wait' && n.t - t < span && n.t - t > -sp.late - 0.15);
    const lanes = [...new Set(s.notes.filter((n) => n.kind === 'hand' && n.state === 'wait').map((n) => n.lane))];
    const bossOn = s.boss.state === 'on';

    for (const lane of lanes) {
      const p = { x: c.x + M.PADS[lane].x * u, y: c.y + M.PADS[lane].y * u };
      const path = lanePath(lane, p, u, w);
      const next = waiting.find((n) => n.lane === lane);
      const near = next ? clamp(1 - Math.abs(next.t - t) / (beat * 1.2), 0, 1) : 0;
      if (path.hasStraw) {
        const puff = waiting.some((n) => n.lane === lane && span - (n.t - t) < 0.18) ? 1 : 0;
        A.straw(x, path.from.x, path.from.y, path.ang, u * 1.6, u * 0.34, lane[1], puff);
      }
      A.pad(x, p.x, p.y, r * 1.12, lane[1], near, pulse);
    }

    // far ones first, so the next one to pop is on top
    for (let i = waiting.length - 1; i >= 0; i--) {
      const n = waiting[i];
      const left = (n.t - t) / span;
      const go = clamp(1 - left, 0, 1);
      const lateBy = t - n.t;
      if (n.kind === 'hand') {
        const p = { x: c.x + M.PADS[n.lane].x * u, y: c.y + M.PADS[n.lane].y * u };
        const { from } = lanePath(n.lane, p, u, w);
        const grow = clamp(go * 7, 0.15, 1) * (0.8 + 0.2 * go);
        const wob = Math.sin(clock * 7 + n.id * 2) * 0.045;
        const fade = lateBy > 0 ? 1 - clamp(lateBy / (sp.late + 0.15), 0, 1) * 0.45 : 1;
        A.bubble(x, from.x + (p.x - from.x) * go, from.y + (p.y - from.y) * go + Math.sin(clock * 3 + n.id) * u * 0.02, r * grow * fade, n.lane[1], n.t - t < beat ? 3 : n.id % 3, clock + n.id, wob);
        A.timer(x, p.x, p.y, r * 1.1, n.lane[1], (n.t - t) / (beat * 1.6));
      } else if (n.kind === 'jump') {
        const end = Math.max(c.y - 1.62 * u, h * 0.13);
        A.raft(x, c.x, -u * 0.5 + (end + u * 0.5) * go, u * 1.05, clock, go);
      } else {
        const y = c.y - 0.52 * u, len = Math.min(w * 0.7, u * 3);
        const off = (n.t - t) / beat;
        A.beam(x, c.x + (off > 0 ? 1 : 1.4) * off * (w * 0.5 + len / 2) / 2.2, y, u, clock, len);
      }
    }

    if (bossOn) {
      const k = clamp((t - s.chart.bossFrom) / 0.7, 0, 1);
      const R = Math.min(h * 0.155, w * 0.17) * (0.72 + 0.28 * (s.boss.hp / s.boss.max));
      A.bigFizz(x, w / 2, h * 0.2 - (1 - k) * h * 0.6, R, s.boss.hp / s.boss.max, clock, g.bossHit || 0);
    }

    // gloves on the child's own hands
    if (b.seen) for (const side of ['L', 'R']) {
      const hd = b.hands[side];
      if (!hd) continue;
      const q = put(map, hd);
      const wr = b.raw && put(map, b.raw[side === 'L' ? 9 : 10]);
      const el = b.raw && put(map, b.raw[side === 'L' ? 7 : 8]);
      const ang = wr && el ? Math.atan2(wr.y - el.y, wr.x - el.x) + Math.PI / 2 : 0;
      A.glove(x, q.x, q.y, ang, clamp(u * 0.31, h * 0.026, h * 0.1), side, clamp((hd.speed - 1) / 3, 0, 1));
    }
    fx.draw(x, g.dt);
    x.restore();

    const top = h * 0.905;
    A.foam(x, w, h, top, clock, pulse * 0.7 + (g.quake || 0) * 3);
    hud(x, g, w, h, waiting, pulse);
  }

  function hud(x, g, w, h, waiting, pulse) {
    const { state: s, t, clock } = g;
    const beat = s.chart.beat;
    const size = Math.min(h * 0.085, w * 0.095);
    const left = Math.max(size * 0.45, g.safeLeft || 0);
    A.words(x, String(s.score), left, size * 0.72, size, '#fff', { align: 'left' });
    if (s.combo >= 2) A.words(x, `${s.combo} in a row`, left, size * 1.55, size * 0.44, A.C.cream, { align: 'left' });
    const mult = E.multiplier(s.combo);
    if (mult > 1) A.words(x, `×${mult}`, w - left - (g.safeRight || size * 1.2), size * 0.75, size * (0.95 + 0.12 * pulse), [0, 0, A.C.lime, A.C.sun, A.C.berry][mult], { align: 'right' });

    const gw = Math.min(w * 0.5, h * 0.72), gh = h * 0.042;
    A.gauge(x, w / 2, h * 0.957, gw, gh, s.meter, clock);
    if (s.meter >= 1) A.words(x, 'BIG CLAP!', w / 2, h * 0.957, gh * (1.9 + 0.25 * pulse), '#fff', {});
    else A.words(x, 'Fizz', w / 2 - gw / 2 - gh * 1.5, h * 0.957, gh * 1.15, A.C.cream, {});

    // big words for the big moves
    const mid = Math.min(h * 0.14, w * 0.13);
    const count = Math.ceil((E.COUNT_IN * beat - t) / beat);
    const big = waiting.find((n) => n.kind !== 'hand' && n.t - t < beat * 2.6 && t - n.t < 0.15);
    if (t < E.COUNT_IN * beat && t > -0.05) {
      const k = 1 - (((t / beat) % 1) + 1) % 1;
      A.words(x, count > 3 ? 'Ready?' : count > 0 ? String(count) : 'Go!', w / 2, h * 0.5, mid * (1.3 + 0.5 * k), count > 3 ? A.C.cream : [A.C.lime, A.C.sun, A.C.berry, A.C.sky][count % 4]);
    } else if (big) {
      const jump = big.kind === 'jump';
      const y = jump ? h * 0.72 : h * 0.72;
      A.words(x, jump ? 'JUMP!' : 'DUCK!', w / 2, y, mid * (1 + 0.12 * pulse), jump ? A.C.lime : A.C.sun);
      A.chevrons(x, w / 2 - mid * 2, y, mid * 0.55, jump ? -1 : 1, clock, jump ? A.C.lime : A.C.sun);
      A.chevrons(x, w / 2 + mid * 2, y, mid * 0.55, jump ? -1 : 1, clock, jump ? A.C.lime : A.C.sun);
    } else if (s.boss.state === 'on') {
      A.words(x, t - s.chart.bossFrom < 2.2 ? 'The Big Fizz! Swing your arms!' : 'Swing! Jump!', w / 2, h * 0.76, mid * 0.62 * (1 + 0.08 * pulse), A.C.sun, { max: w * 0.94 });
    }
  }

  root.FizzStream = { fit, put, draw, lanePath };
})(typeof window !== 'undefined' ? window : globalThis);
