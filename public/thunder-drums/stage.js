/* Thunder Drums: puts one moment of a song on the screen: the camera picture's place, the drums around
   the player, the beats falling from the cloud, the score. Positions come in camera-picture pixels and
   `map` turns them into screen pixels. */
(function (root) {
  'use strict';
  const A = root.DrumArt, E = root.DrumEngine, S = root.DrumStrokes;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  /** Where the clouds end, as a share of the screen's height. */
  const CLOUD = 0.15;

  /** How the camera picture (vw by vh) fills a w by h screen, and which part of it shows. */
  function fit(vw, vh, w, h, zoom, at) {
    const k = Math.max(w / vw, h / vh) * (zoom || 1);
    const c = at || { x: vw / 2, y: vh / 2, sx: 0.5, sy: 0.5 };
    const ox = clamp(w * (c.sx || 0.5) - c.x * k, w - vw * k, 0), oy = clamp(h * c.sy - c.y * k, h - vh * k, 0);
    return { k, ox, oy, w, h, vw, vh, view: { x0: -ox / k, y0: -oy / k, x1: (w - ox) / k, y1: (h - oy) / k } };
  }
  /**
   * Moves the picture closer to a player who stands far back, so that near or far they look the same
   * size: walking up to the screen makes nothing bigger. plain: no zoom, while they find their place.
   * floor: for two players, the height in the picture that has to stay in sight, where the keyboard is.
   */
  function follow(map, body, vw, vh, w, h, dt, plain, floor) {
    const base = Math.max(w / vw, h / vh);
    let zoom = 1, at = { x: vw / 2, y: vh / 2, sy: 0.5 };
    if (body && body.seen && body.unit) {
      if (!plain) zoom = clamp(Math.min(h * 0.215, w / 4) / (body.unit * base), 1, 1.9);
      at = { x: body.anchor.x, y: body.anchor.y, sy: 0.46 };
    }
    if (floor) { zoom = 1; at = { x: vw / 2, y: floor, sy: 0.88 }; }
    const was = map && map.vw === vw && map.vh === vh && map.w === w && map.h === h ? map.aim : null;
    const e = was ? 1 - Math.exp(-dt / 0.9) : 1;
    const aim = was ? { zoom: lerp(was.zoom, zoom, e), x: lerp(was.x, at.x, e), y: lerp(was.y, at.y, e), sy: lerp(was.sy, at.sy, e) } : { zoom, x: at.x, y: at.y, sy: at.sy };
    return Object.assign(fit(vw, vh, w, h, aim.zoom, aim), { aim });
  }
  const put = (map, p) => ({ x: map.ox + p.x * map.k, y: map.oy + p.y * map.k });

  /** Where a drum hangs for this body, in picture pixels. Short arms get it a little nearer. */
  function hang(b, d) {
    const k = clamp((b.arm || 1.1) / 1.2, 0.86, 1);
    return { x: b.anchor.x + d.x * lerp(1, k, 0.7) * b.unit, y: b.anchor.y + d.y * b.unit };
  }
  const kitOf = (n) => S.KIT.filter((d) => n === 4 || !d.high);

  /** The drums of one player on the screen: { id: { x, y, r, high, way } }. */
  function layout(map, body, n, box) {
    const u = body.unit * map.k, out = {};
    // never too small to see from across the room
    const r = clamp(u * 0.42, map.h * 0.07, Math.min(map.h * 0.115, (box.x1 - box.x0) * 0.11));
    for (const d of kitOf(n)) {
      const p = put(map, hang(body, d));
      const way = d.x < 0 ? -1 : 1;
      const q = d.high ? r * 1.02 : r;
      out[d.id] = { id: d.id, high: d.high, way, r: q, x: clamp(p.x, box.x0 + q * 1.15, box.x1 - q * 1.15), y: clamp(p.y, map.h * (CLOUD + 0.13), map.h * 0.84) };
    }
    // the cymbals' lanes stay clear of the drums' lanes
    for (const [far, near] of [['splash', 'boom'], ['crash', 'crack']]) {
      const f = out[far], n2 = out[near];
      if (!f) continue;
      const gap = r * 1.5;
      if ((f.x - n2.x) * f.way < gap) f.x = clamp(n2.x + f.way * gap, box.x0 + f.r * 1.05, box.x1 - f.r * 1.05);
      if ((f.x - n2.x) * f.way < gap) n2.x = f.x - f.way * gap;
    }
    return out;
  }

  /** The keys of the floor keyboard on the screen, in the same form as the drums. */
  function layKeys(map, board, box) {
    const n = S.KEYS, u = board.unit * map.k;
    const w = clamp(S.KEY_WIDE * u, map.h * 0.09, (box.x1 - box.x0) * 0.235);
    const p = put(map, board), half = (n * w) / 2 + w * 0.1;
    const cx = clamp(p.x, box.x0 + half, box.x1 - half), y = clamp(p.y, map.h * 0.5, map.h * 0.87);
    const out = {};
    for (let i = 0; i < n; i++) out[`k${i}`] = { id: `k${i}`, x: cx + (i - (n - 1) / 2) * w, y, r: w * 0.5, w, way: i < n / 2 ? -1 : 1 };
    return out;
  }

  /** Sticks in the player's own hands: up when the hand is up, out over the drum as it comes down. */
  function sticks(x, map, pl, pads) {
    const b = pl.body, u = b.unit * map.k;
    if (!b.seen || !b.raw) return;
    for (const side of ['L', 'R']) {
      const h = b.hands[side];
      if (!h) continue;
      const p = put(map, h), way = side === 'L' ? -1 : 1;
      const near = Object.values(pads).filter((d) => d.way === way).sort((m, n) => Math.abs(m.y - p.y) - Math.abs(n.y - p.y))[0];
      const k = near ? clamp(1 - (near.y - near.r * 0.2 - p.y) / (u * 0.6), 0, 1) : 0;
      const was = pl.swing[side] === undefined ? k : pl.swing[side];
      pl.swing[side] = was + (k - was) * 0.5;
      const a = lerp(-1.95, -0.12, pl.swing[side]);
      A.stick(x, p.x, p.y, way > 0 ? a : Math.PI - a, Math.max(u * 0.5, map.h * 0.085), pl.state && pl.state.streak >= 10);
    }
  }

  /** Glowing prints under the feet of the player on the keyboard. */
  function feet(x, map, pl) {
    const b = pl.body;
    if (!b.seen || !b.raw) return;
    for (const i of [15, 16]) {
      if (b.raw[i].score < 0.22) continue;
      const p = put(map, b.raw[i]);
      A.foot(x, p.x, p.y + b.unit * map.k * 0.06, Math.max(b.unit * map.k * 0.13, map.h * 0.018), (pl.board.y - b.raw[i].y) / b.unit > 0.12);
    }
  }

  /** One player's lanes, falling beats, drums and sticks. */
  function side(x, g, pl) {
    const { map, clock } = g;
    const { state: s, body: b, box } = pl;
    if (!b.anchor || !b.unit) return;
    if (s.chart.keys && !pl.board) return;
    const t = g.t - (g.outDelay || 0); // what is being heard right now
    const h = map.h, cloudY = h * CLOUD;
    const keys = s.chart.keys;
    const pads = pl.pads = keys ? layKeys(map, pl.board, box) : layout(map, b, s.chart.kit, box);
    const beat = s.chart.beat;
    const list = Object.values(pads);
    const lowest = Math.max(...list.map((d) => d.y));
    const speed = (lowest - cloudY) / E.FALL;
    const coming = s.notes.filter((n) => pads[n.lane] && n.state !== 'hit' && n.t - t < E.FALL + 0.2 && t - n.t < 0.75);
    const nearOf = {};
    for (const n of coming) if (n.state === 'wait') { const k = clamp(1 - Math.abs(n.t - t) / Math.min(0.7, beat * 1.1), 0, 1); nearOf[n.lane] = Math.max(nearOf[n.lane] || 0, k); }
    for (const d of list) A.lane(x, d.x, cloudY * 0.7, keys ? d.y - d.w * 0.3 : d.y, keys ? d.w * 0.86 : d.r * 1.15, d.id, nearOf[d.id] || 0);
    // cymbals behind, drums in front
    if (keys) A.keyboard(x, list.map((d) => ({ id: d.id, x: d.x, hit: pl.hit[d.id] || 0, near: nearOf[d.id] || 0 })), list[0].y, list[0].w, list[0].w * 0.72);
    else for (const d of list.sort((p, q) => p.y - q.y)) {
      const hit = pl.hit[d.id] || 0;
      if (d.high) A.cymbal(x, d.x, d.y, d.r, d.id, hit, nearOf[d.id] || 0, clock, d.way);
      else A.drum(x, d.x, d.y, d.r, d.id, hit, nearOf[d.id] || 0);
    }
    const yOf = (n) => pads[n.lane].y - (n.t - t) * speed;
    // a bar joins two beats that come together
    for (const n of coming) {
      if (!n.pair || n.state !== 'wait') continue;
      const m = coming.find((q) => q.id > n.id && q.t === n.t && q.state === 'wait');
      if (!m) continue;
      const y0 = yOf(n), y1 = yOf(m);
      if (Math.min(y0, y1) < cloudY) continue;
      x.save();
      x.lineCap = 'round';
      for (const [lw, c] of [[h * 0.017, A.C.night], [h * 0.009, '#fff']]) { x.lineWidth = lw; x.strokeStyle = c; x.beginPath(); x.moveTo(pads[n.lane].x, y0); x.lineTo(pads[m.lane].x, y1); x.stroke(); }
      x.restore();
    }
    for (let i = coming.length - 1; i >= 0; i--) {
      const n = coming[i], d = pads[n.lane], y = yOf(n);
      if (y < cloudY * 0.6) continue;
      const late = t - n.t;
      x.save();
      if (late > 0) x.globalAlpha *= clamp(1 - late / (n.state === 'miss' ? 0.75 : 0.5), 0, 1);
      if (keys) A.hail(x, d.x, y - d.w * 0.1, d.w * 0.74, d.w * 0.4, n.lane, { lost: n.state === 'miss' });
      else A.drop(x, d.x, y - d.r * 0.1, d.r * 0.47, n.lane, { lost: n.state === 'miss' });
      x.restore();
    }
    if (keys) feet(x, map, pl);
    else sticks(x, map, pl, pads);
  }

  /**
   * One picture of the game. g: { players: [{ state, body, box, hit, swing }], map, t (song seconds),
   * outDelay, clock (for wobbles), fx, dt, shake (0 to 1), power (0 to 1), safeRight }.
   */
  function draw(x, g) {
    const { map, clock, fx } = g;
    const { w, h } = map;
    x.save();
    if (g.shake > 0) x.translate(Math.sin(clock * 71) * g.shake * h * 0.006, Math.sin(clock * 57) * g.shake * h * 0.008);
    for (const pl of g.players) side(x, g, pl);
    A.clouds(x, w, h * CLOUD, clock, g.power || 0);
    fx.draw(x, g.dt);
    x.restore();
    hud(x, g);
  }

  function hud(x, g) {
    const { map } = g;
    const { w, h } = map;
    const s = g.players[0].state, chart = s.chart, band = g.band;
    const size = Math.min(h * 0.08, w * (band ? 0.06 : 0.09));
    const pad = size * 0.45;
    if (band && !chart.warm) {
      A.words(x, String(band.score), w / 2, size * 0.72, size, '#fff');
      for (const pl of g.players) {
        const left = pl.box.x0 < w * 0.25, px = left ? pad : w - pad - (g.safeRight || 0), al = { align: left ? 'left' : 'right' };
        A.words(x, pl.state.chart.keys ? 'Keyboard' : 'Drums', px, size * 0.55, size * 0.56, pl.state.chart.keys ? A.LANE.k1.a : A.LANE.boom.a, al);
        if (pl.state.streak >= 3) A.words(x, `${pl.state.streak} in a row`, px, size * 1.2, size * 0.5, A.C.bolt, al);
      }
    }
    if (!chart.warm && !band) {
      const m = E.mistakes(s), mult = E.multiplier(s.streak);
      A.words(x, String(s.score), pad, size * 0.72, size, '#fff', { align: 'left' });
      A.words(x, `${m} ${m === 1 ? 'mistake' : 'mistakes'}`, pad, size * 1.55, size * 0.5, m ? '#ffb3ba' : A.C.ok, { align: 'left' });
      const right = w - pad - (g.safeRight || 0);
      if (s.streak >= 3) A.words(x, `${s.streak} in a row`, right, size * 0.6, size * 0.6, A.C.bolt, { align: 'right' });
      if (mult > 1) A.words(x, `points ×${mult}`, right, size * 1.25, size * 0.46, '#fff', { align: 'right' });
    }
    if (!chart.warm) {
      // how far through the song: a gutter that fills with rain
      const gw = Math.min(w * 0.7, h * 1.1), gh = h * 0.018, gx = (w - gw) / 2, gy = h * 0.968;
      const k = clamp(g.t / chart.length, 0, 1);
      x.fillStyle = 'rgba(15,23,48,0.85)';
      x.beginPath(); x.roundRect(gx - gh * 0.4, gy - gh * 0.9, gw + gh * 0.8, gh * 1.8, gh); x.fill();
      x.fillStyle = A.LANE.crack.a;
      x.beginPath(); x.roundRect(gx, gy - gh * 0.5, Math.max(gh, gw * k), gh, gh * 0.5); x.fill();
    }
    // the count before the first beat
    const { beat } = chart, left = E.COUNT_IN * beat - g.t, count = Math.ceil(left / beat);
    const mid = Math.min(h * 0.17, w * 0.17);
    if (g.t > -0.05 && left > -beat * 0.7) {
      const k = 1 - (((g.t / beat) % 1) + 1) % 1;
      if (count > 0) A.words(x, String(E.COUNT_IN + 1 - count), w / 2, h * 0.55, mid * (1.2 + 0.4 * k), A.C.bolt);
      else A.words(x, chart.warm ? 'Hit!' : 'Play!', w / 2, h * 0.55, mid * (1.1 + 0.3 * k), A.C.ok);
    }
    if (chart.warm) for (const pl of g.players) A.words(x, `${band ? '' : 'Warm-up: '}${pl.state.chart.keys ? 'Stomp each key as its beat lands' : 'Hit each drum as the drop lands on it'}`, (pl.box.x0 + pl.box.x1) / 2, h * 0.955, h * 0.05, '#fff', { max: (pl.box.x1 - pl.box.x0) * 0.92 });
  }

  root.DrumStage = { CLOUD, fit, follow, put, hang, layout, layKeys, kitOf, draw };
})(typeof window !== 'undefined' ? window : globalThis);
