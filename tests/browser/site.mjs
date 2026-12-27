// the real camera path inside the site's frame, with a film as Chrome's camera: cam.y4m
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=/tmp/cam.y4m', '--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const allow of [true, false]) {
  const c = await b.newContext({ viewport: { width: 1080, height: 810 }, permissions: allow ? ['camera'] : [] }); const p = await c.newPage(); const out = [];
  p.on('request', (r) => { const u = r.url(); if (!u.startsWith('http://localhost:4173') && !u.startsWith('data:') && !u.startsWith('blob:')) out.push(r.method() + ' ' + u); if (r.method() !== 'GET') out.push(r.method() + ' ' + u); });
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  const shot = async (n) => { const buf = await p.screenshot({ type: 'jpeg', quality: 58 }); console.log(`\nIMG site-${n} ${buf.toString('base64')}\n`); };
  await p.goto('http://localhost:4173/'); await p.waitForTimeout(2500); if (allow) await shot('home');
  await p.evaluate(() => localStorage.setItem('brainplay:gate', JSON.stringify({ enabled: true, bank: 600, seconds: 600, left: 600 })));
  await p.goto('http://localhost:4173/#/handslam'); await p.reload(); await p.waitForTimeout(1500); if (allow) await shot('gate');
  const code = p.locator('input').first(); if (await code.count()) { await code.fill('2451Q1'); await p.keyboard.press('Enter'); await p.waitForTimeout(1500); }
  const f = p.frameLocator('iframe'); await f.locator('#playBtn').click(); await f.locator('#camBtn').click();
  if (!allow) { await f.locator('#oops:not([hidden])').waitFor({ timeout: 30000 }).catch(() => {}); console.log('RESULT refused says:', await f.locator('#oopsTitle').textContent()); await shot('refused'); await c.close(); continue; }
  await f.locator('#check:not([hidden])').waitFor({ timeout: 60000 }); await p.waitForTimeout(6000); await shot('check'); console.log('RESULT check says', await f.locator('#checkSay').textContent().catch(() => 'moved on'), '|', await f.locator('#speedNote').textContent());
  await p.waitForTimeout(7000); await shot('check2'); console.log('RESULT requests that left the site or sent anything:', JSON.stringify(out));
  await p.goto('http://localhost:4173/#/'); await p.waitForTimeout(500); console.log('RESULT frame gone', await p.locator('iframe').count()); await c.close();
}
await b.close();
