// real films of real people through the tracker: how sure it is, and how many jumps, claps and ducks it counts
import { chromium } from 'playwright'; import { readdirSync } from 'node:fs';
const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message)); await p.goto('http://localhost:4173/fizzquake/index.html');
for (const f of readdirSync('dist/films')) {
  const r = await p.evaluate(async (f) => {
    if (!window.FizzTF) await new Promise((ok) => { const s = document.createElement('script'); s.src = '/fizzquake/vendor/tf.js'; s.onload = ok; document.head.append(s); });
    const tk = await FizzTracker.create({ base: '/fizzquake/vendor/' }); const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(await (await fetch('/films/' + f)).blob()); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('film')); });
    const W = v.videoWidth, H = v.videoHeight, body = FizzMoves.createBody(), ev = {}, step = 1 / 15, end = Math.min(v.duration || 16, 14); let n = 0, seen = 0, sure = [0, 0, 0], spots = {}, rise = 0, at = [];
    const sheet = document.createElement('canvas'); sheet.width = 1280; sheet.height = 720; const sx = sheet.getContext('2d'); let cell = 0;
    for (let t = 0.05; t < end; t += step) {
      v.currentTime = t; await new Promise((ok) => { v.onseeked = ok; }); const pts = await tk.find(v, W, H); n++;
      if (n % Math.max(1, Math.floor(end / step / 12)) === 0 && cell < 12) { const cw = 320, ch = 240, k = Math.min(cw / W, ch / H), ox = (cell % 4) * cw, oy = Math.floor(cell / 4) * ch; sx.drawImage(v, ox, oy, W * k, H * k); for (const [a, c] of [[5, 7], [7, 9], [6, 8], [8, 10], [5, 6], [11, 12], [5, 11], [6, 12]]) { if (pts[a].score < 0.22 || pts[c].score < 0.22) continue; sx.strokeStyle = '#a9ee3b'; sx.lineWidth = 3; sx.beginPath(); sx.moveTo(ox + pts[a].x * k, oy + pts[a].y * k); sx.lineTo(ox + pts[c].x * k, oy + pts[c].y * k); sx.stroke(); } cell++; }
      [[5, 6], [9, 10], [11, 12]].forEach((g, i) => { sure[i] += (pts[g[0]].score + pts[g[1]].score) / 2; });
      for (const q of pts) q.x = W - q.x; FizzMoves.update(body, pts, t); if (body.seen) seen++; rise = Math.max(rise, body.rise);
      for (const e of FizzMoves.takeEvents(body)) { ev[e.type] = (ev[e.type] || 0) + 1; at.push(e.type[0] + t.toFixed(1)); }
      const s = FizzMoves.spot(body, { x0: 0, y0: 0, x1: W, y1: H }); spots[s] = (spots[s] || 0) + 1;
    }
    return { f, W, H, sec: end, n, seen, sure: sure.map((q) => +(q / n).toFixed(2)), ev, rise: +rise.toFixed(2), spots, at: at.join(' '), backend: tk.backend, notes: tk.notes, img: sheet.toDataURL('image/jpeg', 0.6).split(',')[1] };
  }, f).catch((e) => ({ f, err: e.message.slice(0, 200) }));
  const { img, ...rest } = r; console.log('FILM', JSON.stringify(rest)); if (img) console.log(`\nIMG film-${f} ${img}\n`);
}
await b.close();
