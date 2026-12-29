/* Paws Up: one picture of the fight. Puts the ring, the opponent, the child's gloves, the small animal
   in the corner and the score on the screen. No rules here: it only reads the fight.
   The view is the child's own: it sinks when they duck and slides when they lean, so a punch that is
   dodged really goes past. */
(function (root) {
  'use strict';
  const { TAU, INK, clamp, lerp, smooth, oval, rounded, starPath, solid, dab, stroke, words, limb } = root.PawsInk;
  const { ANIMALS, REST, boxer, glove, dizzyStars } = root.PawsBoxers;
  const Ring = root.PawsRing, E = root.PawsEngine;
  const C = { GOLD: '#ffd52e', RED: '#ff4f4f', CREAM: '#fff6e5', SKY: '#6fe3ff', LIME: '#b8f23a', INK };

  // ---- sparks, rings and shouted words --------------------------------------------------------------
  function createFx() {
    let bits = [], notes = [], bangs = [];
    return {
      clear() { bits = []; notes = []; bangs = []; },
      stars(px, py, size, n, colors) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = (0.5 + Math.random()) * size * 6; bits.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - size * 1.5, r: size * (0.14 + Math.random() * 0.2), c: colors[i % colors.length], t: 0, life: 0.5 + Math.random() * 0.35, g: size * 9, star: true, a: Math.random() * 6 }); } },
      dust(px, py, size, n) { for (let i = 0; i < n; i++) bits.push({ x: px + (Math.random() - 0.5) * size, y: py, vx: (Math.random() - 0.5) * size * 5, vy: -Math.random() * size * 1.6, r: size * (0.2 + Math.random() * 0.2), c: 'rgba(255,255,255,.75)', t: 0, life: 0.6, g: -size, soft: true }); },
      bang(px, py, size, color, text) { bangs.push({ x: px, y: py, r: size, c: color, t: 0, a: Math.random(), text }); if (bangs.length > 4) bangs.shift(); },
      text(text, px, py, size, color, life) { notes = notes.filter((n) => Math.abs(n.y - py) > size * 0.9); notes.push({ text, x: px, y: py, size, color, t: 0, life: life || 0.9 }); },
      confetti(w, h, n) { const c = [C.GOLD, C.RED, C.SKY, '#fff', C.LIME, '#ff9ecb']; for (let i = 0; i < n; i++) bits.push({ x: Math.random() * w, y: -Math.random() * h * 0.5, vx: (Math.random() - 0.5) * h * 0.15, vy: h * (0.25 + Math.random() * 0.3), r: h * 0.008 + Math.random() * h * 0.008, c: c[i % c.length], t: 0, life: 3.4, g: h * 0.05, flat: Math.random() * TAU }); },
      draw(x, dt) {
        for (const b of bangs) {
          b.t += dt;
          const k = b.t / 0.34;
          if (k >= 1) continue;
          const s = b.r * (0.55 + 0.6 * smooth(k * 3)) * (1 - 0.25 * k);
          x.globalAlpha = clamp((1 - k) * 2.4, 0, 1);
          solid(x, starPath(b.x, b.y, s * 1.35, 11, 0.62, b.a), b.c, { line: b.r * 0.07 });
          solid(x, starPath(b.x, b.y, s * 0.86, 9, 0.6, b.a + 0.4), '#fff', { line: 0 });
          if (b.text) words(x, b.text, b.x, b.y, s * 0.72, C.RED, { tilt: -0.12, edge: INK });
          x.globalAlpha = 1;
        }
        for (const b of bits) {
          b.t += dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
          const k = clamp(1 - b.t / b.life, 0, 1);
          if (b.flat !== undefined) { x.save(); x.translate(b.x, b.y); x.rotate(b.flat + b.t * 5); x.fillStyle = b.c; const q = Math.cos(b.t * 9); x.fillRect(-b.r, -b.r * 0.6 * q, b.r * 2, b.r * 1.2 * q); x.restore(); } else if (b.star) solid(x, starPath(b.x, b.y, b.r * (0.4 + 0.6 * k), 5, 0.48, b.a + b.t * 6), b.c, { line: b.r * 0.13 });
          else { x.globalAlpha = k * 0.7; dab(x, b.x, b.y, b.r * (2 - k), b.r * (2 - k), b.c); x.globalAlpha = 1; }
        }
        for (const n of notes) {
          n.t += dt;
          const k = n.t / n.life;
          if (k >= 1) continue;
          const pop = n.t < 0.1 ? 0.6 + 5 * n.t : 1 + 0.1 * Math.max(0, 1 - (n.t - 0.1) * 8), W = x.canvas.width;
          x.globalAlpha = clamp((1 - k) * 4, 0, 1);
          words(x, n.text, n.x, n.y - n.size * 0.25 * k, n.size * pop, n.color, { max: W * 0.9, tilt: n.tilt || 0 });
          x.globalAlpha = 1;
        }
        bits = bits.filter((b) => b.t < b.life); bangs = bangs.filter((b) => b.t < 0.34); notes = notes.filter((n) => n.t < n.life);
      },
    };
  }

  // ---- how the opponent moves -----------------------------------------------------------------------
  /** How everything sits on a w by h screen: the size of a boxer, where they stand, where fists end up. */
  function layout(w, h) {
    const u = Math.min(h * 0.232, w * 0.225);
    return { w, h, u, feet: h * 0.5 + Math.min(h * 0.395, u * 1.95), hud: Math.min(h * 0.33, w * 0.27), big: Math.min(h * 0.13, w * 0.1) };
  }
  const mixArm = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), s: lerp(a.s, b.s, k), a: b.a === undefined && a.a === undefined ? undefined : lerp(a.a || 0, b.a || 0, k), up: k > 0.5 ? b.up : a.up, out: k > 0.5 ? b.out : a.out });
  const other = (k) => (k === 'L' ? 'R' : 'L');
  const flip = (p) => ({ x: -p.x, y: p.y, s: p.s, a: p.a === undefined ? undefined : -p.a, up: p.up, out: p.out });

  /** The pose of the opponent right now, in its own units. */
  function foePose(s, clock) {
    const f = s.foe, c = ANIMALS[f.id], rest = REST(c), a = s.act || { kind: 'ready', t0: 0, t1: 1 }, them = s.them;
    const hurt = E.hurtOf(them), top = -c.tall;
    const p = { clock, hurt, face: { mood: 'calm', look: { x: 0, y: 0.25 }, blink: clock % 3.4 < 0.12 }, L: rest.L, R: rest.R, lean: 0, dx: 0, crouch: 0, step: 0, head: { x: 0, y: 0, a: 0 }, glow: '', zoom: 1, rise: 0, fall: 0 };
    const pace = f.id === 'noodle' ? 2.4 : f.id === 'peck' ? 7 : f.id === 'boomer' ? 5.4 : 4.4;
    const hop = Math.abs(Math.sin(clock * pace * 0.5));
    const guard = { L: { x: -c.fist * 0.74, y: top - c.head * 0.72, s: 1.08, a: 0.1 }, R: { x: c.fist * 0.74, y: top - c.head * 0.72, s: 1.08, a: -0.1 } };
    const age = s.t - a.t0, k = clamp(age / Math.max(0.01, a.t1 - a.t0), 0, 1);
    // blows shake the head, whatever else is going on
    const since = s.t - them.hurtAt, jolt = since >= 0 && since < 0.26 ? 1 - since / 0.26 : 0;
    // light on their feet between attacks: long steps to the side and quick little ones on top
    const roam = s.phase === 'fight' ? (0.72 * Math.sin(clock * pace * 0.36) + 0.28 * Math.sin(clock * pace * 0.93 + 1)) * (f.feet || 0.14) : Math.sin(clock * pace * 0.31) * 0.12;
    const still = 1 - smooth(age / 0.2); // where they were standing when something else began

    if (a.kind === 'ready') {
      const on = smooth(age / 0.25);
      p.rise = hop * (f.id === 'noodle' ? 0.02 : 0.07); p.crouch = (1 - hop) * 0.12; p.dx = roam * on; p.step = Math.sin(clock * pace * 0.5);
      p.lean = roam * 0.22 * on;
      p.face.mood = s.phase === 'fight' && f.id !== 'noodle' ? 'mad' : 'calm';
      const bob = (q, i) => ({ x: q.x, y: q.y + Math.sin(clock * pace + i) * 0.05, s: q.s });
      p.L = bob(rest.L, 0); p.R = bob(rest.R, 1.4);
      for (const q of ['L', 'R']) if (a.guard === 'both' || a.guard === q) p[q] = mixArm(p[q], guard[q], on);
      if (a.guard === 'L' || a.guard === 'R') { const o = other(a.guard); p[o] = mixArm(p[o], { x: rest[o].x * 1.12, y: rest[o].y + 0.5, s: 0.95 }, on); }
    } else if (a.kind === 'dance') { // hops out of reach with a grin, and comes straight back in
      const out = smooth(age / 0.16) * (1 - smooth((k - 0.72) / 0.28)), j = Math.abs(Math.sin(age * 15));
      p.zoom = 1 - 0.27 * out; p.rise = 0.24 * j * out; p.crouch = (1 - j) * 0.14; p.dx = roam * still + a.side * 0.62 * out; p.step = Math.sin(age * 15); p.lean = -a.side * 0.12 * out;
      p.face.mood = k > 0.7 ? 'mad' : 'happy';
      for (const q of ['L', 'R']) p[q] = mixArm(rest[q], { x: guard[q].x * 1.35, y: guard[q].y + 0.35 + 0.08 * Math.sin(age * 15 + (q === 'L' ? 0 : 2)), s: 1 }, out);
    } else if (a.kind === 'wind' || a.kind === 'strike') {
      const strike = a.kind === 'strike', me = a.side < 0 ? 'L' : 'R', sg = a.side;
      const w = strike ? 1 : smooth(k * 2.4), quake = strike ? 0 : Math.sin(clock * 42) * 0.018 * clamp(k * 1.6 - 0.4, 0, 1);
      const hit = strike ? smooth(age / 0.13) : 0, back = strike && a.done ? smooth((s.t - (a.t1 - 0.24)) / 0.24) : 0;
      p.face.mood = 'mad'; p.glow = strike || a.type === 'charge' ? '' : a.type === 'slam' ? 'B' : me;
      let from, to, lean, lean2;
      if (a.type === 'jab') {
        from = flip({ x: 0, y: 0, s: 1 }); from = { x: sg * (c.sh + 0.42), y: top + 0.28, s: 1.12, a: sg * 0.35, out: 1 };
        to = { x: sg * 0.1, y: top - 0.02, s: 3.0, a: 0 }; lean = sg * 0.2; lean2 = -sg * 0.1;
        p[other(me)] = mixArm(rest[other(me)], guard[other(me)], w * 0.8);
      } else if (a.type === 'hook') {
        from = { x: sg * (c.sh + 1.02), y: top - 0.12, s: 1.25, a: sg * 1.1, out: 0.6, up: false };
        to = { x: -sg * 0.75, y: top - 0.12, s: 2.9, a: -sg * 0.7 }; lean = sg * 0.3; lean2 = -sg * 0.24;
        p[other(me)] = mixArm(rest[other(me)], guard[other(me)], w * 0.6);
      } else if (a.type === 'slam') {
        from = { x: sg * 0.34, y: top - c.head * 2 - 0.62, s: 1.2, a: sg * 0.1, up: true, out: 1 };
        to = { x: sg * 0.28, y: top + 0.35, s: 2.8, a: 0 }; lean = 0; lean2 = 0;
        const o = other(me); p[o] = mixArm(mixArm(rest[o], flip(from), w), flip(to), hit); if (back) p[o] = mixArm(p[o], rest[o], back);
        p.rise = strike ? 0.1 * (1 - hit) : 0.12 * w;
      } else { // the charge: head down, and here it comes
        p.crouch = 0.75 * w; p.head = { x: 0, y: 0.42 * w, a: 0, s: 1 + 0.1 * w }; p.step = strike ? 1 : Math.sin(clock * 16) * w;
        p.zoom = strike ? lerp(0.86, 2.7, hit) * (1 - back) + back : lerp(1, 0.86, w); p.dust = !strike;
        for (const q of ['L', 'R']) { const d = q === 'L' ? -1 : 1; p[q] = mixArm(rest[q], { x: d * (c.sh + 0.35), y: top + 0.75, s: 1 }, w); }
        p.dx = strike ? 0 : quake; if (strike && a.result === 'dodged') p.dx = 0;
        lean = 0; lean2 = 0;
      }
      if (a.type !== 'charge') { p[me] = mixArm(mixArm(rest[me], { x: from.x + quake, y: from.y + quake, s: from.s, a: from.a, up: from.up, out: from.out }, w), to, hit); if (back) p[me] = mixArm(p[me], rest[me], back); }
      p.lean = strike ? lerp(lean, lean2, hit) * (1 - back) : lean * w;
      if (!strike) p.dx += roam * still;
      p.face.look = { x: 0, y: 0.4 };
    } else if (a.kind === 'open') {
      const sway = Math.sin(clock * 4.2);
      p.face.mood = 'dizzy'; p.stars = 4; p.lean = sway * 0.13; p.dx = Math.sin(clock * 2.1) * 0.12; p.head = { x: sway * 0.1, y: 0.05, a: sway * 0.22 };
      for (const q of ['L', 'R']) { const d = q === 'L' ? -1 : 1; p[q] = mixArm(rest[q], { x: d * (c.sh + 0.36), y: top + 1.05 + Math.sin(clock * 5 + d) * 0.06, s: 0.95, a: d * -0.3, out: 0.3 }, smooth(age / 0.2)); }
    } else if (a.kind === 'fallen') {
      const q = clamp(age / 0.75, 0, 1);
      p.face.mood = 'dizzy'; p.stars = 5; p.hurt = 5; p.fall = q < 0.72 ? smooth(q / 0.72) : 1 - Math.sin(((q - 0.72) / 0.28) * Math.PI) * 0.07;
      for (const v of ['L', 'R']) { const d = v === 'L' ? -1 : 1; p[v] = { x: d * (c.sh + 0.55), y: top + 0.1, s: 1, a: d * 0.9, out: 0.2 }; }
    } else if (a.kind === 'cheer' || a.kind === 'enter') {
      const j = Math.abs(Math.sin(clock * 6));
      p.face.mood = 'happy'; p.rise = j * 0.16; p.crouch = (1 - j) * 0.16;
      for (const v of ['L', 'R']) { const d = v === 'L' ? -1 : 1; p[v] = { x: d * (c.sh + 0.3), y: top - c.head * 1.5 - 0.35 - j * 0.12, s: 1.05, a: d * 0.2, out: 0.7, up: false }; }
      if (a.kind === 'enter') p.drop = 1 - smooth(age / 0.6);
    } else if (a.kind === 'sad') {
      p.face.mood = 'sad'; p.crouch = 0.2; p.head = { x: 0, y: 0.1, a: Math.sin(clock * 1.6) * 0.08 };
      for (const v of ['L', 'R']) { const d = v === 'L' ? -1 : 1; p[v] = { x: d * (c.sh + 0.24), y: top + 1.1, s: 0.95, out: 0.3 }; }
    } else { // getting back into guard
      p.L = rest.L; p.R = rest.R; p.face.mood = 'mad';
    }
    // a punch slipped: the head goes down or to the side, and the glove finds nothing
    const gone = s.slip ? (s.t - s.slip.t0) / E.SLIP : 9;
    if (gone < 1.25 && (a.kind === 'ready' || a.kind === 'dance')) {
      const q = smooth(gone * 5) * (1 - smooth((gone - 0.75) * 2)), sd = s.slip.side;
      p.face.mood = 'happy'; p.crouch = Math.max(p.crouch, (s.slip.low ? 0.95 : 0.3) * q);
      p.dx += sd * (s.slip.low ? 0.18 : 0.6) * q; p.lean += sd * (s.slip.low ? 0.08 : 0.36) * q;
      p.head = { x: p.head.x + sd * 0.12 * q, y: p.head.y + (s.slip.low ? 0.12 : 0.04) * q, a: p.head.a + sd * 0.2 * q };
    }
    if (jolt && a.kind !== 'fallen') { p.head = { x: p.head.x + them.side * 0.24 * jolt, y: p.head.y - 0.05 * jolt, a: p.head.a + them.side * 0.42 * jolt }; p.lean += them.side * 0.09 * jolt; if (a.kind !== 'strike' && a.kind !== 'wind') { if (a.kind !== 'open') p.face.mood = 'hit'; p.crouch = Math.max(p.crouch, jolt * 0.15); } }
    return p;
  }

  /** The child's small animal in the corner does what the child does. */
  function heroPose(s, id, clock, live) {
    const c = ANIMALS[id], rest = REST(c), you = s.you, top = -c.tall, hurt = E.hurtOf(you);
    const p = { clock, hurt, face: { mood: 'calm', look: { x: 0.1, y: 0 }, blink: clock % 2.9 < 0.12 }, L: rest.L, R: rest.R, lean: 0, dx: 0, crouch: 0, step: 0, head: { x: 0, y: 0, a: 0 }, fall: 0 };
    const since = s.t - you.hurtAt, jolt = since >= 0 && since < 0.45 ? 1 - since / 0.45 : 0;
    if (you.down) {
      const q = clamp((s.t - (s.until - E.DOWN)) / 0.8, 0, 1);
      p.fall = q < 0.72 ? smooth(q / 0.72) : 1 - Math.sin(((q - 0.72) / 0.28) * Math.PI) * 0.08;
      if (s.phase !== 'down') p.fall = 1;
      p.hurt = 5; p.stars = 4; p.face.mood = 'dizzy';
      for (const v of ['L', 'R']) { const d = v === 'L' ? -1 : 1; p[v] = { x: d * (c.sh + 0.5), y: top + 0.2, s: 1, a: d * 0.9, out: 0.2 }; }
      return p;
    }
    const won = (s.phase === 'rest' || s.phase === 'over') && s.rounds.length && s.rounds[s.rounds.length - 1].winner === 'you';
    if (won || (s.phase === 'down' && s.them.down)) {
      const j = Math.abs(Math.sin(clock * 6));
      p.face.mood = 'happy'; p.rise = j * 0.2;
      for (const v of ['L', 'R']) { const d = v === 'L' ? -1 : 1; p[v] = { x: d * 0.72, y: top - 0.95 - j * 0.1, s: 1, a: d * 0.2, out: 0.8 }; }
      return p;
    }
    p.crouch = clamp(live.duck, 0, 1.5) * 0.62; p.dx = clamp(live.lean, -1.6, 1.6) * 0.2; p.lean = clamp(live.lean, -1.6, 1.6) * 0.26; p.step = live.lean;
    if (s.phase === 'fight') p.face.mood = hurt >= 4 ? 'sad' : 'mad';
    if (hurt >= 3) { // tired: knees soft, gloves low, a bit of a wobble
      const w = Math.sin(clock * 2.6) * (hurt - 2);
      p.crouch = Math.max(p.crouch, 0.12 * (hurt - 2)); p.lean += w * 0.035; p.head = { x: w * 0.02, y: 0.03 * (hurt - 2), a: w * 0.06 };
      for (const v of ['L', 'R']) p[v] = { x: rest[v].x, y: rest[v].y + 0.09 * (hurt - 2), s: 1 };
    }
    p.rise = p.crouch < 0.1 ? Math.abs(Math.sin(clock * 3)) * 0.04 : 0;
    for (const v of ['L', 'R']) { const k = live.punch[v], d = v === 'L' ? -1 : 1; if (k > 0) { p[v] = mixArm(p[v], { x: d * 0.14, y: top - 0.2, s: 1.7 }, k); p.lean -= d * 0.1 * k; } }
    if (s.charged) p.glow = 'B';
    if (jolt) { p.head = { x: -you.side * 0.24 * jolt, y: 0, a: -you.side * 0.45 * jolt }; p.lean -= you.side * 0.16 * jolt; p.face.mood = 'hit'; p.dx += Math.sin(clock * 60) * 0.05 * jolt; }
    return p;
  }

  /** Draws a boxer that may be falling over. (px, py): the feet, u: size. */
  function place(x, id, px, py, u, p) {
    const c = ANIMALS[id];
    x.save();
    x.translate(px, py);
    if (p.fall > 0) {
      const long = c.tall + c.head;
      dab(x, 0, 0, u * long * 0.55 * p.fall + u * 0.6, u * 0.18, 'rgba(30,5,40,.32)');
      x.translate(long * 0.5 * u * p.fall, -p.fall * c.hip * 0.62 * u);
      x.rotate(-1.42 * p.fall);
      boxer(x, id, 0, 0, u, Object.assign({}, p, { noShadow: true }));
    } else {
      dab(x, (p.dx || 0) * u, 0, c.hip * 1.9 * u * (1 - (p.rise || 0) * 0.8), 0.17 * u, 'rgba(30,5,40,.32)');
      boxer(x, id, 0, -(p.rise || 0) * u, u, Object.assign({}, p, { noShadow: true }));
    }
    x.restore();
  }

  // ---- the child's own gloves -----------------------------------------------------------------------
  function myGloves(x, L, s, id, clock, live, target) {
    if (s.phase === 'rest' || s.phase === 'over' || s.you.down) return;
    const c = ANIMALS[id], { w, h } = L, r = Math.min(h * 0.13, w * 0.12), gap = Math.min(w * 0.34, h * 0.46);
    for (const k of ['L', 'R'].sort((a, b) => live.punch[b] - live.punch[a]).reverse()) {
      const d = k === 'L' ? -1 : 1, q = smooth(live.punch[k]), out = live.out ? clamp(live.out[k], 0, 0.6) * 0.25 : 0;
      const bx = w / 2 + d * gap, by = h * 0.965 + Math.sin(clock * 3 + d) * h * 0.008 + clamp(live.duck, 0, 1.4) * h * 0.035;
      const aim = (live.miss && live.miss[k]) || target; // a punch that missed flies to where the head was
      const gx = lerp(bx, aim.x + d * r * 0.35, Math.max(q, out)), gy = lerp(by, aim.y, Math.max(q, out)), g = r * lerp(1, 0.72, q);
      x.save();
      const arm = c.limbs || c.fur, ax = w / 2 + d * gap * 1.35, ay = h * 1.16;
      solid(x, limb([ax, ay], [gx, gy + g * 0.5], r * 1.5, g * 0.95), arm, { line: r * 0.075, shade: r * 0.16 });
      if (s.charged) { const z = 0.5 + 0.5 * Math.sin(clock * 16); solid(x, starPath(gx, gy, g * (1.5 + z * 0.22), 12, 0.76, clock * 2), 'rgba(255,225,60,.85)', { line: 0 }); }
      glove(x, gx, gy, g, Math.atan2(gx - ax, ay - gy) * 0.8, d, s.charged ? { main: C.GOLD, dark: '#d18a00', cuff: '#fff' } : c.glove, { line: 0.075 });
      x.restore();
    }
  }

  // ---- signs: what to do about the punch that is coming ------------------------------------------------
  const SIGN = { duck: ['Duck!', C.SKY], lean: ['Lean!', '#ffb21f'], any: ['Dodge!', C.LIME] };
  function arrow(x, cx, cy, r, a, color) {
    x.save(); x.translate(cx, cy); x.rotate(a);
    const p = root.PawsInk.poly([[r, 0], [0, -r * 0.92], [0, -r * 0.4], [-r * 0.85, -r * 0.4], [-r * 0.85, r * 0.4], [0, r * 0.4], [0, r * 0.92]]);
    solid(x, p, color, { line: r * 0.13 });
    x.restore();
  }
  function sign(x, L, s, clock, first) {
    const a = s.act;
    if (!a || a.kind !== 'wind') return;
    const [text, color] = SIGN[a.dodge], { w, h, big } = L, left = clamp((a.t1 - s.t) / Math.max(0.1, a.t1 - a.t0), 0, 1), r = big * 0.62;
    const pop = smooth((s.t - a.t0) / 0.12), beat = 1 + 0.07 * Math.sin(clock * 18), cy = h * 0.735, z = r * pop * beat, push = Math.abs(Math.sin(clock * 9)) * r * 0.22;
    x.save();
    solid(x, oval(w / 2, cy, z * 1.42, z * 1.42), 'rgba(43,19,48,.82)', { line: 0 });
    x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = r * 0.24; x.beginPath(); x.arc(w / 2, cy, z * 1.36, 0, TAU); x.stroke();
    x.strokeStyle = color; x.lineCap = 'round'; x.beginPath(); x.arc(w / 2, cy, z * 1.36, -Math.PI / 2, -Math.PI / 2 + TAU * left); x.stroke(); // runs out as the punch comes
    if (a.dodge === 'duck') arrow(x, w / 2, cy + push - r * 0.1, z * 0.92, Math.PI / 2, color);
    else if (a.dodge === 'lean') for (const d of [-1, 1]) arrow(x, w / 2 + d * (z * 0.62 + push * 0.4), cy, z * 0.52, d < 0 ? Math.PI : 0, color);
    else { arrow(x, w / 2, cy + z * 0.5 + push * 0.3, z * 0.46, Math.PI / 2, color); for (const d of [-1, 1]) arrow(x, w / 2 + d * (z * 0.68 + push * 0.2), cy - z * 0.24, z * 0.42, d < 0 ? Math.PI : 0, color); }
    x.restore();
    if (first || a.held > 0) words(x, a.held > 0 ? { duck: 'Duck down low!', lean: 'Lean to one side!', any: 'Duck or lean!' }[a.dodge] : text, w / 2, cy + z * 1.42 + big * 0.62, big * (a.held > 0 ? 0.95 : 0.8), color, { max: w * 0.9 });
  }

  // ---- the score ---------------------------------------------------------------------------------------
  function bar(x, a, b, w, h, k, ghost, flip2, colors, clock) {
    solid(x, rounded(a, b, w, h, h * 0.42), '#3b1c42', { line: h * 0.13 });
    x.save(); x.clip(rounded(a + h * 0.1, b + h * 0.1, w - h * 0.2, h * 0.8, h * 0.34));
    const fill = (v, c) => { x.fillStyle = c; if (flip2) x.fillRect(a + w - w * v, b, w * v, h); else x.fillRect(a, b, w * v, h); };
    fill(ghost, '#fff');
    const low = k < 0.25;
    fill(k, low ? (Math.sin(clock * 12) > 0 ? '#ff4f4f' : '#ff8a5a') : k < 0.5 ? colors[1] : colors[0]);
    x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(a, b + h * 0.14, w, h * 0.2);
    x.restore();
  }
  function pips(x, px, py, r, wins, dir) { for (let i = 0; i < E.WINS; i++) solid(x, starPath(px + dir * i * r * 2.3, py, r, 5, 0.5), i < wins ? C.GOLD : 'rgba(43,19,48,.55)', { line: r * 0.16 }); }

  /** The corner with the child's animal in it. Answers nothing; draws the panel, the animal and the power. */
  function hud(x, g) {
    const { s, clock, L, hero, live, ghosts } = g, { w, h } = L, pad = Math.min(w, h) * 0.018, S = L.hud;
    const since = s.t - s.you.hurtAt, jolt = since >= 0 && since < 0.45 ? 1 - since / 0.45 : 0, q = Math.sin(clock * 55) * jolt * S * 0.03;
    const px = pad + q, py = pad, pw = S * 0.92, ph = S * 1.08;
    // the little ring
    const frame = rounded(px, py, pw, ph, S * 0.1);
    solid(x, frame, jolt ? '#ff8a7a' : '#fff0cf', { line: S * 0.022 });
    x.save(); x.clip(frame);
    x.fillStyle = jolt ? '#ff6a5a' : '#ffcf70'; x.fillRect(px, py + ph * 0.74, pw, ph);
    for (let i = 0; i < 2; i++) stroke(x, [[px, py + ph * (0.4 + i * 0.16)], [px + pw, py + ph * (0.4 + i * 0.16)]], S * 0.018, i ? '#fff' : '#ff6b57');
    const p = heroPose(s, hero, clock, live), hu = S * 0.345;
    if (p.fall > 0) place(x, hero, px + pw * 0.5 + hu * 0.34 * p.fall, py + ph * 0.9, hu * lerp(1, 0.9, p.fall), p); else place(x, hero, px + pw * 0.5, py + ph * 0.93, hu, p);
    x.restore();
    x.strokeStyle = INK; x.lineWidth = S * 0.022; x.stroke(frame);
    // bars
    const narrow = w < h * 1.15, bw = narrow ? w * 0.5 - pw - pad * 2.2 : Math.min(w * 0.5 - pw - pad * 2 - L.big * 0.85, h * 0.62), bh = Math.min(h * 0.058, S * 0.2), nm = bh * 0.95;
    const bx = px - q + pw + pad;
    bar(x, bx, py + pad * 0.3, bw, bh, s.you.power / E.FULL, ghosts.you, false, ['#3fd46a', '#ffb21f'], clock);
    words(x, ANIMALS[hero].name, bx + bh * 0.1, py + pad * 0.3 + bh * 1.62, nm, '#fff', { align: 'left' });
    pips(x, bx + bh * 0.5, py + pad * 0.3 + bh * 2.75, bh * 0.4, s.you.wins, 1);
    const right = w - pad, fw = narrow ? bw + pw * 0.4 : bw + pw * 0.55;
    bar(x, right - fw, py + pad * 0.3, fw, bh, s.them.power / E.FULL, ghosts.them, true, ['#ff5a9e', '#ffb21f'], clock);
    words(x, s.foe.name, right - bh * 0.1, py + pad * 0.3 + bh * 1.62, nm, '#fff', { align: 'right' });
    pips(x, right - bh * 0.5, py + pad * 0.3 + bh * 2.75, bh * 0.4, s.them.wins, -1);
    // the clock
    const T = Math.ceil(s.clock), cs = L.big * 0.86, tx = narrow ? w * 0.5 : (bx + bw + right - fw) / 2, ty = py + (narrow ? S * 0.92 : cs * 0.52);
    words(x, String(T), tx, ty, cs, T <= 10 && s.phase === 'fight' ? C.RED : C.GOLD);
    words(x, `Round ${s.round}`, tx, ty + cs * 0.72, cs * 0.34, '#fff');
    // dodges in a row fill the super punch
    if (s.phase === 'fight') {
      const n = s.charged ? E.SUPER : Math.min(E.SUPER, s.streak), y = py + pad * 0.3 + bh * 4.1, r = bh * 0.42;
      for (let i = 0; i < E.SUPER; i++) solid(x, oval(bx + bh * 0.5 + i * r * 2.4, y, r, r), i < n ? (s.charged && Math.sin(clock * 14) > 0 ? '#fff' : C.GOLD) : 'rgba(43,19,48,.55)', { line: r * 0.2 });
      if (s.charged) words(x, 'Super!', bx + bh * 0.5 + r * 6.6, y, nm * 0.95, C.GOLD, { align: 'left' });
    }
  }

  /**
   * g: { L (layout), bg (ring pictures), s (fight), hero (id), clock, dt, fx, live: { duck, lean, punch: {L, R},
   * out }, view: { x, y } (eased), shake, flash, ghosts: { you, them }, hud, hints, near, drift, calm }
   */
  function draw(x, g) {
    const { L, s, clock, fx, view } = g, { w, h, u } = L;
    x.save();
    if (g.shake > 0) x.translate(Math.sin(clock * 71) * g.shake * h * 0.014, Math.cos(clock * 63) * g.shake * h * 0.014);
    if (s.you.down) { const q = smooth((s.t - (s.until - E.DOWN)) / 0.8); x.translate(w / 2, h / 2); x.rotate(-0.13 * q); x.scale(1 + 0.12 * q, 1 + 0.12 * q); x.translate(-w / 2, -h / 2 - h * 0.05 * q); } // the child's view from the floor
    const vx = view.x * w * 0.085, vy = view.y * h * 0.085;
    Ring.draw(x, g.bg, vx, vy, 1);
    const p = foePose(s, clock), far = s.phase === 'rest' ? 0.78 : 1, z = u * p.zoom * far;
    const fx0 = w / 2 - vx * 1.35, fy0 = L.feet - vy * 1.1 - (1 - far) * h * 0.13 + (p.zoom - 1) * u * 1.5 - (p.drop || 0) * h * 1.1;
    let slip = 0;
    if (s.act && s.act.kind === 'strike' && s.act.result === 'dodged') { const q = smooth((s.t - (s.act.t1 - 0.24)) / 0.24); slip = q; }
    // a dodged fist goes past on the far side
    if (slip && s.act.way !== 'duck') { const d = s.act.way === 'L' ? 1 : -1; for (const k of ['L', 'R']) if (p[k].s > 1.4) p[k] = Object.assign({}, p[k], { x: p[k].x + d * 1.1 * slip }); if (s.act.type === 'charge') p.dx = d * 1.0 * slip; }
    place(x, s.foe.id, fx0, fy0, z, p);
    if (p.dust && Math.random() < 0.3) fx.dust(w / 2 + (Math.random() - 0.5) * u * 1.4, L.feet, u * 0.3, 1);
    const c = ANIMALS[s.foe.id], head = { x: fx0 + (p.dx + (p.head.x || 0)) * z, y: fy0 - (c.tall + c.head * 0.55) * z };
    g.head = head;
    myGloves(x, L, s, g.hero, clock, g.live, head);
    fx.draw(x, g.dt);
    if (g.flash > 0) { const gr = x.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, Math.max(w, h) * 0.62); gr.addColorStop(0, 'rgba(255,60,60,0)'); gr.addColorStop(1, `rgba(255,50,70,${0.75 * g.flash})`); x.fillStyle = gr; x.fillRect(-w * 0.1, -h * 0.1, w * 1.2, h * 1.2); }
    x.restore();
    if (g.hud === false) return;
    hud(x, g);
    sign(x, L, s, clock, g.hints ? g.hints(s) : true);
    middle(x, g);
  }

  /** The words in the middle of the screen: rounds, counts, rests, and calls to step back. */
  function middle(x, g) {
    const { s, L, clock } = g, { w, h, big } = L, a = s.act, beat = 1 + 0.05 * Math.sin(clock * 9);
    if (s.phase === 'intro') { words(x, `${s.foe.name}`, w / 2, h * 0.63, big * 1.5, C.GOLD, { max: w * 0.9, tilt: -0.03 }); words(x, s.foe.kind, w / 2, h * 0.63 + big * 1.15, big * 0.8, '#fff', { max: w * 0.9, tilt: -0.03 }); } else if (s.phase === 'bell') {
      const left = s.until - s.t;
      words(x, left > 0.7 ? `Round ${s.round}` : 'Box!', w / 2, h * 0.5, big * (left > 0.7 ? 1.5 : 2) * (left > 0.7 ? 1 : 1 + 0.2 * smooth(1 - left / 0.7)), left > 0.7 ? '#fff' : C.GOLD, { max: w * 0.9, tilt: -0.04 });
    } else if (s.phase === 'down') {
      const q = s.count, up = (s.t - (s.until - E.DOWN) - 0.7) / 0.9 % 1;
      if (q > 0 && s.t < s.until - 0.8) words(x, String(q), w / 2, h * 0.42, big * (2.6 - 0.6 * smooth(up * 3)), '#fff', { tilt: -0.05 });
      else if (s.t >= s.until - 0.8) words(x, s.them.down ? 'Knockout!' : 'Down!', w / 2, h * 0.42, big * 1.8 * beat, s.them.down ? C.GOLD : C.RED, { max: w * 0.92, tilt: -0.05 });
    } else if (s.phase === 'rest') {
      const r = s.rounds[s.rounds.length - 1], mine = r.winner === 'you', left = Math.ceil(s.until - s.t);
      words(x, mine ? 'You win the round!' : `${s.foe.name} wins the round`, w / 2, h * 0.43, big * 1.15, mine ? C.GOLD : '#fff', { max: w * 0.92 });
      words(x, `Shake out your arms. ${left}`, w / 2, h * 0.43 + big * 1.15, big * 0.72, '#fff', { max: w * 0.92 });
    } else if (s.phase === 'fight' && a && a.kind === 'open') words(x, 'Punch! Punch!', w / 2, h * 0.84, big * 1.05 * (1 + 0.09 * Math.sin(clock * 20)), C.GOLD, { max: w * 0.9, tilt: 0.02 });
    if (g.near) words(x, 'Step back!', w / 2, h * 0.9, big * 1.15 * beat, C.RED);
    else if (g.drift) words(x, g.drift === 'left' ? '⬅ This way' : 'This way ➡', w / 2, h * 0.9, big * beat, C.RED);
  }

  root.PawsScene = { C, createFx, layout, foePose, heroPose, place, draw, words, dizzyStars };
})(typeof window !== 'undefined' ? window : globalThis);
