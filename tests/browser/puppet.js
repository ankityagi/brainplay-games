// test only: one or two drawn children in front of a pretend camera, playing the round that is on
(() => {
  const D = window.FizzDancer, E = window.FizzEngine; const bodies = []; { const M = window.FizzMoves, make = M.createBody; M.createBody = (...a) => { const b = make(...a); bodies.push(b); return b; }; }
  const cv = document.createElement('canvas'); cv.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none'; document.body.append(cv); const TALL = innerHeight > innerWidth && !window.__two; const VW = cv.width = TALL ? 480 : 640, VH = cv.height = TALL ? 640 : 480; const x = cv.getContext('2d');
  const two = !!window.__two;
  const pup = window.__pup = { states: [], stream: null, gone: -1, near: -1, still: -1, u: two ? [60, window.__twoBig || 74] : [TALL ? (innerWidth < 500 ? 62 : 84) : 72], grow: [1, 1] };
  const make = E.createState; E.createState = (...a) => { if (pup.round) a[1] = pup.round; const s = make(...a); if (!pup.states.length || pup.states[0].round !== s.round) pup.states = []; pup.states.push(s); pup.state = pup.states[0]; return s; };
  const clapAt = [undefined, undefined]; const born = performance.now();
  const shown = (id) => !document.getElementById(id).hidden;
  // a time code in the corner of the picture says exactly when it was drawn; how old does the game think it is?
  const ages = pup.ages = [[], []]; pup.real = []; const BITS = 18; const read = document.createElement('canvas'); read.width = VW; read.height = 8; const rx = read.getContext('2d', { willReadFrequently: true });
  const stamp = (ms) => { for (let i = 0; i < BITS; i++) { x.fillStyle = (ms >> i) & 1 ? '#fff' : '#000'; x.fillRect(VW / 2 - BITS * 4 + i * 8, 0, 8, 8); } };
  const mk = window.FizzTracker.create; window.FizzTracker.create = async (o) => { const api = await mk(o); pup.info = api.backend || ''; { const v = document.getElementById('cam'), rv = v.requestVideoFrameCallback.bind(v); v.requestVideoFrameCallback = (f) => rv((n, m) => { pup.has = Object.keys(m).join(); pup.shown = +(performance.now() - m.presentationTime).toFixed(0); (pup.shows = pup.shows || []).push(pup.shown); f(n, m); }); } const eye = api.eye; let k = 0; return { ...api, eye: () => { const e = eye(); const me = k++ % (two ? 2 : 1); return { ...e, find: (v, ...a) => { rx.drawImage(v, 0, 0, VW, 8, 0, 0, VW, 8); const d = rx.getImageData(0, 4, VW, 1).data; let ms = 0; for (let i = 0; i < BITS; i++) if (d[(VW / 2 - BITS * 4 + i * 8 + 4) * 4] > 127) ms |= 1 << i; pup.real[me] = ms / 1000; pup.finds = (pup.finds || 0) + 1; return e.find(v, ...a); } }; } }; };
  const sense = E.sense; E.sense = (s, b, m, t) => { const i = pup.states.indexOf(s); if (i >= 0 && pup.real[i]) s.t > 1 && ages[i].push([+t.toFixed(3), +(t - pup.real[i]).toFixed(3)]); return sense(s, b, m, t); };
  function draw() {
    const clock = (performance.now() - born) / 1000; room(x, VW, VH);
    pup.u.forEach((u0, i) => {
      const s = pup.states[i]; let pose;
      pup.grow[i] += ((pup.near === i ? 2.3 : 1) - pup.grow[i]) * 0.045; const u = u0 * pup.grow[i];
      if (pup.tall && shown('check') && /Blueberry: (step back until|take a big step back)/.test(document.getElementById('checkSay').textContent) && i === 1) { const q = document.getElementById('checkSay').textContent; if (q.includes('until')) pup.asked2 = q; if (pup.obey || !q.includes('until')) pup.u[1] = Math.max(56, pup.u[1] - 0.07); }
      // the second child listens, as a child would: told to step back, they walk back until the game is content (the 'tall' check has its own rules)
      if (i === 1 && !pup.tall) {
        const b = bodies[bodies.length - 1], told = shown('check') && /Blueberry: (step back until|take a big step back|tip the screen back)/.test(document.getElementById('checkSay').textContent);
        const asked = pup.states[i] && !pup.states[i].over && document.getElementById('pauseBtn').hidden && !shown('check') && !shown('rest') && b && b.seen && b.size >= window.FizzMoves.NEAR.start * VH * 0.8;
        if (told || asked) pup.u[1] = Math.max(52, pup.u[1] - 0.15);
      }
      const up = shown('check') || (shown('rest') && document.getElementById('restSay').textContent.startsWith('Both'));
      if (up) pose = D.pose(clock, [], { handsUp: true });
      else if (s && !s.over && !shown('rest') && pup.still !== i) {
        const t = s.t + 0.05; if (s.meter >= 1 && (clapAt[i] === undefined || t > clapAt[i] + 1 || clapAt[i] > t + 2)) clapAt[i] = t + 0.45;
        pose = D.pose(t, pup.greedy === i ? s.notes.map((n) => (E.isTrap(n) ? { ...n, kind: 'hand' } : n)) : s.notes, { beat: s.chart.beat, boss: s.boss.state === 'on', clapAt: clapAt[i] });
      } else pose = D.pose(clock, [], {});
      if (pup.gone === i) return;
      const p = D.place(pose, two ? VW * (i ? 0.75 : 0.25) : VW / 2, VH * 0.42 + (pup.grow[i] - 1) * 40, u).map((q) => ({ ...q, x: VW - q.x }));
      person(x, p, u, i ? { shirt: '#c9563c', skin: '#a87350', pants: '#2f5a4a' } : {});
    });
  }
  const draw2 = () => { draw(); pup.draws = (pup.draws || 0) + 1; if (pup.states[0]) stamp(Math.max(0, Math.round((pup.states[0].t) * 1000))); else stamp(Math.round(performance.now() - born)); };
  // before a round: how old is the picture the video shows, in seconds (the pretend camera's own delay, not the game's)
  const code = (v) => { if (!v || !v.videoWidth) return null; rx.drawImage(v, 0, 0, VW, 8, 0, 0, VW, 8); const d = rx.getImageData(0, 4, VW, 1).data; let ms = 0; for (let i = 0; i < BITS; i++) if (d[(VW / 2 - BITS * 4 + i * 8 + 4) * 4] > 127) ms |= 1 << i; return +(ms / 1000).toFixed(1); };
  // On GitHub's machines a pretend camera's video sometimes stops for good while it is still being drawn. Say so, so the check starts over.
  let pics = 0, seenPics = -1, still = 0, drawn = 0; const each = HTMLVideoElement.prototype.requestVideoFrameCallback;
  const cam = document.getElementById('cam'); if (each) { const f = () => { pics++; each.call(cam, f); }; each.call(cam, f); }
  setInterval(() => { if (!each || !cam.srcObject || cam.paused || !cam.videoWidth) { still = 0; return; } if (pics !== seenPics || pup.draws - drawn < 5) { if (pics !== seenPics) still = 0; } else if (++still === 8) console.log('CAMERA FROZE after', pics, 'pictures'); seenPics = pics; drawn = pup.draws; }, 1000);
  pup.sizes = () => [...bodies.slice(two ? -2 : -1).map((b) => +(b.size / (VH * (two ? 0.8 : 1))).toFixed(3)), 'drawn', ...pup.u.map((v) => +v.toFixed(1))];
  pup.behind = () => { const v = document.getElementById('cam'); return { game: code(v), witness: code(pup.witness), now: +((performance.now() - born) / 1000).toFixed(1), draws: pup.draws, up: shown('check'), paused: v.paused }; };
  setInterval(draw2, 33); draw2();
  const md = navigator.mediaDevices; const fake = async (c) => { pup.asked = JSON.stringify(c); if (pup.deny) throw new DOMException('no', pup.deny); pup.stream = cv.captureStream(30);
    // a second player of the same camera that the game never touches: if it stands still too, the pretend camera froze, not the game
    const w = pup.witness = document.createElement('video'); w.muted = true; w.playsInline = true; w.srcObject = pup.stream; w.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:.01'; document.body.append(w); w.play().catch(() => {});
    return pup.stream; }; for (const o of [window.MediaDevices && MediaDevices.prototype, md]) if (o) try { Object.defineProperty(o, 'getUserMedia', { value: fake, configurable: true, writable: true }); } catch (e) { console.log(e.message); }
})();
