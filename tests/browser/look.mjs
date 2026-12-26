import { t, pic, press, put, end, S, box } from './lib.mjs';
await t('home', 'ipad', async (p) => { await p.goto(S + '/#/coding'); await p.waitForSelector('.cq-cards'); await p.waitForTimeout(1200); await pic(p, 'home-ipad'); await p.locator('main').evaluate((m) => m.scrollTo(0, 99999)); await p.waitForTimeout(900); await pic(p, 'home-ipad-2'); });
for (const s of ['ipad', 'laptop', 'ipadp', 'phone']) await t('lesson 7', s, async (p) => {
  await p.goto(S + '/#/coding/stage/7'); await p.waitForSelector('.cq-stack'); await p.waitForTimeout(700); await pic(p, 'lesson7-' + s);
});
await t('lesson hint', 'ipad', async (p) => { await p.goto(S + '/#/coding/stage/7'); await p.waitForSelector('.cq-stack'); await press(p, p.locator('text=Help')); await p.waitForTimeout(1300); await pic(p, 'hint-ipad'); });
for (const s of ['ipad', 'laptop', 'ipadp', 'phone']) await t('studio', s, async (p) => {
  await p.goto(S + '/#/coding'); await press(p, p.locator('[aria-label="Games to play and change"] .cq-small').nth(3)); await p.waitForSelector('.cq-stack'); await p.waitForTimeout(700);
  if (s !== 'phone') { await press(p, p.locator('[data-actor="door"]')); await press(p, p.locator('.cq-cats button', { hasText: 'Logic' })); } await p.waitForTimeout(400); await pic(p, 'studio-' + s);
  if (s === 'ipad') {
    await press(p, p.locator('.cq-go')); await p.waitForTimeout(900); await pic(p, 'studio-playing');
    await press(p, p.locator('.cq-go')); await press(p, p.locator('.cq-full')); await p.waitForTimeout(900); await pic(p, 'full-ipad'); await press(p, p.locator('[aria-label="Stop playing"]'));
    await press(p, p.locator('.cq-strip .is-add').first()); await p.waitForTimeout(500); await pic(p, 'add-actor'); await press(p, p.locator('.cq-sheet [aria-label="Close"]'));
    await press(p, p.locator('[data-actor="door"]')); await p.waitForTimeout(400); await pic(p, 'actor-sheet'); await press(p, p.locator('.cq-sheet [aria-label="Close"]'));
    await press(p, p.locator('.cq-board [data-arg]').nth(1)); await p.waitForTimeout(400); await pic(p, 'picker');
  }
});
await t('full', 'ipadp', async (p) => { await p.goto(S + '/#/coding/play/island-hop'); await p.waitForTimeout(1500); await pic(p, 'full-ipadp'); });
await end();
