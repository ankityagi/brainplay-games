/* The rest: ready-made games on a touch screen, offline, speed, the other pages, and pictures of the home page. */
import { t, pic, press, end, S, ok, box, browser } from './lib.mjs';
await t('every ready-made game opens full screen, moves and shows its buttons below the game', 'ipad', async (p) => {
  for (const g of ['pet-party', 'star-shower', 'shark-escape', 'key-quest', 'island-hop', 'space-zap']) {
    await p.goto(S + '/#/coding'); await p.waitForSelector('.cq-card'); await p.goto(S + '/#/coding/play/' + g); await p.waitForSelector('.cq-screen canvas'); await p.waitForTimeout(1500);
    const s = await box(p.locator('.cq-screen')); const pad = p.locator('.cq-pad'); if (await pad.count()) { const b = await pad.boundingBox(); ok(b.y >= s.y + s.height - 2 && b.y + b.height <= 822, g + ': the buttons cover the game or fall off the screen ' + JSON.stringify([s, b])); }
    if (g === 'space-zap') { for (let i = 0; i < 4; i++) { await p.locator('.cq-pad-a').tap(); await p.waitForTimeout(600); } }
    if (g === 'pet-party') { const at = (x, y) => p.touchscreen.tap(s.x + (x / 800) * s.width, s.y + (y / 500) * s.height); await at(130, 390); await at(300, 390); await at(640, 395); await p.waitForTimeout(700); }
    await pic(p, 'play-' + g);
  }
});
await t('smooth on a tablet', 'ipad', async (p) => {
  await p.goto(S + '/#/coding/play/space-zap'); await p.waitForTimeout(2500); const c = p.cdp; await c.send('Performance.enable'); const get = async () => Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value])); const a = await get(); await p.waitForTimeout(4000); const z = await get();
  console.log('note busy', (((z.TaskDuration - a.TaskDuration) / 4) * 100).toFixed(0) + '%', 'script', (((z.ScriptDuration - a.ScriptDuration) / 4) * 100).toFixed(1) + '%');
}, { deviceScaleFactor: 2 });
await t('works with no internet, and a game made offline is still there', 'ipad', async (p, ctx) => {
  const O = process.env.STATIC; await p.goto(O + '/'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(7000); await ctx.setOffline(true); await p.reload(); await p.goto(O + '/#/coding'); await press(p, p.locator('.cq-make')); await p.waitForSelector('.cq-stack'); await p.locator('.cq-name').fill('Plane game'); await p.waitForTimeout(700); await p.reload(); await p.waitForSelector('.cq-stack'); ok((await p.locator('.cq-name').inputValue()) === 'Plane game', 'kept'); await p.goto(O + '/#/coding/stage/1'); await p.waitForSelector('.cq-goal');
}, { serviceWorkers: 'allow' });
await t('home card and stars', 'laptop', async (p) => {
  await p.addInitScript(() => localStorage.setItem('brainplay:progress:coding', JSON.stringify({ unlockedStage: 4, stages: { 1: { passed: true, stars: 3, bestScore: 10 }, 2: { passed: true, stars: 2, bestScore: 8 }, 3: { passed: true, stars: 1, bestScore: 6 } } })));
  await p.goto(S + '/'); const card = p.locator('a[href="#/coding"]'); await card.scrollIntoViewIfNeeded(); await p.waitForTimeout(1500); ok((await card.innerText()).includes('★ 6'), await card.innerText()); await pic(p, 'learn-shelf');
  await p.goto(S + '/#/coding'); await p.waitForSelector('.cq-cards'); await p.waitForTimeout(1500); ok(await p.locator('main a[href^="#/coding/stage/"]').count() === 4, 'four lessons open'); await pic(p, 'home-laptop');
});
await t('Fizzquake is first and free, Leaf Leap still asks for coins, Dino Convoy is locked', 'ipad', async (p) => {
  await p.addInitScript(() => { if (window.top === window) localStorage.setItem('brainplay:gate', JSON.stringify({ enabled: true, bankSeconds: 0, freeUntil: null, usedCodes: [], pinHash: null })); });
  await p.goto(S + '/'); await p.waitForSelector('.bp-card'); ok((await p.locator('.bp-card').first().getAttribute('href')) === '#/fizzquake', 'first card');
  await p.goto(S + '/#/fizzquake'); await p.waitForSelector('iframe'); await p.goto(S + '/#/leafleap'); await p.waitForTimeout(800); ok(!(await p.locator('iframe').count()), 'Leaf Leap opened with no play time');
  await p.goto(S + '/#/dinoconvoy'); await p.waitForSelector('iframe'); await p.waitForTimeout(1500); ok(await p.frames()[1].evaluate(() => !window.DinoConvoyEngine), 'Convoy locked'); await p.goto(S + '/#/coding'); await p.waitForSelector('.cq-make');
});
await t('other games still finish and give stars', 'laptop', async (p) => {
  await p.goto(S + '/#/math/stage/1'); await p.waitForTimeout(800);
  for (let i = 0; i < 30 && !(await p.locator('.bp-panel').count()); i++) { const q = await p.locator('main .font-display').first().innerText().catch(() => ''); const m = q.match(/(\d+)\s*([+\-−–×x*÷/])\s*(\d+)/); if (m) { const [a, o, c] = [Number(m[1]), m[2], Number(m[3])]; const v = o === '+' ? a + c : '×x*'.includes(o) ? a * c : '÷/'.includes(o) ? a / c : a - c; await p.locator('main button:not(:disabled)', { hasText: new RegExp(`^${v}$`) }).first().click({ timeout: 1500 }).catch(() => {}); } await p.waitForTimeout(650); }
  const said = await p.locator('.bp-panel').innerText(); ok(/Stage complete/.test(said) && /Score: \d+/.test(said) && !/Keep this game/.test(said), said);
});
await t('the other pages open as before', 'ipad', async (p) => {
  for (const g of ['', 'math', 'geography/stage/1', 'map/stage/1', 'logic/stage/2', 'sudoku/stage/1', 'chess/stage/1', 'snake/stage/1', 'dino/stage/1', 'roboshooter/stage/1', 'blaster/stage/1', 'leafleap', 'jellyjam', 'dinoduel', 'cricket', 'dinoconvoy', 'parent', 'coding/make/nothing-here', 'nowhere']) { await p.goto(S + '/#/' + g); await p.waitForTimeout(700); ok((await p.locator('#root').innerText()).trim().length > 10, 'empty page ' + g); }
});
await end();
