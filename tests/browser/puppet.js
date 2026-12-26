// test only: a drawn child in front of a pretend camera, playing the round that is on
(() => {
  const D = window.FizzDancer, E = window.FizzEngine;
  const cv = document.createElement('canvas'); const TALL = innerHeight > innerWidth; const VW = cv.width = TALL ? 480 : 640, VH = cv.height = TALL ? 640 : 480; const x = cv.getContext('2d');
  const pup = window.__pup = { state: null, stream: null, mode: 'play', u: TALL ? (innerWidth < 500 ? 62 : 84) : 72, log: [] };
  const make = E.createState; E.createState = (...a) => (pup.state = make(...a));
  let clapAt; const born = performance.now();
  const shown = (id) => !document.getElementById(id).hidden;
  function draw() {
    const s = pup.state, clock = (performance.now() - born) / 1000; let pose;
    const up = shown('check') || (shown('rest') && document.getElementById('restSay').textContent.startsWith('Both'));
    if (up) pose = D.pose(clock, [], { handsUp: true });
    else if (s && !s.over && !shown('rest')) {
      const t = s.t + 0.05;
      if (s.meter >= 1 && (clapAt === undefined || t > clapAt + 1 || clapAt > t + 2)) clapAt = t + 0.45;
      pose = D.pose(t, s.notes, { beat: s.chart.beat, boss: s.boss.state === 'on', clapAt });
    } else pose = D.pose(clock, [], {});
    const p = D.place(pose, VW / 2, VH * 0.43, pup.u).map((q) => ({ ...q, x: VW - q.x }));
    room(x, VW, VH); if (pup.mode !== 'gone') person(x, p, pup.u);
  }
  setInterval(draw, 33); draw();
  navigator.mediaDevices.getUserMedia = async (c) => { pup.asked = JSON.stringify(c); if (pup.deny) throw new DOMException('no', pup.deny); pup.stream = cv.captureStream(30); return pup.stream; };
})();
