/* The new area's behaviour: free, jump buttons, coming back, and coins, stars, the lock and the parent page as before. */
import { chromium } from 'playwright';
const S = 'http://localhost:4173/'; const b = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ok = (n, v, x = '') => console.log(v ? 'ok' : 'FAIL', n, x);
const open = async (gate, o = {}) => { const c = await b.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block', ...o }); const p = await c.newPage(); p.on('pageerror', (e) => console.log('FAIL pageerror', e.message)); await p.goto(S); await p.evaluate((g) => { localStorage.setItem('brainplay:gate', JSON.stringify({ enabled: true, bankSeconds: 0, freeUntil: null, pinHash: null, usedCodes: [], ...g })); localStorage.setItem('brainplay:progress:math', JSON.stringify({ unlockedStage: 2, stages: { 1: { passed: true, stars: 3, bestScore: 10 } } })); }, gate); await p.reload(); await p.waitForTimeout(1200); return p; };
const bank = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('brainplay:gate')).bankSeconds);
let p = await open({});
const order = await p.locator('section[id^="shelf-"]').evaluateAll((x) => x.map((s) => s.id)); ok('order', order.join() === 'shelf-camera,shelf-big,shelf-learn,shelf-classic', order.join());
ok('one Fizzquake card, in the camera area', (await p.locator('a[href="#/fizzquake"]').count()) === 1 && (await p.locator('#shelf-camera a[href="#/fizzquake"]').count()) === 1);
ok('stars on Math Blitz', (await p.locator('a[href="#/math"]').innerText()).includes('★ 3'));
for (const [t, id] of [['Camera games', 'camera'], ['Big games', 'big'], ['Learn', 'learn'], ['Classics', 'classic']]) { await p.evaluate(() => scrollTo(0, 0)); await p.locator('.bp-jump button', { hasText: t }).click(); await p.waitForTimeout(1400); const y = (await p.locator(`#h-${id}`).boundingBox()).y; ok('jump ' + t, y >= 0 && y < 420, 'heading at ' + Math.round(y)); }
await p.evaluate(() => scrollTo(0, 0)); await p.locator('.bp-jump button', { hasText: 'Big games' }).click(); await p.waitForTimeout(1400); const t = await p.locator('.bp-time').boundingBox(); ok('play-time box in view with Big games', t.y > 0 && t.y + t.height < 820, Math.round(t.y));
await p.evaluate(() => scrollTo(0, 420)); await p.waitForTimeout(300); await p.locator('a[href="#/fizzquake"]').click(); await p.waitForTimeout(1500);
ok('Fizzquake opens with no play time', (await p.locator('iframe').count()) === 1 && !(await p.innerText('body')).includes('Play time needed'));
await p.frameLocator('iframe').locator('#playBtn').click(); await p.frameLocator('iframe').locator('#camBtn').click(); await p.frameLocator('iframe').locator('#check:not([hidden])').waitFor({ timeout: 60000 }).then(() => ok('its camera starts', true), () => ok('its camera starts', false));
await p.goBack(); await p.waitForTimeout(700); ok('back to the same place', Math.abs((await p.evaluate(() => scrollY)) - 420) < 60, await p.evaluate(() => scrollY));
await p.goto(S + '#/leafleap'); await p.waitForTimeout(700); ok('Leaf Leap still asks for coins', (await p.innerText('body')).includes('Play time needed')); ok('words', (await p.innerText('body')).includes('Learn games and camera games are always free'));
await p.goto(S + '#/snake/stage/1'); await p.waitForTimeout(700); ok('Snake still asks for coins', (await p.innerText('body')).includes('Play time needed'));
await p.goto(S + '#/dinoconvoy'); await p.waitForTimeout(1500); ok('Dino Convoy still locked', /code/i.test(await p.frameLocator('iframe').locator('body').innerText()));
await p.goto(S + '#/parent'); await p.waitForTimeout(600); ok('Parent page opens', (await p.innerText('body')).includes('PIN'));
await p.goto(S + '#/coding'); await p.waitForTimeout(1500); const cq = await p.innerText('body'); ok('new Code Quest opens under Learn, free', cq.includes('Learn the blocks') && !cq.includes('Play time needed')); await p.goto(S + '#/coding/stage/1'); await p.waitForTimeout(1500); ok('its first lesson opens', !(await p.innerText('body')).includes('Play time needed') && (await p.locator('main svg').count()) > 0);
p = await open({ bankSeconds: 600 }); await p.goto(S + '#/fizzquake'); await p.waitForTimeout(4200); ok('Fizzquake uses no play time', (await bank(p)) === 600, await bank(p));
await p.goto(S + '#/leafleap'); await p.waitForTimeout(4200); const left = await bank(p); ok('Leaf Leap uses play time', left < 600 && left > 590, left);
p = await open({}, { reducedMotion: 'reduce' }); ok('still page for less movement', (await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)) === 0); ok('all cards visible', (await p.locator('.bp-card').evaluateAll((x) => x.every((e) => getComputedStyle(e).opacity === '1'))));
p = await open({}, { hasTouch: true }); for (let i = 0; i < 8; i++) await p.keyboard.press('Tab'); ok('keyboard reaches the cards', await p.evaluate(() => !!document.activeElement.closest('.bp-card, .bp-time, .bp-jump')));
await b.close();
