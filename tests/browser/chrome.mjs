import { chromium, webkit } from 'playwright'; import { readFileSync } from 'node:fs';
const [size = 'ipad', who = '1', extra = ''] = process.argv.slice(2); const two = who === '2'; const V = { ipad: [1080, 752], tall: [810, 1000], laptop: [1440, 800], tv: [1600, 860], phone: [390, 760] }[size]; const eng = process.env.ENG || 'chrome'; const tag = `${eng}-${size}${who}${extra}`;
const b = eng === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: V[0], height: V[1] }, deviceScaleFactor: 1, hasTouch: true }); const p = await c.newPage();
p.on('console', (m) => { if (m.text().startsWith('CAMERA FROZE')) { console.log(m.text()); process.exit(75); } if (['error', 'warning'].includes(m.type()) && !/404/.test(m.text())) console.log('CONSOLE', m.type(), m.text().slice(0, 300)); }); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const shot = async (n) => { const buf = await p.screenshot({ type: 'jpeg', quality: 58 }); console.log(`\nIMG ${tag}-${n} ${buf.toString('base64')}\n`); };
await p.goto('http://localhost:4173/fizzquake/index.html'); await p.waitForTimeout(1500); await shot('1home');
await p.evaluate((t) => { window.__two = t; }, two);
const src = readFileSync('tests/browser/person.mjs', 'utf8').replaceAll('export function', 'function') + '\n' + readFileSync('tests/browser/puppet.js', 'utf8'); await p.evaluate(`(()=>{${src}})()`);
await p.click(two ? '#playTwoBtn' : '#playBtn'); await p.waitForTimeout(600); await shot('2setup');
if (extra === 'near') await p.evaluate(() => { __pup.near = 0; __pup.grow[0] = 2.3; });
if (extra) await p.evaluate((e) => { if (e === 'tall') { __pup.u = [58, 74]; __pup.tall = true; } if (e === 'tall' || e === 'greedy') { __pup.round = 2; __pup.greedy = 0; } }, extra);
await p.click('#camBtn'); await p.waitForSelector('#check:not([hidden])', { timeout: 60000 }); await p.waitForTimeout(2500); await shot('3check'); console.log('says', await p.textContent('#checkSay'));
if (extra === 'near') { await p.evaluate(() => { __pup.near = -1; }); }
for (let i = 0; i < 4; i++) { console.log('camera picture', JSON.stringify(await p.evaluate(() => __pup.behind()))); await p.waitForTimeout(1500); }
const playing = () => p.waitForSelector('#pauseBtn:not([hidden])', { timeout: 30000 }).catch(async () => { console.log('never started', await p.textContent('#checkSay')); await shot('3stuck'); });
if (extra === 'tall') { await p.waitForFunction(() => __pup.asked2, null, { timeout: 20000, polling: 50 }); console.log('says heights:', await p.evaluate(() => __pup.asked2)); await p.waitForTimeout(700); await shot('4match'); await p.evaluate(() => { __pup.obey = true; }); }
await playing(); console.log('started'); if (extra === 'tall') console.log('says sizes at start', await p.evaluate(() => __pup.u.map((v) => +v.toFixed(1)))); const info = () => p.evaluate(() => __pup.states.map((s) => ({ round: s.round, t: +s.t.toFixed(1), n: s.notes.length, hits: s.hits, moves: s.moves, boss: s.boss.state, score: s.score, good: s.good, bombs: s.bombs, cuts: s.cuts })));
if (extra === 'tall' || extra === 'greedy') {
  const trap = async (kind, wait, name) => { await p.waitForFunction(([k, w]) => { const s = __pup.states[0], n = s.notes.find((q) => q.kind === k); return n && s.t > n.t + w; }, [kind, wait], { timeout: 60000, polling: 30 }); await shot(name); };
  const order = await p.evaluate(() => __pup.states[0].notes.filter((n) => n.kind === 'bomb' || n.kind === 'knife').map((n) => n.kind)); const first = [...new Set(order)];
  for (const k of first) { await trap(k, -0.5, `5${k}1`); await trap(k, 0.9, `5${k}2`); }
} else { await p.waitForTimeout(6000); await shot('5play0'); await p.waitForTimeout(6000); await shot('5play1'); }
if (extra === 'near') {
  const t0 = Date.now(); await p.evaluate(() => { __pup.near = 0; }); const song = () => p.evaluate(() => __pup.states[0].t);
  await p.waitForFunction(() => document.getElementById('pauseBtn').hidden, null, { timeout: 15000, polling: 60 }); console.log('stopped after', Date.now() - t0, 'ms, size', await p.evaluate(() => __pup.grow.map((g) => +g.toFixed(2)))); await p.waitForTimeout(500); await shot('6near'); const a = await song(); const sizes = async () => JSON.stringify(await p.evaluate(() => __pup.sizes())); console.log('sizes when stopped', await sizes()); await p.waitForTimeout(2500); console.log('music and bubbles held:', (await song()) - a); await shot('6near2');
  await p.evaluate(() => { __pup.near = -1; }); await p.waitForTimeout(900); await shot('6walking'); await playing(); const on = await p.evaluate(() => !document.getElementById('pauseBtn').hidden); console.log('went on by itself:', on, 'sizes', await sizes()); if (!on) { console.log('FAIL the round did not go on after stepping back'); process.exit(1); } await p.waitForTimeout(400); await shot('6after');
}
if (extra === 'still') await p.evaluate(() => { __pup.still = 1; });
if (extra === 'gone') { await p.evaluate(() => { __pup.gone = 1; }); await p.waitForSelector('#pause:not([hidden])', { timeout: 9000 }); await shot('6lost'); await p.evaluate(() => { __pup.gone = -1; }); await playing(); console.log('came back'); }
if (extra !== 'tall' && extra !== 'greedy') { await p.waitForTimeout(5000); await shot('5play2'); } await p.waitForFunction(() => __pup.states.some((s) => s.boss.state === 'on'), null, { timeout: 60000, polling: 100 }); await p.waitForTimeout(1300); await shot('7boss');
await p.waitForSelector('#rest:not([hidden])', { timeout: 40000 }); await p.waitForTimeout(700); await shot('8rest'); console.log('ROUND', tag, JSON.stringify(await info()), await p.textContent('#speedNote'));
console.log('hits ages', tag, await p.evaluate(() => { const q = __pup.shows.sort((a, b) => a - b); return __pup.info + ' ' + __pup.has + ' shown ago ' + [q[q.length >> 1], q[Math.floor(q.length * 0.9)]]; }), JSON.stringify(await p.evaluate(() => __pup.ages.filter((a) => a.length).map((a) => { const g = a.map((q) => q[1]).sort((m, n) => m - n), at = (f) => g[Math.floor(f * (g.length - 1))]; const gaps = a.slice(1).map((q, i) => q[0] - a[i][0]).sort((m, n) => m - n); return { pictures: a.length, older: [at(0), at(0.1), at(0.5), at(0.9), at(1)], gapMid: +gaps[gaps.length >> 1].toFixed(3), gapMax: +gaps[gaps.length - 1].toFixed(3) }; }))));
await p.click('#restStop'); await p.waitForTimeout(700); await shot('9done'); console.log('camera off after play:', await p.evaluate(() => __pup.stream.getTracks().every((t) => t.readyState === 'ended')));
await b.close();
