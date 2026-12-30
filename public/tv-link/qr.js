/* A small QR code maker (text in, black and white squares out), so the TV can show its code without
   asking any website for a picture. Byte mode, medium error correction, versions 1 to 10. */
(function (root) {
  'use strict';
  // for each version: error-correction squares per block, then [blocks, data bytes] once or twice
  const PLAN = [null, [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]], [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]]];
  const MARKS = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  // arithmetic in the field the error correction uses
  const EXP = [], LOG = [];
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 0x11d; }
  const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
  function correction(data, n) {
    let gen = [1];
    for (let i = 0; i < n; i++) {
      const next = gen.concat(0);
      for (let j = 0; j < gen.length; j++) next[j + 1] ^= mul(gen[j], EXP[i]);
      gen = next;
    }
    const rest = data.concat(new Array(n).fill(0));
    for (let i = 0; i < data.length; i++) { const k = rest[i]; if (k) for (let j = 0; j < gen.length; j++) rest[i + j] ^= mul(gen[j], k); }
    return rest.slice(data.length);
  }

  function codewords(bytes, v) {
    const [ec, ...groups] = PLAN[v];
    const room = groups.reduce((s, g) => s + g[0] * g[1], 0);
    const bits = [];
    const put = (value, n) => { for (let i = n - 1; i >= 0; i--) bits.push((value >> i) & 1); };
    put(4, 4);
    put(bytes.length, v < 10 ? 8 : 16);
    for (const b of bytes) put(b, 8);
    if (bits.length > room * 8) return null;
    put(0, Math.min(4, room * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    const all = [];
    for (let i = 0; i < bits.length; i += 8) all.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let pad = 0xec; all.length < room; pad ^= 0xec ^ 0x11) all.push(pad);
    const blocks = [];
    let at = 0;
    for (const [n, size] of groups) for (let i = 0; i < n; i++) { const d = all.slice(at, at + size); at += size; blocks.push({ d, e: correction(d, ec) }); }
    const out = [];
    const longest = Math.max(...blocks.map((b) => b.d.length));
    for (let i = 0; i < longest; i++) for (const b of blocks) if (i < b.d.length) out.push(b.d[i]);
    for (let i = 0; i < ec; i++) for (const b of blocks) out.push(b.e[i]);
    return out;
  }

  const MASKS = [
    (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];
  /** Appends the check bits that the format and version numbers carry. */
  function checked(value, poly, n) {
    const top = poly.toString(2).length;
    let rest = value << n;
    while (rest.toString(2).length >= top && rest) rest ^= poly << (rest.toString(2).length - top);
    return (value << n) | rest;
  }

  function build(words, v, mask) {
    const n = 17 + 4 * v;
    const m = Array.from({ length: n }, () => new Array(n).fill(null)); // null: still free for data
    const finder = (r0, c0) => {
      for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) {
        if (r0 + r < 0 || r0 + r >= n || c0 + c < 0 || c0 + c >= n) continue;
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        m[r0 + r][c0 + c] = ring !== 2 && ring !== 4 ? 1 : 0;
      }
    };
    finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
    for (const r of MARKS[v]) for (const c of MARKS[v]) {
      if (m[r][c] !== null) continue;
      for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) m[r + i][c + j] = Math.max(Math.abs(i), Math.abs(j)) !== 1 ? 1 : 0;
    }
    for (let i = 8; i < n - 8; i++) { if (m[6][i] === null) m[6][i] = 1 - (i % 2); if (m[i][6] === null) m[i][6] = 1 - (i % 2); }
    // medium correction is 00, then three bits for the mask
    const f = checked(mask, 0x537, 10) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const b = (f >> i) & 1;
      if (i < 6) m[i][8] = b; else if (i < 8) m[i + 1][8] = b; else m[n - 15 + i][8] = b;
      if (i < 8) m[8][n - 1 - i] = b; else if (i < 9) m[8][15 - i] = b; else m[8][14 - i] = b;
    }
    m[n - 8][8] = 1;
    if (v >= 7) {
      const info = checked(v, 0x1f25, 12);
      for (let i = 0; i < 18; i++) { const b = (info >> i) & 1; m[Math.floor(i / 3)][(i % 3) + n - 11] = b; m[(i % 3) + n - 11][Math.floor(i / 3)] = b; }
    }
    let k = 0, up = true;
    for (let c = n - 1; c > 0; c -= 2) {
      if (c === 6) c--;
      for (let i = 0; i < n; i++) {
        const r = up ? n - 1 - i : i;
        for (const cc of [c, c - 1]) {
          if (m[r][cc] !== null) continue;
          const bit = k < words.length * 8 ? (words[k >> 3] >> (7 - (k & 7))) & 1 : 0;
          k++;
          m[r][cc] = bit ^ (MASKS[mask](r, cc) ? 1 : 0);
        }
      }
      up = !up;
    }
    return m;
  }

  /** How hard a pattern is to read: long runs, solid squares, look-alikes of the corners, too much of one color. */
  function trouble(m) {
    const n = m.length;
    let bad = 0, dark = 0;
    const lines = m.map((row) => row.join('')).concat(m.map((_, c) => m.map((row) => row[c]).join('')));
    for (const line of lines) {
      for (const run of line.match(/0+|1+/g)) if (run.length > 4) bad += run.length - 2;
      for (let i = 0; i + 11 <= n; i++) { const s = line.substr(i, 11); if (s === '10111010000' || s === '00001011101') bad += 40; }
    }
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      dark += m[r][c];
      if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) bad += 3;
    }
    return bad + Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
  }

  /** The squares of a QR code for plain (ASCII) text: rows of 0 and 1. */
  function make(text) {
    const bytes = Array.from(text, (ch) => ch.charCodeAt(0));
    if (bytes.some((b) => b > 126)) throw new Error('plain text only');
    for (let v = 1; v < PLAN.length; v++) {
      const words = codewords(bytes, v);
      if (!words) continue;
      const all = MASKS.map((_, i) => build(words, v, i));
      const costs = all.map(trouble);
      return all[costs.indexOf(Math.min(...costs))];
    }
    throw new Error('too long for one code');
  }
  /** Draws it on a canvas, with the white border readers need. */
  function paint(canvas, text, px) {
    const m = make(text), n = m.length + 8, s = Math.max(1, Math.floor(px / n));
    canvas.width = canvas.height = n * s;
    const x = canvas.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, n * s, n * s);
    x.fillStyle = '#000';
    m.forEach((row, r) => row.forEach((b, c) => { if (b) x.fillRect((c + 4) * s, (r + 4) * s, s, s); }));
  }
  root.TvQr = { make, paint };
})(typeof window !== 'undefined' ? window : globalThis);
