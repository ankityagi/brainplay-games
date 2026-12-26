/* Every lesson, built by following the helping hand with a finger, then played. */
import { t, pic, press, put, end, S, ok, box, SIZE } from './lib.mjs';
const only = (process.env.L || '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const finger = (p, type, q) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ ...q, id: 5 }] : [] });
const hold = async (p, k, ms) => { const l = p.locator('.cq-pad-' + k); if (!(await l.count())) return; const b = await l.boundingBox(); if (!b) return; await finger(p, 'touchStart', { x: b.x + b.width / 2, y: b.y + b.height / 2 }); await p.waitForTimeout(ms); await finger(p, 'touchEnd'); };
const DRIVE = {
  3: async (p) => { await hold(p, 'down', 1450); await hold(p, 'right', 2700); },
  4: async (p) => { const at = async (k, id) => { const b = await p.locator('.cq-pad-' + k).boundingBox(); return { x: b.x + 25, y: b.y + 25, id }; }; const R = await at('right', 1); const U = await at('up', 2); const c = (type, touchPoints) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints }); p.k4 = (p.k4 ?? 0) + 1; await c('touchStart', [R]); await p.waitForTimeout(820 + p.k4 * 60); await c('touchStart', [R, U]); await p.waitForTimeout(260); if (p.k4 === 1) await pic(p, 'two-fingers'); console.log('note lit', await p.evaluate(() => [...document.querySelectorAll('.cq-board .is-lit')].map((b) => b.innerText.trim()).join(' / '))); await p.waitForTimeout(2600); await c('touchEnd', []); await p.waitForTimeout(300); },
  6: async (p) => { await hold(p, 'left', 2300); await hold(p, 'up', 1500); for (const k of ['right', 'left', 'right', 'left', 'right', 'left']) { await hold(p, k, 2200); if (await p.locator('.bp-panel').count()) break; await hold(p, 'down', 190); } },
  8: async (p) => { await hold(p, 'left', 1800); await hold(p, 'right', 2200); },
  9: async (p) => { await hold(p, 'right', 2300); await hold(p, 'a', 500); },
  10: async (p) => { await hold(p, 'up', 60); for (let i = 0; i < 12; i++) { await hold(p, 'a', 80); await p.waitForTimeout(420); } },
};
for (const n of only) await t(`lesson ${n}`, 'ipad', async (p) => {
  await p.addInitScript(() => { if (!localStorage.getItem('brainplay:progress:coding')) localStorage.setItem('brainplay:progress:coding', JSON.stringify({ unlockedStage: 10, stages: { 1: { passed: true, stars: 2, bestScore: 8 } } })); });
  await p.goto(`${S}/#/coding/stage/${n}`); await p.waitForSelector('.cq-stack, .cq-empty'); await p.waitForTimeout(500);
  let nums = 0;
  for (let i = 0; i < 16; i++) {
    await press(p, p.locator('.cq-goal button', { hasText: 'Help' })); await p.waitForTimeout(250);
    const words = await p.locator('.cq-goal p').innerText(); if (words.includes('Press Play')) break;
    ok(i < 15, 'the hints never end: ' + words);
    if (words.startsWith('Tap the glowing')) {
      const arg = p.locator('.cq-board .is-hinted'); const kind = await arg.getAttribute('class'); await arg.tap(); await p.waitForSelector('.cq-sheet');
      if (kind.includes('num')) { const v = { 1: [5], 2: [4, 11, 4], 5: [5], 9: [8] }[n][nums++]; for (const d of String(v)) await p.locator('.cq-digits button', { hasText: new RegExp(`^${d}$`) }).tap(); await p.locator('.cq-sheet button', { hasText: 'Done' }).tap(); }
      else if (n === 4) await p.locator('.cq-opt').nth(1).tap(); else await p.locator('.cq-opt').first().tap();
      continue;
    }
    // drag from the glowing block to the glowing place
    const from = await p.locator('.cq-new .is-hinted').boundingBox(); const to = await p.evaluate(() => { const s = document.querySelector('.cq-slot.is-hinted') ?? document.querySelector('.cq-mark'); if (!s) return null; const r = s.getBoundingClientRect(); return { x: r.left, y: r.top, slot: s.classList.contains('cq-slot') }; });
    const b = await box(p.locator('.cq-board')); const q = to ? { x: to.x + 26 + 8, y: to.y + 24 + (to.slot ? 0 : 8) } : { x: b.x + 90, y: b.y + 330 };
    const a = { x: from.x + 26, y: from.y + 24 }; await finger(p, 'touchStart', a); for (let k = 1; k <= 10; k++) { await finger(p, 'touchMove', { x: a.x + ((q.x - a.x) * k) / 10, y: a.y + ((q.y - a.y) * k) / 10 }); await p.waitForTimeout(12); } await finger(p, 'touchEnd'); await p.waitForTimeout(150);
  }
  await pic(p, `lesson-${n}`);
  await press(p, p.locator('.cq-go'));
  for (let i = 0; i < 9 && !(await p.locator('.bp-panel:has-text("Stage complete"), .bp-panel:has-text("All stages")').count()); i++) { if (DRIVE[n]) await DRIVE[n](p); else await p.waitForTimeout(1500); }
  await p.waitForSelector('.bp-panel', { timeout: 6000 }); const said = await p.locator('.bp-panel').innerText(); ok(/complete/.test(said), said); if (n === 1 || n === 10) await pic(p, `lesson-${n}-won`);
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('brainplay:progress:coding'))); ok(saved.stages[n].stars >= 1, 'stars'); if (n === 1) { ok(saved.stages[1].stars === 2, 'kept the 2 stars from before: ' + saved.stages[1].stars); await press(p, p.locator('text=Keep this game')); await p.waitForSelector('.cq-name'); ok((await p.locator('.cq-name').inputValue()) === 'Zippy finds a star', 'opens as my own game'); }
});
await end();
