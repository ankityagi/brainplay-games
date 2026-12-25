/* Plays the built site in a real Chrome with pretend controllers, at TV size (1920x1080).
   Run: npm run build && npx vite preview --port 4173 & node tests/browser/controller.mjs
   Needs playwright (npm i --no-save playwright) and Chrome. Screenshots go to test-shots/. */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const URL = process.env.SITE || 'http://localhost:4173';
const SHOTS = 'test-shots';
mkdirSync(SHOTS, { recursive: true });
const STD = { a: 0, b: 1, x: 2, y: 3, l: 4, r: 5, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };

const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'],
});
let failed = 0;
const results = [];
const only = process.argv[2];
const [shard, shards] = (process.env.SHARD || '1/1').split('/').map(Number);
let count = 0;

async function scene(name, opts, fn) {
  if (count++ % shards !== shard - 1) return;
  if (only && !name.includes(only)) return;
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1920, height: 1080 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((gate) => {
    if (window.top !== window) return;
    window.__pads = [];
    Object.defineProperty(navigator, 'getGamepads', { value: () => window.__pads });
    if (!localStorage.getItem('brainplay:gate')) localStorage.setItem('brainplay:gate', JSON.stringify(gate));
  }, opts.gate || { enabled: false, bankSeconds: 0, freeUntil: null, usedCodes: [], pinHash: null });
  const t = {
    page,
    wait: (ms) => page.waitForTimeout(ms),
    frame: () => page.frames().find((f) => f !== page.mainFrame()),
    shot: (n) => page.screenshot({ path: `${SHOTS}/${n}.jpg`, type: 'jpeg', quality: 45 }),
    connect: (i, over = {}) =>
      page.evaluate(([i, over]) => {
        window.__pads[i] = Object.assign({ id: 'Pretend ' + i, index: i, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }, over);
        window.dispatchEvent(new Event('gamepadconnected'));
      }, [i, over]),
    unplug: (i) => page.evaluate((i) => { window.__pads[i] = null; }, i),
    raw: (i, b, on) => page.evaluate(([i, b, on]) => { window.__pads[i].buttons[b] = { pressed: on, value: on ? 1 : 0 }; }, [i, b, on]),
    axis: (i, a, v) => page.evaluate(([i, a, v]) => { window.__pads[i].axes[a] = v; }, [i, a, v]),
    hold: (i, k) => t.raw(i, STD[k], true),
    let: (i, k) => t.raw(i, STD[k], false),
    // software 3D draws only a few frames a second, so count frames as well as time
    frames: (n) => page.evaluate((n) => new Promise((done) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : done()); f(); }), n),
    tap: async (i, k, ms = 60) => { await t.hold(i, k); await t.wait(ms); await t.frames(2); await t.let(i, k); await t.frames(4); },
    join: async (i) => { await t.connect(i); await t.frames(2); await t.tap(i, 'a'); await t.frames(2); },
    open: async (path) => { await page.goto(URL + '/#/' + path); await t.wait(500); },
    lit: () => page.evaluate(() => { const e = window.BrainPad.lit(); return e ? (e.textContent || e.id || '').trim().replace(/\s+/g, ' ').slice(0, 80) : ''; }),
    ctx: () => page.evaluate(() => window.BrainPad.context().id),
    game: async (path) => { await t.open(path); await page.waitForFunction(() => /:|off/.test(window.BrainPad.context().id), null, { timeout: 20000 }); await t.wait(400); },
    until: async (fn, what, ms = 8000) => { const end = Date.now() + ms; for (;;) { if (await fn()) return; if (Date.now() > end) throw new Error('never happened: ' + what); await t.wait(80); } },
    ok: (v, what) => { if (!v) throw new Error(what); },
    is: (a, b, what) => { if (a !== b) throw new Error(`${what}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`); },
  };
  try {
    await fn(t);
    if (errors.length) throw new Error('page errors: ' + errors.join(' | '));
    results.push(`ok    ${name}`);
  } catch (e) {
    failed++;
    results.push(`FAIL  ${name}: ${e.message.split('\n')[0]}`);
    await t.shot('FAIL-' + name.replace(/\W+/g, '-')).catch(() => {});
  }
  console.log(results[results.length - 1]);
  await context.close();
}

/* ---------- The site's own pages ---------- */
await scene('home and stage select', {}, async (t) => {
  await t.open('');
  await t.join(0);
  t.is(await t.ctx(), 'home', 'where');
  t.ok((await t.lit()).includes('Math Blitz'), 'first game is highlighted: ' + (await t.lit()));
  await t.tap(0, 'right');
  t.ok((await t.lit()).includes('Geo Explorer'), 'right moves on');
  await t.shot('home');
  await t.tap(0, 'left');
  await t.tap(0, 'a');
  t.is(await t.ctx(), 'page:math', 'A opens the game');
  await t.shot('stages');
  await t.tap(0, 'a');
  t.is(await t.ctx(), 'stage:math', 'A opens stage 1');
  await t.wait(500);
  await t.shot('math');
  await t.tap(0, 'start');
  t.is(await t.ctx(), 'over:menu', 'Start opens the menu');
  await t.shot('menu');
  await t.tap(0, 'b');
  t.is(await t.ctx(), 'stage:math', 'B closes it');
  await t.tap(0, 'start');
  for (let i = 0; i < 6 && !(await t.lit()).includes('All games'); i++) await t.tap(0, 'down');
  await t.tap(0, 'a');
  t.is(await t.ctx(), 'home', 'All games goes home');
});

await scene('every home card can be reached', {}, async (t) => {
  await t.open('');
  await t.join(0);
  const seen = new Set();
  for (let row = 0; row < 9; row++) {
    for (let i = 0; i < 3; i++) { seen.add(await t.lit()); await t.tap(0, 'right', 50); }
    for (let i = 0; i < 3; i++) await t.tap(0, 'left', 50);
    await t.tap(0, 'down', 50);
  }
  const cards = await t.page.$$eval('section a h3', (h) => h.map((x) => x.textContent));
  const missed = cards.filter((c) => ![...seen].some((s) => s.includes(c)));
  t.is(missed.join(), '', 'cards not reached');
});

await scene('gate code typed on screen', { gate: { enabled: true, bankSeconds: 0, freeUntil: null, usedCodes: [], pinHash: null } }, async (t) => {
  await t.open('snake/stage/1');
  await t.join(0);
  await t.shot('gate');
  await t.tap(0, 'a');
  t.is(await t.ctx(), 'over:keys', 'A on the box opens the letters');
  await t.shot('letters');
  await t.tap(0, 'right'); await t.tap(0, 'a');
  t.ok((await t.page.inputValue('#play-code')).length === 1, 'a letter lands in the box');
  await t.tap(0, 'b');
  t.is(await t.page.inputValue('#play-code'), '', 'B erases');
  await t.tap(0, 'b');
  t.is(await t.ctx(), 'page:snake/stage/1', 'B on an empty box closes');
});

await scene('result screen', {}, async (t) => {
  await t.open('snake/stage/1');
  await t.join(0);
  await t.tap(0, 'up');
  await t.until(async () => (await t.ctx()) === 'result', 'snake hits the wall', 15000);
  await t.wait(200);
  await t.shot('result');
  t.ok((await t.lit()).includes('Try again'), 'Try again is highlighted');
  await t.tap(0, 'a');
  t.is(await t.ctx(), 'stage:snake', 'A plays again');
});

/* ---------- Stage games ---------- */
await scene('snake steers and pauses', {}, async (t) => {
  await t.open('snake/stage/1');
  await t.join(0);
  const head = () => t.page.evaluate(() => [...document.querySelectorAll('main .grid > div')].findIndex((d) => d.className.includes('bg-emerald-400')));
  const start = await head();
  await t.tap(0, 'a');
  await t.until(async () => (await head()) !== start, 'snake moves');
  await t.tap(0, 'start');
  const at = await head();
  await t.wait(900);
  t.is(await head(), at, 'snake waits while the menu is open');
  await t.shot('snake-menu');
});

await scene('math blaster aims and fires', {}, async (t) => {
  await t.open('blaster/stage/1');
  await t.join(0);
  const angle = () => t.page.getAttribute('[data-testid="gun"]', 'data-turret-angle').then(Number);
  const before = await angle();
  await t.tap(0, 'right', 400);
  t.ok((await angle()) > before + 5, 'turret turns');
  await t.hold(0, 'a');
  await t.until(() => t.page.evaluate(() => !!document.querySelector('.bg-amber-300.rounded-full')), 'a shot', 1500);
  await t.let(0, 'a');
  await t.shot('blaster');
});

await scene('dinosaur chaos', {}, async (t) => {
  await t.open('dino/stage/1');
  await t.join(0);
  const x = () => t.page.evaluate(() => parseFloat(document.querySelector('[data-testid="player-dino"]').style.left));
  const was = await x();
  await t.tap(0, 'right', 500);
  t.ok((await x()) > was, 'dino moves');
  let asked = false;
  for (let i = 0; i < 40 && !asked; i++) { await t.tap(0, ['left', 'up', 'right', 'down'][i % 4], 500); asked = (await t.ctx()) === 'stage:dino:ask'; }
  t.ok(asked, 'a question comes up');
  await t.wait(120);
  await t.shot('dino-question');
  t.ok(await t.lit(), 'an answer is highlighted');
  await t.tap(0, 'a');
  t.ok(await t.page.evaluate(() => !document.querySelector('[data-testid="encounter"] button')), 'A answers');
});

await scene('roboshooter fires and reloads', {}, async (t) => {
  await t.open('roboshooter/stage/1');
  await t.join(0);
  for (let i = 0; i < 6 && !(await t.ctx()).endsWith(':ask'); i++) { await t.tap(0, 'a'); await t.wait(220); }
  t.is(await t.ctx(), 'stage:roboshooter:ask', 'reload question');
  await t.shot('robo-reload');
  await t.tap(0, 'down');
  await t.tap(0, 'a');
  t.ok(await t.page.evaluate(() => !!document.querySelector('[data-testid="reload-choice"].bg-emerald-600')), 'A answers');
});

await scene('sudoku', {}, async (t) => {
  await t.open('sudoku/stage/1');
  await t.join(0);
  await t.tap(0, 'a');
  t.is(await t.ctx(), 'stage:sudoku:numbers', 'A opens the numbers');
  await t.shot('sudoku');
  const filled = () => t.page.$$eval('[data-testid="sudoku-cell"]', (c) => c.filter((x) => x.dataset.value !== '0').length);
  const n = await filled();
  await t.tap(0, 'right'); await t.tap(0, 'a');
  t.is(await filled(), n + 1, 'a number goes in');
  t.is(await t.ctx(), 'stage:sudoku', 'back on the board');
});

await scene('world map pointer', {}, async (t) => {
  await t.open('map/stage/1');
  await t.join(0);
  await t.hold(0, 'right'); await t.wait(900); await t.let(0, 'right');
  await t.tap(0, 'up', 300);
  await t.shot('map');
  await t.until(async () => { await t.tap(0, 'right', 150); return t.page.evaluate(() => !!document.querySelector('path[data-bp-lit]')); }, 'a country lights up');
  await t.tap(0, 'a');
  t.ok(await t.page.evaluate(() => !!document.querySelector('path.fill-emerald-500')), 'A picks it');
});

for (const id of ['geography', 'logic', 'coding', 'chess']) {
  await scene('quiz ' + id, {}, async (t) => {
    await t.open(id + '/stage/1');
    await t.join(0);
    t.ok(await t.lit(), 'an answer is highlighted');
    await t.shot('quiz-' + id);
    const over = await t.page.evaluate(() => {
      const top = document.querySelector('header').getBoundingClientRect().bottom;
      return [...document.querySelectorAll('main button, [data-testid="mini-board"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > innerHeight || r.top < top; }).length;
    });
    t.is(over, 0, 'things off the TV screen');
    await t.tap(0, 'right'); await t.tap(0, 'a');
    t.ok(await t.page.evaluate(() => !!document.querySelector('main button.bg-emerald-600')), 'A answers');
  });
}

/* ---------- Standalone games, one player ---------- */
await scene('leaf leap', {}, async (t) => {
  await t.game('leafleap');
  await t.join(0);
  t.is(await t.ctx(), 'leaf-leap:menu', 'menu');
  await t.shot('leafleap-menu');
  t.ok((await t.lit()).includes('Play stage'), 'Play is highlighted');
  await t.tap(0, 'a');
  t.is(await t.ctx(), 'leaf-leap:play', 'playing');
  const s = () => t.frame().evaluate(() => ({ x: window.LeafLeap.state().p.x, y: window.LeafLeap.state().p.y, jump: window.LeafLeap.state().input.jump }));
  const a = await s();
  t.is(a.jump, false, 'the press that started the stage does not jump');
  await t.hold(0, 'right'); await t.wait(600); await t.frames(6); await t.hold(0, 'a'); await t.frames(3);
  const b = await s();
  t.ok(b.x > a.x + 0.5 && b.jump, 'runs and jumps');
  await t.shot('leafleap-play');
  await t.let(0, 'a'); await t.let(0, 'right');
  await t.tap(0, 'start');
  t.is(await t.ctx(), 'leaf-leap:pause', 'Start pauses');
  await t.tap(0, 'b');
  t.is(await t.ctx(), 'leaf-leap:play', 'B carries on');
  await t.tap(0, 'select');
  t.is(await t.ctx(), 'over:menu', 'Select opens the menu');
  t.is(await t.frame().evaluate(() => window.LeafLeap.screen()), 'pause', 'and pauses the game');
  await t.shot('leafleap-overlay');
  await t.tap(0, 'a');
  t.is(await t.ctx(), 'leaf-leap:play', 'Keep playing carries on');
  await t.unplug(0); await t.frames(4);
  t.is(await t.frame().evaluate(() => window.LeafLeap.screen()), 'pause', 'losing the controller pauses');
});

await scene('jelly jam', {}, async (t) => {
  await t.game('jellyjam');
  await t.join(0);
  await t.shot('jelly-menu');
  await t.tap(0, 'a');
  const cur = () => t.frame().evaluate(() => { const c = window.JellyJam.game().cur; return { x: c.x, rot: c.rot, key: c.key }; });
  await t.until(() => t.frame().evaluate(() => !!window.JellyJam.game()?.cur), 'a jelly falls');
  const a = await cur();
  await t.tap(0, 'left', 50);
  t.ok((await cur()).x < a.x, 'moves left');
  await t.shot('jelly-play');
  await t.tap(0, 'start');
  t.is(await t.ctx(), 'jelly-jam:pause', 'pauses');
  await t.tap(0, 'right'); await t.tap(0, 'right'); await t.tap(0, 'a');
  t.is(await t.ctx(), 'jelly-jam:menu', 'Levels goes back to the levels');
  await t.tap(0, 'b');
  t.is(await t.ctx(), 'home', 'B leaves the game');
  t.ok((await t.lit()).includes('Jelly Jam'), 'and Jelly Jam is highlighted: ' + (await t.lit()));
});

await scene('boundary bash', {}, async (t) => {
  await t.game('cricket');
  await t.join(0);
  await t.shot('cricket-menu');
  await t.tap(0, 'a');
  t.is(await t.ctx(), 'cricket:play', 'playing');
  await t.hold(0, 'left'); await t.frames(3);
  t.ok(await t.frame().evaluate(() => window.__boundaryBash.keys.left), 'batter moves');
  await t.let(0, 'left'); await t.wait(400);
  await t.shot('cricket-play');
  await t.tap(0, 'start');
  t.is(await t.ctx(), 'cricket:pause', 'pauses');
});

await scene('court kings', {}, async (t) => {
  await t.game('basketball');
  await t.join(0);
  await t.shot('court-menu');
  await t.tap(0, 'a');
  t.is(await t.ctx(), 'court-kings:sLevels', 'bracket');
  await t.shot('court-levels');
  await t.tap(0, 'a');
  t.is(await t.ctx(), 'court-kings:play', 'playing');
  await t.wait(1500);
  await t.shot('court-play');
  await t.tap(0, 'start');
  t.is(await t.ctx(), 'court-kings:sPause', 'pauses');
  await t.tap(0, 'b');
  t.is(await t.ctx(), 'court-kings:play', 'carries on');
});

for (const [id, slug, hook] of [['racing', 'zoom-valley', '__zv'], ['dinotrucks', 'dino-trucks', '__dt']]) {
  await scene(id + ' one player', {}, async (t) => {
    await t.game(id);
    await t.join(0);
    await t.shot(id + '-menu');
    t.ok((await t.lit()).startsWith('Start level'), 'Start is highlighted: ' + (await t.lit()));
    await t.tap(0, 'up');
    t.ok(await t.lit(), 'up reaches the levels');
    await t.tap(0, 'start');
    t.is(await t.ctx(), slug + ':play', 'racing');
    await t.hold(0, 'a');
    await t.until(() => t.frame().evaluate((h) => window[h].Game.player && window[h].Game.player.speed > 2, hook), 'drives off', 30000);
    await t.shot(id + '-play');
    await t.let(0, 'a');
    await t.tap(0, 'start');
    t.is(await t.ctx(), slug + ':pause', 'pauses');
  });

  await scene(id + ' two players', {}, async (t) => {
    await t.game(id);
    await t.join(0);
    await t.connect(1); await t.frames(2); await t.tap(1, 'x');
    await t.frame().evaluate(() => document.getElementById('mode2').click());
    await t.wait(200);
    await t.shot(id + '-menu2');
    await t.tap(1, 'start');
    t.is(await t.ctx(), slug + ':play', 'racing');
    await t.hold(1, 'a');
    await t.until(() => t.frame().evaluate((h) => window[h].Game.player2 && window[h].Game.player2.speed > 2, hook), 'player 2 drives off', 30000);
    t.ok(await t.frame().evaluate((h) => Math.abs(window[h].Game.player.speed) < 1, hook), 'player 1 stays put');
    await t.shot(id + '-play2');
    await t.let(1, 'a'); await t.hold(0, 'a');
    await t.until(() => t.frame().evaluate((h) => window[h].Game.player.speed > 2, hook), 'player 1 drives off', 30000);
  });
}

await scene('dino duel one player', {}, async (t) => {
  await t.game('dinoduel');
  await t.join(0);
  await t.shot('duel-menu');
  await t.tap(0, 'a');
  t.is(await t.ctx(), 'dino-duel:sSelect', 'choosing');
  await t.shot('duel-pick');
  await t.tap(0, 'right'); await t.tap(0, 'a');
  t.is(await t.ctx(), 'dino-duel:sLevels', 'levels');
  await t.shot('duel-levels');
  await t.tap(0, 'a');
  await t.until(() => t.frame().evaluate(() => window.DinoDuel.state().phase === 'fight'), 'the fight', 15000);
  const x = () => t.frame().evaluate(() => window.DinoDuel.state().fighters[0].x);
  const a = await x();
  await t.tap(0, 'right', 400);
  t.ok((await x()) > a, 'walks right');
  await t.shot('duel-play');
});

await scene('dino duel two players', {}, async (t) => {
  await t.game('dinoduel');
  await t.join(0);
  await t.connect(1); await t.frames(2); await t.tap(1, 'x');
  await t.tap(0, 'down');
  if (!(await t.lit()).includes('2')) await t.tap(0, 'right');
  await t.tap(0, 'a');
  t.is(await t.ctx(), 'dino-duel:pick2', 'both choosing');
  await t.tap(0, 'right'); await t.tap(0, 'a');
  await t.tap(1, 'right'); await t.tap(1, 'right'); await t.tap(1, 'a');
  await t.shot('duel-pick2');
  await t.tap(1, 'a');
  await t.until(() => t.frame().evaluate(() => window.DinoDuel.state().phase === 'fight'), 'the fight', 15000);
  const xs = () => t.frame().evaluate(() => window.DinoDuel.state().fighters.map((f) => f.x));
  const a = await xs();
  await t.tap(1, 'right', 400);
  const b = await xs();
  t.ok(b[1] > a[1] && Math.abs(b[0] - a[0]) < 1, 'only player 2 moves');
  await t.tap(0, 'left', 400);
  t.ok((await xs())[0] < b[0], 'player 1 moves');
  await t.shot('duel-play2');
});

/* ---------- Cheap and homemade controllers ---------- */
await scene('cheap USB pad set-up', {}, async (t) => {
  await t.open('');
  const cheap = { id: 'USB gamepad (Vendor: 081f Product: e401)', mapping: '', axes: [0, 0], buttons: Array.from({ length: 10 }, () => ({ pressed: false, value: 0 })) };
  await t.connect(0, cheap);
  await t.raw(0, 1, true); await t.wait(100); await t.raw(0, 1, false); await t.wait(100);
  t.is(await t.ctx(), 'over:setup', 'set-up opens by itself');
  await t.shot('setup');
  for (const [a, v] of [[1, -1], [1, 1], [0, -1], [0, 1]]) { await t.axis(0, a, v); await t.wait(80); await t.axis(0, a, 0); await t.wait(80); }
  await t.shot('setup-button');
  for (const b of [2, 1, 3, 0, 4, 5, 9, 8]) { await t.raw(0, b, true); await t.wait(80); await t.raw(0, b, false); await t.wait(80); }
  t.is(await t.ctx(), 'home', 'done');
  await t.wait(100);
  await t.axis(0, 0, 1); await t.wait(80); await t.axis(0, 0, 0); await t.wait(80);
  t.ok((await t.lit()).includes('Geo Explorer'), 'its D-pad works: ' + (await t.lit()));
  await t.page.reload(); await t.wait(500);
  await t.connect(0, cheap);
  await t.raw(0, 2, true); await t.wait(100); await t.raw(0, 2, false); await t.wait(150);
  t.is(await t.ctx(), 'home', 'remembered after a reload');
});

await scene('keyboard alone', {}, async (t) => {
  const k = async (key) => { await t.page.keyboard.press(key); await t.wait(200); };
  await t.open('');
  await k('ArrowDown'); await k('ArrowRight');
  t.ok((await t.lit()).includes('Geo Explorer'), 'arrows move on the home page: ' + (await t.lit()));
  await k('Enter');
  t.is(await t.ctx(), 'page:geography', 'Enter opens');
  await k('Escape');
  t.is(await t.ctx(), 'home', 'Escape goes back');
  await t.game('leafleap');
  await t.wait(800);
  await k('ArrowDown'); await k('Enter');
  t.ok(['play', 'menu'].includes(await t.frame().evaluate(() => window.LeafLeap.screen())), 'menu keys work in the frame');
  await t.open('sudoku/stage/1');
  await k('ArrowRight'); await k('Enter');
  t.is(await t.ctx(), 'stage:sudoku:numbers', 'Enter opens the numbers');
  await t.open('snake/stage/1');
  await k('Escape');
  t.is(await t.ctx(), 'over:menu', 'Escape opens the menu');
  await k('Escape');
  await t.game('racing');
  await t.wait(800);
  const before = await t.frame().evaluate(() => document.getElementById('startBtn').textContent);
  await k('ArrowRight');
  t.ok((await t.frame().evaluate(() => document.getElementById('startBtn').textContent)) !== before, 'left and right still change level');
});

await scene('nothing changes without a controller', { viewport: { width: 1440, height: 900 } }, async (t) => {
  await t.open('');
  await t.shot('plain-home');
  t.is(await t.page.evaluate(() => document.documentElement.className), '', 'no TV or controller styles');
  await t.game('leafleap');
  await t.shot('plain-leafleap');
  await t.frame().click('#playBtn');
  await t.page.keyboard.down('ArrowRight'); await t.wait(400); await t.page.keyboard.up('ArrowRight');
  t.ok(await t.frame().evaluate(() => window.LeafLeap.state().p.x > 2), 'keys still play');
});

await browser.close();
console.log(`\n${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
