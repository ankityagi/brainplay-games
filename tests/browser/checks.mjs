/* Things the new look must not break: offline, keyboard, coming back, the lock, less movement. */
import { chromium } from 'playwright';
const S = process.env.SITE || 'http://localhost:4173';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
async function t(name, opts, fn) {
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block', ...opts }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript(() => { if (window.top === window && !localStorage.getItem('brainplay:gate')) localStorage.setItem('brainplay:gate', JSON.stringify({ enabled: true, bankSeconds: 600, freeUntil: null, usedCodes: [], pinHash: null })); });
  try { await fn(p, ctx); if (errs.length) throw new Error(errs[0]); console.log('ok', name); } catch (e) { failed++; console.log('FAIL', name, e.message.split('\n')[0]); }
  await ctx.close();
}
const OFF = process.env.STATIC || S;
const ok = (v, m) => { if (!v) throw new Error(m); };
await t('works with no internet after one visit', { serviceWorkers: 'allow' }, async (p, ctx) => {
  await p.goto(OFF + '/'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(9000);
  await ctx.setOffline(true); await p.reload(); await p.waitForSelector('.bp-card');
  for (const y of [600, 1400, 2400, 3400]) { await p.evaluate((v) => scrollTo(0, v), y); await p.waitForTimeout(400); }
  const r = await p.evaluate(async () => { await document.fonts.ready; return { bad: [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src), n: document.images.length, font: document.fonts.check('20px "Lilita One"') && [...document.fonts].filter((f) => f.status === 'loaded').length }; });
  ok(!r.bad.length, 'missing pictures ' + r.bad); ok(r.n >= 12, 'pictures ' + r.n); ok(r.font >= 2, 'fonts ' + r.font);
  await p.goto(OFF + '/#/jellyjam'); await p.waitForTimeout(1500); ok(await p.frames()[1].evaluate(() => !!window.JellyJam), 'a game opens offline');
});
await t('keyboard: Tab to a card, its clip plays, Enter opens it', {}, async (p) => {
  await p.goto(S + '/'); await p.waitForTimeout(1500);
  await p.focus('a[href="#/basketball"]'); await p.waitForSelector('a[href="#/basketball"] .bp-live[data-ready="true"]', { timeout: 5000 });
  await p.keyboard.press('Tab'); ok(await p.evaluate(() => document.activeElement.getAttribute('href') === '#/racing'), 'Tab goes to the next card');
  await p.keyboard.press('Enter'); await p.waitForSelector('iframe'); ok(p.url().endsWith('#/racing'), 'Enter opens');
});
await t('coming back from a game lands where you were', {}, async (p) => {
  await p.goto(S + '/'); await p.waitForTimeout(800); await p.click('text=Classics'); await p.waitForTimeout(1500);
  const y = await p.evaluate(() => scrollY); ok(y > 900, 'the button scrolls down ' + y);
  await p.click('a[href="#/snake"]'); await p.waitForSelector('.bp-trail'); await p.click('.bp-bar-home'); await p.waitForTimeout(500);
  const z = await p.evaluate(() => scrollY); ok(Math.abs(z - y) < 200, `back at ${z}, was ${y}`);
  ok(await p.evaluate(() => getComputedStyle(document.querySelector('a[href="#/snake"]')).opacity === '1'), 'cards show');
});
await t('touch: cards in the middle play their clips, only then', { hasTouch: true, isMobile: true }, async (p) => {
  await p.goto(S + '/'); await p.waitForTimeout(1200); await p.locator('a[href="#/dinotrucks"]').scrollIntoViewIfNeeded(); await p.evaluate(() => document.querySelector('a[href="#/dinotrucks"]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(1500);
  const live = await p.evaluate(() => [...document.querySelectorAll('.bp-live')].map((i) => i.closest('a').getAttribute('href'))); console.log('note playing', live.join(' ')); ok(live.includes('#/dinotrucks') && live.length <= 5, 'clips ' + live);
  await p.tap('a[href="#/dinotrucks"]'); await p.waitForSelector('iframe');
});
await t('Dino Convoy stays locked', {}, async (p) => {
  await p.goto(S + '/'); await p.click('a[href="#/dinoconvoy"]'); await p.waitForSelector('iframe'); await p.waitForTimeout(1500);
  ok(await p.frames()[1].evaluate(() => !window.DinoConvoyEngine), 'the game has not loaded');
});
await t('less movement: no clips, nothing hidden', { reducedMotion: 'reduce' }, async (p) => {
  await p.goto(S + '/'); await p.waitForTimeout(500); await p.focus('a[href="#/basketball"]'); await p.waitForTimeout(500);
  const r = await p.evaluate(() => ({ live: document.querySelectorAll('.bp-live').length, moving: document.getAnimations().length, hidden: [...document.querySelectorAll('.bp-card')].filter((c) => getComputedStyle(c).opacity !== '1').length }));
  ok(!r.live && !r.moving && !r.hidden, JSON.stringify(r));
});
await t('a passed stage gets stars and confetti, and is saved', {}, async (p) => {
  await p.goto(S + '/#/math/stage/1'); await p.waitForTimeout(800);
  for (let i = 0; i < 30 && !(await p.locator('.bp-panel').count()); i++) {
    const q = await p.locator('main .font-display').first().innerText().catch(() => ''); const m = q.match(/(\d+)\s*([+\-−–×x*÷/])\s*(\d+)/);
    if (m) { const [a, o, c] = [Number(m[1]), m[2], Number(m[3])]; const v = o === '+' ? a + c : '×x*'.includes(o) ? a * c : '÷/'.includes(o) ? a / c : a - c; await p.locator('main button:not(:disabled)', { hasText: new RegExp(`^${v}$`) }).first().click({ timeout: 1500 }).catch(() => {}); }
    await p.waitForTimeout(700);
  }
  ok(await p.locator('.bp-stars-big .is-on').count() >= 1, 'stars'); ok(await p.locator('canvas').count() === 1, 'confetti');
  const buf = await p.screenshot({ type: 'jpeg', quality: 65 }); const s = buf.toString('base64'); for (let i = 0, k = 0; i < s.length; i += 60000, k++) console.log(`PIC passed.jpg ${k} ${s.slice(i, i + 60000)}`); console.log('SIZE passed.jpg ' + buf.length);
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('brainplay:progress:math')).unlockedStage === 2), 'saved');
});
await t('how smooth the home page is', { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, async (p) => {
  await p.goto(S + '/'); await p.waitForTimeout(2500);
  const c = await p.context().newCDPSession(p); await c.send('Performance.enable'); const get = async () => Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const a = await get(); await p.waitForTimeout(3000); const z = await get();
  console.log('note main thread busy', (((z.TaskDuration - a.TaskDuration) / 3) * 100).toFixed(0) + '%', 'script', (((z.ScriptDuration - a.ScriptDuration) / 3) * 100).toFixed(1) + '%', 'layouts', z.LayoutCount - a.LayoutCount);
});
await b.close(); process.exit(failed ? 1 : 0);
