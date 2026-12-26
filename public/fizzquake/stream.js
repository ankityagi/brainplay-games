/* Fizzquake: places the round on the screen: the stream of bubbles around each child, the gloves on
   their hands, the scores. Positions come in camera-picture pixels and `map` turns them into screen
   pixels. One child has the whole screen; two children have half each, with a candy pole between. */
(function (root) {
  'use strict';
  const A = root.FizzArt, M = root.FizzMoves, E = root.FizzEngine;
  const DIR = { H: -0.1, M: 0, L: 0.2 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /** How the camera picture (vw by vh) fills a w by h screen, and which part of it shows. */
  function fit(vw, vh, w, h, zoom, at) {
    const k = Math.max(w / vw, h / vh) * (zoom || 1);
    const c = at || { x: vw / 2, y: vh / 2, sy: 0.5 };
    // the chosen point goes to the middle of the screen, as far as the picture's edges allow
    const ox = clamp(w / 2 - c.x * k, w - vw * k, 0), oy = clamp(h * c.sy - c.y * k, h - vh * k, 0);
    return { k, ox, oy, w, h, vw, vh, view: { x0: -ox / k, y0: -oy / k, x1: (w - ox) / k, y1: (h - oy) / k } };
  }
  /**
   * Moves the picture closer to children who stand far back, and away from those who come near, so
   * they always look the same size on the screen: walking up to it doesn't make anything bigger.
   * `plain`: no zoom, only up and down on a screen too wide for the whole picture.
   */
  function follow(map, bodies, vw, vh, w, h, dt, plain) {
    const base = Math.max(w / vw, h / vh);
    const two = bodies.length > 1;
    const on = bodies.filter((b) => b.seen && b.unit);
    let zoom = 1, at = { x: vw / 2, y: vh / 2, sy: 0.5 };
    if (on.length) {
      const want = two ? Math.min(h * 0.19, (w / 2) / 3.9) : Math.min(h * 0.205, w / 4.1);
      zoom = clamp(want / (Math.max(...on.map((b) => b.unit)) * base), 1, 1.9);
      // two children: never so close that the outer arms leave the screen
      if (plain) zoom = 1;
      else if (two) for (const b of on) zoom = Math.max(1, Math.min(zoom, w / 2 / base / (Math.abs(b.anchor.x - vw / 2) + 1.9 * b.unit)));
      const y = on.reduce((s, b) => s + b.anchor.y, 0) / on.length;
      at = { x: two ? vw / 2 : on[0].anchor.x, y, sy: 0.43 };
    }
    const was = map && map.vw === vw && map.vh === vh && map.w === w && map.h === h ? map.aim : null;
    const e = was ? 1 - Math.exp(-dt / 0.9) : 1;
    const aim = was ? { zoom: was.zoom + (zoom - was.zoom) * e, x: was.x + (at.x - was.x) * e, y: was.y + (at.y - was.y) * e, sy: was.sy + (at.sy - was.sy) * e } : { zoom, x: at.x, y: at.y, sy: at.sy };
    return Object.assign(fit(vw, vh, w, h, aim.zoom, aim), { aim });
  }
  const put = (map, p) => ({ x: map.ox + p.x * map.k, y: map.oy + p.y * map.k });

  /**
   * How high over the shoulders the things to jump for hang, in torsos: the same for both children, so
   * a taller one has as far to jump, even where the top of the screen leaves little room.
   * `up`: the raft of a jump; `r` and `low`: the size of the Big Fizz and where its underside is.
   */
  function heights(map, bodies) {
    const over = Math.min(9, ...bodies.filter((b) => b.seen && b.unit).map((b) => put(map, b.anchor).y / (b.unit * map.k)));
    const tall = Math.min(9, ...bodies.filter((b) => b.seen && b.unit).map((b) => (put(map, b.anchor).y - map.h * 0.1) / (b.unit * map.k)));
    const r = clamp((over - 1) / 2, 0.36, 0.62);
    return { up: clamp(tall, 1.36, 1.62), r, low: clamp(over - 2 * r, 1, 1.3) };
  }
  /** The Big Fizz floats over the child's own head, never in front of their face. */
  function bossAt(map, b, box, high) {
    const w = box.x1 - box.x0, mid = (box.x0 + box.x1) / 2;
    if (!b.anchor || !b.unit) return { x: mid, y: map.h * 0.2, r: map.h * 0.12 };
    const u = b.unit * map.k, c = put(map, b.anchor);
    const r = clamp(u * high.r, map.h * 0.07, Math.min(map.h * 0.155, w * 0.2));
    return { x: clamp(c.x, box.x0 + r * 1.2, box.x1 - r * 1.2), y: c.y - high.low * u - r, r };
  }

  function lanePath(lane, p, u, box) {
    const side = lane[1] === 'L' ? -1 : 1;
    const room = side < 0 ? p.x - box.x0 : box.x1 - p.x;
    const dy = DIR[lane[0]];
    const poke = Math.min(0.55 * u, room * 0.3);
    const hasStraw = room > 1.1 * u;
    const len = hasStraw ? room - poke : 2.3 * u;
    return { side, hasStraw, from: { x: p.x + side * len, y: p.y + dy * len }, ang: Math.atan2(-dy, -side) };
  }
  const colorOf = (pl, lane) => pl.kind || lane[1];

  /** One child's straws, targets, bubbles and gloves, kept inside their part of the screen. */
  function side(x, g, pl) {
    const { map, t, clock } = g;
    const { state: s, body: b, box } = pl;
    if (!b.anchor || !b.unit) return;
    const { h } = map;
    const w = box.x1 - box.x0, cx = (box.x0 + box.x1) / 2;
    const sp = s.chart.speed, beat = s.chart.beat;
    const pulse = g.pulse;
    const u = b.unit * map.k;
    const c = put(map, b.anchor);
    // never so small that a child has to come closer to see it
    const r = Math.max(u * 0.36, Math.min(h * 0.062, w * 0.07));
    const span = E.FLIGHT * beat;
    const pad = (lane) => put(map, M.padAt(b, lane));
    x.save();
    if (g.players.length > 1) { x.beginPath(); x.rect(box.x0, 0, w, h); x.clip(); }

    const waiting = s.notes.filter((n) => n.state === 'wait' && n.t - t < span && n.t - t > -sp.late - 0.15);
    const lanes = [...new Set(s.notes.filter((n) => n.kind === 'hand' && n.state === 'wait').map((n) => n.lane))];
    for (const lane of lanes) {
      const p = pad(lane);
      const path = lanePath(lane, p, u, box);
      const next = waiting.find((n) => n.lane === lane && n.kind === 'hand');
      const near = next ? clamp(1 - Math.abs(next.t - t) / (beat * 1.2), 0, 1) : 0;
      if (path.hasStraw) {
        const puff = waiting.some((n) => n.lane === lane && span - (n.t - t) < 0.18) ? 1 : 0;
        A.straw(x, path.from.x, path.from.y, path.ang, u * 1.6, u * 0.34, colorOf(pl, lane), puff);
      }
      if (!waiting.some((n) => E.isTrap(n) && n.lane === lane && n.t - t < beat * 2.6)) A.pad(x, p.x, p.y, r * 1.12, colorOf(pl, lane), near, pulse);
    }

    // far ones first, so the next one to pop is on top
    for (let i = waiting.length - 1; i >= 0; i--) {
      const n = waiting[i];
      const go = clamp(1 - (n.t - t) / span, 0, 1);
      const lateBy = t - n.t;
      if (E.isTrap(n)) {
        // the same straws blow them in; on the beat they fall away if nobody hits them
        const p = pad(n.lane);
        const { from } = lanePath(n.lane, p, u, box);
        const grow = clamp(go * 7, 0.15, 1) * (0.85 + 0.2 * go);
        const fall = Math.max(0, lateBy - 0.1);
        if (n.t - t < beat * 2.6 && lateBy < 0.12) A.noEntry(x, p.x, p.y, r * 1.5, clock);
        A[n.kind](x, from.x + (p.x - from.x) * go, from.y + (p.y - from.y) * go + fall * fall * h * 2.2, r * 0.98 * grow, clock + n.id);
      } else if (n.kind === 'hand') {
        const p = pad(n.lane);
        const { from } = lanePath(n.lane, p, u, box);
        const grow = clamp(go * 7, 0.15, 1) * (0.8 + 0.2 * go);
        const wob = Math.sin(clock * 7 + n.id * 2) * 0.045;
        const fade = lateBy > 0 ? 1 - clamp(lateBy / (sp.late + 0.15), 0, 1) * 0.45 : 1;
        A.bubble(x, from.x + (p.x - from.x) * go, from.y + (p.y - from.y) * go + Math.sin(clock * 3 + n.id) * u * 0.02, r * grow * fade, colorOf(pl, n.lane), n.t - t < beat ? 3 : n.id % 3, clock + n.id, wob);
        A.timer(x, p.x, p.y, r * 1.1, colorOf(pl, n.lane), (n.t - t) / (beat * 1.6));
      } else if (n.kind === 'jump') {
        const end = c.y - g.high.up * u;
        A.raft(x, c.x, -u * 0.5 + (end + u * 0.5) * go, u * 1.05, clock, go);
      } else {
        const y = c.y - 0.52 * u, len = Math.min(w * 0.7, u * 3);
        const off = (n.t - t) / beat;
        // each beam comes in from the child's own outer side
        const way = pl.index === 0 && g.players.length > 1 ? -1 : 1;
        A.beam(x, c.x + (off > 0 ? 1 : 1.4) * way * off * (w * 0.5 + len / 2) / 2.2, y, u, clock, len);
      }
    }

    if (s.boss.state === 'on') {
      const k = clamp((t - s.chart.bossFrom) / 0.7, 0, 1);
      const at = bossAt(map, b, box, g.high);
      A.bigFizz(x, at.x, at.y - (1 - k) * h * 0.6, at.r * (0.75 + 0.25 * (s.boss.hp / s.boss.max)), s.boss.hp / s.boss.max, clock, pl.bossHit || 0);
    }

    // gloves on the child's own hands
    if (b.seen) for (const k of ['L', 'R']) {
      const hd = b.hands[k];
      if (!hd) continue;
      const q = put(map, hd);
      const size = clamp(u * 0.31, h * 0.034, h * 0.1);
      if (s.out[k] > t) { A.lostGlove(x, q.x, q.y, size, (s.out[k] - t) / E.HAND_OUT, clock); continue; }
      const wr = b.raw && put(map, b.raw[k === 'L' ? 9 : 10]);
      const el = b.raw && put(map, b.raw[k === 'L' ? 7 : 8]);
      const ang = wr && el ? Math.atan2(wr.y - el.y, wr.x - el.x) + Math.PI / 2 : 0;
      A.glove(x, q.x, q.y, ang, size, k, clamp((hd.speed - 1) / 3, 0, 1), pl.kind);
    }
    if (pl.near === 1) A.stepBack(x, cx, h * 0.8, Math.min(h * 0.1, w * 0.1), clock);
    x.restore();
  }

  /**
   * One picture of the game. g: { players: [{ state, body, box, kind, index, bossHit, near }], map,
   * t (song seconds), clock (for wobbles), fx, dt, quake (0 to 1), names }.
   */
  function draw(x, g) {
    const { map, t, clock, fx, players } = g;
    const { w, h } = map;
    const beat = players[0].state.chart.beat;
    g.high = heights(map, players.map((pl) => pl.body));
    g.pulse = Math.pow(1 - (((t / beat) % 1) + 1) % 1, 2);
    x.save();
    if (g.quake > 0) x.translate(Math.sin(clock * 71) * g.quake * h * 0.012, Math.sin(clock * 57) * g.quake * h * 0.016);
    if (players.length > 1) A.pole(x, w / 2, h, Math.min(w * 0.018, h * 0.03), clock);
    for (const pl of players) side(x, g, pl);
    fx.draw(x, g.dt);
    x.restore();
    A.foam(x, w, h, h * 0.905, clock, g.pulse * 0.7 + (g.quake || 0) * 3);
    hud(x, g);
  }

  const MULT = [0, 0, A.C.lime, A.C.sun, A.C.berry];
  function hud(x, g) {
    const { map, t, clock, players, pulse } = g;
    const { w, h } = map;
    const two = players.length > 1;
    const chart = players[0].state.chart;
    const beat = chart.beat;
    const size = Math.min(h * 0.085, w * (two ? 0.055 : 0.095));
    for (const pl of players) {
      const s = pl.state;
      const bw = pl.box.x1 - pl.box.x0, cx = (pl.box.x0 + pl.box.x1) / 2;
      const mult = E.multiplier(s.combo);
      if (two) {
        // names and scores sit in the left corner of each half, clear of the children, the Big Fizz and the buttons
        const px = pl.box.x0 + size * 0.42;
        A.words(x, pl.name, px, size * 0.5, size * 0.55, A.KIND[pl.kind].a, { align: 'left' });
        A.words(x, String(s.score), px, size * 1.3, size, '#fff', { align: 'left' });
        if (mult > 1) A.words(x, `×${mult}`, px, size * 2.2, size * (0.8 + 0.1 * pulse), MULT[mult], { align: 'left' });
      } else {
        const left = Math.max(size * 0.45, g.safeLeft || 0);
        A.words(x, String(s.score), left, size * 0.72, size, '#fff', { align: 'left' });
        if (s.combo >= 2) A.words(x, `${s.combo} in a row`, left, size * 1.55, size * 0.44, A.C.cream, { align: 'left' });
        if (mult > 1) A.words(x, `×${mult}`, w - left - (g.safeRight || size * 1.2), size * 0.75, size * (0.95 + 0.12 * pulse), MULT[mult], { align: 'right' });
      }
      const gw = two ? bw * 0.62 : Math.min(w * 0.5, h * 0.72), gh = h * 0.042;
      A.gauge(x, cx, h * 0.957, gw, gh, s.meter, clock);
      if (s.meter >= 1) A.words(x, 'BIG CLAP!', cx, h * 0.957, gh * (1.9 + 0.25 * pulse), '#fff', { max: bw * 0.9 });
      else if (!two) A.words(x, 'Fizz', cx - gw / 2 - gh * 1.5, h * 0.957, gh * 1.15, A.C.cream, {});
    }

    // big words for the big moves: both children get the same moves, so one set does for both
    const mid = Math.min(h * 0.14, w * 0.13);
    const count = Math.ceil((E.COUNT_IN * beat - t) / beat);
    const big = players.map((pl) => pl.state.notes.find((n) => n.state === 'wait' && (n.kind === 'jump' || n.kind === 'duck') && n.t - t < beat * 2.6 && t - n.t < 0.15)).find(Boolean);
    const trap = players.some((pl) => pl.state.notes.some((n) => n.state === 'wait' && E.isTrap(n) && n.t - t < beat * 2.6 && t - n.t < 0.1));
    const boss = players.some((pl) => pl.state.boss.state === 'on');
    if (t < E.COUNT_IN * beat && t > -0.05) {
      const k = 1 - (((t / beat) % 1) + 1) % 1;
      A.words(x, count > 3 ? 'Ready?' : count > 0 ? String(count) : 'Go!', w / 2, h * 0.5, mid * (1.3 + 0.5 * k), count > 3 ? A.C.cream : [A.C.lime, A.C.sun, A.C.berry, A.C.sky][count % 4]);
    } else if (big) {
      const jump = big.kind === 'jump';
      const y = h * (two ? 0.8 : 0.72), color = jump ? A.C.lime : A.C.sun;
      A.words(x, jump ? 'JUMP!' : 'DUCK!', w / 2, y, mid * (1 + 0.12 * pulse), color);
      for (const s of [-1, 1]) A.chevrons(x, w / 2 + s * mid * 2, y, mid * 0.55, jump ? -1 : 1, clock, color);
    } else if (trap) {
      A.words(x, 'Don\'t touch!', w / 2, h * (two ? 0.8 : 0.76), mid * 0.8 * (1 + 0.08 * pulse), '#ff5a36', { max: w * 0.9 });
    } else if (boss) {
      A.words(x, t - chart.bossFrom < 2.2 ? (two ? 'Who can burst the Big Fizz first?' : 'The Big Fizz! Swing your arms!') : 'Swing! Jump!', w / 2, h * (two ? 0.82 : 0.76), mid * 0.62 * (1 + 0.08 * pulse), A.C.sun, { max: w * 0.94 });
    }
  }

  root.FizzStream = { fit, follow, put, draw, lanePath, heights, bossAt };
})(typeof window !== 'undefined' ? window : globalThis);
