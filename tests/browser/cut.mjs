/* Turns filmed frames into contact sheets (SHEETS=1) or into the card pictures listed in cuts.json, printed to the log. */
import { existsSync, readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
const root = process.env.FILM || 'film';
const dirs = {};
for (const r of root.split(',')) for (const a of existsSync(r) ? readdirSync(r) : []) for (const s of readdirSync(`${r}/${a}`, { withFileTypes: true })) if (s.isDirectory()) dirs[s.name] = `${r}/${a}/${s.name}`;
const print = (name, buf) => { const b = buf.toString('base64'); for (let i = 0, k = 0; i < b.length; i += 60000, k++) console.log(`PIC ${name} ${k} ${b.slice(i, i + 60000)}`); console.log(`SIZE ${name} ${buf.length}`); };
if (process.env.SHEETS) {
  for (const [n, d] of Object.entries(dirs)) {
    const f = readdirSync(d).sort().filter((_, i) => i % 6 === 0);
    const W = 300, H = 188, C = 6;
    const t = await Promise.all(f.map((x) => sharp(`${d}/${x}`).resize(W, H).toBuffer()));
    const out = await sharp({ create: { width: C * W, height: Math.ceil(t.length / C) * H, channels: 3, background: '#000' } })
      .composite(t.map((input, i) => ({ input, left: (i % C) * W, top: Math.floor(i / C) * H }))).jpeg({ quality: 62 }).toBuffer();
    print('sheet-' + n + '.jpg', out);
  }
} else {
  for (const c of JSON.parse(readFileSync('tests/browser/cuts.json', 'utf8'))) {
    const d = dirs[c.film]; if (!d) { console.log('no film', c.film); continue; }
    const at = (i) => `${d}/${String(i).padStart(3, '0')}.jpg`;
    const crop = (i) => { let s = sharp(at(i)); if (c.crop) { const [left, top, width, height] = c.crop; s = s.extract({ left, top, width, height }); } return s; };
    print(c.id + '.webp', await crop(c.still).resize(c.w || 800, Math.round((c.w || 800) * 0.625)).webp({ quality: 80, effort: 6 }).toBuffer());
    if (c.from == null) continue;
    const w = c.lw || 480, h = Math.round(w * 0.625);
    const fr = []; let skipped = 0;
    for (let i = c.from; i < c.to; i++) {
      const b = await crop(i).resize(w, h).png().toBuffer();
      if (c.road) { const px = await sharp(b).extract({ left: Math.round(w * c.road[0]) - 4, top: Math.round(h * c.road[1]) - 4, width: 8, height: 8 }).stats(); const [r, g, bl] = px.channels.map((k) => k.mean); if (Math.max(r, g, bl) - Math.min(r, g, bl) > 26) { skipped++; continue; } }
      fr.push(b);
    }
    console.log('note', c.id, fr.length, 'frames,', skipped, 'left out');
    print(c.id + '-live.webp', await sharp(fr, { join: { animated: true } }).webp({ quality: c.q || 50, effort: 5, loop: 0, delay: fr.map(() => 83), minSize: true }).toBuffer());
  }
}
