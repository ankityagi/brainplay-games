// the real camera path inside the site's frame, with a drawn film as Chrome's camera: child.mjpeg
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${process.cwd()}/tests/browser/child.mjpeg`, '--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const allow of [true, false]) {
  const c = await b.newContext({ viewport: { width: 1080, height: 810 }, permissions: allow ? ['camera'] : [] }); const p = await c.newPage(); const out = [];
  p.on('request', (r) => { const u = r.url(); if (!u.startsWith('http://localhost:4173') && !u.startsWith('data:') && !u.startsWith('blob:')) out.push(r.method() + ' ' + u); else if (r.method() !== 'GET') out.push(r.method() + ' ' + u); });
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  const shot = async (n) => { const buf = await p.screenshot({ type: 'jpeg', quality: 58 }); console.log(`\nIMG site-${n} ${buf.toString('base64')}\n`); };
  await p.goto('http://localhost:4173/'); await p.waitForTimeout(2500); if (allow) { await shot('home'); await p.getByText('Run Hop Bop').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(1500); await shot('shelf'); }
  await p.evaluate(() => localStorage.setItem('brainplay:gate', JSON.stringify({ enabled: true, bank: 0, seconds: 0, left: 0 })));
  await p.goto('http://localhost:4173/#/runhopbop'); await p.reload(); await p.waitForTimeout(2500); if (allow) await shot('page');
  const f = p.frameLocator('iframe'); await f.locator('#playBtn').click(); await f.locator('#camBtn').click();
  if (!allow) { await f.locator('#oops:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {}); console.log('RESULT refused says:', await f.locator('#oopsTitle').textContent()); await p.waitForTimeout(900); await shot('refused'); await c.close(); continue; }
  await f.locator('#check:not([hidden])').waitFor({ timeout: 90000 }); await p.waitForTimeout(2500); await shot('check'); console.log('RESULT check says', await f.locator('#checkSay').textContent(), '|', await f.locator('#speedNote').textContent());
  console.log('RESULT the film opens the stage', await f.locator('#pauseBtn:not([hidden])').waitFor({ timeout: 60000 }).then(() => true, () => false)); await p.waitForTimeout(6000); await shot('play'); console.log('RESULT requests that left the site or sent anything:', JSON.stringify(out));
  await p.goto('http://localhost:4173/#/'); await p.waitForTimeout(500); console.log('RESULT frame gone', (await p.locator('iframe').count()) === 0); await c.close();
}
await b.close();
