// real films of real people through the tracker and the swing finder, at 30 and 15 pictures a second
import { chromium } from 'playwright'; import { readdirSync } from 'node:fs';
const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message)); await p.goto('http://localhost:4173/hand-slam/index.html');
const files = readdirSync('dist/films'); const part = +process.argv[2], of = +process.argv[3];
for (const f of files.filter((_, i) => i % of === part)) {
  const r = await p.evaluate(async (f) => {
    if (!window.FizzTF) await new Promise((ok) => { const s = document.createElement('script'); s.src = '/hand-slam/vendor/tf.js'; s.onload = ok; document.head.append(s); });
    const tk = window.__tk ||= await SlamTracker.create({ base: '/hand-slam/vendor/' }); const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(await (await fetch('/films/' + f)).blob()); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('film')); });
    const W = v.videoWidth, H = v.videoHeight, out = {}; let img = null;
    for (const fps of [30, 15]) {
      const eye = tk.eye(), body = SlamMoves.createBody(), end = Math.min(v.duration || 9, 7); let n = 0, seen = 0; const sw = []; const cells = []; const peak = [];
      for (let t = 0.02; t < end; t += 1 / fps) {
        v.currentTime = t; await new Promise((ok) => { v.onseeked = ok; }); const pts = await eye.find(v, W, H); n++; const raw = pts.map((q) => ({ ...q })); for (const q of pts) q.x = W - q.x; SlamMoves.update(body, pts, t); if (body.seen) seen++;
        for (const k of ['L', 'R']) if (body.hands[k].seen && body.hands[k].t === t) peak.push(body.hands[k].speed);
        for (const e of SlamMoves.takeEvents(body)) if (e.done) { const a = e.pts[0], z = e.pts[e.pts.length - 1]; sw.push(`${a.t.toFixed(2)}(${a.x.toFixed(1)},${a.y.toFixed(1)})>(${z.x.toFixed(1)},${z.y.toFixed(1)})v${e.speed.toFixed(0)}`); }
        if (fps === 30) { (out.pts ||= []).push([+t.toFixed(3), ...pts.map((q) => [Math.round(q.x), Math.round(q.y), +q.score.toFixed(2)])]); if (n % 26 === 5 && cells.length < 8) { const c = document.createElement('canvas'); c.width = 240; c.height = 180; const x = c.getContext('2d'), k = Math.min(240 / W, 180 / H); x.drawImage(v, 0, 0, W * k, H * k); cells.push(c); } }
      }
      peak.sort((a, d) => d - a); out[fps] = { n, seen, top: peak.slice(0, 5).map((q) => Math.round(q)), sw: sw.join(' ') };
      if (cells.length) { const s = document.createElement('canvas'); s.width = 960; s.height = 360; const x = s.getContext('2d'); cells.forEach((c, i) => x.drawImage(c, (i % 4) * 240, Math.floor(i / 4) * 180)); img = s.toDataURL('image/jpeg', 0.6).split(',')[1]; }
    }
    return { f, W, H, out, img };
  }, f).catch((e) => ({ f, err: e.message.slice(0, 200) }));
  const { img, ...rest } = r; const P = rest.out && rest.out.pts; if (P) delete rest.out.pts; console.log('FILM', JSON.stringify(rest)); if (P) console.log('PTS', f, JSON.stringify({ W: r.W, H: r.H, P })); if (img) console.log(`\nIMG film-${f} ${img}\n`);
}
await b.close();
