/* Run Hop Bop: the rules. Ten stages, running, jumping, falling, bad guys to box. No drawing, no page and
   no camera here, so the page and the tests share it. The child's body reaches it in three ways only:
   legs() says how fast they are jogging on the spot, jump() that they jumped, punch() that they punched.

   One unit is a tile. x grows to the right. h is height, and grows upward. */
(function (root) {
  'use strict';
  const DT = 1 / 120;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /** How fast the hero goes for so many steps a second. Slow jogging walks, running runs. */
  const PACE = [[0.6, 1.5], [1.5, 2.1], [2.4, 3.2], [3.2, 4.6], [4.2, 5.8], [5, 6.2]];
  const TOP = 6.2;
  function speedOf(cadence) {
    if (!(cadence > 0)) return 0;
    if (cadence <= PACE[0][0]) return PACE[0][1];
    for (let i = 1; i < PACE.length; i++) {
      const [c1, v1] = PACE[i], [c0, v0] = PACE[i - 1];
      if (cadence <= c1) return v0 + ((v1 - v0) * (cadence - c0)) / (c1 - c0);
    }
    return TOP;
  }
  /** 'still', 'walk', 'jog' or 'run', for the hero's legs and the shoe on the screen. */
  const gaitOf = (v) => (v < 0.4 ? 'still' : v < 2.7 ? 'walk' : v < 4.7 ? 'jog' : 'run');

  const PHYS = {
    gravity: 23.75, up: 9.5, // 0.8 seconds in the air, 1.9 tiles high
    airBase: 3.2, airRun: 0.5, // how far a jump goes: 2.5 tiles standing still, nearly 5 at a run
    padUp: 1.45, // a jump from a bouncy pad
    speedUp: 14, slowDown: 9, // how quickly the hero follows the child's legs
    hang: 0.3, // running on air past an edge before falling (the camera's delay is added)
    runUp: 0.95, // a child stops to gather for a jump: the run before it still counts
    maxFall: 17,
  };
  const HERO = { w: 0.7, h: 1.45 };
  const HEARTS = 3;
  const SAFE = 1.6; // seconds without harm after losing a heart
  const FOE = { reach: 1.55, big: 2.15, dizzy: 1.5, breakAt: 2 };
  const VENT = { on: 1.5, off: 2.7, warn: 1, w: 1.1, grace: 0.75 };
  const ROLL = { r: 0.42, every: 1.9 };

  /*
   * A stage is a row of pieces, read left to right:
   *   r8  flat ground, 8 long, with bells        q4  the same without bells
   *   g3  a gap: jump or fall                    h   something lying in the way: jump over it
   *   hh  two of them together                   u1 d1  the ground goes up or down (up has to be jumped)
   *   p   a bouncy pad and a wide gap            b9  a bridge that falls down behind the hero: run!
   *   o2  a shooter that rolls two at the hero          v   a spout that shoots up and stops again: wait, then go
   *   f5  a bad guy who takes 5 punches          K9  a big one
   *   C   a flag to start again from             +   a heart
   */
  const STAGES = [
    { id: 1, name: 'Buttercup Hills', place: 'hills', foe: 'tuft', teach: 'Jog to go. Jump over the gaps!', wind: 3.4, roll: 2.2, bridge: 2.2,
      map: 'r10 g1.8 r8 h r8 g1.8 r6 f3 r7 u1 r6 d1 r6 g2 r5 C r8 h r6 g2.2 r7 f4 r6 g2 r4 g2 r8' },
    { id: 2, name: 'Shell Beach', place: 'beach', foe: 'crab', teach: 'Run faster for the bigger gaps!', wind: 3.2, roll: 2.3, bridge: 2.3,
      map: 'r9 g2 r6 hh r7 g2.8 r7 f4 r7 g2.2 r3.4 g2.2 r6 u1 r5 g2 r6 d1 C r7 g3 r6 h r5 h r6 f5 r6 b9 r6 g2.8 r8' },
    { id: 3, name: 'Acorn Wood', place: 'wood', foe: 'tuft', teach: 'Things come rolling: hop over them!', wind: 3, roll: 2.4, bridge: 2.4,
      map: 'r9 h r6 o1 r15 g2.6 r6 f5 r6 u1 r4 u1 r5 g2.4 r5 d1 r5 p r7 C r5 o2 r16 hh r6 b10 r6 g3 r7 f5 r6 g2.4 r3.4 g2.4 r3.4 g2.4 r8' },
    { id: 4, name: 'Red Canyon', place: 'canyon', foe: 'spike', teach: 'Stand still while the dust shoots up!', wind: 2.9, roll: 2.6, bridge: 2.6,
      map: 'r9 g2.8 r7 v r7 h r6 f5 r6 g3.2 r7 o2 r16 u1 r4 g2.4 r4 u1 r5 v r6 C d2 r6 b11 r7 g3 r3.6 g3 r7 f6 r6 hh r5 v r6 p r6 + r5 f5 r6 g3.2 r8' },
    { id: 5, name: 'Frosty Peak', place: 'snow', foe: 'snow', teach: 'Box the Big Snag to get past!', wind: 2.8, roll: 2.8, bridge: 2.8,
      map: 'r9 o2 r16 g3 r6 f6 r6 u1 r4 u1 r4 g2.8 r5 h r5 d1 r5 b12 r7 C g3.2 r3.6 g3.2 r6 v r5 v r7 o3 r16 f6 r6 p r6 g3 r7 + C r8 K18 r7' },
    { id: 6, name: 'Glitter Cave', place: 'cave', foe: 'rock', teach: 'Mind the drops in the dark!', wind: 2.7, roll: 2.9, bridge: 2.9,
      map: 'r8 g3 r3.4 g3 r6 v r6 f6 r6 hh r5 hh r6 b12 r3 g2.6 r7 u1 r4 g3 r4 u1 r4 g3 r6 d2 r6 C o3 r16 f7 r6 g3.6 r7 v r5 v r6 p r6 + g3 r3.4 g3 r3.4 g3 r7 f6 r8' },
    { id: 7, name: 'Tangle Jungle', place: 'jungle', foe: 'vine', teach: 'When a bad guy stamps, jump!', wind: 2.6, roll: 3, bridge: 3.1, stomps: true,
      map: 'r8 h r4 g3 r6 f6 r6 b13 r6 g3.4 r3.6 g3.4 r6 o3 r16 u1 r4 u1 r4 h r5 g3 r5 d1 r5 f7 r6 C v r5 g3.2 r6 v r6 p r5 p r7 + hh r5 g3.6 r7 b10 r3 g2.8 r6 f7 r6 g3.4 r8' },
    { id: 8, name: 'Lantern Rooftops', place: 'roofs', foe: 'rock', teach: 'Roof to roof: run and leap!', wind: 2.5, roll: 3.1, bridge: 3.2, stomps: true,
      map: 'r8 g3 r5 u1 r5 g3 r5 u1 r5 g3.4 r5 d1 r5 f7 r6 g3.6 r5 g3 r5 h r5 b12 r6 C o3 r16 g3.6 r4 g3.2 r4 g3.6 r6 v r5 f7 r6 p r6 + u1 r4 g3 r4 d2 r6 v r5 v r6 f8 r6 g3.8 r7 b12 r3 g3 r8' },
    { id: 9, name: 'Cloud Castle', place: 'clouds', foe: 'snow', teach: 'Big jumps, high up!', wind: 2.4, roll: 3.2, bridge: 3.4, stomps: true,
      map: 'r8 p r6 g3.4 r3.6 g3.4 r3.6 g3.4 r6 f7 r6 v r5 g3.6 r6 b14 r5 g3 r6 o3 r16 C u1 r4 g3.4 r4 u1 r4 g3.4 r5 d1 r5 f8 r6 hh r4 g3.6 r5 v r5 v r6 + p r5 p r6 b12 r3 g3 r6 o3 r16 f8 r6 g3.8 r4 g3.6 r8' },
    { id: 10, name: 'Ember Mountain', place: 'ember', foe: 'spike', teach: 'Win back the biggest bell!', wind: 2.3, roll: 3.3, bridge: 3.5, stomps: true,
      map: 'r8 g3.4 r5 o3 r16 f8 r6 v r5 g3.6 r3.8 g3.6 r6 b14 r3 g3 r6 hh r5 v r5 u1 r4 g3.4 r4 u1 r5 f8 r5 d2 r6 C p r5 g3.6 r6 o3 r16 v r5 v r5 g3.8 r6 b14 r6 + f8 r6 g3.6 r4 g3.6 r4 g3.6 r7 + C r8 K26 r7' },
  ];

  /** Turns a stage's pieces into ground, gaps and things. */
  function build(n) {
    const def = STAGES[n - 1];
    if (!def) throw new Error('No stage ' + n);
    const lv = { n, name: def.name, place: def.place, ground: [], bells: [], blocks: [], pads: [], bridges: [], rollers: [], shooters: [], vents: [], foes: [], flags: [], hearts: [], gaps: [], start: 1.8, goal: 0, w: 0 };
    let x = -6, h = 0, seg = null;
    const open = () => { if (!seg) { seg = { x0: x, x1: x, h }; lv.ground.push(seg); } };
    const run = (len) => { open(); x += len; seg.x1 = x; };
    const gap = (w, hop) => {
      lv.gaps.push({ x0: x, x1: x + w });
      // bells hang along the way a good jump goes
      const k = Math.max(3, Math.round(w * 1.2));
      for (let i = 0; i < k; i++) { const q = (i + 0.5) / k; lv.bells.push({ x: x - 0.5 + q * (w + 1), h: h + 0.9 + 4 * q * (1 - q) * (hop || 1.35) }); }
      x += w; seg = null;
    };
    const bells = (from, len) => { const k = Math.floor((len - 1.6) / 1.25), off = (len - (k - 1) * 1.25) / 2; for (let i = 0; i < k; i++) lv.bells.push({ x: from + off + i * 1.25, h: h + 0.75 }); };
    run(9.6); // some ground behind the hero and under them
    for (const p of def.map.split(' ')) {
      const k = p[0], v = parseFloat(p.slice(1)) || 0;
      if (k === 'r') { const a = x; run(v); if (v >= 3.4) bells(a, Math.min(v, 9)); } else if (k === 'q') run(v);
      else if (k === 'g') gap(v);
      else if (k === 'h') { run(1.2); const two = p === 'hh', w = two ? 1.5 : 0.8; lv.blocks.push({ x: x, w, h, tall: 0.8, two, v: lv.blocks.length }); for (let i = 0; i < 3; i++) lv.bells.push({ x: x + w / 2 + (i - 1) * 0.9, h: h + (i === 1 ? 2.2 : 1.85) }); run(w + 2.4); } else if (k === 'u') { seg = null; h += v; open(); run(0.6); } else if (k === 'd') { seg = null; h -= v; open(); run(0.6); } else if (k === 'p') {
        run(2.3); lv.pads.push({ x: x - 2.1, w: 2.1, h }); gap(3.6, 2.9);
      } else if (k === 'b') {
        const b = { x0: x, x1: x + v, h, speed: def.bridge }; lv.bridges.push(b); seg = null; lv.ground.push({ x0: x, x1: x + v, h, bridge: lv.bridges.length - 1 });
        bells(x, v); x += v; seg = null;
      } else if (k === 'o') { const from = x + 12.4; lv.shooters.push({ x: from, h, trigger: x - 1, n: v }); for (let i = 0; i < v; i++) lv.rollers.push({ x: from, h, shooter: lv.shooters.length - 1, i, speed: def.roll }); } else if (k === 'v') { run(1.6); lv.vents.push({ x: x, h, off: (lv.vents.length * 1.7) % (VENT.on + VENT.off) }); run(VENT.w + 1.8); } else if (k === 'f' || k === 'K') { run(2.6); lv.foes.push({ x, h, hp: v, big: k === 'K', kind: k === 'K' ? 'boss' : def.foe, n: lv.foes.length }); run(2.4); } else if (k === 'C') { run(1.2); lv.flags.push({ x, h }); run(1.6); } else if (k === '+') { run(1); lv.hearts.push({ x, h: h + 0.9 }); run(1.2); } else throw new Error('Unknown piece ' + p);
    }
    lv.goal = x - 3; lv.goalH = h;
    lv.bells = lv.bells.filter((b) => b.x < lv.goal - 2.4 && !lv.foes.some((f) => Math.abs(f.x - b.x) < 1.5));
    run(9);
    lv.w = x;
    return lv;
  }

  function createState(n, o) {
    o = o || {};
    const lv = build(n), def = STAGES[n - 1];
    const s = {
      n, lv, def, t: 0, left: 0, phase: 'play', until: 0, // play | fallen | gong | won | out
      hero: { x: lv.start, h: 0, vx: 0, vy: 0, ground: true, hang: 0, airV: 0, hop: 0, teeter: false, bump: 0, face: 1, runT: 0, safe: 0, jumps: 0, blocked: '', skid: 0, skids: false },
      legs: { cadence: 0, want: 0, at: -9, fresh: false }, lag: o.lag ?? 0.15, best: [], buffer: -9, jumpT: -9,
      hearts: HEARTS, lost: 0, bells: lv.bells.map(() => false), got: 0, taken: lv.hearts.map(() => false), flag: -1, flags: lv.flags.map(() => false),
      foes: lv.foes.map((f) => ({ ...f, max: f.hp, act: 'guard', at: 0, until: 1.6, breaks: 0, hitT: -9, side: 1, alive: true, goneT: -9, fightT: -9, n: f.n, turn: 0 })),
      rollers: lv.rollers.map((r) => ({ ...r, spin: 0, state: 'wait', vy: 0 })), shooters: lv.shooters.map(() => ({ at: -1, shotT: -9 })), bridges: lv.bridges.map((b) => ({ front: b.x0 - 1.2, on: false })),
      pending: null, fight: -1, gongT: 0, tally: { punches: 0, jumps: 0, falls: 0, steps: 0, foes: 0 }, stars: 0, safeAt: { x: lv.start, h: 0 }, events: [], easy: o.easy || 0, time: 0, moving: 0,
    };
    if (o.flag >= 0 && lv.flags[o.flag]) { s.flag = o.flag; for (let i = 0; i <= o.flag; i++) s.flags[i] = true; restart(s, lv.flags[o.flag].x, lv.flags[o.flag].h); s.bells = lv.bells.map((b) => b.x < s.hero.x); for (const f of s.foes) if (f.x < s.hero.x) { f.alive = false; } s.again = true; s.got = 0; s.total = lv.bells.filter((b) => b.x >= s.hero.x).length; } else s.total = lv.bells.length;
    return s;
  }
  const ev = (s, type, more) => { s.events.push(Object.assign({ type }, more)); if (s.events.length > 200) s.events.shift(); };
  function drain(s) { const e = s.events; s.events = []; return e; }

  // ---- where the ground is -------------------------------------------------------------------------
  function gone(s, g, x) { return g.bridge !== undefined && s.bridges[g.bridge].on && x < s.bridges[g.bridge].front; }
  /** The highest ground under a foot at x that is no higher than `top`. null over a gap. */
  function groundAt(s, x, top) {
    let best = null;
    for (const g of s.lv.ground) if (x >= g.x0 && x <= g.x1 && g.h <= top + 0.02 && !gone(s, g, x) && (best === null || g.h > best)) best = g.h;
    return best;
  }
  const FOOT = 0.26;
  const reachOf = (f) => (f.big ? FOE.big : FOE.reach);
  function under(s, x, top) {
    const a = groundAt(s, x - FOOT, top), b = groundAt(s, x + FOOT, top);
    return a === null ? b : b === null ? a : Math.max(a, b);
  }
  /** What stops the hero on the way to x: a step up, something lying there, a bad guy, the big bell. */
  function wall(s, from, x, h) {
    const front = x + HERO.w / 2, was = from + HERO.w / 2;
    let stop = null, why = '';
    const at = (edge, w) => { if (was <= edge + 0.05 && front > edge && (stop === null || edge < stop)) { stop = edge; why = w; } };
    for (const g of s.lv.ground) if (g.h > h + 0.12) at(g.x0, 'step');
    for (const b of s.lv.blocks) if (h < b.h + b.tall - 0.12) at(b.x, 'block');
    for (const f of s.foes) if (f.alive) at(f.x - reachOf(f) + HERO.w / 2, 'foe');
    if (s.phase === 'play') at(s.lv.goal - 1.2, 'goal');
    return stop === null ? null : { x: stop - HERO.w / 2, why };
  }
  /** Standing on something that lies in the way counts as ground too. */
  function floorUnder(s, x, top) {
    let g = under(s, x, top);
    for (const b of s.lv.blocks) { const t = b.h + b.tall; if (x + FOOT > b.x && x - FOOT < b.x + b.w && t <= top + 0.02 && (g === null || t > g)) g = t; }
    return g;
  }

  // ---- what the child does -----------------------------------------------------------------------------
  /** cadence: steps a second, 0 when the legs are still. */
  function legs(s, cadence) {
    const v = speedOf(cadence);
    s.legs.cadence = cadence;
    s.legs.want = v;
    if (v > 0) s.legs.at = s.t;
  }
  const running = (s) => s.legs.want > 0;
  function runUp(s) { let m = s.hero.vx; for (const b of s.best) m = Math.max(m, b.v); return m; }

  function jump(s) {
    const p = s.hero;
    s.jumpT = s.t;
    if (s.pending) { ev(s, 'phew', { x: p.x, h: p.h }); s.pending = null; }
    if (s.phase !== 'play') return false;
    if (!p.ground && !(p.hang > 0)) { s.buffer = s.t; return false; }
    takeOff(s);
    return true;
  }
  function takeOff(s) {
    const p = s.hero, pad = s.lv.pads.find((q) => p.x > q.x - 0.45 && p.x < q.x + q.w + 0.75 && Math.abs(p.h - q.h) < 0.4);
    const v = runUp(s), k = pad ? PHYS.padUp : 1;
    p.airV = s.fight >= 0 ? 0 : PHYS.airBase + PHYS.airRun * v;
    p.vy = PHYS.up * k;
    p.keep = v;
    p.ground = false; p.hang = 0; p.teeter = false; p.jumps++; p.jumped = true;
    s.buffer = -9;
    s.tally.jumps++;
    ev(s, 'jump', { x: p.x, h: p.h, pad: !!pad });
  }

  /** A punch. Answers what it did: 'hit', 'dizzy' (a hit on a dizzy one), 'break', 'down', 'gong' or '' (thin air). */
  function punch(s, hand) {
    s.tally.punches++;
    s.fist = { hand, t: s.t };
    if (s.phase === 'gong') { ring(s); return 'gong'; }
    if (s.phase !== 'play' || s.fight < 0) { ev(s, 'swish'); return ''; }
    const f = s.foes[s.fight];
    const dizzy = f.act === 'dizzy';
    f.hp -= dizzy ? 1.5 : 1;
    f.hitT = s.t;
    f.side = hand === 'L' ? -1 : 1;
    if (f.hp <= 0) {
      f.alive = false; f.goneT = s.t; s.fight = -1; s.tally.foes++; s.pending = null;
      ev(s, 'down', { x: f.x, h: f.h, big: f.big, kind: f.kind });
      return 'down';
    }
    if (f.act === 'wind') {
      f.breaks++;
      if (f.breaks >= FOE.breakAt + (f.big ? 1 : 0)) { act(s, f, 'dizzy', FOE.dizzy); ev(s, 'break', { x: f.x, h: f.h, hand }); return 'break'; }
    }
    ev(s, 'hit', { x: f.x, h: f.h, hand, dizzy, big: f.big });
    return dizzy ? 'dizzy' : 'hit';
  }

  // ---- losing and coming back ----------------------------------------------------------------------------
  function lose(s, why) {
    const p = s.hero;
    s.hearts--; s.lost++;
    ev(s, 'ouch', { why, x: p.x, h: p.h, left: s.hearts });
    if (s.hearts <= 0) { s.phase = 'out'; s.until = s.t + 1.4; ev(s, 'out'); return true; }
    return false;
  }
  function fallen(s) {
    s.tally.falls++;
    s.pending = null;
    if (lose(s, 'fall')) return;
    s.phase = 'fallen';
    s.until = s.t + 0.9;
  }
  function restart(s, x, h) {
    Object.assign(s.hero, { x, h, vx: 0, vy: 0, ground: true, hang: 0, airV: 0, teeter: false, bump: 0, safe: SAFE, keep: 0, skid: 0, skids: false });
    s.best = []; s.buffer = -9; s.pending = null; s.fight = -1;
    s.bridges.forEach((b, i) => { b.on = false; b.front = s.lv.bridges[i].x0 - 1.2; });
  }
  /** Back to firm ground, with room for a run-up before what went wrong. */
  function comeBack(s) {
    const { x, h } = s.safeAt;
    restart(s, x, h);
    s.phase = 'play';
    ev(s, 'back', { x, h });
  }
  function harm(s, why, push) {
    const p = s.hero;
    if (p.safe > 0 || s.phase !== 'play') return;
    p.safe = SAFE;
    if (lose(s, why)) return;
    if (push) { p.vx = -push; p.shove = 0.25; }
  }

  // ---- the bad guys --------------------------------------------------------------------------------------
  function act(s, f, name, len) { f.act = name; f.at = s.t; f.until = s.t + len; f.breaks = 0; }
  function box(s, f) {
    const slow = 1 + 0.25 * s.easy, wind = s.def.wind * slow;
    if (s.t < f.until) return;
    if (f.act === 'guard') {
      f.turn++;
      const stamp = (s.def.stomps || f.big) && f.turn % (f.big ? 2 : 3) === 0;
      act(s, f, stamp ? 'lift' : 'wind', stamp ? 1.7 * slow : wind);
      ev(s, stamp ? 'lift' : 'wind', { x: f.x, h: f.h });
    } else if (f.act === 'wind') { act(s, f, 'swing', 0.35); s.pending = { at: s.t, why: 'foe', push: 0 }; s.pending.sure = true; ev(s, 'swing', { x: f.x }); } else if (f.act === 'lift') { act(s, f, 'stamp', 0.6); s.pending = { at: s.t + 0.12, why: 'stamp' }; if (s.t - s.jumpT < 0.5) { s.pending = null; ev(s, 'phew', { x: s.hero.x, h: s.hero.h }); } ev(s, 'stamp', { x: f.x, h: f.h }); } else act(s, f, 'guard', (f.act === 'dizzy' ? 0.7 : 1.3) * (f.big ? 0.85 : 1));
  }

  function ring(s) {
    if (s.phase !== 'gong') return;
    s.phase = 'won';
    s.until = s.t + 2.2;
    const share = s.total ? s.got / s.total : 1;
    s.stars = s.again ? 1 : 1 + (share >= 0.7 ? 1 : 0) + (s.lost <= 1 ? 1 : 0);
    ev(s, 'gong', { x: s.lv.goal, h: s.lv.goalH });
  }

  // ---- one small step of time -------------------------------------------------------------------------------
  function step(s) {
    const p = s.hero, lv = s.lv;
    s.t += DT;
    if (s.phase === 'fallen') { p.vy = Math.max(-PHYS.maxFall, p.vy - PHYS.gravity * DT); p.h += p.vy * DT; if (s.t >= s.until) comeBack(s); return; }
    if (s.phase === 'out') { if (!p.ground) { p.vy = Math.max(-PHYS.maxFall, p.vy - PHYS.gravity * DT); p.h += p.vy * DT; } if (s.t >= s.until) s.over = true; return; }
    if (s.phase === 'won') { if (s.t >= s.until) s.over = true; return; }
    s.time += DT;
    p.safe = Math.max(0, p.safe - DT);
    const want = s.legs.want;
    if (p.shove > 0) p.shove -= DT;
    if (s.pending && s.t > s.pending.at + (s.pending.sure ? 0.1 : s.lag + 0.12)) { const q = s.pending; s.pending = null; harm(s, q.why, q.push ?? 2.5); if (s.phase !== 'play') return; }

    if (p.ground || p.hang > 0) {
      const target = p.shove > 0 ? p.vx : s.fight >= 0 || s.phase === 'gong' ? 0 : want;
      const rate = target > p.vx ? PHYS.speedUp : PHYS.slowDown;
      p.vx += clamp(target - p.vx, -rate * DT, rate * DT);
      if (p.ground) { s.best.push({ t: s.t, v: p.vx }); while (s.best.length && s.t - s.best[0].t > PHYS.runUp) s.best.shift(); if (s.best.length > 200) s.best.shift(); }
    }
    s.moving = p.vx;
    // on thin air the hero gets no farther than about a tile: only a jump gets over
    const speed = p.ground ? p.vx : p.hang > 0 ? Math.min(p.vx * 0.55, 0.95 / (PHYS.hang + s.lag)) : p.airV;
    let nx = p.x + speed * DT;
    const stop = speed > 0 ? wall(s, p.x, nx, p.h) : null;
    p.blocked = '';
    if (stop) {
      nx = Math.min(nx, Math.max(p.x, stop.x));
      p.blocked = stop.why;
      if (p.ground) {
        if (stop.why === 'foe' && s.fight < 0) { s.fight = s.foes.findIndex((f) => f.alive && f.x - reachOf(f) >= nx - 0.1); const f = s.foes[s.fight]; if (f.fightT < 0) f.fightT = s.t; act(s, f, 'guard', 1.5); ev(s, 'fight', { big: f.big, n: s.fight, kind: f.kind }); } else if (stop.why === 'goal') { s.phase = 'gong'; s.gongT = s.t; ev(s, 'goal'); }
        if ((stop.why === 'step' || stop.why === 'block') && p.vx > 2.4 && s.t - (p.bumpT || -9) > 0.5) { ev(s, 'bump', { x: nx, h: p.h }); p.bump = 0.3; }
        if (stop.why === 'step' || stop.why === 'block') { p.vx = Math.min(p.vx, 1); p.bumpT = s.t; }
      }
    }
    // a spout: the hero skids to a stop in front of it, and only goes in when the child just keeps on jogging
    let skid = false;
    if (p.ground && speed > 0) for (const v of lv.vents) if (ventOn(s, v) && p.x + 0.45 <= v.x + 0.02 && nx + 0.45 > v.x && p.skid < VENT.grace + s.lag) { nx = v.x - 0.45; skid = true; p.vx = Math.min(p.vx, 1.5); }
    p.skid = skid ? p.skid + DT * (running(s) ? 1 : 0) : Math.max(0, p.skid - DT * 2);
    p.skids = skid;

    if (p.ground) {
      const g = floorUnder(s, nx, p.h);
      if (g === null || g < p.h - 0.05) {
        // the edge: legs that stopped stop the hero too, legs that go on run out on thin air
        if (!running(s) && floorUnder(s, p.x, p.h) === p.h && speed >= 0) { if (g === null) { p.vx = 0; nx = p.x; } else { p.ground = false; p.vy = 0; p.airV = Math.max(1, p.vx); p.jumped = false; } } else if (g === null && !(under(s, nx, p.h + 0.02) === p.h)) { p.ground = false; p.hang = PHYS.hang + s.lag; p.keep = p.vx; ev(s, 'edge', { x: nx }); } else { p.ground = false; p.vy = 0; p.airV = Math.max(1, p.vx); p.jumped = false; }
      }
      p.x = nx;
      p.teeter = p.ground && p.vx < 0.4 && !running(s) && s.fight < 0 && under(s, p.x + 0.45, p.h + 0.05) === null;
      if (p.ground && s.buffer > 0 && s.t - s.buffer < 0.28) takeOff(s);
    } else if (p.hang > 0) {
      p.hang -= DT;
      p.x = nx;
      if (floorUnder(s, p.x, p.h) === p.h) { p.hang = 0; p.ground = true; } else if (p.hang <= 0) { p.vy = 0; p.airV = 0; p.jumped = false; }
    } else {
      p.x = nx;
      const was = p.h;
      p.vy = Math.max(-PHYS.maxFall, p.vy - PHYS.gravity * DT);
      p.h += p.vy * DT;
      if (p.vy <= 0) {
        const g = floorUnder(s, p.x, was);
        // toes that only just touch the far side still hold on
        const reach = g === null || p.h > g ? null : g;
        if (reach !== null) land(s, reach);
        else if (p.h > -9 && s.phase === 'play') {
          const ledge = lv.ground.find((q) => !gone(s, q, q.x0 + 0.1) && p.x + 0.75 > q.x0 && p.x < q.x0 + 0.3 && p.h < q.h && p.h > q.h - 0.7);
          if (ledge && p.jumped && s.fight < 0) { p.x = ledge.x0 + 0.3; land(s, ledge.h); ev(s, 'scramble', { x: p.x, h: p.h }); }
        }
      }
      if (!p.ground && p.h < floorBelow(s) - 3.4) { fallen(s); return; }
    }
    if (p.ground) p.runT += p.vx * DT;
    p.bump = Math.max(0, p.bump - DT);

    // remember firm ground with a run-up
    if (p.ground && s.phase === 'play') {
      const g = lv.ground.find((q) => q.bridge === undefined && p.x >= q.x0 && p.x <= q.x1 && Math.abs(q.h - p.h) < 0.05);
      if (g) { const nextGap = g.x1; const back = Math.max(g.x0 + 0.8, Math.min(p.x, nextGap - 4.2)); s.safeAt = { x: clearOf(s, back, g), h: g.h }; }
    }

    for (let i = 0; i < lv.bridges.length; i++) {
      const b = lv.bridges[i], q = s.bridges[i];
      if (!q.on && p.ground && p.x > b.x0 + 0.2 && p.x < b.x1 && Math.abs(p.h - b.h) < 0.1) { q.on = true; q.front = b.x0 - 1.6; ev(s, 'bridge', { x: b.x0 }); }
      if (q.on && q.front < b.x1) { const before = Math.floor(q.front); q.front += b.speed * (1 - 0.15 * s.easy) * DT; if (Math.floor(q.front) !== before && q.front > b.x0) ev(s, 'plank', { x: before + 0.5, h: b.h }); }
    }
    s.lv.bells.forEach((b, i) => { if (!s.bells[i] && Math.abs(b.x - p.x) < 0.62 && b.h > p.h - 0.35 && b.h < p.h + HERO.h + 0.45) { s.bells[i] = true; s.got++; ev(s, 'bell', { x: b.x, h: b.h }); } });
    lv.hearts.forEach((q, i) => { if (!s.taken[i] && Math.abs(q.x - p.x) < 0.7 && Math.abs(q.h - p.h - 0.7) < 1.1) { s.taken[i] = true; if (s.hearts < HEARTS + 1) s.hearts++; ev(s, 'heart', { x: q.x, h: q.h }); } });
    lv.flags.forEach((q, i) => { if (!s.flags[i] && p.x > q.x - 0.3) { s.flags[i] = true; s.flag = i; ev(s, 'flag', { x: q.x, h: q.h }); } });
    for (const v of lv.vents) if (ventOn(s, v) && p.x + 0.28 > v.x && p.x - 0.28 < v.x + VENT.w && p.h < v.h + 3.4) harm(s, 'vent', 3.2);
    for (const r of s.rollers) roll(s, r);
    if (s.fight >= 0) box(s, s.foes[s.fight]);
    if (s.phase === 'gong' && s.t - s.gongT > 5) ring(s);
  }
  function land(s, h) {
    const p = s.hero;
    p.h = h; p.vy = 0; p.ground = true; p.airV = 0;
    p.vx = s.fight >= 0 ? 0 : Math.max(running(s) ? Math.min(s.legs.want, 2.4) : 0, Math.min(p.keep || 0, 2.4));
    ev(s, 'land', { x: p.x, h });
  }
  /** The lowest ground near the hero, to know when a fall is a fall. */
  function floorBelow(s) { let m = Infinity; for (const g of s.lv.ground) if (g.x1 > s.hero.x - 9 && g.x0 < s.hero.x + 9) m = Math.min(m, g.h); return m === Infinity ? 0 : m; }
  /** Not on top of a spout, inside a block or past a bad guy. */
  function clearOf(s, x, g) {
    for (const v of s.lv.vents) if (x > v.x - 0.9 && x < v.x + VENT.w + 0.5 && v.x > g.x0 && v.x < g.x1) x = Math.max(g.x0 + 0.4, v.x - 1.2);
    for (const b of s.lv.blocks) if (x > b.x - 0.5 && x < b.x + b.w + 0.4) x = s.hero.x > b.x + b.w ? b.x + b.w + 0.5 : b.x - 0.8;
    return x;
  }
  const ventPhase = (s, v) => (s.t + v.off) % (VENT.on + VENT.off);
  const ventOn = (s, v) => ventPhase(s, v) > VENT.off;

  function roll(s, r) {
    const p = s.hero;
    if (r.state === 'done') return;
    if (r.state === 'wait') { // the shooter sends them one after the other, until the hero is right in front of it
      const from = s.lv.shooters[r.shooter], q = s.shooters[r.shooter];
      if (q.at < 0) { if (p.x > from.trigger && p.ground) q.at = s.t; return; }
      if (p.x > r.x - 3.4) { r.state = 'done'; return; }
      if (s.t < q.at + 0.5 + r.i * ROLL.every) return;
      r.state = 'roll'; q.shotT = s.t; ev(s, 'roller', { x: r.x, h: r.h });
    }
    const v = r.speed * (1 - 0.12 * s.easy);
    r.x -= v * DT; r.spin -= (v * DT) / ROLL.r;
    const g = under(s, r.x, r.h + 0.05);
    if (g === null || g < r.h - 0.02) { r.vy -= PHYS.gravity * DT; r.h += r.vy * DT; if (g !== null && r.h < g) { r.h = g; r.vy = 0; } } else r.vy = 0;
    if (r.h < -8 || r.x < p.x - 14) { r.state = 'done'; return; }
    if (!r.met && s.phase === 'play' && Math.abs(r.x - p.x) < 0.62 && p.h < r.h + 0.62) {
      r.met = true;
      if (p.safe <= 0 && !s.pending) { s.pending = { at: s.t, why: 'roller', push: 2.5 }; ev(s, 'near', { x: r.x }); }
    }
    if (!r.over && r.x < p.x - 0.7) { r.over = true; if (!r.met) ev(s, 'cleared', { x: p.x, h: p.h }); }
  }

  /** Moves the game on by dt seconds. */
  function tick(s, dt) {
    s.left += Math.min(dt, 0.1);
    while (s.left >= DT) { s.left -= DT; step(s); if (s.over) return; }
  }

  /** What comes next in front of the hero, and how far off: for the signs on the screen and for tests. */
  function ahead(s) {
    const p = s.hero, out = [];
    for (const g of s.lv.gaps) if (g.x1 > p.x) out.push({ what: 'gap', x: g.x0, w: g.x1 - g.x0, d: g.x0 - p.x });
    for (const b of s.lv.blocks) if (b.x > p.x - 0.2) out.push({ what: 'block', x: b.x, w: b.w, d: b.x - p.x });
    for (const g of s.lv.ground) if (g.x0 > p.x) { const from = groundAt(s, g.x0 - 0.05, 99); if (from !== null && g.h > from + 0.12) out.push({ what: 'step', x: g.x0, w: 0, d: g.x0 - p.x }); }
    for (const v of s.lv.vents) if (v.x + VENT.w > p.x - 0.3) out.push({ what: 'vent', x: v.x, w: VENT.w, d: v.x - p.x, vent: v });
    for (const b of s.lv.bridges) if (b.x1 > p.x) out.push({ what: 'bridge', x: b.x0, w: b.x1 - b.x0, d: b.x0 - p.x });
    for (const f of s.foes) if (f.alive && f.x > p.x) out.push({ what: 'foe', x: f.x, w: 0, d: f.x - p.x });
    for (const r of s.rollers) if (r.state === 'roll' && !r.over) out.push({ what: 'roller', x: r.x, w: 0, d: r.x - p.x, v: r.speed });
    out.push({ what: 'goal', x: s.lv.goal, w: 0, d: s.lv.goal - p.x });
    return out.sort((a, b) => a.d - b.d);
  }

  root.BopEngine = { DT, STAGES, PHYS, HERO, HEARTS, FOE, VENT, ROLL, TOP, speedOf, gaitOf, build, createState, drain, legs, jump, punch, tick, ahead, ventOn, ventPhase, groundAt, floorUnder, runUp };
})(typeof window !== 'undefined' ? window : globalThis);
