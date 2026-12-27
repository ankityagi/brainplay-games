// test only: a drawn child in front of a pretend camera, who steps to the ball and swings (kid.js)
(() => {
  const E = window.SlamEngine, TALL = innerHeight > innerWidth, cv = document.createElement('canvas'), VW = cv.width = TALL ? 480 : 640, VH = cv.height = TALL ? 640 : 480, x = cv.getContext('2d', { willReadFrequently: true });
  const pup = window.__pup = { s: null, stream: null, mode: 'play', u: TALL ? 78 : 80, hand: 1, log: [], late: 0, skip: false };
  const make = E.createMatch; E.createMatch = (o) => { const s = make(o); if (!o.foe.reach || o.foe.reach !== 9) pup.s = s; return s; };
  const drain = E.drain; E.drain = (s) => { const e = drain(s); if (s === pup.s) for (const q of e) { pup.log.push(q); } return e; };
  const shown = (id) => !document.getElementById(id).hidden, sm = document.createElement('canvas'), sx = sm.getContext('2d'); sm.width = VW; sm.height = VH;
  const lift = (p, hand, u) => { const w = hand < 0 ? 9 : 10, sh = p[w - 4]; p[w - 2] = { x: sh.x - hand * .1 * u, y: sh.y - .6 * u }; p[w] = { x: sh.x - hand * .1 * u, y: sh.y - 1.15 * u }; };
  // the points of the drawn child themselves, in place of the tracker, where the software graphics are too slow for it
  if (window.__fast) window.SlamTracker.create = async () => ({ eye: () => ({ find: async () => { await new Promise((ok) => setTimeout(ok, 15)); return pup.points(); } }) });
  let kid = null, kidOf = null;
  function draw() {
    const s = pup.s, hand = pup.hand; let o = { W: VW, H: VH, u: pup.u, hand, kind: 'fore', at: 1e9, cy: VH * .4 }, t = 0, up = false;
    if ((shown('check') && pup.up) || (shown('done') && document.getElementById('doneSay').textContent.startsWith('Raise'))) { up = true; kidOf = null; }
    else if (s && !s.over && pup.u < 120) { if (kidOf !== s || pup.again) { pup.again = false; kidOf = s; kid = makeKid(E, { W: VW, H: VH, u0: pup.u, hand, idle: pup.idle || '', seed: 7, walk: 2.5 }); } t = s.t; o = kid.look(s); pup.kid = kid; }
    const cu = o.u; pup.points = () => { const p = pose(o, s && !up ? s.t : t); if (up) lift(p, hand, cu); return p.map((q) => ({ x: q.x + (Math.random() - .5) * .06 * cu, y: q.y + (Math.random() - .5) * .06 * cu, score: pup.mode === 'gone' ? .05 : .8 })); }; x.globalAlpha = 1; room(x, VW, VH); if (pup.mode === 'gone' || window.__fast) { x.fillStyle = '#' + (Math.random() * 4096 | 4096).toString(16).slice(1); x.fillRect(0, 0, 9, 9); return; } const n = 2;
    for (let i = 0; i < n; i++) { sx.clearRect(0, 0, VW, VH); const p = pose(o, t - i * .012); if (up) lift(p, hand, cu); room(sx, VW, VH); person(sx, p, o.u); x.globalAlpha = 1 / (i + 1); x.drawImage(sm, 0, 0); } x.globalAlpha = 1; x.fillStyle = '#' + (Math.random() * 4096 | 4096).toString(16).slice(1); x.fillRect(0, 0, 5, 5); pup.drawn = (pup.drawn || 0) + 1;
  }
  setInterval(draw, 45); draw();
  const md = navigator.mediaDevices || {}; if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: md });
  const fake = async (c) => { pup.asked = JSON.stringify(c); if (pup.deny) throw new DOMException('no', pup.deny); pup.stream = cv.captureStream(30); return pup.stream; }; for (const o of [window.MediaDevices && MediaDevices.prototype, md]) if (o) try { Object.defineProperty(o, 'getUserMedia', { value: fake, configurable: true, writable: true }); } catch (e) { console.log(e.message); }
})();
