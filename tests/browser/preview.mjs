import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const p = await (await b.newContext({ viewport: { width: 1180, height: 820 } })).newPage(); let errs = [];
p.on('pageerror', (e) => errs.push(String(e))); p.on('response', (r) => r.status() >= 400 && errs.push(r.status() + ' ' + r.url()));
for (const g of ['', 'fizzquake', 'leafleap', 'basketball', 'racing', 'dinotrucks', 'jellyjam', 'dinoduel', 'cricket', 'dinoconvoy', 'snake', 'math/stage/1']) {
  errs = []; await p.goto('about:blank'); await p.goto('http://localhost:4199/deep/er/index.html#/' + g); await p.waitForTimeout(2500);
  const t = p.frames().length > 1 ? await p.frames()[1].evaluate(() => document.title + ' | ' + document.body.innerText.slice(0, 40).replace(/\n/g, ' ')) : await p.evaluate(() => document.body.innerText.slice(0, 40).replace(/\n/g, ' '));
  console.log(errs.length ? 'FAIL' : 'ok', 'preview', g || 'home', t, errs.slice(0, 2).join(' '));
  if (g === 'fizzquake') { const f = p.frameLocator('iframe'); await f.locator('#playBtn').click(); await f.locator('#camBtn').click(); await f.locator('#check:not([hidden])').waitFor({ timeout: 60000 }).then(() => console.log('ok preview camera screen'), () => console.log('FAIL preview camera screen')); }
}
await b.close();
