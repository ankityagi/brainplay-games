/* Thunder Drums: every drawing, made with canvas shapes. Nothing here knows about the rules or the
   camera. Sizes come in as pixels, so all of it works on a phone and on a big television. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const C = { night: '#0f1730', deep: '#1b2450', dusk: '#39407f', mist: '#8f9bdc', milk: '#eef2ff', bolt: '#ffe45c', bad: '#ff5d6c', ok: '#7df0a8' };
  /** Each drum has a color and a sign of its own, so nobody has to tell them apart by color alone. */
  const LANE = {
    splash: { a: '#ffd84a', b: '#d08a00', ink: '#5a3700', name: 'Splash' },
    boom: { a: '#ff7d5c', b: '#c42d17', ink: '#570d04', name: 'Boom' },
    crack: { a: '#4fd4ff', b: '#0b78b8', ink: '#02304e', name: 'Crack' },
    crash: { a: '#cf9bff', b: '#7a35cc', ink: '#2e0a5c', name: 'Crash' },
    k0: { a: '#8df0a0', b: '#1f9a4c', ink: '#05401b' },
    k1: { a: '#ff9ccb', b: '#d0337f', ink: '#560a31' },
    k2: { a: '#ffc069', b: '#d9730a', ink: '#5a2c00' },
    k3: { a: '#a9c0ff', b: '#3f5fd8', ink: '#0b1d5e' },
  };
  const FONT = '"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';

  function words(x, text, px, py, size, color, o) {
    x.save();
    x.font = `${size}px ${FONT}`;
    x.textAlign = (o && o.align) || 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    const wide = o && o.max ? x.measureText(text).width : 0;
    x.translate(px, py);
    if (wide > (o && o.max)) x.scale(o.max / wide, o.max / wide);
    x.strokeStyle = (o && o.edge) || C.night;
    x.lineWidth = size * 0.2;
    x.strokeText(text, 0, size * 0.03);
    x.fillStyle = color;
    x.fillText(text, 0, 0);
    x.restore();
  }

  /** The sign of a drum: a dot, a cross, a star, a diamond. */
  function sign(x, lane, px, py, r, color) {
    x.save();
    x.translate(px, py);
    x.fillStyle = x.strokeStyle = color;
    x.lineCap = 'round';
    x.lineWidth = r * 0.42;
    x.beginPath();
    if (lane === 'boom') { x.arc(0, 0, r * 0.62, 0, TAU); x.fill(); }
    else if (lane === 'crack') { const q = r * 0.55; x.moveTo(-q, -q); x.lineTo(q, q); x.moveTo(q, -q); x.lineTo(-q, q); x.stroke(); }
    else if (lane === 'splash') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); x.fill(); }
    else if (lane === 'k0') { x.moveTo(0, -r * 0.8); x.lineTo(r * 0.82, r * 0.62); x.lineTo(-r * 0.82, r * 0.62); x.closePath(); x.fill(); }
    else if (lane === 'k1') { x.moveTo(0, r * 0.8); x.bezierCurveTo(-r * 1.5, -r * 0.3, -r * 0.5, -r * 1.05, 0, -r * 0.35); x.bezierCurveTo(r * 0.5, -r * 1.05, r * 1.5, -r * 0.3, 0, r * 0.8); x.fill(); }
    else if (lane === 'k2') { x.rect(-r * 0.62, -r * 0.62, r * 1.24, r * 1.24); x.fill(); }
    else if (lane === 'k3') { x.arc(0, 0, r * 0.55, 0, TAU); x.stroke(); }
    else { x.moveTo(0, -r); x.lineTo(r * 0.72, 0); x.lineTo(0, r); x.lineTo(-r * 0.72, 0); x.closePath(); x.fill(); }
    x.restore();
  }

  /** A falling beat: a fat raindrop. lost: already missed. */
  function drop(x, px, py, r, lane, o) {
    const L = LANE[lane];
    const lost = o && o.lost;
    x.save();
    x.translate(px, py);
    x.globalAlpha *= lost ? 0.45 : 1;
    x.beginPath();
    x.moveTo(0, -r * 1.75);
    x.bezierCurveTo(r * 0.3, -r * 1.05, r, -r * 0.55, r, r * 0.08);
    x.arc(0, r * 0.08, r, 0, Math.PI);
    x.bezierCurveTo(-r, -r * 0.55, -r * 0.3, -r * 1.05, 0, -r * 1.75);
    x.closePath();
    x.lineWidth = r * 0.34;
    x.lineJoin = 'round';
    x.strokeStyle = C.night;
    x.stroke();
    x.lineWidth = r * 0.14;
    x.strokeStyle = '#fff';
    x.stroke();
    const g = x.createLinearGradient(0, -r * 1.3, 0, r);
    g.addColorStop(0, lost ? '#aab' : L.a);
    g.addColorStop(1, lost ? '#667' : L.b);
    x.fillStyle = g;
    x.fill();
    sign(x, lane, 0, r * 0.12, r * 0.6, '#fff');
    x.fillStyle = 'rgba(255,255,255,0.75)';
    x.beginPath();
    x.ellipse(-r * 0.5, -r * 0.42, r * 0.12, r * 0.28, 0.55, 0, TAU);
    x.fill();
    x.restore();
  }

  /** A falling beat for the feet: a hailstone as wide as its key. */
  function hail(x, px, py, w, h, id, o) {
    const L = LANE[id], lost = o && o.lost;
    x.save();
    x.translate(px, py);
    x.globalAlpha *= lost ? 0.45 : 1;
    x.beginPath();
    x.roundRect(-w / 2, -h / 2, w, h, h * 0.38);
    x.lineWidth = h * 0.26;
    x.strokeStyle = C.night;
    x.stroke();
    x.lineWidth = h * 0.11;
    x.strokeStyle = '#fff';
    x.stroke();
    const g = x.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, lost ? '#aab' : L.a);
    g.addColorStop(1, lost ? '#667' : L.b);
    x.fillStyle = g;
    x.fill();
    sign(x, id, 0, 0, h * 0.34, '#fff');
    x.restore();
  }

  /**
   * The keyboard on the floor, seen from the front. keys: [{ id, x, hit, near }] from left to right,
   * y the line the feet stand on, w the width of one key, deep how far it reaches toward the player.
   */
  function keyboard(x, keys, y, w, deep) {
    const x0 = keys[0].x - w / 2, x1 = keys[keys.length - 1].x + w / 2, mid = (x0 + x1) / 2;
    const far = (q) => mid + (q - mid) * 0.9; // the far edge is a little narrower
    const top = y - deep * 0.55, low = y + deep * 0.45, lip = deep * 0.24;
    x.save();
    x.lineJoin = 'round';
    x.beginPath();
    x.moveTo(far(x0), top); x.lineTo(far(x1), top); x.lineTo(x1, low); x.lineTo(x1, low + lip); x.lineTo(x0, low + lip); x.lineTo(x0, low);
    x.closePath();
    x.lineWidth = w * 0.16;
    x.strokeStyle = C.night;
    x.stroke();
    x.fillStyle = C.night;
    x.fill();
    keys.forEach((k) => {
      const L = LANE[k.id], a = k.x - w * 0.47, b = k.x + w * 0.47, d = k.hit * lip * 0.7;
      x.fillStyle = L.b;
      x.beginPath(); x.moveTo(a, low + d); x.lineTo(b, low + d); x.lineTo(b, low + lip); x.lineTo(a, low + lip); x.closePath(); x.fill();
      x.fillStyle = k.hit > 0.05 ? '#fff' : '#f3f4ff';
      x.beginPath(); x.moveTo(far(a), top + d * 0.4); x.lineTo(far(b), top + d * 0.4); x.lineTo(b, low + d); x.lineTo(a, low + d); x.closePath(); x.fill();
      x.globalAlpha = Math.min(1, 0.34 + 0.5 * k.near + k.hit);
      x.fillStyle = L.a;
      x.fill();
      x.globalAlpha = 1;
      sign(x, k.id, (far(k.x) + k.x) / 2, y - deep * 0.05 + d, Math.min(w * 0.2, deep * 0.26), L.b);
      if (k.near > 0) {
        const q = (1 - k.near) * w * 0.3;
        x.globalAlpha = k.near;
        x.lineWidth = w * 0.07;
        x.strokeStyle = L.a;
        x.beginPath(); x.moveTo(far(a) - q, top - q * 0.6); x.lineTo(far(b) + q, top - q * 0.6); x.lineTo(b + q, low + q * 0.6); x.lineTo(a - q, low + q * 0.6); x.closePath(); x.stroke();
        x.globalAlpha = 1;
      }
    });
    x.restore();
  }
  /** A glowing boot print under a foot. */
  function foot(x, px, py, s, up) {
    x.save();
    x.translate(px, py);
    x.globalAlpha *= 0.9;
    for (const [q, c] of [[s * 1.25, C.night], [s, up ? '#fff' : C.bolt]]) { x.fillStyle = c; x.beginPath(); x.ellipse(0, 0, q, q * 0.42, 0, 0, TAU); x.fill(); }
    x.restore();
  }

  /** The way down from the cloud to a drum. */
  function lane(x, px, y0, y1, w, id, on) {
    const g = x.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, 'rgba(15,23,48,0)');
    g.addColorStop(0.18, 'rgba(15,23,48,0.42)');
    g.addColorStop(1, 'rgba(15,23,48,0.5)');
    x.fillStyle = g;
    x.fillRect(px - w / 2, y0, w, y1 - y0);
    x.save();
    x.globalAlpha *= 0.35 + 0.5 * on;
    x.fillStyle = LANE[id].a;
    x.fillRect(px - w / 2, y0, w * 0.05, y1 - y0);
    x.fillRect(px + w / 2 - w * 0.05, y0, w * 0.05, y1 - y0);
    x.restore();
  }

  /** A waist drum seen a little from above. hit: 1 right after a stroke, fading to 0. near: 0 to 1, a beat is coming. */
  function drum(x, px, py, r, id, hit, near) {
    const L = LANE[id];
    const flat = r * 0.36, deep = r * 0.95;
    const push = hit * r * 0.12;
    x.save();
    x.translate(px, py + push);
    // shell
    x.beginPath();
    x.moveTo(-r, 0);
    x.bezierCurveTo(-r * 0.98, deep * 0.6, -r * 0.82, deep, -r * 0.72, deep);
    x.ellipse(0, deep, r * 0.72, flat * 0.72, 0, Math.PI, 0, true);
    x.bezierCurveTo(r * 0.82, deep, r * 0.98, deep * 0.6, r, 0);
    x.closePath();
    x.lineWidth = r * 0.16;
    x.lineJoin = 'round';
    x.strokeStyle = C.night;
    x.stroke();
    const g = x.createLinearGradient(-r, 0, r, 0);
    g.addColorStop(0, L.b);
    g.addColorStop(0.32, L.a);
    g.addColorStop(0.62, L.b);
    g.addColorStop(1, L.ink);
    x.fillStyle = g;
    x.fill();
    // ropes
    x.strokeStyle = '#fff4d2';
    x.lineWidth = r * 0.055;
    x.beginPath();
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI - (i * Math.PI) / 6, top = i % 2 === 0;
      const qx = Math.cos(a) * (top ? r * 0.98 : r * 0.76), qy = top ? Math.sin(a) * flat : deep + Math.sin(a) * flat * 0.7;
      if (i) x.lineTo(qx, qy); else x.moveTo(qx, qy);
    }
    x.stroke();
    // rim and skin
    x.beginPath();
    x.ellipse(0, 0, r * 1.04, flat * 1.08, 0, 0, TAU);
    x.fillStyle = C.night;
    x.fill();
    x.beginPath();
    x.ellipse(0, 0, r, flat, 0, 0, TAU);
    x.fillStyle = L.a;
    x.fill();
    x.beginPath();
    x.ellipse(0, r * 0.01, r * 0.88, flat * 0.84, 0, 0, TAU);
    const s = x.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 0.9);
    s.addColorStop(0, hit > 0.05 ? '#fff' : '#fffaf0');
    s.addColorStop(1, hit > 0.05 ? L.a : '#e9ddc6');
    x.fillStyle = s;
    x.fill();
    x.save();
    x.scale(1, 0.4);
    sign(x, id, 0, 0, r * (0.36 + 0.1 * near), L.b);
    x.restore();
    x.restore();
    if (near > 0) ring(x, px, py, r * (1.08 + (1 - near) * 0.75), flat * (1.08 + (1 - near) * 0.75) * 1.05, L.a, near, r * 0.09);
  }
  function ring(x, px, py, rx, ry, color, alpha, w) {
    x.save();
    x.globalAlpha *= clamp(alpha, 0, 1);
    x.lineWidth = w * 1.9;
    x.strokeStyle = C.night;
    x.beginPath();
    x.ellipse(px, py, rx, ry, 0, 0, TAU);
    x.stroke();
    x.lineWidth = w;
    x.strokeStyle = color;
    x.stroke();
    x.restore();
  }

  /** A cymbal on its stand. It rocks when it is struck. way: -1 on the left, 1 on the right. */
  function cymbal(x, px, py, r, id, hit, near, clock, way) {
    const L = LANE[id];
    x.save();
    x.translate(px, py);
    x.strokeStyle = C.night;
    x.lineCap = 'round';
    x.lineWidth = r * 0.2;
    x.beginPath();
    x.moveTo(0, 0);
    x.quadraticCurveTo(way * r * 0.15, r * 0.7, way * r * 0.5, r * 1.15);
    x.stroke();
    x.lineWidth = r * 0.1;
    x.strokeStyle = C.mist;
    x.stroke();
    x.rotate(way * -0.1 + Math.sin(clock * 26) * 0.3 * hit);
    x.beginPath();
    x.ellipse(0, 0, r * 1.05, r * 0.33, 0, 0, TAU);
    x.fillStyle = C.night;
    x.fill();
    const g = x.createLinearGradient(-r, 0, r, 0);
    g.addColorStop(0, L.b);
    g.addColorStop(0.3, L.a);
    g.addColorStop(0.46, '#fff');
    g.addColorStop(0.6, L.a);
    g.addColorStop(1, L.b);
    x.beginPath();
    x.ellipse(0, -r * 0.02, r * 0.97, r * 0.27, 0, 0, TAU);
    x.fillStyle = g;
    x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.16)';
    x.lineWidth = r * 0.025;
    for (const k of [0.76, 0.54]) { x.beginPath(); x.ellipse(0, -r * 0.02, r * k, r * 0.27 * k, 0, 0, TAU); x.stroke(); }
    x.beginPath();
    x.ellipse(0, -r * 0.09, r * 0.27, r * 0.15, 0, 0, TAU);
    x.fillStyle = L.b;
    x.fill();
    sign(x, id, 0, -r * 0.11, r * 0.13, '#fff');
    x.restore();
    if (near > 0) ring(x, px, py, r * (1.08 + (1 - near) * 0.75), r * 0.33 * (1.1 + (1 - near) * 0.8), L.a, near, r * 0.09);
  }

  /** A drumstick in a hand: from the hand toward `ang`. */
  function stick(x, px, py, ang, len, hot) {
    x.save();
    x.translate(px, py);
    x.rotate(ang);
    x.lineCap = 'round';
    x.strokeStyle = C.night;
    x.lineWidth = len * 0.15;
    x.beginPath();
    x.moveTo(-len * 0.24, 0);
    x.lineTo(len, 0);
    x.stroke();
    x.strokeStyle = '#ffdca0';
    x.lineWidth = len * 0.085;
    x.stroke();
    x.strokeStyle = '#c98a45';
    x.lineWidth = len * 0.1;
    x.beginPath();
    x.moveTo(-len * 0.24, 0);
    x.lineTo(len * 0.12, 0);
    x.stroke();
    x.beginPath();
    x.arc(len, 0, len * 0.12, 0, TAU);
    x.fillStyle = C.night;
    x.fill();
    x.beginPath();
    x.arc(len, 0, len * 0.085, 0, TAU);
    x.fillStyle = hot ? C.bolt : '#fff1d0';
    x.fill();
    x.restore();
  }

  /** A bank of storm clouds along the top edge. low: how far down it hangs. power: 0 to 1, how stormy. */
  function clouds(x, w, low, clock, power, x0) {
    const left = x0 || 0;
    x.save();
    x.beginPath();
    x.rect(left, 0, w, low * 2);
    x.clip();
    const tint = [['#141b3d', 1], ['#2a3270', 0.82], [power > 0.5 ? '#5f63b8' : '#48509c', 0.6]];
    tint.forEach(([color, deep], k) => {
      x.fillStyle = color;
      const n = Math.max(5, Math.round((w / low) * 0.9)), gap = w / n;
      const drift = Math.sin(clock * (0.16 + k * 0.07) + k * 2) * gap * 0.25;
      x.fillRect(left, 0, w, low * deep * 0.55);
      x.beginPath();
      for (let i = -1; i <= n + 1; i++) {
        const cx = left + (i + 0.5 * (k % 2)) * gap + drift;
        const r = gap * (0.62 + 0.16 * Math.sin(i * 2.4 + k));
        x.moveTo(cx + r, 0);
        x.ellipse(cx, low * deep * (0.5 + 0.08 * Math.sin(i * 1.7 + k * 3)), r, low * deep * 0.5, 0, 0, TAU);
      }
      x.fill();
    });
    x.restore();
  }

  /** One fork of lightning between two points. k: 1 fresh to 0 gone. */
  function bolt(x, x0, y0, x1, y1, seed, k, w) {
    const rnd = (i) => { const v = Math.sin(seed * 91.7 + i * 47.3) * 43758.5; return v - Math.floor(v) - 0.5; };
    const n = 7, pts = [];
    for (let i = 0; i <= n; i++) { const q = i / n, off = i && i < n ? rnd(i) * Math.abs(y1 - y0) * 0.2 : 0; pts.push([x0 + (x1 - x0) * q + off, y0 + (y1 - y0) * q]); }
    x.save();
    x.globalAlpha *= clamp(k, 0, 1);
    x.lineJoin = x.lineCap = 'round';
    const go = (width, color) => { x.lineWidth = width; x.strokeStyle = color; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.moveTo(pts[3][0], pts[3][1]); x.lineTo(pts[3][0] + rnd(20) * w * 22, pts[3][1] + w * 9); x.stroke(); };
    go(w * 2.8, 'rgba(255,228,92,0.35)');
    go(w * 1.25, C.bolt);
    go(w * 0.55, '#fff');
    x.restore();
  }

  /** Splashes, rings, lightning and words that live for a moment. */
  function createFx() {
    let bits = [];
    const add = (b) => { if (bits.length < 260) bits.push(Object.assign({ age: 0 }, b)); };
    return {
      clear() { bits = []; },
      splash(px, py, r, id, big) {
        const L = LANE[id];
        for (let i = 0; i < (big ? 18 : 11); i++) { const a = -Math.PI * (0.08 + 0.84 * Math.random()), v = r * (3 + 5 * Math.random()) * (big ? 1.25 : 1); add({ kind: 'dot', x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: r * 17, r: r * (0.08 + 0.12 * Math.random()), color: Math.random() < 0.3 ? '#fff' : L.a, life: 0.55 }); }
        add({ kind: 'ring', x: px, y: py, r, color: '#fff', life: 0.32 });
      },
      bolt(x0, y0, x1, y1, w) { add({ kind: 'bolt', x: x0, y: y0, x1, y1, w, seed: Math.random() * 99, life: 0.26 }); },
      text(text, px, py, size, color, life) { add({ kind: 'text', text, x: px, y: py, size, color, life: life || 0.7 }); },
      drip(px, py, r, id) { for (let i = 0; i < 5; i++) add({ kind: 'dot', x: px + (Math.random() - 0.5) * r, y: py, vx: (Math.random() - 0.5) * r * 3, vy: r * Math.random() * 2, g: r * 12, r: r * 0.1, color: id ? '#8f98b8' : '#fff', life: 0.45 }); },
      confetti(w, h, n) { const cols = Object.values(LANE).map((l) => l.a); for (let i = 0; i < n; i++) add({ kind: 'paper', x: Math.random() * w, y: -h * 0.1 * Math.random(), vx: (Math.random() - 0.5) * w * 0.1, vy: h * (0.25 + 0.3 * Math.random()), g: h * 0.12, r: h * 0.012, a: Math.random() * 6, color: cols[i % 4], life: 2.2 }); },
      draw(x, dt) {
        for (const b of bits) {
          b.age += dt;
          const k = 1 - b.age / b.life;
          if (k <= 0) continue;
          if (b.kind === 'bolt') { bolt(x, b.x, b.y, b.x1, b.y1, b.seed, k * 1.4, b.w); continue; }
          if (b.kind === 'text') {
            const pop = b.age < 0.1 ? 0.6 + b.age * 5 : 1.1 - Math.min(0.1, (b.age - 0.1) * 0.8);
            x.save();
            x.globalAlpha *= Math.min(1, k * 2.4);
            words(x, b.text, b.x, b.y - b.size * 0.7 * (1 - k), b.size * pop, b.color);
            x.restore();
            continue;
          }
          if (b.kind === 'ring') { const q = 1 - k; ring(x, b.x, b.y, b.r * (1 + q * 0.9), b.r * 0.38 * (1 + q * 0.9), b.color, k, b.r * 0.1 * k); continue; }
          b.vy += b.g * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          x.save();
          x.globalAlpha *= Math.min(1, k * 2);
          x.fillStyle = b.color;
          if (b.kind === 'paper') { x.translate(b.x, b.y); x.rotate(b.a + b.age * 5); x.fillRect(-b.r, -b.r * 0.5, b.r * 2, b.r * Math.abs(Math.cos(b.age * 7 + b.a))); }
          else { x.beginPath(); x.arc(b.x, b.y, b.r, 0, TAU); x.fill(); }
          x.restore();
        }
        bits = bits.filter((b) => b.age < b.life);
      },
    };
  }

  /** Darkens the camera picture so that the beats stand out, most at the top and the bottom. */
  function shade(x, w, h) {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(15,23,48,0.78)');
    g.addColorStop(0.35, 'rgba(15,23,48,0.26)');
    g.addColorStop(0.7, 'rgba(15,23,48,0.3)');
    g.addColorStop(1, 'rgba(15,23,48,0.72)');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  }

  /** The outline of a player with drumsticks, to show where to stand. ok: 0 to 1. */
  function outline(x, cx, sy, u, ok, clock) {
    x.save();
    x.translate(cx, sy);
    x.lineJoin = x.lineCap = 'round';
    const body = () => {
      x.beginPath();
      x.ellipse(0, -0.7 * u, 0.32 * u, 0.4 * u, 0, 0, TAU);
      x.moveTo(-0.2 * u, -0.22 * u);
      x.bezierCurveTo(-0.6 * u, -0.18 * u, -0.66 * u, 0.1 * u, -0.72 * u, 0.6 * u);
      x.lineTo(-0.5 * u, 0.64 * u);
      x.lineTo(-0.4 * u, 0.3 * u);
      x.lineTo(-0.4 * u, 1.5 * u);
      x.lineTo(0.4 * u, 1.5 * u);
      x.lineTo(0.4 * u, 0.3 * u);
      x.lineTo(0.5 * u, 0.64 * u);
      x.lineTo(0.72 * u, 0.6 * u);
      x.bezierCurveTo(0.66 * u, 0.1 * u, 0.6 * u, -0.18 * u, 0.2 * u, -0.22 * u);
    };
    x.setLineDash([u * 0.17, u * 0.14]);
    x.lineDashOffset = -clock * u * 0.3;
    body();
    x.lineWidth = u * 0.13;
    x.strokeStyle = 'rgba(15,23,48,0.8)';
    x.stroke();
    x.lineWidth = u * 0.065;
    x.strokeStyle = ok ? C.ok : C.bolt;
    x.stroke();
    x.restore();
  }
  /** Moving arrows: dir -1 up, 1 down. */
  function chevrons(x, px, py, s, dir, clock, color) {
    x.save();
    x.translate(px, py);
    x.lineCap = x.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const k = (clock * 1.3 + i / 3) % 1;
      x.globalAlpha = Math.sin(k * Math.PI);
      const y = (k - 0.5) * s * 1.8 * dir;
      x.beginPath();
      x.moveTo(-s * 0.6, y - s * 0.3 * dir);
      x.lineTo(0, y + s * 0.2 * dir);
      x.lineTo(s * 0.6, y - s * 0.3 * dir);
      x.lineWidth = s * 0.42;
      x.strokeStyle = C.night;
      x.stroke();
      x.lineWidth = s * 0.22;
      x.strokeStyle = color;
      x.stroke();
    }
    x.restore();
  }

  /** The hills behind the menus, at night, with rain. */
  function night(x, w, h, clock, still) {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#10183a');
    g.addColorStop(0.6, '#303a84');
    g.addColorStop(1, '#6a62b4');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(190,205,255,0.32)';
    x.lineWidth = Math.max(1, h * 0.0028);
    x.beginPath();
    for (let i = 0; i < 70; i++) {
      const s = 0.7 + ((i * 37) % 10) / 14, q = ((i * 0.6180339 + (still ? 0 : clock) * s * 0.9) % 1 + 1) % 1;
      const px = ((i * 0.381966) % 1) * w * 1.1 - q * h * 0.05, py = q * h;
      x.moveTo(px, py);
      x.lineTo(px - h * 0.006 * s, py + h * 0.035 * s);
    }
    x.stroke();
    for (const [color, base, amp, f, ph] of [['#262f70', 0.72, 0.06, 1.3, 0.4], ['#1a2255', 0.82, 0.05, 2.1, 2], ['#111839', 0.91, 0.03, 3.1, 4]]) {
      x.fillStyle = color;
      x.beginPath();
      x.moveTo(0, h);
      for (let i = 0; i <= 24; i++) x.lineTo((i / 24) * w, h * (base + amp * Math.sin((i / 24) * TAU * f * 0.5 + ph)));
      x.lineTo(w, h);
      x.fill();
    }
  }

  root.DrumArt = { C, LANE, words, sign, drop, hail, keyboard, foot, lane, drum, cymbal, stick, clouds, bolt, ring, createFx, shade, outline, chevrons, night };
})(typeof window !== 'undefined' ? window : globalThis);
