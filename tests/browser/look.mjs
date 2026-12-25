/* Looks at the site: pictures of each page at laptop, iPad and phone size, and any page errors. */
import { chromium } from 'playwright';
const SITE = process.env.SITE || 'http://localhost:4173'; const TAG = process.env.TAG || 'now';
const only = (process.env.LOOK || '').split(',').filter(Boolean);
const browser = await chromium.launch({ channel: 'chrome', args: ['--force-color-profile=srgb', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const SIZE = { laptop: [1440, 900], ipad: [1180, 820], ipadp: [820, 1180], phone: [390, 844] };
const print = (name, buf) => { const b = buf.toString('base64'); for (let i = 0, k = 0; i < b.length; i += 60000, k++) console.log(`PIC ${name} ${k} ${b.slice(i, i + 60000)}`); console.log(`SIZE ${name} ${buf.length}`); };
const progress = { unlockedStage: 5, stages: { 1: { passed: true, stars: 3, bestScore: 10 }, 2: { passed: true, stars: 2, bestScore: 8 }, 3: { passed: true, stars: 3, bestScore: 10 }, 4: { passed: true, stars: 1, bestScore: 6 } } };
async function look(name, size, path, { gate = { enabled: true, bankSeconds: 1500 }, act, full = false, calm = false, wait = 2600, q = 62 } = {}) {
  if (only.length && !only.some((o) => (name + '-' + size).includes(o))) return;
  const [width, height] = SIZE[size]; const touch = size !== 'laptop';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', reducedMotion: calm ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  page.on('response', (r) => r.status() >= 400 && errs.push(r.status() + ' ' + r.url()));
  await page.addInitScript(([g, p]) => { if (localStorage.getItem('brainplay:gate')) return; localStorage.setItem('brainplay:gate', JSON.stringify({ freeUntil: null, usedCodes: [], pinHash: null, bankSeconds: 0, ...g })); for (const id of ['logic', 'math', 'dino']) localStorage.setItem('brainplay:progress:' + id, JSON.stringify(p)); }, [gate, progress]);
  try {
    await page.goto(SITE + '/#/' + path); await page.waitForTimeout(wait);
    if (act) await act(page);
    if (full) { const H = await page.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < H; y += height * 0.6) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(250); } await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(700); }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    print(`${TAG}-${name}-${size}.jpg`, await page.screenshot({ type: 'jpeg', quality: q, fullPage: full }));
    console.log(errs.length || wide > 0 ? 'note' : 'ok', name, size, wide > 0 ? `sideways ${wide}px` : '', errs.slice(0, 3).join(' | '));
  } catch (e) { console.log('FAIL', name, size, e.message.split('\n')[0]); }
  await ctx.close();
}
export { look, browser };
const jobs = [];
for (const s of ['laptop', 'ipad', 'ipadp', 'phone']) jobs.push(() => look('home', s, '', { full: true, q: 58 }));
if (TAG === 'now') {
  jobs.push(() => look('top', 'laptop', '', { q: 80 }), () => look('top', 'ipad', '', { q: 80 }),
    () => look('calm', 'laptop', '', { calm: true, wait: 600 }),
    () => look('stages', 'laptop', 'logic'), () => look('stages', 'ipad', 'dino'), () => look('stages', 'phone', 'math'),
    () => look('quiz', 'ipad', 'logic/stage/1', { wait: 1200 }),
    () => look('result', 'laptop', 'logic/stage/1', { wait: 1000, act: async (p) => { for (let i = 0; i < 14; i++) { const b = p.locator('main button.bp-answer:not(:disabled)').first(); if (!(await b.count())) break; await b.click().catch(() => {}); await p.waitForTimeout(750); } await p.waitForTimeout(900); } }),
    () => look('gate', 'ipad', 'leafleap', { gate: { enabled: true, bankSeconds: 0 } }), () => look('gate', 'phone', 'snake/stage/1', { gate: { enabled: true, bankSeconds: 0 } }),
    () => look('game', 'laptop', 'leafleap'), () => look('snake', 'ipad', 'snake/stage/2'), () => look('robo', 'laptop', 'roboshooter/stage/1'),
    () => look('parent', 'laptop', 'parent', { act: async (p) => { const f = p.locator('input'); await f.nth(0).fill('2468'); await f.nth(1).fill('2468'); await p.click('text=Save PIN'); await p.waitForTimeout(300); }, full: true }),
    () => look('lost', 'phone', 'nothing-here'));
}
for (const j of jobs) await j();
await browser.close();
