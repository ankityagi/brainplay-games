/* The private preview: served from a folder, every game opens and nothing is missing. */
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1180, height: 820 } })).newPage(); let errs = [];
p.on('pageerror', (e) => errs.push(String(e))); p.on('response', (r) => r.status() >= 400 && errs.push(r.status() + ' ' + r.url()));
const S = 'http://localhost:4199/deep/er/index.html';
for (const g of ['', 'leafleap', 'basketball', 'racing', 'dinotrucks', 'jellyjam', 'dinoduel', 'cricket', 'dinoconvoy', 'snake', 'chess', 'math/stage/1']) {
  errs = []; await p.goto('about:blank'); await p.goto(S + '#/' + g); await p.waitForTimeout(2500);
  const f = p.frames().length > 1 ? await p.frames()[1].evaluate(() => document.title + ' | ' + document.body.innerText.slice(0, 40).replace(/\n/g, ' ')) : (await p.evaluate(() => document.body.innerText.slice(0, 40).replace(/\n/g, ' ')));
  console.log(errs.length ? 'FAIL' : 'ok', 'preview', g || 'home', f, errs.slice(0, 2).join(' '));
}
await b.close();
