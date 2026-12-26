import { t, ok, press, end, S, pic } from './lib.mjs';
const P = 'http://localhost:4199/deep/er/index.html';
await t('the private preview opens on Code Quest, makes a game and opens every other game', 'ipad', async (p) => {
  await p.goto(P); await p.waitForSelector('.cq-make'); await p.waitForTimeout(800); await pic(p, 'preview'); await press(p, p.locator('.cq-make')); await p.waitForSelector('.cq-stack'); ok(await p.locator('.cq-board [data-b]').count() === 1, 'start block'); await press(p, p.locator('.cq-full')); await p.waitForSelector('.cq-fullpage canvas');
  for (const g of ['', 'coding/stage/3', 'leafleap', 'basketball', 'racing', 'dinotrucks', 'jellyjam', 'dinoduel', 'cricket', 'dinoconvoy', 'snake', 'chess', 'math/stage/1']) { await p.goto('about:blank'); await p.goto(P + '#/' + g); await p.waitForTimeout(1200); ok((await p.locator('#root').innerText()).length > 10, g); }
});
await end();
