// test only: a drawn child in front of a pretend camera, who plays the stage that is on by jogging, jumping and punching
(() => {
  const E = window.BopEngine, TALL = innerHeight > innerWidth, cv = document.createElement('canvas'), VW = cv.width = TALL ? 480 : 640, VH = cv.height = TALL ? 640 : 480, x = cv.getContext('2d');
  const shown = (id) => !document.getElementById(id).hidden, say = () => document.getElementById('checkSay').textContent;
  const pup = window.__pup = { s: null, stream: null, mode: 'play', u: 72, grow: 1, near: false, friend: false, log: [], tally: {}, made: { jump: 0, punch: 0 }, seen: { jump: 0, punch: 0 }, delays: [], start: false, hold: false, fps: 0 };
  const opt = Object.assign({ lag: 0.2, jog: 3, run: 4.4, seed: 5, style: 'jog', guard: 'jog' }, window.__kid || {}); const kid = pup.kid = KidBot.make(E, opt);
  const tick = E.tick; let gt = [];
  E.tick = (s, dt) => { if (shown('pauseBtn')) { pup.s = s; const w = performance.now() / 1000; gt.push([w, s.t]); if (gt.length > 40) gt.shift(); const a = gt[0]; const q = (s.t - a[1]) / Math.max(0.001, w - a[0]); if (gt.length > 10 && q > 0.1) { kid.slow = Math.min(1, q); pup.fps = (gt.length - 1) / (w - a[0]); } } return tick(s, dt); };
  const drain = E.drain; E.drain = (s) => { const e = drain(s); if (s === pup.s) for (const q of e) { const k = q.type + (q.why ? ':' + q.why : ''); pup.tally[k] = (pup.tally[k] || 0) + 1; pup.log.push(k); } return e; };
  const M = window.BopMoves, take = M.takeEvents; M.takeEvents = (b) => { const e = take(b); pup.body = b; for (const q of e) { if (q.type === 'jump') { pup.seen.jump++; const d = kid.t - kid.liftoff(); if (d > 0 && d < 1) { pup.delays.push(+d.toFixed(2)); kid.lag += (d - 0.08 - kid.lag) * 0.5; } else pup.stray = (pup.stray || 0) + 1; } if (q.type === 'punch') pup.seen.punch++; if (q.type === 'step') pup.seen.step = (pup.seen.step || 0) + 1; } return e; };
  let was = performance.now(), wait = 0, hand = 1, nextP = 0, jumpAt = kid.jumpAt, clock = 0;
  const look = { shirt: '#3f6fb5' };
  function draw() {
    const now = performance.now(), dt = Math.min(0.12, (now - was) / 1000); was = now; clock += dt;
    const n = Math.max(1, Math.ceil(dt * 120)); for (let i = 0; i < n; i++) kid.tick(dt / n);
    wait -= dt; const np = kid.punches.length;
    if (pup.mode === 'still' || pup.hold) kid.want = 0;
    else if (shown('check')) {
      const q = say(); kid.want = 0;
      if (pup.start && q.startsWith('Jog')) kid.want = 3; else if (pup.start && q.startsWith('Now jump')) { if (wait <= 0) { kid.jump(0.5); wait = 2; } } else if (pup.start && q.startsWith('Punch')) { if (wait <= 0) { kid.punch(hand, 'straight'); hand = -hand; wait = 0.7; } } else wait = 0.7;
    } else if (shown('pauseBtn') && pup.s && !pup.s.over) kid.watch(pup.s);
    else { kid.want = 0; if (shown('done') && pup.next && document.getElementById('doneSay').textContent.startsWith('Jump') && wait <= 0) { kid.jump(0.5); wait = 2.5; } }
    if (kid.jumpAt !== jumpAt) { jumpAt = kid.jumpAt; pup.made.jump++; } if (kid.punches.length > np) pup.made.punch++;
    pup.grow += ((pup.near ? 1.75 : 1) - pup.grow) * 0.06;
    const u = pup.u * pup.grow, o = { W: VW, H: VH, u, far: 6, high: 0.2, cy: VH * 0.3 - (pup.grow - 1) * VH * 0.1, look };
    Child.room(x, VW, VH); if (pup.mode !== 'gone') {
      if (pup.friend) Child.paint(x, { look: { shirt: '#b03a3a', pants: '#777' } }, Child.view({ ...o, cx: VW * 0.5 + u * 1.9, u: u * 0.95 }, Child.body({ plan: [], guard: 'hang' }, clock)));
      Child.paint(x, o, Jogger.view(o, kid.joints()));
    }
    pup.draws = (pup.draws || 0) + 1;
  }
  setInterval(draw, 33); draw();
  // On GitHub's machines a pretend camera's video sometimes stops for good while it is still being drawn. Say so.
  let pics = 0, seenPics = -1, still = 0, drawn = 0; const each = HTMLVideoElement.prototype.requestVideoFrameCallback, cam = document.getElementById('cam'); if (each) { const f = () => { pics++; each.call(cam, f); }; each.call(cam, f); }
  setInterval(() => { if (!each || !cam.srcObject || cam.paused || !cam.videoWidth) { still = 0; return; } if (pics !== seenPics || pup.draws - drawn < 5) { if (pics !== seenPics) still = 0; } else if (++still === 8) console.log('CAMERA FROZE after', pics, 'pictures'); seenPics = pics; drawn = pup.draws; }, 1000);
  const md = navigator.mediaDevices || {}; if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: md });
  const fake = async (c) => { pup.asked = JSON.stringify(c); if (pup.deny) throw new DOMException('no', pup.deny); pup.stream = cv.captureStream(30); return pup.stream; }; for (const o of [window.MediaDevices && MediaDevices.prototype, md]) if (o) try { Object.defineProperty(o, 'getUserMedia', { value: fake, configurable: true, writable: true }); } catch (e) { console.log(e.message); }
})();
