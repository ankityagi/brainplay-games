import { chromium } from 'playwright'; import { readFileSync } from 'node:fs';
const [size = 'ipad'] = process.argv.slice(2); const V = { ipad: [1080, 752], tall: [810, 1000], laptop: [1440, 800], phone: [390, 760] }[size];
const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: V[0], height: V[1] }, deviceScaleFactor: 1, hasTouch: true }); const p = await c.newPage();
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('CONSOLE', m.type(), m.text().slice(0, 300)); }); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const shot = async (n) => { const buf = await p.screenshot({ type: 'jpeg', quality: 58 }); console.log(`\nIMG ${size}-${n} ${buf.toString('base64')}\n`); };
await p.goto('http://localhost:4173/fizzquake/index.html'); await p.waitForTimeout(1800); await shot('1home');
const src = readFileSync('tests/browser/person.mjs', 'utf8').replaceAll('export function', 'function') + '\n' + readFileSync('tests/browser/puppet.js', 'utf8');
await p.evaluate(`(()=>{${src}})()`);
await p.click('#playBtn'); await p.waitForTimeout(500); await shot('2setup');
if (size === 'laptop') { await p.evaluate(() => { __pup.deny = 'NotAllowedError'; }); await p.click('#camBtn'); await p.waitForSelector('#oops:not([hidden])'); await p.waitForTimeout(900); await shot('2refused'); await p.evaluate(() => { __pup.deny = ''; }); await p.click('#oopsAgain'); }
else await p.click('#camBtn');
await p.waitForSelector('#check:not([hidden])', { timeout: 60000 }); await p.waitForTimeout(700); await shot('3check');
const info = () => p.evaluate(() => { const s = __pup.state; return s && { round: s.round, t: +s.t.toFixed(1), n: s.notes.length, hits: s.hits, miss: s.misses, moves: s.moves, boss: s.boss.state, score: s.score, note: document.getElementById('speedNote').textContent }; });
await p.waitForSelector('#pauseBtn:not([hidden])', { timeout: 30000 }).catch(async () => { console.log('never started', await p.textContent('#checkSay')); await shot('3stuck'); });
await p.waitForTimeout(1300); await shot('4count');
for (let i = 0; i < 4; i++) { await p.waitForTimeout(size === 'ipad' ? 6000 : 7000); await shot(`5play${i}`); }
if (size === 'ipad') { await p.evaluate(() => { __pup.mode = 'gone'; }); await p.waitForSelector('#pause:not([hidden])', { timeout: 8000 }); await shot('6lost'); await p.evaluate(() => { __pup.mode = 'play'; }); await p.waitForSelector('#pause', { state: 'hidden', timeout: 9000 }); console.log('came back'); }
const js = await p.evaluate(() => new Promise((r) => { const f = () => { const s = __pup.state; if (s.boss.state === 'on') r(1); else setTimeout(f, 100); }; f(); })); await p.waitForTimeout(1500); await shot('7boss');
await p.waitForSelector('#rest:not([hidden])', { timeout: 40000 }); await p.waitForTimeout(600); await shot('8rest'); console.log('ROUND', size, JSON.stringify(await info()));
if (size === 'ipad') { await p.waitForSelector('#pauseBtn:not([hidden])', { timeout: 45000 }); console.log('second round started hands-free'); await p.waitForTimeout(15000); console.log('ROUND2', JSON.stringify(await info())); await p.click('#pauseBtn'); await shot('9pause'); await p.click('#pauseStop'); } else await p.click('#restStop');
await p.waitForTimeout(700); await shot('9done'); console.log('camera off after play:', await p.evaluate(() => __pup.stream.getTracks().every((t) => t.readyState === 'ended')), 'asked', await p.evaluate(() => __pup.asked));
await b.close();
