// test only: a drawn child in front of a pretend camera, who boxes the fight that is on
(() => {
  const E = window.PawsEngine, TALL = innerHeight > innerWidth, cv = document.createElement('canvas'), VW = cv.width = TALL ? 480 : 640, VH = cv.height = TALL ? 640 : 480, x = cv.getContext('2d', { willReadFrequently: true });
  const pup = window.__pup = { s: null, stream: null, mode: 'play', u: 78, log: [], made: 0, dodge: true, punch: true, guard: innerWidth % 3 ? 'high' : 'hang' };
  const make = E.createFight; E.createFight = (o) => { const s = make(o); if (o.seed !== 7) { pup.s = s; } return s; };
  const drain = E.drain; E.drain = (s) => { const e = drain(s); if (s === pup.s) for (const q of e) pup.log.push(Object.assign({ at: s.t }, q)); return e; };
  const shown = (id) => !document.getElementById(id).hidden, now = () => performance.now() / 1000;
  let slow = 1, seen = []; let plan = [], next = 0, hand = 1, was = null;
  function draw() {
    const t = now(), s = pup.s; if (s) { seen.push([t, s.t]); if (seen.length > 25) seen.shift(); const g = seen[0], q = (s.t - g[1]) / Math.max(.001, t - g[0]); if (q > .1 && q < 1.05) slow = Math.min(1, q); } pup.slow = slow; const o = { W: VW, H: VH, u: pup.u, far: 6, high: 0.3, guard: pup.guard, sway: 0.04, plan, cy: VH * 0.38, cx: VW * (pup.at || 0.5) };
    const box = (gap) => { if (t > next) { plan.push({ kind: Math.random() < .8 ? 'straight' : 'hook', side: hand, at: t, T: .19, back: .22 }); hand = -hand; next = t + gap; pup.made++; } };
    if (shown('check') && pup.start) box(0.6);
    else if (s && !s.over && shown('pauseBtn') && s.act) { const a = s.act; if (a.kind === 'wind' && was !== a && (a.t1 - s.t) / slow < .34) { was = a; if (pup.dodge) { const at = t; plan.push(a.dodge === 'duck' ? { kind: 'duck', side: 0, at, T: .24, hold: .4 / slow + .05, deep: .6 } : { kind: 'weave', side: Math.random() < .5 ? 1 : -1, at, T: .24, hold: .4 / slow + .05, deep: .5 }); next = at + .4 + .45 / slow; } } if (pup.punch && s.phase === 'fight' && a.kind !== 'wind' && a.kind !== 'strike') box(.45); }
    plan = plan.filter((p) => p.at > t - 3); o.plan = plan;
    Child.room(x, VW, VH); if (pup.mode === 'gone') return;
    if (pup.friend) Child.paint(x, { look: { shirt: '#b03a3a', pants: '#777' } }, Child.view(Object.assign({}, o, { cx: VW * 0.5 + pup.u * 2.4, u: pup.u * .92 }), Child.body({ plan: [], guard: 'hang' }, t)));
    if (shown('done') && document.getElementById('doneSay').textContent.startsWith('Raise')) { const P = Child.body(Object.assign({}, o, { plan: [], guard: 'hang' }), t); P[8] = { x: .5, y: -.55, z: 0 }; P[10] = { x: .42, y: -1.15, z: 0 }; Child.paint(x, o, Child.view(o, P)); return; }
    Child.paint(x, o, Child.view(o, Child.body(o, t)));
  }
  setInterval(draw, 40); draw();
  const md = navigator.mediaDevices || {}; if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: md });
  const fake = async (c) => { pup.asked = JSON.stringify(c); if (pup.deny) throw new DOMException('no', pup.deny); pup.stream = cv.captureStream(30); return pup.stream; }; for (const o of [window.MediaDevices && MediaDevices.prototype, md]) if (o) try { Object.defineProperty(o, 'getUserMedia', { value: fake, configurable: true, writable: true }); } catch (e) { console.log(e.message); }
})();
