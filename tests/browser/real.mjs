// real films of real people through the tracker and the punch, duck and lean reader
import { chromium } from 'playwright'; import { readdirSync } from 'node:fs';
const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message)); await p.goto('http://localhost:4173/paws-up/index.html');
const files = readdirSync('dist/films'); const part = +process.argv[2], of = +process.argv[3];
for (const f of files.filter((_, i) => i % of === part)) {
  const r = await p.evaluate(async (f) => {
    const M = PawsMoves; if (!window.FizzTF) await new Promise((ok) => { const s = document.createElement('script'); s.src = '/fizzquake/vendor/tf.js'; s.onload = ok; document.head.append(s); });
    const tk = window.__tk ||= await FizzTracker.create({ base: '/fizzquake/vendor/' }); const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(await (await fetch('/films/' + f)).blob()); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('film')); });
    const W = v.videoWidth, H = v.videoHeight, eye = tk.eye(), guard = tk.eye(), body = M.createBody(), end = Math.min(v.duration || 10, 8); let n = 0, seen = 0, duck = 0, lean = 0, looks = 0, two = 0; const pun = [], cells = []; const fps = 20;
    for (let t = 0.02; t < end; t += 1 / fps) {
      v.currentTime = t; await new Promise((ok) => { v.onseeked = ok; }); const pts = await eye.find(v, W, H); n++; const raw = pts.map((q) => ({ ...q })); for (const q of pts) q.x = W - q.x; M.update(body, pts, t); if (body.seen) seen++; const d = M.dodge(body); if (d.duck > 1) duck++; if (Math.abs(d.lean) > 1) lean++;
      const ev = M.takeEvents(body); for (const e of ev) pun.push(t.toFixed(2) + e.hand);
      if (n % 20 === 0) for (const side of [-1, 1]) { const s = M.beside(body, side, W); if (!s) continue; looks++; guard.forget(); const o = await guard.find(v, W, H, W - s.to, W - s.from); for (const q of o) q.x = W - q.x; if (M.someone(o, body)) two++; }
      if ((ev.length && cells.length < 12) || (n % 40 === 1 && cells.length < 12)) { const c = document.createElement('canvas'); c.width = 240; c.height = 180; const x = c.getContext('2d'), k = Math.min(240 / W, 180 / H); x.drawImage(v, 0, 0, W * k, H * k); x.lineWidth = 2; for (const [a, d2, col] of [[5, 7, 'red'], [7, 9, 'red'], [6, 8, 'lime'], [8, 10, 'lime'], [5, 6, '#fff'], [11, 12, '#fff']]) { if (raw[a].score < .2 || raw[d2].score < .2) continue; x.strokeStyle = col; x.beginPath(); x.moveTo(raw[a].x * k, raw[a].y * k); x.lineTo(raw[d2].x * k, raw[d2].y * k); x.stroke(); } x.fillStyle = ev.length ? '#f0f' : '#ff0'; x.font = 'bold 15px sans-serif'; x.fillText(t.toFixed(2) + ' ' + ev.map((e) => 'PUNCH ' + e.hand).join(' '), 4, 174); cells.push(c); }
    }
    const s = document.createElement('canvas'); s.width = 960; s.height = 540; const x = s.getContext('2d'); cells.forEach((c, i) => x.drawImage(c, (i % 4) * 240, Math.floor(i / 4) * 180));
    return { f, W, H, n, seen, punches: pun.join(' '), duckFrames: duck, leanFrames: lean, besideLooks: looks, someoneBeside: two, img: s.toDataURL('image/jpeg', 0.6).split(',')[1] };
  }, f).catch((e) => ({ f, err: e.message.slice(0, 200) }));
  const { img, ...rest } = r; console.log('FILM', JSON.stringify(rest)); if (img) console.log(`\nIMG film-${f} ${img}\n`);
}
await b.close();
