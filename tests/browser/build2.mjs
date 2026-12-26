/* The board itself: taking apart, throwing away, undo, nesting, copying to someone else, tapping, keyboard. */
import { t, pic, press, put, end, S, ok, ops, say, box, drag } from './lib.mjs';
const newGame = async (p) => { await p.goto(S + '/#/coding'); await press(p, p.locator('.cq-make')); await p.waitForSelector('.cq-stack'); await p.waitForTimeout(500); };
const code = async (p, who = 0, lvl = 0) => { await p.waitForTimeout(600); return (await ops(p))[lvl][who].stacks.map(say).join(' | '); };
const eq = (a, b) => ok(a === b, `built "${a}", wanted "${b}"`);
const ST = '[data-list^="stack:"]';
const all = async (p) => { if (!(await p.locator('.cq-all.is-on').count())) await press(p, p.locator('.cq-all')); };
const lift = async (p, sel, to) => { const b = await box(p.locator('.cq-board').locator(sel).locator('.cq-dot')); await drag(p, { x: b.x + 14, y: b.y + 14 }, to); };
for (const s of ['ipad', 'laptop']) {
  await t('nesting, taking apart, undo', s, async (p) => {
    await newGame(p); await all(p);
    await put(p, 'forever', 'logic', ST, 1); await put(p, 'if', 'logic', '[data-list$=":body"]', 0);
    await put(p, 'and', 'check', '[data-slot$=":test"]'); await put(p, 'held', 'check', '[data-slot$=":a"]'); await put(p, 'not', 'check', '[data-slot$=":b"]'); await put(p, 'edge', 'check', '.cq-slot .cq-slot [data-slot$=":a"]');
    await put(p, 'repeat', 'logic', '.cq-tray .cq-tray [data-list$=":body"], [data-list$=":body"] [data-list$=":body"]', 0);
    const deep = 'start forever(if[and[heldright,not[edge,_]]](repeat3()))'; eq(await code(p), deep); await pic(p, 'nest-' + s);
    // take the whole If out of Forever and leave it on the board
    const b = await box(p.locator('.cq-board')); await lift(p, '[data-list$=":body"] > .cq-b >> nth=0', { x: b.x + 60, y: b.y + 480 });
    eq(await code(p), 'start forever() | if[and[heldright,not[edge,_]]](repeat3())');
    await press(p, p.locator('[aria-label="Undo"]')); eq(await code(p), deep); await press(p, p.locator('[aria-label="Redo"]')); eq(await code(p), 'start forever() | if[and[heldright,not[edge,_]]](repeat3())');
    // throw it away by dropping it on the block box
    const bin = await box(p.locator('.cq-box-panel')); await lift(p, '.is-loose > .cq-list > .cq-b', { x: bin.x + 120, y: bin.y + 300 }); eq(await code(p), 'start forever()');
    // dropped outside everything: nothing changes
    await lift(p, '.cq-cap', { x: 600, y: 20 }); eq(await code(p), 'start forever()');
  });
  await t('tap a block to hear about it, add it, copy it, delete it', s, async (p) => {
    await newGame(p); await press(p, p.locator('.cq-cats button', { hasText: 'Move' })); await press(p, p.locator('[data-new="right"]')); ok((await p.locator('.cq-about').innerText()).includes('Walk to the right'), 'tells what it does');
    await pic(p, 'about-' + s); await press(p, p.locator('.cq-about .is-go')); eq(await code(p), 'start right1'); await press(p, p.locator('[data-new="jump"]')); await press(p, p.locator('.cq-about .is-go')); eq(await code(p), 'start right1 jump2');
    await press(p, p.locator('.cq-board .cq-dot').nth(1)); await press(p, p.locator('[aria-label="Copy this block"]')); eq(await code(p), 'start right1 right1 jump2'); await press(p, p.locator('[aria-label="Delete this block"]')); eq(await code(p), 'start right1 jump2');
  });
  await t('give a stack to someone else, copy and delete a character, levels', s, async (p) => {
    await newGame(p); await put(p, 'right', 'move', ST, 1); await press(p, p.locator('.cq-strip .is-add').first()); await press(p, p.locator('.cq-artgrid button', { hasText: 'Miso' })); await p.waitForTimeout(300);
    await press(p, p.locator('[data-actor]').first()); const m = await box(p.locator('[data-actor]').nth(1)); await lift(p, '.cq-hat', { x: m.x + 30, y: m.y + 30 });
    eq(await code(p, 0), 'start right1'); eq(await code(p, 1), 'start | start right1');
    await press(p, p.locator('[data-actor]').nth(1)); await press(p, p.locator('[data-actor]').nth(1)); await press(p, p.locator('text=Make another')); await press(p, p.locator('.cq-sheet button', { hasText: 'Done' })); await p.waitForTimeout(600); ok((await ops(p))[0].map((a) => a.name).join() === 'Zippy,Miso,Miso 2', 'names ' + (await ops(p))[0].map((a) => a.name));
    await press(p, p.locator('[data-actor]').nth(2)); await press(p, p.locator('.cq-sheet .is-red')); await p.waitForTimeout(600); ok((await ops(p))[0].length === 2, 'deleted');
    await press(p, p.locator('.cq-levels .is-add')); await press(p, p.locator('.cq-levels .is-on')); await press(p, p.locator('.cq-places button', { hasText: 'Moon' })); await press(p, p.locator('.cq-sheet button', { hasText: 'Done' })); await p.waitForTimeout(600); ok((await ops(p)).length === 2, 'two levels'); await pic(p, 'levels-' + s);
  });
}
for (const s of ['ipad', 'laptop', 'phone']) await t('every block fits in the box, and a full box scrolls under a finger', s, async (p) => {
  await newGame(p); await all(p); const wide = [];
  for (const c of ['Start', 'Move', 'Show', 'Logic', 'Ask', 'Game']) { await press(p, p.locator('.cq-cats button', { hasText: c })); await p.waitForTimeout(80); if (s !== 'phone') wide.push(...await p.evaluate(() => { const r = document.querySelector('.cq-shelf').getBoundingClientRect(); return [...document.querySelectorAll('.cq-shelf .cq-b')].filter((b) => b.getBoundingClientRect().right > r.right - 4 && b.parentElement.classList.contains('cq-new')).map((b) => b.innerText.replace(/\n/g, ' ') + ' +' + Math.round(b.getBoundingClientRect().right - r.right + 4)); })); }
  ok(!wide.length, 'too wide: ' + wide.join(', '));
  if (p.touch) { await press(p, p.locator('.cq-cats button', { hasText: 'Ask' })); const b = await box(p.locator('.cq-new').nth(s === 'phone' ? 1 : 5)); const row = s === 'phone'; const a = { x: b.x + 30, y: b.y + 24 }; await p.locator('.cq-shelf').evaluate((x) => x.scrollTo(0, 0)); await drag(p, a, row ? { x: a.x - 160, y: a.y + 5 } : { x: a.x + 5, y: a.y - 160 }); const top = await p.locator('.cq-shelf').evaluate((x) => x.scrollTop + x.scrollLeft); const room = await p.locator('.cq-shelf').evaluate((x) => x.scrollHeight - x.clientHeight + x.scrollWidth - x.clientWidth); ok(room < 5 || top > 0, `scrolled ${top} of ${room}`); eq(await code(p), 'start'); await pic(p, 'ask-' + s); }
});
await t('keyboard only: add, choose, change a number, delete, undo', 'laptop', async (p) => {
  await newGame(p); await p.locator('.cq-cats button', { hasText: 'Move' }).focus(); await p.keyboard.press('Enter'); await p.locator('[data-new="up"]').focus(); await p.keyboard.press('Enter'); await p.locator('.cq-about .is-go').focus(); await p.keyboard.press('Enter'); eq(await code(p), 'start up1');
  await p.locator('.cq-board [data-arg]').first().focus(); await p.keyboard.press('Enter'); await p.waitForSelector('.cq-num'); await p.keyboard.press('7'); await p.keyboard.press('Escape'); eq(await code(p), 'start up7');
  await p.locator('.cq-board [data-b]').nth(1).focus(); await p.keyboard.press('Enter'); await p.keyboard.press('Delete'); eq(await code(p), 'start'); await p.locator('.cq-board [data-b]').first().focus(); await p.keyboard.press('Control+z'); eq(await code(p), 'start up7');
});
await end();
