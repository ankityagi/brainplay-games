/* Plays the built site with a keyboard, a mouse and a touch screen, no controller anywhere.
   It knows nothing about controller.js, so the same checks run on the site before and after that change.
   Run: SITE=http://localhost:4173 node tests/browser/as-before.mjs [name] */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const URL = process.env.SITE || 'http://localhost:4173';
const TAG = process.env.TAG || 'now';
const SHOTS = 'test-shots';
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'],
});
const [shard, shards] = (process.env.SHARD || '1/1').split('/').map(Number);
const only = process.argv[2];
let n = 0, failed = 0;

const queue = [];
const scene = (...a) => queue.push(a);
async function runScene(name, kind, path, fn) {
  if (n++ % shards !== shard - 1 || (only && !name.includes(only))) return;
  const touch = kind === 'touch';
  const context = await browser.newContext({
    viewport: touch ? { width: 1180, height: 820 } : { width: 1440, height: 900 },
    hasTouch: touch, isMobile: touch, serviceWorkers: 'block',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    if (window.top === window) localStorage.setItem('brainplay:gate', JSON.stringify({ enabled: false, bankSeconds: 0, freeUntil: null, usedCodes: [], pinHash: null }));
  });
  const cdp = await context.newCDPSession(page);
  const t = {
    page,
    wait: (ms) => page.waitForTimeout(ms),
    f: () => page.frames().find((x) => x !== page.mainFrame()) || page.mainFrame(),
    ev: (fn2, arg) => t.f().evaluate(fn2, arg),
    key: async (k, ms = 60) => { await page.keyboard.down(k); await t.wait(ms); await page.keyboard.up(k); await t.wait(120); },
    frames: (n2) => page.evaluate((k) => new Promise((done) => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : done()); f(); }), n2),
    click: async (sel) => { if (touch) await t.f().tap(sel); else await t.f().click(sel); await t.wait(200); },
    hold: async (sel, ms = 400) => {
      const b = await (await t.f().waitForSelector(sel, { state: 'visible', timeout: 5000 })).boundingBox();
      const p = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
      await t.wait(ms);
      return async () => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await t.wait(100); };
    },
    until: async (fn2, what, ms = 8000) => { const end = Date.now() + ms; for (;;) { if (await fn2()) return; if (Date.now() > end) throw new Error('never happened: ' + what); await t.wait(80); } },
    ok: (v, what) => { if (!v) throw new Error(what); },
    seen: (id) => t.ev((i) => { const e = document.getElementById(i); return !!e && !e.hidden; }, id),
  };
  let line;
  try {
    await page.goto(URL + '/#/' + path);
    if (!path.includes('/') && path && await page.waitForSelector('iframe', { timeout: 5000 }).catch(() => null)) {
      await t.until(() => page.frames().length > 1 && t.f().evaluate(() => document.readyState === 'complete' && location.href !== 'about:blank').catch(() => false), 'the game loads', 20000);
    }
    await t.wait(700);
    await t.frames(4);
    await fn(t);
    if (errors.length) throw new Error('page errors: ' + errors.join(' | '));
    line = `ok    ${kind}: ${name}`;
  } catch (e) {
    failed++;
    line = `FAIL  ${kind}: ${name}: ${e.message.split('\n')[0]}`;
    await page.screenshot({ path: `${SHOTS}/FAIL-${TAG}-${kind}-${name.replace(/\W+/g, '-')}.jpg`, type: 'jpeg', quality: 45 }).catch(() => {});
  }
  console.log(`[${TAG}] ${line}`);
  await context.close();
}
const K = (name, path, fn) => scene(name, 'keys', path, fn);
const T = (name, path, fn) => scene(name, 'touch', path, fn);

/* ---------- Standalone games ---------- */
for (const [id, hook] of [['racing', '__zv'], ['dinotrucks', '__dt']]) {
  const speed = (t, who) => t.ev(([h, w]) => { const p = window[h].Game[w]; return p ? p.speed : 0; }, [hook, who]);
  K(id + ' menu and driving', id, async (t) => {
    const label = () => t.ev(() => document.getElementById('startBtn').textContent);
    const a = await label();
    await t.key('ArrowRight');
    const b = await label();
    t.ok(a !== b, 'right picks the next level');
    await t.key('ArrowLeft');
    t.ok((await label()) === a, 'left picks the level before');
    await t.key('Enter');
    t.ok(!(await t.seen('menu')), 'Enter starts');
    await t.page.keyboard.down('ArrowUp');
    await t.until(async () => (await speed(t, 'player')) > 2, 'up drives', 40000);
    await t.page.keyboard.up('ArrowUp');
    await t.key('p');
    t.ok(await t.seen('pause'), 'P pauses');
    await t.key('Enter');
    t.ok(!(await t.seen('pause')), 'Enter on Keep racing carries on');
    await t.key('Escape');
    t.ok(await t.seen('pause'), 'Escape pauses');
  });
}
for (const [id, hook] of [['racing', '__zv'], ['dinotrucks', '__dt']]) {
  K(id + ' two players', id, async (t) => {
    await t.click('#mode2'); await t.click('#startBtn');
    await t.page.keyboard.down('ArrowUp');
    await t.until(() => t.ev((h) => window[h].Game.player2.speed > 2, hook), 'player 2 drives', 40000);
    t.ok(await t.ev((h) => Math.abs(window[h].Game.player.speed) < 1, hook), 'player 1 waits');
    await t.page.keyboard.up('ArrowUp'); await t.page.keyboard.down('w');
    await t.until(() => t.ev((h) => window[h].Game.player.speed > 2, hook), 'player 1 drives', 40000);
  });
}
for (const [id, hook] of [['racing', '__zv'], ['dinotrucks', '__dt']]) {
  T(id, id, async (t) => {
    await t.click('#startBtn');
    const up = await t.hold('#touch [data-k="up"]', 300);
    await t.until(() => t.ev((h) => window[h].Game.player.speed > 2, hook), 'the go button drives', 40000);
    await up();
  });
}
K('dino duel', 'dinoduel', async (t) => {
  await t.ev(() => document.getElementById('mode1').focus());
  await t.key('Enter');
  t.ok(await t.seen('sSelect'), 'Enter picks 1 player');
  await t.key('ArrowRight'); await t.key('Enter');
  t.ok(await t.seen('sLevels'), 'Enter picks a dino');
  await t.key('Enter');
  await t.until(() => t.ev(() => window.DinoDuel.state().phase === 'fight'), 'fight', 20000);
  const x = () => t.ev(() => window.DinoDuel.state().fighters[0].x);
  const a = await x();
  await t.key('d', 400);
  t.ok((await x()) > a, 'D walks');
  await t.key('Escape');
  t.ok(await t.seen('sPause'), 'Escape pauses');
  await t.key('Escape');
  t.ok(!(await t.seen('sPause')), 'Escape carries on');
});
K('dino duel two players', 'dinoduel', async (t) => {
  await t.click('#mode2');
  await t.key('d'); await t.key('f'); await t.key('ArrowRight'); await t.key('ArrowRight'); await t.key('k'); await t.key('Enter');
  await t.until(() => t.ev(() => window.DinoDuel.state().phase === 'fight'), 'fight', 20000);
  const xs = () => t.ev(() => window.DinoDuel.state().fighters.map((f) => f.x));
  const a = await xs();
  await t.key('ArrowRight', 400);
  const b = await xs();
  t.ok(b[1] > a[1] && Math.abs(b[0] - a[0]) < 1, 'arrows move player 2 only');
});
T('dino duel', 'dinoduel', async (t) => {
  await t.click('#mode1'); await t.click('.dino-card'); await t.click('.lvl:not(:disabled)');
  await t.until(() => t.ev(() => window.DinoDuel.state().phase === 'fight'), 'fight', 20000);
  const x = () => t.ev(() => window.DinoDuel.state().fighters[0].x);
  const a = await x();
  const up = await t.hold('#touch [data-act="right"]', 500);
  t.ok((await x()) > a, 'the right button walks');
  await up();
});
K('boundary bash', 'cricket', async (t) => {
  await t.ev(() => document.getElementById('startBtn').focus());
  await t.key('Enter');
  t.ok(!(await t.seen('menu')), 'Enter starts');
  await t.page.keyboard.down('ArrowLeft'); await t.wait(100);
  t.ok(await t.ev(() => window.__boundaryBash.keys.left), 'left moves');
  await t.page.keyboard.up('ArrowLeft');
  await t.key('p');
  t.ok(await t.seen('pause'), 'P pauses');
  await t.key(' ');
  t.ok(!(await t.seen('pause')), 'Space on Keep batting carries on');
});
T('boundary bash', 'cricket', async (t) => {
  await t.click('#startBtn');
  const up = await t.hold('#touch [data-key="left"]', 150);
  t.ok(await t.ev(() => window.__boundaryBash.keys.left), 'left button moves');
  await up();
  t.ok(!(await t.ev(() => window.__boundaryBash.keys.left)), 'and stops');
});
const jelly = (t) => t.ev(() => { const c = window.JellyJam.game()?.cur; return c ? c.x : null; });
K('jelly jam', 'jellyjam', async (t) => {
  await t.click('#playBtn');
  await t.until(async () => (await jelly(t)) !== null, 'a jelly');
  const a = await jelly(t);
  await t.key('ArrowLeft', 30);
  t.ok((await jelly(t)) < a, 'left moves it');
  await t.key('p');
  t.ok(await t.seen('pause'), 'P pauses');
  await t.key('p');
  t.ok(!(await t.seen('pause')), 'P carries on');
});
T('jelly jam', 'jellyjam', async (t) => {
  await t.click('#playBtn');
  await t.until(async () => (await jelly(t)) !== null, 'a jelly');
  const a = await jelly(t);
  await (await t.hold('#touch [data-act="left"]', 40))();
  t.ok((await jelly(t)) < a, 'left button moves it');
});
const pip = (t) => t.ev(() => ({ x: window.LeafLeap.state().p.x, jump: window.LeafLeap.state().input.jump }));
K('leaf leap', 'leafleap', async (t) => {
  await t.click('#playBtn'); await t.wait(300);
  const a = await pip(t);
  await t.page.keyboard.down('ArrowRight'); await t.wait(600); await t.frames(8);
  await t.page.keyboard.down(' '); await t.frames(2);
  const b = await pip(t);
  t.ok(b.x > a.x + 0.5, 'right runs'); t.ok(b.jump, 'Space jumps');
  await t.page.keyboard.up(' '); await t.page.keyboard.up('ArrowRight');
  await t.key('Escape');
  t.ok(await t.seen('pause'), 'Escape pauses');
  await t.key('Enter');
  t.ok(!(await t.seen('pause')), 'Enter on Keep playing carries on');
});
T('leaf leap', 'leafleap', async (t) => {
  await t.click('#playBtn'); await t.wait(300);
  const a = await pip(t);
  const up = await t.hold('#touch [data-act="right"]', 600);
  await t.frames(8);
  t.ok((await pip(t)).x > a.x + 0.5, 'right button runs');
  await up();
  const j = await t.hold('#touch [data-act="jump"]', 60);
  t.ok((await pip(t)).jump, 'Jump jumps');
  await j();
});
const me = (t) => t.ev(() => document.getElementById('sPause').hidden && !document.getElementById('hud').hidden);
K('court kings', 'basketball', async (t) => {
  await t.click('#btnSeason'); await t.click('.lvl:not(:disabled)');
  t.ok(await me(t), 'the match starts');
  await t.key('d', 200); await t.key(' ', 200);
  await t.key('Escape');
  t.ok(await t.seen('sPause'), 'Escape pauses');
  await t.key('Escape');
  t.ok(await me(t), 'Escape carries on');
});
T('court kings', 'basketball', async (t) => {
  await t.click('#btnSeason'); await t.click('.lvl:not(:disabled)');
  await (await t.hold('#touch [data-dx="1"]', 200))();
  await (await t.hold('#touch [data-act="shoot"]', 200))();
  await t.click('#pauseBtn');
  t.ok(await t.seen('sPause'), 'pause button pauses');
});

/* ---------- Stage games ---------- */
const head = (t) => t.ev(() => [...document.querySelectorAll('main .grid > div')].findIndex((d) => d.className.includes('bg-emerald-400')));
K('snake', 'snake/stage/1', async (t) => {
  const a = await head(t);
  await t.key('ArrowUp');
  await t.until(async () => (await head(t)) !== a, 'the snake moves');
  await t.until(() => t.ev(() => document.body.textContent.includes('Try again')), 'the result', 20000);
  await t.click('text=Try again');
  await t.key(' ');
  t.ok(await t.ev(() => !document.body.textContent.includes('Not quite')), 'plays again');
});
T('snake', 'snake/stage/1', async (t) => {
  const a = await head(t);
  await t.click('[aria-label="Move up"]');
  await t.until(async () => (await head(t)) !== a, 'the arrow button moves the snake');
});
const angle = (t) => t.page.getAttribute('[data-testid="gun"]', 'data-turret-angle').then(Number);
K('math blaster', 'blaster/stage/1', async (t) => {
  const a = await angle(t);
  await t.key('ArrowRight', 400);
  t.ok((await angle(t)) > a + 5, 'right turns the turret');
  await t.page.keyboard.press(' ');
  await t.until(() => t.ev(() => !!document.querySelector('.bg-amber-300.rounded-full')), 'Space fires', 1500);
});
T('math blaster', 'blaster/stage/1', async (t) => {
  const a = await angle(t);
  await (await t.hold('[aria-label="Aim right"]', 400))();
  t.ok((await angle(t)) > a + 5, 'the aim button turns the turret');
});
const dino = (t) => t.ev(() => parseFloat(document.querySelector('[data-testid="player-dino"]').style.left));
K('dinosaur chaos', 'dino/stage/1', async (t) => {
  const a = await dino(t);
  await t.key('ArrowRight', 500);
  t.ok((await dino(t)) > a, 'right moves');
  const asked = () => t.ev(() => /Answer to (eat|escape)/.test(document.body.textContent));
  for (let i = 0; i < 40 && !(await asked()); i++) await t.key(['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'][i % 4], 500);
  t.ok(await asked(), 'a question comes up');
  await t.key('1');
  t.ok(!(await asked()), '1 answers');
});
T('dinosaur chaos', 'dino/stage/1', async (t) => {
  const a = await dino(t);
  await (await t.hold('[aria-label="Move right"]', 500))();
  t.ok((await dino(t)) > a, 'the arrow button moves');
});
const ammo = (t) => t.ev(() => document.querySelectorAll('.inline-block.bg-amber-400').length);
K('roboshooter', 'roboshooter/stage/1', async (t) => {
  const a = await ammo(t);
  await t.key('ArrowUp', 200); await t.key(' '); await t.wait(250); await t.key('Enter');
  t.ok((await ammo(t)) === a - 2, 'Space and Enter fire');
  for (let i = 0; i < 3; i++) { await t.wait(250); await t.key(' '); }
  await t.click('[data-testid="reload-choice"]');
  t.ok(await t.ev(() => !!document.querySelector('[data-testid="reload-choice"].bg-emerald-600')), 'a click answers');
});
T('roboshooter', 'roboshooter/stage/1', async (t) => {
  const a = await ammo(t);
  await t.click('[data-testid="fire-button"]');
  t.ok((await ammo(t)) === a - 1, 'the fire button fires');
});
for (const S of [K, T]) {
  S('sudoku', 'sudoku/stage/1', async (t) => {
    const filled = () => t.page.$$eval('[data-testid="sudoku-cell"]', (c) => c.filter((x) => x.dataset.value !== '0').length);
    const a = await filled();
    await t.click('[data-testid="sudoku-cell"][data-value="0"]');
    if (S === K) await t.key('2'); else await t.click('[data-digit]:not(:disabled)');
    t.ok((await filled()) === a + 1, 'a number goes in');
  });
}
for (const S of [K, T]) {
  S('quiz and stage pages', 'logic', async (t) => {
    await t.click('main a[href="#/logic/stage/1"]');
    if (S === K) { await t.page.focus('main button'); await t.key('Enter'); } else await t.click('main button');
    t.ok(await t.ev(() => !!document.querySelector('main button.bg-emerald-600')), 'an answer is taken');
    await t.click('header a');
    t.ok(await t.ev(() => location.hash === '#/'), 'Home goes home');
  });
}
for (const S of [K, T]) {
  S('world map', 'map/stage/1', async (t) => {
    const b = await t.page.evaluate(() => {
      const p = [...document.querySelectorAll('svg path')].map((e) => e.getBoundingClientRect()).sort((x, y) => y.width * y.height - x.width * x.height);
      return p.slice(0, 6).map((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 }));
    });
    for (const p of b) {
      if (S === K) await t.page.mouse.click(p.x, p.y); else await t.page.touchscreen.tap(p.x, p.y);
      await t.wait(150);
      if (await t.ev(() => !!document.querySelector('path.fill-emerald-500'))) return;
    }
    t.ok(false, 'a country is picked');
  });
}
K('typing a code', '', async (t) => {
  await t.page.evaluate(() => { const g = JSON.parse(localStorage.getItem('brainplay:gate')); localStorage.setItem('brainplay:gate', JSON.stringify({ ...g, enabled: true })); window.dispatchEvent(new CustomEvent('brainplay:gate')); });
  await t.wait(200);
  await t.click('#play-code');
  await t.page.keyboard.type('ZZ');
  await t.key('ArrowLeft'); await t.page.keyboard.type('A'); await t.key('Enter');
  t.ok((await t.page.inputValue('#play-code')) === 'ZAZ', 'typing and left arrow work in the box');
  t.ok(await t.ev(() => !!document.querySelector('[role="status"]')), 'Enter sends it');
});

for (const s of queue) await runScene(...s);
await browser.close();
console.log(`[${TAG}] ${failed} failed`);
process.exit(failed ? 1 : 0);
