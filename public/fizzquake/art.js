/* Fizzquake: draws everything (soda volcano, straws, bubbles with faces, gloves, splashes).
   Only drawing: it takes positions in screen pixels and never changes the game. */
(function (root) {
  'use strict';
  const C = {
    grape: '#3d1466', plum: '#6a1f7d', berry: '#ff3d7f', berryD: '#b8124f', sky: '#1fb6ff', skyD: '#0a6cb0',
    lime: '#a9ee3b', limeD: '#4f9a12', sun: '#ffb41f', sunD: '#c96a00', cream: '#fff4da', ink: '#2a0d45', fizz: '#ffe9f3',
  };
  const KIND = {
    L: { a: '#ff8fb7', b: C.berry, c: C.berryD },
    R: { a: '#8fdcff', b: C.sky, c: C.skyD },
    jump: { a: '#dcff8f', b: C.lime, c: C.limeD },
    duck: { a: '#ffe08a', b: C.sun, c: C.sunD },
    boss: { a: '#ffb38a', b: '#ff6a2b', c: '#b1260b' },
    dud: { a: '#d8cfe0', b: '#a294b0', c: '#6d5f7c' },
  };
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const FONT = '"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';

  function makeCanvas(w, h) {
    if (root.FIZZ_CANVAS) return root.FIZZ_CANVAS(w, h);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // ---- bubbles ------------------------------------------------------------------------------
  const cache = new Map();
  function ballSprite(kind) {
    if (cache.has(kind)) return cache.get(kind);
    const S = 256, r = 118, m = S / 2;
    const cv = makeCanvas(S, S);
    const x = cv.getContext('2d');
    const k = KIND[kind];
    let g = x.createRadialGradient(m - 26, m - 34, 8, m, m, r);
    g.addColorStop(0, k.a);
    g.addColorStop(0.5, k.b);
    g.addColorStop(0.93, k.c);
    g.addColorStop(1, k.c);
    x.fillStyle = g;
    x.beginPath();
    x.arc(m, m, r, 0, TAU);
    x.fill();
    // light coming through the bottom, like a glass of soda
    g = x.createRadialGradient(m + 10, m + 78, 4, m + 6, m + 60, 84);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.save();
    x.beginPath();
    x.arc(m, m, r - 5, 0, TAU);
    x.clip();
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    x.fillStyle = 'rgba(255,255,255,0.35)';
    for (const [bx, by, br] of [[52, 170, 7], [74, 196, 5], [190, 188, 8], [206, 160, 5], [170, 208, 5], [100, 214, 4], [214, 128, 4]]) { x.beginPath(); x.arc(bx, by, br, 0, TAU); x.fill(); }
    x.restore();
    x.lineWidth = 7;
    x.strokeStyle = 'rgba(255,255,255,0.85)';
    x.beginPath();
    x.arc(m, m, r - 3, 0, TAU);
    x.stroke();
    // window shine
    x.fillStyle = 'rgba(255,255,255,0.92)';
    x.beginPath();
    x.ellipse(m - 52, m - 62, 26, 14, -0.75, 0, TAU);
    x.fill();
    x.beginPath();
    x.arc(m - 80, m - 24, 7, 0, TAU);
    x.fill();
    cache.set(kind, cv);
    return cv;
  }

  function face(x, r, mood, t) {
    const blink = (t * 0.37 + mood * 0.31) % 1 > 0.95;
    x.fillStyle = C.ink;
    x.strokeStyle = C.ink;
    x.lineCap = 'round';
    x.lineWidth = r * 0.09;
    const wow = mood === 3;
    for (const s of [-1, 1]) {
      if (blink && !wow) {
        x.beginPath();
        x.moveTo(s * r * 0.42, -r * 0.08);
        x.lineTo(s * r * 0.18, -r * 0.08);
        x.stroke();
        continue;
      }
      x.beginPath();
      x.ellipse(s * r * 0.3, -r * 0.08, r * (wow ? 0.17 : 0.13), r * (wow ? 0.22 : 0.18), 0, 0, TAU);
      x.fill();
      x.fillStyle = '#fff';
      x.beginPath();
      x.arc(s * r * 0.3 + r * 0.045, -r * 0.15, r * 0.055, 0, TAU);
      x.fill();
      x.fillStyle = C.ink;
    }
    if (mood === 1) {
      for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * r * 0.5, -r * 0.44); x.lineTo(s * r * 0.18, -r * 0.33); x.stroke(); }
    }
    x.beginPath();
    if (wow) {
      x.ellipse(0, r * 0.32, r * 0.15, r * 0.2, 0, 0, TAU);
      x.fill();
    } else {
      x.moveTo(-r * 0.27, r * 0.2);
      x.quadraticCurveTo(0, r * (mood === 2 ? 0.75 : 0.62), r * 0.27, r * 0.2);
      x.closePath();
      x.fill();
      x.fillStyle = '#ff7d9c';
      x.beginPath();
      x.ellipse(0, r * 0.41, r * 0.11, r * 0.06, 0, 0, TAU);
      x.fill();
    }
  }
  /** mood: 0 happy, 1 cheeky, 2 laughing, 3 surprised, -1 no face. */
  function bubble(x, px, py, r, kind, mood, t, squash) {
    if (r < 1) return;
    x.save();
    x.translate(px, py);
    const q = squash || 0;
    x.scale(1 + q, 1 - q);
    x.drawImage(ballSprite(kind), -r * 1.085, -r * 1.085, r * 2.17, r * 2.17);
    if (mood >= 0 && r > 9) face(x, r, mood, t);
    x.restore();
  }

  // ---- things to keep away from ----------------------------------------------------------------
  /** A spiky warning burst behind a bomb or a knife, so nothing about it looks like a bubble. */
  function burst(x, r, t, a, b) {
    x.beginPath();
    for (let i = 0; i < 24; i++) {
      const q = (i / 24) * TAU + t * 0.8, d = r * (i % 2 ? 1.12 : 1.52 + 0.06 * Math.sin(t * 9 + i));
      x.lineTo(Math.cos(q) * d, Math.sin(q) * d);
    }
    x.closePath();
    x.lineJoin = 'round';
    x.lineWidth = r * 0.16;
    x.strokeStyle = C.ink;
    x.stroke();
    x.fillStyle = a;
    x.fill();
    x.fillStyle = b;
    x.beginPath();
    x.arc(0, 0, r * 1.08, 0, TAU);
    x.fill();
  }
  function scowl(x, r) {
    for (const s of [-1, 1]) {
      x.fillStyle = '#fff';
      x.beginPath();
      x.ellipse(s * r * 0.33, -r * 0.02, r * 0.23, r * 0.25, 0, 0, TAU);
      x.fill();
      x.fillStyle = '#14091f';
      x.beginPath();
      x.arc(s * r * 0.28, r * 0.03, r * 0.12, 0, TAU);
      x.fill();
      x.strokeStyle = '#ff5a36';
      x.lineCap = 'round';
      x.lineWidth = r * 0.14;
      x.beginPath();
      x.moveTo(s * r * 0.58, -r * 0.42);
      x.lineTo(s * r * 0.14, -r * 0.2);
      x.stroke();
    }
  }
  function bomb(x, px, py, r, t) {
    if (r < 1) return;
    x.save();
    x.translate(px, py);
    burst(x, r, t, '#ffd21f', '#ff3b1f');
    x.rotate(Math.sin(t * 9) * 0.09);
    // fuse with a spark
    x.lineCap = 'round';
    x.strokeStyle = C.cream;
    x.lineWidth = r * 0.15;
    x.beginPath();
    x.moveTo(r * 0.36, -r * 0.72);
    x.quadraticCurveTo(r * 0.55, -r * 1.2, r * 0.98, -r * 1.12);
    x.stroke();
    for (const [c, k] of [['#ff8a00', 0.42], ['#fff3a0', 0.24]]) {
      x.fillStyle = c;
      x.beginPath();
      for (let i = 0; i < 10; i++) { const q = (i / 10) * TAU + t * 5, d = r * k * (i % 2 ? 0.5 : 1 + 0.25 * Math.sin(t * 31 + i)); x.lineTo(r * 1.02 + Math.cos(q) * d, -r * 1.12 + Math.sin(q) * d); }
      x.fill();
    }
    x.fillStyle = '#14091f';
    x.beginPath();
    x.arc(0, 0, r * 0.92, 0, TAU);
    x.fill();
    x.save();
    x.rotate(0.46);
    x.fillStyle = '#4b3a63';
    x.fillRect(-r * 0.22, -r * 1.02, r * 0.44, r * 0.24);
    x.restore();
    x.strokeStyle = 'rgba(255,255,255,0.55)';
    x.lineWidth = r * 0.1;
    x.beginPath();
    x.arc(0, 0, r * 0.72, Math.PI * 1.08, Math.PI * 1.32);
    x.stroke();
    scowl(x, r);
    x.strokeStyle = '#fff';
    x.lineWidth = r * 0.1;
    x.beginPath();
    x.moveTo(-r * 0.3, r * 0.52);
    for (let i = 1; i <= 4; i++) x.lineTo(-r * 0.3 + i * r * 0.15, r * (i % 2 ? 0.4 : 0.52));
    x.stroke();
    x.restore();
  }
  /** A cartoon kitchen knife, spinning. It only ever cuts the glove loose. */
  function knife(x, px, py, r, t) {
    if (r < 1) return;
    x.save();
    x.translate(px, py);
    burst(x, r, -t, '#ff3b1f', '#ffd21f');
    x.rotate(-0.78 + Math.sin(t * 5) * 0.5);
    x.lineJoin = 'round';
    x.lineWidth = r * 0.13;
    x.strokeStyle = C.ink;
    x.fillStyle = '#eef6ff';
    x.beginPath();
    x.moveTo(-r * 0.32, r * 0.3);
    x.lineTo(r * 0.3, r * 0.3);
    x.lineTo(r * 0.3, -r * 1.42);
    x.quadraticCurveTo(-r * 0.34, -r * 0.95, -r * 0.32, r * 0.3);
    x.closePath();
    x.fill();
    x.stroke();
    x.fillStyle = '#a9c4de';
    x.beginPath();
    x.moveTo(r * 0.3, r * 0.24);
    x.lineTo(r * 0.3, -r * 1.3);
    x.lineTo(r * 0.12, -r * 1.02);
    x.lineTo(r * 0.12, r * 0.24);
    x.fill();
    x.fillStyle = '#5a2bd0';
    x.beginPath();
    x.roundRect(-r * 0.27, r * 0.3, r * 0.56, r * 0.98, r * 0.2);
    x.fill();
    x.stroke();
    x.fillStyle = C.cream;
    for (const y of [0.55, 0.95]) { x.beginPath(); x.arc(0, r * y, r * 0.09, 0, TAU); x.fill(); }
    x.translate(-r * 0.02, -r * 0.2);
    scowl(x, r * 0.52);
    x.restore();
  }
  /** The spot where a trap will be: a red "keep off" sign in place of a target. */
  function noEntry(x, px, py, r, t) {
    x.save();
    x.translate(px, py);
    const q = r * (1 + 0.07 * Math.sin(t * 10));
    x.lineCap = 'round';
    for (const [w, c] of [[0.36, C.ink], [0.22, '#ff3b1f']]) {
      x.lineWidth = r * w;
      x.strokeStyle = c;
      x.beginPath();
      x.arc(0, 0, q, 0, TAU);
      x.moveTo(-q * 0.68, -q * 0.68);
      x.lineTo(q * 0.68, q * 0.68);
      x.stroke();
    }
    x.restore();
  }
  /** A hand without its glove: a grey outline with a ring that fills up until the glove is back. */
  function lostGlove(x, px, py, s, left, t) {
    x.save();
    x.translate(px, py);
    x.fillStyle = 'rgba(20,9,31,0.72)';
    x.beginPath();
    x.arc(0, 0, s * 1.15, 0, TAU);
    x.fill();
    x.lineCap = 'round';
    x.lineWidth = s * 0.26;
    x.strokeStyle = 'rgba(255,255,255,0.25)';
    x.beginPath();
    x.arc(0, 0, s * 1.15, 0, TAU);
    x.stroke();
    x.strokeStyle = C.sun;
    x.beginPath();
    x.arc(0, 0, s * 1.15, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - clamp(left, 0, 1)));
    x.stroke();
    x.lineWidth = s * 0.3;
    x.strokeStyle = '#ff5a36';
    const d = s * (0.42 + 0.03 * Math.sin(t * 9));
    x.beginPath();
    x.moveTo(-d, -d);
    x.lineTo(d, d);
    x.moveTo(d, -d);
    x.lineTo(-d, d);
    x.stroke();
    x.restore();
  }

  // ---- straws -------------------------------------------------------------------------------
  function straw(x, px, py, ang, len, w, kind, puff) {
    const k = KIND[kind];
    x.save();
    x.translate(px, py);
    x.rotate(ang);
    const wd = w * (1 + 0.16 * puff);
    x.beginPath();
    x.rect(-len, -wd / 2, len, wd);
    x.fillStyle = C.cream;
    x.fill();
    x.save();
    x.clip();
    x.fillStyle = k.b;
    for (let i = -len - wd; i < wd * 2; i += wd * 1.05) {
      x.beginPath();
      x.moveTo(i, -wd / 2);
      x.lineTo(i + wd * 0.5, -wd / 2);
      x.lineTo(i + wd * 0.5 + wd * 0.7, wd / 2);
      x.lineTo(i + wd * 0.7, wd / 2);
      x.fill();
    }
    const g = x.createLinearGradient(0, -wd / 2, 0, wd / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.5)');
    g.addColorStop(0.35, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(42,13,69,0.42)');
    x.fillStyle = g;
    x.fillRect(-len, -wd / 2, len, wd);
    x.restore();
    x.lineWidth = Math.max(2, w * 0.07);
    x.strokeStyle = C.ink;
    x.strokeRect(-len, -wd / 2, len, wd);
    x.fillStyle = C.ink;
    x.beginPath();
    x.ellipse(0, 0, wd * 0.17, wd * 0.52, 0, 0, TAU);
    x.fill();
    x.lineWidth = Math.max(2, w * 0.1);
    x.strokeStyle = C.cream;
    x.stroke();
    x.restore();
  }

  // ---- targets ------------------------------------------------------------------------------
  /** near: 0 when nothing is close, 1 when a bubble has arrived. */
  function pad(x, px, py, r, side, near, beat) {
    const k = KIND[side];
    x.save();
    x.translate(px, py);
    x.globalAlpha = 0.5 + 0.5 * near;
    x.fillStyle = near > 0.02 ? 'rgba(255,255,255,0.16)' : 'rgba(61,20,102,0.22)';
    x.beginPath();
    x.arc(0, 0, r * (1 + 0.04 * beat), 0, TAU);
    x.fill();
    x.lineWidth = r * 0.1;
    x.strokeStyle = '#fff';
    x.stroke();
    x.setLineDash([r * 0.36, r * 0.27]);
    x.lineDashOffset = -r * beat * 0.3;
    x.lineWidth = r * 0.13;
    x.strokeStyle = k.b;
    x.beginPath();
    x.arc(0, 0, r * (1.0 + 0.04 * beat), 0, TAU);
    x.stroke();
    x.restore();
  }
  /** The ring that closes in on a bubble as its beat comes. left: 1 to 0. */
  function timer(x, px, py, r, side, left) {
    if (left <= 0 || left > 1) return;
    x.save();
    x.globalAlpha = 1 - left * 0.75;
    x.lineWidth = r * 0.12;
    x.strokeStyle = KIND[side].a;
    x.beginPath();
    x.arc(px, py, r * (1 + left * 1.5), 0, TAU);
    x.stroke();
    x.restore();
  }

  function chevrons(x, px, py, s, dir, t, color) {
    x.save();
    x.translate(px, py);
    x.lineCap = 'round';
    x.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const k = (t * 1.8 + i / 3) % 1;
      x.globalAlpha = Math.sin(k * Math.PI);
      const y = dir * (k - 0.5) * s * 1.7;
      for (const [w, col] of [[s * 0.34, C.ink], [s * 0.2, color]]) {
        x.lineWidth = w;
        x.strokeStyle = col;
        x.beginPath();
        x.moveTo(-s * 0.5, y - dir * s * 0.22);
        x.lineTo(0, y + dir * s * 0.22);
        x.lineTo(s * 0.5, y - dir * s * 0.22);
        x.stroke();
      }
    }
    x.restore();
  }

  function words(x, str, px, py, size, fill, o) {
    const op = o || {};
    x.save();
    x.translate(px, py);
    x.font = `${Math.round(size)}px ${FONT}`;
    const wide = op.max ? x.measureText(str).width + size * 0.2 : 0;
    if (wide > op.max) size *= op.max / wide;
    if (op.turn) x.rotate(op.turn);
    if (op.alpha !== undefined) x.globalAlpha = op.alpha;
    x.font = `${Math.round(size)}px ${FONT}`;
    x.textAlign = op.align || 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.lineWidth = size * (op.edge || 0.2);
    x.strokeStyle = op.stroke || C.ink;
    x.strokeText(str, 0, size * 0.05);
    x.strokeText(str, 0, 0);
    x.fillStyle = fill;
    x.fillText(str, 0, 0);
    x.restore();
  }

  /** The raft of bubbles that a jump pops. */
  function raft(x, px, py, u, t, near) {
    const r = u * 0.27;
    for (const i of [-2, -1, 0, 1, 2]) bubble(x, px + i * r * 1.55, py + Math.sin(t * 5 + i) * r * 0.14 + Math.abs(i) * r * 0.13, r * (i % 2 ? 0.9 : 1.06), 'jump', i % 2 ? -1 : near > 0.75 ? 3 : 2, t + i, 0);
  }
  /** The giant straw to duck under. */
  function beam(x, px, py, u, t, len) {
    straw(x, px + len / 2, py, 0, len, u * 0.36, 'duck', 0);
  }

  function glove(x, px, py, ang, s, side, hot, kind) {
    const k = KIND[kind || side];
    const f = side === 'L' ? -1 : 1;
    x.save();
    x.translate(px, py);
    x.rotate(ang);
    x.scale(f, 1);
    if (hot > 0) {
      x.globalAlpha = 0.45 * hot;
      x.fillStyle = k.a;
      x.beginPath();
      x.arc(0, 0, s * 1.35, 0, TAU);
      x.fill();
      x.globalAlpha = 1;
    }
    x.lineWidth = s * 0.13;
    x.lineJoin = 'round';
    x.strokeStyle = C.ink;
    // cuff
    x.fillStyle = C.cream;
    x.beginPath();
    x.roundRect(-s * 0.46, s * 0.58, s * 0.92, s * 0.42, s * 0.16);
    x.fill();
    x.stroke();
    x.fillStyle = k.b;
    // thumb, then four fat fingers, then the palm on top
    x.beginPath();
    x.ellipse(-s * 0.68, s * 0.12, s * 0.24, s * 0.42, -0.7, 0, TAU);
    x.fill();
    x.stroke();
    for (const [fx, fy, a] of [[-0.42, -0.62, -0.18], [-0.13, -0.78, -0.05], [0.17, -0.76, 0.07], [0.45, -0.58, 0.22]]) {
      x.beginPath();
      x.ellipse(fx * s, fy * s, s * 0.19, s * 0.42, a, 0, TAU);
      x.fill();
      x.stroke();
    }
    x.beginPath();
    x.ellipse(0, s * 0.12, s * 0.64, s * 0.6, 0, 0, TAU);
    x.fill();
    x.stroke();
    x.beginPath();
    x.ellipse(0, s * 0.06, s * 0.55, s * 0.5, 0, 0, TAU);
    x.fill();
    x.fillStyle = k.a;
    x.beginPath();
    x.ellipse(-s * 0.16, -s * 0.12, s * 0.2, s * 0.12, -0.5, 0, TAU);
    x.fill();
    x.restore();
  }

  /** The candy pole that parts the screen for two players. */
  function pole(x, px, h, w, t) {
    x.save();
    x.translate(px, 0);
    x.beginPath();
    x.rect(-w / 2, 0, w, h);
    x.fillStyle = C.cream;
    x.fill();
    x.save();
    x.clip();
    for (let y = -w * 3 + ((t * w * 0.6) % (w * 2.4)), i = 0; y < h + w; y += w * 1.2, i++) {
      if (i % 2) continue;
      x.fillStyle = C.sun;
      x.beginPath();
      x.moveTo(-w / 2, y);
      x.lineTo(w / 2, y + w * 0.6);
      x.lineTo(w / 2, y + w * 1.8);
      x.lineTo(-w / 2, y + w * 1.2);
      x.fill();
    }
    const g = x.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.5)');
    g.addColorStop(0.4, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(42,13,69,0.4)');
    x.fillStyle = g;
    x.fillRect(-w / 2, 0, w, h);
    x.restore();
    x.lineWidth = Math.max(2, w * 0.12);
    x.strokeStyle = C.ink;
    x.strokeRect(-w / 2, -w, w, h + w * 2);
    x.restore();
  }

  /** Two shoes walking backward, with arrows: "step back", for children who can't read it. */
  function stepBack(x, px, py, s, t, closer) {
    x.save();
    x.translate(px, py);
    x.fillStyle = C.sun;
    x.strokeStyle = C.ink;
    x.lineWidth = s * 0.14;
    x.beginPath();
    x.roundRect(-s * 2.5, -s * 1.05, s * 5, s * 2.1, s * 0.6);
    x.fill();
    x.stroke();
    for (const k of [-1, 1]) {
      const lift = Math.max(0, Math.sin(t * 7 + (k > 0 ? Math.PI : 0)));
      x.fillStyle = C.ink;
      x.beginPath();
      x.ellipse(k * s * 0.42, s * 0.12 - lift * s * 0.35, s * 0.27, s * 0.52, k * 0.14, 0, TAU);
      x.fill();
      x.fillStyle = C.lime;
      x.beginPath();
      x.ellipse(k * s * 0.42, -s * 0.12 - lift * s * 0.35, s * 0.17, s * 0.2, k * 0.14, 0, TAU);
      x.fill();
    }
    x.restore();
    for (const k of [-1, 1]) chevrons(x, px + k * s * 1.65, py, s * 0.62, closer ? -1 : 1, t, C.cream);
  }

  /**
   * The shape a child steps back into: their picture shrinks as they walk away from the screen, until
   * it fits. u: the right torso size in pixels; ok: 0 to 1, how long it has fitted.
   */
  function fitShape(x, px, py, u, ok, t) {
    const good = ok > 0;
    x.save();
    x.translate(px, py);
    const path = (grow) => {
      const g = u * grow;
      x.beginPath();
      x.arc(0, -u * 0.72, u * 0.47 + g, Math.PI * 0.8, Math.PI * 2.2);
      x.quadraticCurveTo(u * 0.75 + g, -u * 0.12 - g * 0.4, u * 0.78 + g, u * 0.35);
      x.lineTo(u * 0.72 + g, u * 2.7);
      x.lineTo(-u * 0.72 - g, u * 2.7);
      x.lineTo(-u * 0.78 - g, u * 0.35);
      x.quadraticCurveTo(-u * 0.75 - g, -u * 0.12 - g * 0.4, -Math.cos(Math.PI * 0.2) * (u * 0.47 + g), -u * 0.72 + Math.sin(Math.PI * 0.2) * (u * 0.47 + g));
      x.closePath();
    };
    path(0.12 + 0.05 * Math.sin(t * 6));
    x.lineJoin = 'round';
    x.fillStyle = good ? 'rgba(169,238,59,0.28)' : 'rgba(255,180,31,0.14)';
    x.fill();
    x.lineWidth = u * 0.2;
    x.strokeStyle = C.ink;
    x.stroke();
    x.lineWidth = u * 0.11;
    x.strokeStyle = good ? C.lime : C.sun;
    if (!good) { x.setLineDash([u * 0.34, u * 0.22]); x.lineDashOffset = -t * u * 0.6; }
    x.stroke();
    x.restore();
  }

  // ---- the Big Fizz -------------------------------------------------------------------------
  function bigFizz(x, px, py, r, left, t, hit) {
    x.save();
    x.translate(px + Math.sin(t * 40) * r * 0.05 * hit, py + Math.sin(t * 2.2) * r * 0.05);
    const q = Math.sin(t * 6) * 0.03 + hit * 0.1;
    // crown of foam
    x.fillStyle = C.cream;
    x.strokeStyle = C.ink;
    x.lineWidth = r * 0.045;
    x.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (1.16 + (i / 8) * 0.68);
      const rr = r * (1.02 + 0.05 * Math.sin(t * 5 + i * 2));
      x.moveTo(Math.cos(a) * rr + r * 0.2, Math.sin(a) * rr);
      x.arc(Math.cos(a) * rr, Math.sin(a) * rr, r * 0.2, 0, TAU);
    }
    x.stroke();
    x.fill();
    bubble(x, 0, 0, r, 'boss', -1, t, q);
    // angry brows and a big mouth; cracks appear as it weakens
    x.lineCap = 'round';
    x.strokeStyle = C.ink;
    x.fillStyle = C.ink;
    for (const s of [-1, 1]) {
      x.fillStyle = '#fff';
      x.beginPath();
      x.ellipse(s * r * 0.33, -r * 0.12, r * 0.2, r * 0.24, 0, 0, TAU);
      x.fill();
      x.lineWidth = r * 0.04;
      x.stroke();
      x.fillStyle = C.ink;
      x.beginPath();
      x.arc(s * r * 0.3 + Math.sin(t * 1.7) * r * 0.05, -r * 0.08, r * 0.1, 0, TAU);
      x.fill();
      x.lineWidth = r * 0.1;
      x.beginPath();
      x.moveTo(s * r * 0.58, -r * 0.5);
      x.lineTo(s * r * 0.15, -r * 0.33);
      x.stroke();
    }
    x.fillStyle = C.ink;
    x.beginPath();
    x.ellipse(0, r * 0.42, r * (0.4 - 0.12 * hit), r * (0.17 + 0.12 * hit), 0, 0, TAU);
    x.fill();
    x.fillStyle = C.cream;
    for (const s of [-1, 0, 1]) { x.beginPath(); x.moveTo(s * r * 0.2 - r * 0.08, r * 0.28); x.lineTo(s * r * 0.2 + r * 0.08, r * 0.28); x.lineTo(s * r * 0.2, r * 0.4); x.fill(); }
    x.strokeStyle = 'rgba(255,255,255,0.95)';
    x.lineWidth = r * 0.035;
    x.lineJoin = 'round';
    const cracks = [[-0.8, -0.3, -0.55, -0.12, -0.66, 0.1], [0.82, 0.2, 0.6, 0.3, 0.64, 0.52], [-0.1, -0.95, 0.02, -0.7, -0.08, -0.55], [-0.5, 0.75, -0.38, 0.6, -0.5, 0.42]];
    cracks.slice(0, Math.floor((1 - left) * 4.99)).forEach((c) => { x.beginPath(); x.moveTo(c[0] * r, c[1] * r); x.lineTo(c[2] * r, c[3] * r); x.lineTo(c[4] * r, c[5] * r); x.stroke(); });
    x.restore();
  }

  // ---- splashes -----------------------------------------------------------------------------
  function createFx() {
    const drops = [], rings = [], texts = [], gloves = [];
    const rand = (a, b) => a + Math.random() * (b - a);
    return {
      drops, rings, texts,
      splash(px, py, r, kind, big) {
        const k = KIND[kind];
        rings.push({ x: px, y: py, r, t: 0, life: 0.38, color: k.a });
        const n = big ? 34 : 16;
        for (let i = 0; i < n && drops.length < 420; i++) {
          const a = rand(0, TAU), v = rand(2.5, big ? 13 : 8) * r;
          drops.push({ x: px + Math.cos(a) * r * 0.5, y: py + Math.sin(a) * r * 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3 * r, r: rand(0.07, 0.2) * r, t: 0, life: rand(0.45, 0.9), color: i % 4 ? k.b : '#fff', g: 16 * r, spin: 0 });
        }
      },
      confetti(w, h, n) {
        const cols = [C.berry, C.sky, C.lime, C.sun, C.cream];
        for (let i = 0; i < n && drops.length < 500; i++) drops.push({ x: rand(0, w), y: rand(-h * 0.3, 0), vx: rand(-60, 60), vy: rand(0.2, 0.5) * h, r: rand(0.007, 0.013) * h, t: 0, life: rand(1.6, 2.8), color: cols[i % 5], g: 0, spin: rand(4, 11) });
      },
      dud(px, py, r) { rings.push({ x: px, y: py, r: r * 0.7, t: 0, life: 0.5, color: KIND.dud.a }); },
      text(str, px, py, size, color, life) { texts.push({ str, x: px, y: py, size, color, t: 0, life: life || 0.8, turn: rand(-0.12, 0.12) }); if (texts.length > 14) texts.shift(); },
      clear() { drops.length = rings.length = texts.length = gloves.length = 0; },
      /** A glove that flies off and tumbles away. */
      fling(px, py, s, side, kind, way) { gloves.push({ x: px, y: py, vx: way * s * 7, vy: -s * 15, s, side, kind, t: 0 }); },
      draw(x, dt) {
        for (let i = rings.length - 1; i >= 0; i--) {
          const o = rings[i];
          o.t += dt;
          const k = o.t / o.life;
          if (k >= 1) { rings.splice(i, 1); continue; }
          x.globalAlpha = 1 - k;
          x.lineWidth = o.r * 0.35 * (1 - k);
          x.strokeStyle = o.color;
          x.beginPath();
          x.arc(o.x, o.y, o.r * (1 + k * 1.5), 0, TAU);
          x.stroke();
        }
        for (let i = drops.length - 1; i >= 0; i--) {
          const o = drops[i];
          o.t += dt;
          if (o.t >= o.life) { drops.splice(i, 1); continue; }
          o.vy += o.g * dt;
          o.x += o.vx * dt;
          o.y += o.vy * dt;
          x.globalAlpha = clamp((o.life - o.t) * 3.5, 0, 1);
          x.fillStyle = o.color;
          if (o.spin) {
            const c = Math.cos(o.t * o.spin);
            x.fillRect(o.x - o.r * c, o.y - o.r * 0.7, o.r * 2 * c, o.r * 1.4);
          } else {
            x.beginPath();
            x.arc(o.x, o.y, o.r, 0, TAU);
            x.fill();
          }
        }
        x.globalAlpha = 1;
        for (let i = gloves.length - 1; i >= 0; i--) {
          const o = gloves[i];
          o.t += dt;
          if (o.t > 1.5) { gloves.splice(i, 1); continue; }
          o.vy += o.s * 34 * dt;
          o.x += o.vx * dt;
          o.y += o.vy * dt;
          glove(x, o.x, o.y, o.t * 9, o.s, o.side, 0, o.kind);
        }
        for (let i = texts.length - 1; i >= 0; i--) {
          const o = texts[i];
          o.t += dt;
          const k = o.t / o.life;
          if (k >= 1) { texts.splice(i, 1); continue; }
          const popIn = k < 0.15 ? 0.5 + (k / 0.15) * 0.65 : 1.15 - Math.min(0.15, (k - 0.15) * 1.2);
          words(x, o.str, o.x, o.y - o.size * 0.9 * k, o.size * popIn, o.color, { turn: o.turn, alpha: k > 0.7 ? (1 - k) / 0.3 : 1 });
        }
      },
    };
  }

  // ---- places -------------------------------------------------------------------------------
  /** Soda with foam along the bottom of the screen. */
  function foam(x, w, h, top, t, bounce) {
    const s = h * 0.05;
    x.fillStyle = C.berry;
    x.beginPath();
    x.moveTo(0, h + 2);
    for (let i = 0; i <= 24; i++) x.lineTo((i / 24) * w, top + Math.sin(i * 0.9 + t * 2) * s * 0.18 - bounce * s * 0.3 * Math.abs(Math.sin(i * 1.7)));
    x.lineTo(w, h + 2);
    x.fill();
    x.fillStyle = 'rgba(184,18,79,0.6)';
    x.fillRect(0, top + s * 1.3, w, h);
    x.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 22; i++) {
      const k = (t * (0.18 + (i % 5) * 0.05) + i * 0.137) % 1;
      x.beginPath();
      x.arc(((i * 0.6180339) % 1) * w, h - k * (h - top), s * (0.05 + (i % 3) * 0.035), 0, TAU);
      x.fill();
    }
    x.fillStyle = C.cream;
    x.beginPath();
    const n = Math.max(12, Math.round(w / (s * 1.25)));
    for (let i = 0; i <= n; i++) {
      const cx = (i / n) * w, r = s * (0.55 + 0.22 * Math.sin(i * 2.4 + 1)) + bounce * s * 0.16;
      const cy = top + Math.sin(i * 0.9 + t * 2) * s * 0.18;
      x.moveTo(cx + r, cy);
      x.arc(cx, cy, r, 0, TAU);
    }
    x.fill();
    x.fillStyle = '#ffd9c2';
    x.beginPath();
    for (let i = 0; i <= n; i += 2) { const cx = (i / n) * w + s * 0.3, cy = top + s * 0.28 + Math.sin(i * 0.9 + t * 2) * s * 0.18; x.moveTo(cx + s * 0.2, cy); x.arc(cx, cy, s * 0.2, 0, TAU); }
    x.fill();
  }

  /** Laid over the camera picture, so the bubbles stand out and the room fades back. */
  function shade(x, w, h, top, bottom) {
    let g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(61,20,102,0.78)');
    g.addColorStop(0.24, 'rgba(61,20,102,0.2)');
    g.addColorStop(0.7, 'rgba(106,31,125,0.14)');
    g.addColorStop(1, 'rgba(184,18,79,0.6)');
    x.fillStyle = g;
    x.fillRect(0, top || 0, w, (bottom || h) - (top || 0));
    g = x.createRadialGradient(w / 2, h * 0.5, Math.min(w, h) * 0.32, w / 2, h * 0.5, Math.max(w, h) * 0.7);
    g.addColorStop(0, 'rgba(42,13,69,0)');
    g.addColorStop(1, 'rgba(42,13,69,0.62)');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  }

  let sceneCache = null;
  function sceneBack(w, h, cx) {
    if (sceneCache && sceneCache.w === w && sceneCache.h === h && sceneCache.cx === cx) return sceneCache.cv;
    const k = Math.min(1, 1400 / Math.max(w, h));
    const cv = makeCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
    const x = cv.getContext('2d');
    x.scale(k, k);
    let g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3d1466');
    g.addColorStop(0.38, '#a3246f');
    g.addColorStop(0.68, '#ff5a4d');
    g.addColorStop(1, '#ffb24a');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    // sun rays from behind the volcano
    const cy = h * 0.52;
    x.save();
    x.translate(cx, cy);
    for (let i = 0; i < 18; i++) {
      x.rotate(TAU / 18);
      x.fillStyle = 'rgba(255,214,130,0.1)';
      x.beginPath();
      x.moveTo(0, 0);
      x.lineTo(-w * 0.09, -w - h);
      x.lineTo(w * 0.09, -w - h);
      x.fill();
    }
    x.restore();
    // far hills, scoops of sherbet
    const hill = (px, py, r, a, b) => {
      const gg = x.createLinearGradient(0, py - r, 0, py + r * 0.5);
      gg.addColorStop(0, a);
      gg.addColorStop(1, b);
      x.fillStyle = gg;
      x.beginPath();
      x.ellipse(px, py, r * 1.35, r, 0, 0, TAU);
      x.fill();
    };
    const s = Math.min(w, h * 1.5);
    hill(cx - w * 0.46, h * 0.98, s * 0.27, '#e0448a', '#8a1f73');
    hill(cx + w * 0.47, h * 0.99, s * 0.3, '#ff7a59', '#b3265f');
    hill(cx - w * 0.24, h * 1.04, s * 0.22, '#ff8f5c', '#c8315f');
    hill(cx + w * 0.22, h * 1.05, s * 0.2, '#f2568a', '#94216e');
    sceneCache = { w, h, cx, cv };
    return cv;
  }
  /** The start screen's picture: a soda volcano going off. boom: 0 calm to 1 bursting; at: where across (0 to 1). */
  function volcano(x, w, h, t, boom, at, noBubbles) {
    const cx = w * (at || 0.5);
    x.drawImage(sceneBack(w, h, cx), 0, 0, w, h);
    const s = Math.min(w * 0.62, h * 0.78);
    const base = h * 1.0, top = h - s * 0.62;
    const lip = s * 0.17;
    // the fountain: ropes of soda that arch over to both sides
    const jet = s * (0.3 + 0.06 * boom);
    const ropes = [[-1.9, 0.78, C.sun], [1.95, 0.74, C.berry], [-1.15, 1.2, C.sky], [1.2, 1.16, C.lime], [-0.42, 1.5, C.berry], [0.5, 1.46, C.sun]];
    let g;
    ropes.forEach(([reach, high, col], i) => {
      const sway = Math.sin(t * 2.6 + i * 1.7) * 0.1;
      const ex = cx + (reach + sway) * s * 0.27, py = top - jet * (high * 1.55 + 0.1 * Math.sin(t * 5 + i));
      const ey = top - jet * (high * 0.92 - 0.35);
      const curve = () => { x.beginPath(); x.moveTo(cx + reach * lip * 0.3, top + lip * 0.1); x.bezierCurveTo(cx + reach * lip * 0.5, py, cx + reach * s * 0.17, py - jet * 0.25, ex, ey); };
      x.lineCap = 'round';
      curve();
      x.lineWidth = s * 0.062;
      x.strokeStyle = col;
      x.stroke();
      x.setLineDash([s * 0.05, s * 0.09]);
      x.lineDashOffset = -t * s * 0.5;
      x.lineWidth = s * 0.016;
      x.strokeStyle = 'rgba(255,255,255,0.75)';
      x.stroke();
      x.setLineDash([]);
      x.fillStyle = C.cream;
      x.beginPath();
      for (let j = 0; j < 5; j++) { const a = j * 1.26 + t * 2 + i, rr = s * (0.028 + 0.012 * Math.sin(t * 7 + j * 2 + i)); const qx = ex + Math.cos(a) * s * 0.032, qy = ey + Math.sin(a) * s * 0.026; x.moveTo(qx + rr, qy); x.arc(qx, qy, rr, 0, TAU); }
      x.fill();
    });
    // the mountain, a stack of chocolate and caramel
    g = x.createLinearGradient(cx - s * 0.6, 0, cx + s * 0.6, 0);
    g.addColorStop(0, '#7a2a55');
    g.addColorStop(0.45, '#5a1c58');
    g.addColorStop(1, '#33104f');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(cx - s * 0.72, base + 4);
    x.bezierCurveTo(cx - s * 0.36, base - s * 0.1, cx - s * 0.3, top + s * 0.12, cx - lip, top);
    x.quadraticCurveTo(cx, top + lip * 0.42, cx + lip, top);
    x.bezierCurveTo(cx + s * 0.3, top + s * 0.12, cx + s * 0.36, base - s * 0.1, cx + s * 0.72, base + 4);
    x.fill();
    // soda running down
    for (const [a, b, c] of [[-0.8, 0.42, C.berry], [-0.1, 0.3, C.sun], [0.65, 0.5, C.sky]]) {
      const ex = cx + a * s * 0.36, ey = top + b * s;
      x.strokeStyle = c;
      x.lineCap = 'round';
      x.lineWidth = s * 0.055;
      x.beginPath();
      x.moveTo(cx + a * lip * 0.9, top + lip * 0.12);
      x.bezierCurveTo(cx + a * lip * 1.3, top + s * 0.14, ex - a * s * 0.05, ey - s * 0.12, ex, ey);
      x.stroke();
      x.strokeStyle = 'rgba(255,255,255,0.45)';
      x.lineWidth = s * 0.012;
      x.beginPath();
      x.moveTo(cx + a * lip * 0.9 - s * 0.012, top + lip * 0.2);
      x.bezierCurveTo(cx + a * lip * 1.3 - s * 0.012, top + s * 0.14, ex - a * s * 0.05 - s * 0.012, ey - s * 0.12, ex - s * 0.012, ey - s * 0.02);
      x.stroke();
    }
    x.fillStyle = C.cream;
    x.beginPath();
    for (let i = 0; i < 9; i++) { const px = cx + (i / 8 - 0.5) * lip * 2.2, r = lip * (0.17 + 0.05 * Math.sin(i * 2.7)); const py = top + lip * 0.17 * (1 - ((i - 4) / 4) ** 2); x.moveTo(px + r, py); x.arc(px, py, r, 0, TAU); }
    x.fill();
    if (noBubbles) return;
    // bubbles thrown out of the top
    const kinds = ['L', 'R', 'jump', 'duck'];
    for (let i = 0; i < 12; i++) {
      const k = (t * 0.22 + i / 12) % 1;
      const dir = i % 2 ? 1 : -1;
      const px = cx + dir * (0.12 + ((i * 0.37) % 1) * 0.5) * w * k * 1.25;
      const py = top - jet * 1.1 - Math.sin(k * Math.PI * 0.85) * h * 0.42 * (0.55 + ((i * 0.61) % 1) * 0.6) + k * k * h * 0.5;
      bubble(x, px, py, s * (0.03 + 0.045 * ((i * 0.77) % 1)) * Math.min(1, k * 6), kinds[i % 4], i % 3, t + i, Math.sin(t * 6 + i) * 0.05);
    }
  }

  /** The gauge that a full row of pops fills. */
  function gauge(x, px, py, w, h, level, t) {
    x.save();
    x.translate(px - w / 2, py - h / 2);
    const full = level >= 1;
    x.beginPath();
    x.roundRect(0, 0, w, h, h / 2);
    x.fillStyle = 'rgba(42,13,69,0.82)';
    x.fill();
    x.save();
    x.clip();
    const g = x.createLinearGradient(0, 0, w, 0);
    if (full) for (let i = 0; i <= 5; i++) g.addColorStop(i / 5, [C.berry, C.sun, C.lime, C.sky][(i + Math.floor(t * 8)) % 4]);
    else { g.addColorStop(0, C.sun); g.addColorStop(1, C.lime); }
    x.fillStyle = g;
    x.fillRect(0, 0, w * level, h);
    x.fillStyle = 'rgba(255,255,255,0.6)';
    for (let i = 0; i < 12; i++) { const k = (t * 0.7 + i * 0.29) % 1; const bx = ((i * 0.618) % 1) * w; if (bx < w * level) { x.beginPath(); x.arc(bx, h * (1 - k), h * 0.07, 0, TAU); x.fill(); } }
    x.restore();
    x.lineWidth = h * 0.13;
    x.strokeStyle = C.cream;
    x.stroke();
    x.restore();
  }

  // ---- the dancer on the start screen ---------------------------------------------------------
  /** p: the 17 points in screen pixels; u: torso in pixels; look: the jumper's color. A bottle-cap kid made of taffy. */
  function dancer(x, p, u, t, look) {
    const shirt = look || C.sun;
    const line = (pts, w, col) => {
      x.lineWidth = w;
      x.strokeStyle = col;
      x.beginPath();
      x.moveTo(pts[0].x, pts[0].y);
      if (pts.length === 3) x.quadraticCurveTo(2 * pts[1].x - (pts[0].x + pts[2].x) / 2, 2 * pts[1].y - (pts[0].y + pts[2].y) / 2, pts[2].x, pts[2].y);
      else x.lineTo(pts[1].x, pts[1].y);
      x.stroke();
    };
    x.save();
    x.lineCap = 'round';
    x.lineJoin = 'round';
    x.fillStyle = 'rgba(42,13,69,0.35)';
    x.beginPath();
    x.ellipse((p[11].x + p[12].x) / 2, Math.max(p[15].y, p[16].y) + u * 0.12, u * 0.75, u * 0.12, 0, 0, TAU);
    x.fill();
    for (const [h, k, a] of [[11, 13, 15], [12, 14, 16]]) { line([p[h], p[k], p[a]], u * 0.4, C.ink); }
    for (const [h, k, a] of [[11, 13, 15], [12, 14, 16]]) {
      line([p[h], p[k], p[a]], u * 0.29, '#4b2bb0');
      const s = a === 15 ? -1 : 1;
      x.fillStyle = C.lime;
      x.strokeStyle = C.ink;
      x.lineWidth = u * 0.055;
      x.beginPath();
      x.ellipse(p[a].x + s * u * 0.08, p[a].y + u * 0.05, u * 0.27, u * 0.15, 0, 0, TAU);
      x.fill();
      x.stroke();
    }
    // jumper
    const mx = (p[5].x + p[6].x) / 2, my = (p[5].y + p[6].y) / 2, bx = (p[11].x + p[12].x) / 2, by = (p[11].y + p[12].y) / 2;
    const body = () => {
      x.beginPath();
      x.moveTo(mx - u * 0.36, my - u * 0.08);
      x.quadraticCurveTo(mx, my - u * 0.24, mx + u * 0.36, my - u * 0.08);
      x.quadraticCurveTo(bx + u * 0.5, (my + by) / 2, bx + u * 0.38, by + u * 0.14);
      x.quadraticCurveTo(bx, by + u * 0.26, bx - u * 0.38, by + u * 0.14);
      x.quadraticCurveTo(bx - u * 0.5, (my + by) / 2, mx - u * 0.36, my - u * 0.08);
    };
    body();
    x.lineWidth = u * 0.11;
    x.strokeStyle = C.ink;
    x.stroke();
    x.fillStyle = shirt;
    x.fill();
    x.save();
    body();
    x.clip();
    x.fillStyle = C.cream;
    x.fillRect(mx - u, my + u * 0.42, u * 2, u * 0.17);
    x.fillStyle = C.berry;
    x.fillRect(mx - u, my + u * 0.66, u * 2, u * 0.17);
    x.restore();
    for (const [s, e, w] of [[5, 7, 9], [6, 8, 10]]) line([p[s], p[e], p[w]], u * 0.32, C.ink);
    for (const [s, e, w] of [[5, 7, 9], [6, 8, 10]]) line([p[s], p[e], p[w]], u * 0.21, shirt);
    // head
    const hx = p[0].x, hy = p[0].y - u * 0.06, r = u * 0.45;
    x.fillStyle = '#ffb99a';
    x.strokeStyle = C.ink;
    x.lineWidth = u * 0.055;
    x.beginPath();
    x.ellipse(hx, hy, r * 0.98, r * 0.95, 0, 0, TAU);
    x.fill();
    x.stroke();
    x.fillStyle = 'rgba(255,61,127,0.4)';
    for (const s of [-1, 1]) { x.beginPath(); x.ellipse(hx + s * r * 0.6, hy + r * 0.25, r * 0.18, r * 0.12, 0, 0, TAU); x.fill(); }
    x.save();
    x.translate(hx, hy + r * 0.08);
    face(x, r * 0.92, 2, t);
    x.restore();
    // bottle cap
    x.save();
    x.translate(hx, hy - r * 0.62);
    x.rotate(-0.12);
    x.fillStyle = C.berry;
    x.beginPath();
    const n = 9;
    x.moveTo(-r * 0.86, r * 0.02);
    x.quadraticCurveTo(-r * 0.8, -r * 0.62, 0, -r * 0.64);
    x.quadraticCurveTo(r * 0.8, -r * 0.62, r * 0.86, r * 0.02);
    for (let i = 0; i < n; i++) { const a = r * 0.86 - ((i + 0.5) / n) * r * 1.72, b = r * 0.86 - ((i + 1) / n) * r * 1.72; x.quadraticCurveTo(a, r * 0.32, b, r * 0.02); }
    x.closePath();
    x.fill();
    x.stroke();
    x.fillStyle = C.cream;
    x.beginPath();
    x.ellipse(0, -r * 0.27, r * 0.3, r * 0.2, 0, 0, TAU);
    x.fill();
    x.restore();
    for (const [w, e, s] of [[9, 7, 'L'], [10, 8, 'R']]) {
      const a = Math.atan2(p[w].y - p[e].y, p[w].x - p[e].x);
      glove(x, p[w].x + Math.cos(a) * u * 0.17, p[w].y + Math.sin(a) * u * 0.17, a + Math.PI / 2, u * 0.26, s, 0);
    }
    x.restore();
  }

  root.FizzArt = { C, KIND, FONT, bubble, bomb, knife, noEntry, lostGlove, straw, pad, timer, chevrons, words, raft, beam, glove, bigFizz, createFx, foam, shade, volcano, gauge, dancer, pole, stepBack, fitShape };
})(typeof window !== 'undefined' ? window : globalThis);
