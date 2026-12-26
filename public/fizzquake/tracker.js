/* Fizzquake: finds one body in the camera picture, on the device itself.
   The picture goes from the camera straight into a small canvas, then into MoveNet (Google's body
   tracking model, saved with the game in vendor/), which answers with 17 body points. Nothing is
   recorded, kept or sent anywhere: this file has no upload of any kind, and only the points leave it. */
(function (root) {
  'use strict';
  const NAMES = ['nose', 'eyeL', 'eyeR', 'earL', 'earR', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'];
  const SIZE = 192;
  const SURE = 0.2;

  /** The square of the picture to look at, in picture pixels. It may hang over the edges. */
  function wholeFrame(w, h) {
    const s = Math.max(w, h);
    return { x: (w - s) / 2, y: (h - s) / 2, s };
  }

  /** Follows the body: a closer look around where it was in the last picture (as MoveNet's makers advise). */
  function cropAround(pts, w, h) {
    const seen = (i) => pts[i].score > SURE;
    if (!(seen(5) || seen(6)) || !(seen(11) || seen(12))) return wholeFrame(w, h);
    const cx = (pts[11].x + pts[12].x) / 2;
    const cy = (pts[11].y + pts[12].y) / 2;
    let torso = 0;
    let body = 0;
    for (let i = 0; i < 17; i++) {
      const d = Math.max(Math.abs(pts[i].x - cx), Math.abs(pts[i].y - cy));
      if (i === 5 || i === 6 || i === 11 || i === 12) torso = Math.max(torso, d);
      if (seen(i)) body = Math.max(body, d);
    }
    let half = Math.max(torso * 1.9, body * 1.25);
    half = Math.min(half, Math.max(cx, w - cx, cy, h - cy));
    if (half > Math.max(w, h) / 2) return wholeFrame(w, h);
    return { x: cx - half, y: cy - half, s: half * 2 };
  }

  /** A stick person made of plain numbers, used to check that this device's graphics chip gives right answers. */
  function testPerson() {
    const data = new Uint8Array(SIZE * SIZE * 4);
    const put = (inside, r, g, b) => {
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        if (!inside(x, y)) continue;
        const k = (y * SIZE + x) * 4;
        data[k] = r; data[k + 1] = g; data[k + 2] = b; data[k + 3] = 255;
      }
    };
    const limb = (x1, y1, x2, y2, w) => (x, y) => {
      const dx = x2 - x1, dy = y2 - y1;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(x - x1 - t * dx, y - y1 - t * dy) < w;
    };
    put(() => true, 196, 202, 208);
    put((x, y) => y > 160, 150, 128, 104);
    for (const s of [-1, 1]) {
      put(limb(96 + s * 8, 104, 96 + s * 11, 168, 7), 40, 52, 92);
      put(limb(96 + s * 11, 171, 96 + s * 16, 172, 5), 30, 30, 34);
      put(limb(96 + s * 16, 62, 96 + s * 34, 84, 5.5), 206, 62, 58);
      put(limb(96 + s * 34, 84, 96 + s * 50, 62, 4.5), 226, 178, 146);
    }
    put(limb(96, 64, 96, 100, 16), 214, 66, 60);
    put(limb(96, 48, 96, 54, 5), 216, 166, 134);
    put((x, y) => ((x - 96) / 11) ** 2 + ((y - 38) / 14) ** 2 < 1, 230, 184, 152);
    put((x, y) => ((x - 96) / 12) ** 2 + ((y - 30) / 10) ** 2 < 1 && y < 32, 62, 42, 30);
    put((x, y) => Math.hypot(Math.abs(x - 96) - 4.5, y - 37) < 1.6, 30, 24, 24);
    put((x, y) => Math.abs(x - 96) < 4 && Math.abs(y - 45) < 1, 150, 60, 60);
    return { data, width: SIZE, height: SIZE };
  }
  // where the model finds the test person when it runs right (x, y of shoulders, elbows, wrists and hips)
  const TEST_ANSWER = [[0.584, 0.307], [0.412, 0.31], [0.664, 0.439], [0.333, 0.44], [0.706, 0.395], [0.297, 0.401], [0.55, 0.578], [0.446, 0.576]];

  async function create(opts) {
    const { tf, loadGraphModel, setWasmPaths } = root.FizzTF;
    const base = opts.base;
    const onStep = opts.onStep || (() => {});
    let model = null;
    let backend = '';

    async function run(pixels) {
      const out = tf.tidy(() => model.execute(tf.expandDims(tf.cast(tf.browser.fromPixels(pixels), 'int32'), 0)));
      try {
        return await out.data();
      } finally {
        out.dispose();
      }
    }
    async function rightAnswers() {
      const a = await run(testPerson());
      let worst = 0;
      const got = [];
      for (let i = 5; i < 13; i++) got.push([a[i * 3 + 1], a[i * 3]]);
      TEST_ANSWER.forEach((p, i) => { worst = Math.max(worst, Math.hypot(p[0] - got[i][0], p[1] - got[i][1])); });
      return { ok: worst < 0.05, worst, got };
    }

    async function use(name) {
      if (name === 'wasm') {
        const file = base + 'tfjs-backend-wasm-simd.wasm';
        setWasmPaths({ 'tfjs-backend-wasm-simd.wasm': file, 'tfjs-backend-wasm.wasm': file, 'tfjs-backend-wasm-threaded-simd.wasm': file });
      }
      if (!(await tf.setBackend(name))) throw new Error('not available');
      await tf.ready();
      model = await loadGraphModel(opts.modelSource || base + 'movenet.json');
    }
    // The graphics chip is usually fastest. If it is missing, wrong or slow, the processor takes over.
    const wanted = opts.backends || ['webgl', 'wasm'];
    const notes = [];
    const fits = [];
    for (const name of wanted) {
      try {
        await use(name);
        onStep(0.7);
        const check = await rightAnswers();
        if (!check.ok) throw new Error('wrong answers, off by ' + check.worst.toFixed(3));
        const times = [];
        for (let i = 0; i < 5; i++) { const t0 = performance.now(); await run(testPerson()); times.push(performance.now() - t0); }
        const ms = times.sort((p, q) => p - q)[2];
        notes.push(`${name} ${ms.toFixed(0)} ms`);
        fits.push({ name, ms, check });
        backend = name;
        if (ms < 45) break;
      } catch (e) {
        notes.push(`${name}: ${e && e.message}`);
      }
    }
    if (!fits.length) throw new Error('tracker: ' + notes.join('; '));
    const best = fits.reduce((p, q) => (q.ms < p.ms ? q : p));
    if (backend !== best.name) { await use(best.name); await run(testPerson()); }
    backend = best.name;
    api.selfTest = best.check;
    api.ms = best.ms;
    onStep(1);

    /** One pair of eyes for one child. Each keeps its own place in the picture. */
    function eye() {
      const canvas = opts.canvas ? opts.canvas() : document.createElement('canvas');
      canvas.width = canvas.height = SIZE;
      const ctx = canvas.getContext('2d', { willReadFrequently: backend !== 'webgl' });
      let crop = null;
      let lastW = 0;
      let lastH = 0;

      /**
       * Body points in one picture: x and y in picture pixels, score 0 to 1. `from` and `to` (picture
       * pixels across) shut out everything else, so the child on the other side can't be picked up.
       */
      async function find(video, fullW, h, from, to) {
        const off = from || 0;
        const w = (to || fullW) - off;
        if (!crop || w !== lastW || h !== lastH) crop = wholeFrame(w, h);
        lastW = w; lastH = h;
        const c = crop;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, SIZE, SIZE);
        // only the part inside the picture is copied: Safari draws nothing when the source hangs over the edge
        const x0 = Math.max(0, c.x), y0 = Math.max(0, c.y), x1 = Math.min(w, c.x + c.s), y1 = Math.min(h, c.y + c.s);
        const k = SIZE / c.s;
        if (x1 > x0 && y1 > y0) ctx.drawImage(video, off + x0, y0, x1 - x0, y1 - y0, (x0 - c.x) * k, (y0 - c.y) * k, (x1 - x0) * k, (y1 - y0) * k);
        const a = await run(opts.readPixels ? { data: new Uint8Array(ctx.getImageData(0, 0, SIZE, SIZE).data), width: SIZE, height: SIZE } : canvas);
        const pts = [];
        for (let i = 0; i < 17; i++) pts.push({ x: c.x + a[i * 3 + 1] * c.s, y: c.y + a[i * 3] * c.s, score: a[i * 3 + 2] });
        crop = cropAround(pts, w, h);
        for (const p of pts) p.x += off;
        return pts;
      }
      return { find, forget: () => { crop = null; } };
    }
    Object.assign(api, { eye, backend, notes });
    return api;
  }
  const api = {};

  root.FizzTracker = { NAMES, SIZE, create, cropAround, wholeFrame, testPerson };
})(typeof window !== 'undefined' ? window : globalThis);
