/* Builds games by dragging, with a finger on an iPad and with a mouse, and plays them. */
import { t, pic, press, put, end, S, ok, ops, say, box, drag } from './lib.mjs';
const newGame = async (p) => { await p.goto(S + '/#/coding'); await press(p, p.locator('.cq-make')); await p.waitForSelector('.cq-stack'); await p.waitForTimeout(500); };
const code = async (p, who = 0, lvl = 0) => { await p.waitForTimeout(600); return (await ops(p))[lvl][who].stacks.map(say).join(' | '); };
const eq = (a, b) => ok(a === b, `built "${a}", wanted "${b}"`);
const setNum = async (p, sel, n) => { await press(p, p.locator('.cq-board').locator(sel)); for (const d of String(n)) await press(p, p.locator('.cq-digits button', { hasText: new RegExp(`^${d}$`) })); await press(p, p.locator('.cq-sheet button', { hasText: 'Done' })); };
const ST = '[data-list^="stack:"]';
const touchHold = async (p, l, ms) => { const b = await box(l); if (p.touch) { await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 2 }] }); await p.waitForTimeout(ms); await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } };
for (const s of ['ipad', 'laptop', 'ipadp', 'phone']) await t('build a catch game', s, async (p) => {
  await newGame(p);
  eq(await code(p), 'start');
  await put(p, 'steer', 'move', ST, 1); eq(await code(p), 'start steer');
  await put(p, 'speed', 'move', ST, 1); eq(await code(p), 'start speed steer');          // in between
  // a star that gives a point and hops away
  await press(p, p.locator('.cq-strip .is-add').first()); await press(p, p.locator('.cq-artgrid button', { hasText: 'Star' })); await p.waitForTimeout(300);
  eq(await code(p, 1), 'start');
  await put(p, 'touch', 'start', ST, 99).catch(() => {}); // a start block can't follow another: it lands on the board
  await p.waitForTimeout(500); ok((await ops(p))[0][1].stacks.length === 2, 'touch block is its own stack: ' + (await code(p, 1)));
  const star = (await ops(p))[0][1]; ok(star.stacks.flat().find((b) => b.op === 'touch').args.who === (await ops(p))[0][0].id, 'it points at Zippy');
  const T = `${ST}:has(> [data-b]:first-child .cq-arg-who)`;
  await put(p, 'plus', 'game', T, 1); await put(p, 'sound', 'show', T, 2);
  if (s === 'ipad') await pic(p, 'build-star');
  // the logic: if the score is at least 3, win, or else hop somewhere else
  await put(p, 'ifelse', 'logic', T, 3);
  await put(p, 'score', 'check', '[data-slot$=":test"]');
  await put(p, 'win', 'game', '[data-list$=":body"]', 0);
  if (!(await p.locator('.cq-all.is-on').count())) await press(p, p.locator('.cq-all'));
  await p.locator('.cq-board [data-list$=":other"]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await put(p, 'goto', 'move', '[data-list$=":other"]', 0);
  eq((await code(p, 1)).split(' | ').find((x) => x.startsWith('touch')), 'touch plus1 sound ifelse[score5](win)(goto)');
  await setNum(p, '.cq-check .cq-arg-num', 3);
  await press(p, p.locator('.cq-board .cq-arg-spot')); await press(p, p.locator('.cq-opt', { hasText: 'somewhere low' }));
  eq((await code(p, 1)).split(' | ').find((x) => x.startsWith('touch')), 'touch plus1 sound ifelse[score3](win)(goto)');
  if (s !== 'laptop') await pic(p, 'build-done-' + s);
  // put the star on the ground, by dragging it on the stage
  const c = await box(p.locator('.cq-screen canvas')); const g = (await ops(p))[0][1]; const k = c.width / 800;
  await drag(p, { x: c.x + g.x * k, y: c.y + g.y * k }, { x: c.x + 560 * k, y: c.y + 395 * k }); await p.waitForTimeout(500);
  const moved = (await ops(p))[0][1]; ok(Math.abs(moved.x - 560) < 12 && Math.abs(moved.y - 395) < 12, `the star was placed at ${moved.x},${moved.y}`);
  // play it for real
  await press(p, p.locator('.cq-go')); let won = false;
  for (let i = 0; i < 26 && !won; i++) {
    if (p.touch) await touchHold(p, p.locator(i % 4 < 2 ? '.cq-pad-right' : '.cq-pad-left'), 1500); else { const K = i % 4 < 2 ? 'ArrowRight' : 'ArrowLeft'; await p.keyboard.down(K); await p.waitForTimeout(1500); await p.keyboard.up(K); }
    won = (await p.locator('.cq-over', { hasText: 'You win!' }).count()) > 0;
  }
  ok(won, 'the game can be won, score shown: ' + (await p.locator('.cq-hud').innerText())); await pic(p, 'build-won-' + s);
  // saved: it's still there after a reload, and in the list of games
  const before = await code(p, 1); await p.reload(); await p.waitForSelector('.cq-stack'); eq(await code(p, 1), before);
  await p.goto(S + '/#/coding'); await p.waitForSelector('.cq-card'); ok(await p.locator('[aria-label="Your games"] .cq-card').count() === 1, 'listed once');
});
await end();
