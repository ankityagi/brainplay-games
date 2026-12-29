/* Paws Up: the drawing tools everything else uses. Shapes are filled, shaded and outlined like a comic. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const INK = '#2b1330';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const makeCanvas = (w, h) => {
    if (root.PAWS_CANVAS) return root.PAWS_CANVAS(w, h);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  };
  const Path = () => new root.Path2D();

  // ---- outlines of shapes ----
  function oval(cx, cy, rx, ry, turn) { const p = Path(); p.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), turn || 0, 0, TAU); return p; }
  function rounded(a, b, w, h, r) { const p = Path(); p.roundRect(a, b, w, h, r); return p; }
  function poly(pts) { const p = Path(); pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); return p; }
  /** A closed, soft shape through the given points. */
  function soft(pts) {
    const p = Path(), n = pts.length, m = (i) => { const a = pts[i % n], b = pts[(i + 1) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    p.moveTo(...m(n - 1));
    for (let i = 0; i < n; i++) p.quadraticCurveTo(pts[i][0], pts[i][1], ...m(i));
    p.closePath();
    return p;
  }
  /** A limb from a to b that is `w1` thick at one end and `w2` at the other. */
  function limb(a, b, w1, w2) {
    const an = Math.atan2(b[1] - a[1], b[0] - a[0]), p = Path();
    p.arc(a[0], a[1], w1 / 2, an + Math.PI / 2, an - Math.PI / 2);
    p.arc(b[0], b[1], w2 / 2, an - Math.PI / 2, an + Math.PI / 2);
    p.closePath();
    return p;
  }
  function shaggy(cx, cy, rx, ry, n, deep, turn) {
    const p = Path();
    for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * TAU + (turn || 0), k = i % 2 ? 1 - deep : 1 + deep * 0.4; p[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k); }
    p.closePath();
    return p;
  }
  function starPath(cx, cy, r, n, inner, turn) {
    const p = Path();
    for (let i = 0; i < n * 2; i++) { const a = (turn || -Math.PI / 2) + (i / n) * Math.PI, k = i % 2 ? inner : 1; p[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k); }
    p.closePath();
    return p;
  }

  /** Fills and outlines. o: { line (width), ink, shade: [dx, dy] (a darker rim on the far side), light } */
  function solid(x, path, color, o) {
    o = o || {};
    const line = o.line === undefined ? 0.05 : o.line;
    if (line) { x.strokeStyle = o.ink || INK; x.lineWidth = line * 2; x.lineJoin = 'round'; x.stroke(path); }
    x.fillStyle = color;
    x.fill(path);
    if (o.shade) {
      x.save();
      x.clip(path);
      x.strokeStyle = o.dark || 'rgba(60,10,60,.2)';
      x.lineWidth = o.shade * 2;
      x.translate(o.sx === undefined ? o.shade * 0.45 : o.sx, o.sy === undefined ? -o.shade * 0.55 : o.sy);
      x.stroke(path);
      x.restore();
    }
  }
  const dab = (x, cx, cy, rx, ry, color, turn) => { x.fillStyle = color; x.beginPath(); x.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), turn || 0, 0, TAU); x.fill(); };
  function stroke(x, pts, w, color, curve) {
    x.strokeStyle = color; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
    if (curve && pts.length === 3) x.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]); else for (const p of pts.slice(1)) x.lineTo(p[0], p[1]);
    x.stroke();
  }

  /** Big words with an outline, readable from across a room. */
  function words(x, text, px, py, size, color, o) {
    o = o || {};
    x.save();
    x.translate(px, py);
    if (o.tilt) x.rotate(o.tilt);
    x.font = `${size}px "Lilita One", "Arial Rounded MT Bold", sans-serif`;
    x.textAlign = o.align || 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    if (o.max) { const w = x.measureText(text).width; if (w > o.max) x.scale(o.max / w, o.max / w); }
    if (o.edge !== '') { x.strokeStyle = o.edge || INK; x.lineWidth = size * (o.thick || 0.24); x.strokeText(text, 0, size * 0.05); }
    x.fillStyle = color; x.fillText(text, 0, 0);
    x.restore();
  }

  root.PawsInk = { TAU, INK, clamp, lerp, smooth, makeCanvas, oval, rounded, poly, soft, limb, shaggy, starPath, solid, dab, stroke, words };
})(typeof window !== 'undefined' ? window : globalThis);
