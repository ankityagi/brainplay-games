// test only, in the PHONE's page: one or two drawn children in front of a pretend camera. What they do comes from the TV's page, through window.__scene
(() => {
  const VW = window.__upright ? 480 : 640, VH = window.__upright ? 640 : 480; const cv = document.createElement('canvas'); cv.width = VW; cv.height = VH; cv.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none'; document.body.append(cv); const x = cv.getContext('2d');
  const D = window.FizzDancer, born = Date.now(); const pup = window.__pup = { u: [72], scene: null, stream: null, draws: 0, sent: [], deny: '' };
  const BITS = 20; const stamp = (ms) => { for (let i = 0; i < BITS; i++) { x.fillStyle = (ms >> i) & 1 ? '#fff' : '#000'; x.fillRect(VW / 2 - BITS * 4 + i * 8, 0, 8, 8); } };
  const read = document.createElement('canvas'); read.width = VW; read.height = 8; const rx = read.getContext('2d', { willReadFrequently: true });
  const code = (v) => { rx.drawImage(v, 0, 0, VW, 8, 0, 0, VW, 8); const d = rx.getImageData(0, 4, VW, 1).data; let ms = 0; for (let i = 0; i < BITS; i++) if (d[(VW / 2 - BITS * 4 + i * 8 + 4) * 4] > 127) ms |= 1 << i; return ms; };
  function draw() {
    const clock = (Date.now() - born) / 1000; room(x, VW, VH); const sc = pup.scene || {};
    pup.u.forEach((u, i) => { if (pup.gone) return; let pose; const s = sc.kids && sc.kids[i];
      if (sc.up) pose = D.pose(clock, [], { handsUp: true });
      else if (s && sc.play) { const t = (Date.now() - sc.zero) / 1000 + 0.05; pose = D.pose(t, s.notes, { beat: s.beat, boss: t > s.bossFrom, clapAt: s.clapAt }); }
      else pose = D.pose(clock, [], {});
      const p = D.place(pose, pup.u.length > 1 ? VW * (i ? 0.75 : 0.25) : VW / 2, VH * 0.42, u).map((q) => ({ ...q, x: VW - q.x })); person(x, p, u, i ? { shirt: '#c9563c', skin: '#a87350', pants: '#2f5a4a' } : {}); });
    stamp(Date.now() & 0xfffff); pup.draws++;
  }
  setInterval(draw, 33); draw();
  // when was the picture drawn that the tracker looks at, and when did its points leave?
  const make = FizzTracker.create; FizzTracker.create = async (o) => { const api = await make(o); pup.backend = api.backend; const eye = api.eye; let k = 0; return { ...api, eye: () => { const e = eye(), me = k++; return { ...e, find: (v, ...a) => { if (me === 0) pup.now = code(v); return e.find(v, ...a); } }; } }; };
  const pack = TvLink.packPicture; TvLink.packPicture = (p) => { pup.sent.push([p.seq & 0xffff, pup.now, Date.now() & 0xfffff]); if (pup.sent.length > 4000) pup.sent.shift(); return pack(p); };
  const fake = async (c) => { pup.asked = JSON.stringify(c); if (pup.deny) throw new DOMException('no', pup.deny); pup.stream = cv.captureStream(30); return pup.stream; };
for (const o of [window.MediaDevices && MediaDevices.prototype, navigator.mediaDevices]) if (o) try { Object.defineProperty(o, 'getUserMedia', { value: fake, configurable: true, writable: true }); } catch (e) { console.log(e.message); } if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: fake }, configurable: true }); console.warn('PHONE HAS', typeof RTCPeerConnection, typeof MediaDevices, !!HTMLVideoElement.prototype.requestVideoFrameCallback);
})();
