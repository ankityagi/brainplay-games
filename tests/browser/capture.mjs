/* Films the games for the home-page cards: steps a pretend clock, one picture per 1/12 second. */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const SITE = process.env.SITE || 'http://localhost:4173';
const OUT = 'frames';
const only = (process.env.ONLY || '').split(',').filter(Boolean);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--force-color-profile=srgb'] });
const T0 = new Date('2026-01-01T10:00:00');
async function film(name, path, { size = [960, 600], css = '', setup, tick, warm = 0, secs = 8, fps = 12 }) {
  if (only.length && !only.includes(name)) return;
  const t = Date.now();
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(name, 'page error', String(e)));
  try {
    await page.clock.install({ time: T0 });
    await page.addInitScript(() => localStorage.setItem('brainplay:gate', JSON.stringify({ enabled: false, bankSeconds: 0, freeUntil: null, usedCodes: [], pinHash: null })));
    await page.goto(SITE + path, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    await page.clock.pauseAt(new Date(T0.getTime() + 600000));
    if (css) await page.addStyleTag({ content: css });
    await setup(page);
    mkdirSync(`${OUT}/${name}`, { recursive: true });
    const n = (warm + secs) * fps;
    for (let i = 0; i < n; i++) {
      if (tick) await tick(page, i / fps);
      await page.clock.runFor(Math.round(1000 / fps));
      if (i >= warm * fps) await page.screenshot({ path: `${OUT}/${name}/${String(Math.round(i - warm * fps)).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 90 });
    }
    console.log('ok', name, ((Date.now() - t) / 1000).toFixed(0) + 's');
  } catch (e) {
    console.log('FAIL', name, e.message.split('\n')[0]);
    mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: `${OUT}/FAIL-${name}.png` }).catch(() => {});
    process.exitCode = 1;
  }
  await ctx.close();
}
const HIDE = '#hud,#tools,#touch,#banner,#tip,#hint,#keysHint,#pill,#meter,.hint,#atkBox,#twoHud,#keys{display:none!important}';

const race = (hook, lvl, extra = '') => ({
  css: HIDE, warm: 9, secs: 8,
  setup: (p) => p.evaluate(([h, l, x]) => { const w = window[h]; if (h === '__zv') w.Game.camMode = 'chase'; w.setAutopilot(true); if (w.setAutoAttack) w.setAutoAttack(true); w.startLevel(l); w.Game.camMode = 'chase'; if (x) (0, eval)(x); }, [hook, lvl, extra]),
});
await film('racing', '/zoom-valley/index.html', race('__zv', 0));
await film('racing2', '/zoom-valley/index.html', race('__zv', 2));
await film('dinotrucks', '/dino-trucks/index.html', race('__dt', 2));
await film('dinotrucks2', '/dino-trucks/index.html', race('__dt', 4));

const duel = (p1, p2, arena) => ({
  css: HIDE, warm: 2, secs: 12,
  setup: (p) => p.evaluate(([a, b, ar]) => (0, eval)(`
    drawHud = () => {}; drawBanner = () => {};
    DinoDuel.startMatch({ mode: '2p', p1: '${a}', p2: '${b}', arena: ${ar} });
    window.__a = DinoDuel.aiFor(6); window.__b = DinoDuel.aiFor(6);
    for (const q of [__a, __b]) { q.t = 0.2; q.blockFor = 0; q.seen = 0; }
    G.fighters.forEach((f) => { f.hp = f.maxHp = f.hpLag = 9999; f.inp = blankInput(); });
    const up0 = update; update = function (dt) { if (G.phase === 'fight') { runAI(__a, G.fighters[0], G.fighters[1], dt); runAI(__b, G.fighters[1], G.fighters[0], dt); G.fighters.forEach((f) => { f.meter = Math.min(100, f.meter + dt * 22); }); } up0(dt); };
  `), [p1, p2, arena]),
});
await film('dinoduel', '/dino-duel/index.html', duel('rex', 'trike', 0));
await film('dinoduel2', '/dino-duel/index.html', duel('spino', 'anky', 1));

await film('cricket', '/cricket/index.html', {
  css: HIDE, warm: 1, secs: 14,
  setup: (p) => p.evaluate(() => {
    const { game, swing, startInnings, CONTACT_AHEAD, SWEET, BAT_SIDE } = window.__boundaryBash;
    startInnings();
    const f = () => {
      requestAnimationFrame(f);
      const b = game.ball, bt = game.batter;
      if (game.phase !== 'live' || !b || b.crossed || !b.v) return;
      const eta = (b.p.z - (bt.z + CONTACT_AHEAD)) / Math.max(1, -b.v.z);
      const want = b.p.x + b.v.x * eta - BAT_SIDE;
      bt.x += Math.max(-0.05, Math.min(0.05, want - bt.x));
      if (eta <= SWEET + 0.008) swing();
    };
    f();
  }),
});

await film('jellyjam', '/jelly-jam/index.html', {
  css: HIDE, warm: 0.5, secs: 9,
  setup: (p) => p.evaluate(() => (0, eval)(`
    JellyJam.start('level', 4);
    window.__fill = () => { const g = S.game, ks = Object.keys(E.SHAPES).filter((k) => !E.SHAPES[k].bomb); const R = E.ROWS, C = E.COLS; const top = R - 7;
      for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) g.board[y][x] = null;
      let k = 0; for (let y = top; y < R; y++) for (let x = 0; x < C; x++) { if (x === 6 && y > top + 1) continue; if (y <= top + 1 && (x > 4 + (y - top) * 2 || (x + y) % 5 === 0)) continue; g.board[y][x] = { key: ks[(Math.floor(x / 2) + Math.floor((y + x) / 2) * 3) % ks.length] }; }
      g.setPiece('longnoodle', 1, 1); };
    __fill();
  `)),
  tick: (p, s) => p.evaluate((s2) => (0, eval)(`(() => { const g = S.game; if (!g || !g.cur) return; const i = ${Math.round(12)} * ${s2};
    const m = Math.round(i) % 36; if (m > 4 && m < 14 && m % 2 === 0) g.move(1); if (m === 16) { while (g.cur && Math.min(...E.ROTATIONS[g.cur.key][g.cur.rot].map((c) => c[0] + g.cur.x)) > 6) g.move(-1); while (g.cur && Math.min(...E.ROTATIONS[g.cur.key][g.cur.rot].map((c) => c[0] + g.cur.x)) < 6 && g.move(1)); g.hardDrop(); } if (m === 33) __fill(); })()`), s),
});

const leaf = (lvl, warm, secs = 10) => ({
  css: HIDE, warm, secs,
  setup: (p) => p.evaluate((l) => (0, eval)(`
    drawHud = () => {}; LeafLeap.start(${l});
    (() => { let plan = { jump: false, t: 0 };
      const u0 = update; update = function (dt) { const s = S.game;
        if (s && S.screen === 'play') { s.hearts = E.HEARTS; plan.t -= 1;
          if (plan.t <= 0) { let best = null;
            for (const j of [0, 8, 16, 30]) for (const d of [1, 1, 0]) { const c = E.cloneState(s); let x0 = c.p.x; let bad = 0;
              for (let i = 0; i < 60 && c.phase === 'play'; i++) { c.input = { left: false, right: d === 1, jump: i < j }; E.tick(c); if (c.hearts < E.HEARTS) { bad = 60 - i; break; } }
              const v = (c.p.x - x0) - bad * 2 - (j ? 0.15 : 0); if (!best || v > best.v) best = { v, j, d }; }
            plan = { jump: best.j, d: best.d, t: best.j ? best.j : 4 }; plan.k = 0; }
          plan.k = (plan.k || 0) + 1; act('right', 'bot', plan.d === 1); act('jump', 'bot', plan.jump > 0 && plan.k < plan.jump); }
        u0(dt); }; })();
  `), lvl),
});
await film('leafleap', '/leaf-leap/index.html', leaf(1, 3));
await film('leafleap3', '/leaf-leap/index.html', leaf(6, 3));
await film('leafleap4', '/leaf-leap/index.html', leaf(8, 3));

const hoops = (lvl, seed) => ({
  css: HIDE + '#youTag,.mate-tag,#shotMeterWrap,#callout,#lungeTag,#laneWarn{display:none!important}', warm: 3, secs: 14,
  setup: (p) => p.evaluate(([l, sd]) => { window.__g = CourtKings.startMatch(l, sd); }, [lvl, seed]),
  tick: async (p, s) => {
    const i = Math.round(s * 12), k = p.keyboard;
    if (i % 60 === 0) await k.down('w');
    if (i % 60 === 14) { await k.up('w'); await k.down('d'); }
    if (i % 60 === 20) await k.press('r');
    if (i % 60 === 26) { await k.up('d'); await k.down('w'); }
    if (i % 60 === 34) { await k.down(' '); }
    if (i % 60 === 41) { await k.up(' '); }
    if (i % 60 === 50) await k.up('w');
  },
});
await film('basketball', '/court-kings/index.html', hoops(1, 7));
await film('basketball2', '/court-kings/index.html', hoops(4, 11));
await browser.close();
