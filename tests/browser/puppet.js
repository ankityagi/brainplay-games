// test only: one or two drawn children in front of a pretend camera, playing the round that is on
(() => {
  const D = window.FizzDancer, E = window.FizzEngine;
  const cv = document.createElement('canvas'); const TALL = innerHeight > innerWidth && !window.__two; const VW = cv.width = TALL ? 480 : 640, VH = cv.height = TALL ? 640 : 480; const x = cv.getContext('2d');
  const two = !!window.__two;
  const pup = window.__pup = { states: [], stream: null, gone: -1, near: -1, still: -1, u: two ? [60, 70] : [TALL ? (innerWidth < 500 ? 62 : 84) : 72], grow: [1, 1] };
  const make = E.createState; E.createState = (...a) => { const s = make(...a); if (!pup.states.length || pup.states[0].round !== s.round) pup.states = []; pup.states.push(s); pup.state = pup.states[0]; return s; };
  const clapAt = [undefined, undefined]; const born = performance.now();
  const shown = (id) => !document.getElementById(id).hidden;
  function draw() {
    const clock = (performance.now() - born) / 1000; room(x, VW, VH);
    pup.u.forEach((u0, i) => {
      const s = pup.states[i]; let pose;
      pup.grow[i] += ((pup.near === i ? 2.3 : 1) - pup.grow[i]) * 0.045; const u = u0 * pup.grow[i];
      const up = shown('check') || (shown('rest') && document.getElementById('restSay').textContent.startsWith('Both'));
      if (up) pose = D.pose(clock, [], { handsUp: true });
      else if (s && !s.over && !shown('rest') && pup.still !== i) {
        const t = s.t + 0.05; if (s.meter >= 1 && (clapAt[i] === undefined || t > clapAt[i] + 1 || clapAt[i] > t + 2)) clapAt[i] = t + 0.45;
        pose = D.pose(t, s.notes, { beat: s.chart.beat, boss: s.boss.state === 'on', clapAt: clapAt[i] });
      } else pose = D.pose(clock, [], {});
      if (pup.gone === i) return;
      const p = D.place(pose, two ? VW * (i ? 0.75 : 0.25) : VW / 2, VH * 0.42 + (pup.grow[i] - 1) * 40, u).map((q) => ({ ...q, x: VW - q.x }));
      person(x, p, u, i ? { shirt: '#c9563c', skin: '#a87350', pants: '#2f5a4a' } : {});
    });
  }
  setInterval(draw, 33); draw();
  navigator.mediaDevices.getUserMedia = async (c) => { pup.asked = JSON.stringify(c); if (pup.deny) throw new DOMException('no', pup.deny); pup.stream = cv.captureStream(30); return pup.stream; };
})();
