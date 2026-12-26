import { chromium } from 'playwright';
export const S = process.env.SITE || 'http://localhost:4173';
export const browser = await chromium.launch({ channel: 'chrome', args: ['--force-color-profile=srgb', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
export const SIZE = { laptop: [1366, 768], ipad: [1180, 820], ipadp: [820, 1180], phone: [390, 844] };
export let failed = 0;
const print = (name, buf) => { const b = buf.toString('base64'); for (let i = 0, k = 0; i < b.length; i += 60000, k++) console.log(`PIC ${name} ${k} ${b.slice(i, i + 60000)}`); console.log(`SIZE ${name} ${buf.length}`); };
export const pic = async (p, name, full = false) => print(name + '.jpg', await p.screenshot({ type: 'jpeg', quality: 66, fullPage: full }));
export const ok = (v, m) => { if (!v) throw new Error(m); };
export async function t(name, size, fn, opts = {}) {
  const [width, height] = SIZE[size]; const touch = size !== 'laptop';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', ...opts }); const p = await ctx.newPage(); const errs = [];
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); p.on('response', (r) => r.status() >= 400 && errs.push(r.status() + ' ' + r.url()));
  p.touch = touch; p.cdp = touch ? await ctx.newCDPSession(p) : null;
  try { await fn(p, ctx); if (errs.length) throw new Error(errs[0]); console.log('ok', name, size); } catch (e) { failed++; console.log('FAIL', name, size, String(e.message).split('\n').slice(0, 3).join(' / ')); try { await pic(p, `FAIL-${name.replace(/\W+/g, '-')}-${size}`); } catch { /* gone */ } }
  await ctx.close();
}
/** Drags with the mouse, or with a finger. */
export async function drag(p, a, b, { hold } = {}) {
  const steps = 12; const at = (i) => ({ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps });
  if (p.touch) {
    const send = (type, q) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q.x, y: q.y, id: 1 }] : [] });
    await send('touchStart', a); for (let i = 1; i <= steps; i++) { await send('touchMove', at(i)); await p.waitForTimeout(12); } if (hold) await hold(); await send('touchEnd');
  } else { await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= steps; i++) { await p.mouse.move(at(i).x, at(i).y); await p.waitForTimeout(8); } if (hold) await hold(); await p.mouse.up(); }
  await p.waitForTimeout(120);
}
export const box = async (l) => { await l.first().scrollIntoViewIfNeeded(); const b = await l.first().boundingBox(); if (!b) throw new Error('not on screen: ' + l); return b; };
export const press = (p, l) => (p.touch ? l.first().tap() : l.first().click());
const CAT = { start: 'Start', move: 'Move', show: 'Show', logic: 'Logic', check: 'Ask', game: 'Game' };
/** Takes a block from the box to a list (`tray` = CSS of the list, `i` = place in it) or a slot. */
export async function put(p, op, cat, where, i = 0, hold) {
  if (cat) await press(p, p.locator('.cq-cats button', { hasText: CAT[cat] }));
  const from = await box(p.locator(`[data-new="${op}"] .cq-b`)); const g = { x: from.x + 26, y: from.y + 24 };
  const el = p.locator('.cq-board').locator(where).last(); let to;
  if (where.includes('data-slot')) { const s = await box(el); to = { x: s.x + 26 + 6, y: s.y + 24 - 2 }; }
  else { const s = await el.boundingBox(); const n = await el.evaluate((x, k) => { const c = x.children; const r = k < c.length ? c[k].getBoundingClientRect().top : c.length ? c[c.length - 1].getBoundingClientRect().bottom : x.getBoundingClientRect().top; return r; }, i); to = { x: s.x + 26 + 12, y: n + 24 + 9 }; }
  await drag(p, g, to, { hold });
}
export const ops = (p) => p.evaluate(() => { const read = (b) => { const o = { op: b.op }; if (b.args) o.args = b.args; for (const k of ['test', 'a', 'b']) if (b[k]) o[k] = read(b[k]); for (const k of ['body', 'other']) if (b[k]) o[k] = b[k].map(read); return o; }; const id = location.hash.split('/').pop(); const g = JSON.parse(localStorage.getItem('brainplay:coding:game:' + id)); return g.levels.map((l) => l.actors.map((a) => ({ id: a.id, name: a.name, art: a.art, x: a.x, y: a.y, stacks: a.stacks.map((s) => s.blocks.map(read)) }))); });
/** Reads words like "start right5 repeat3(up1)" off the game that was saved. */
export const say = (blocks) => blocks.map((b) => { const q = (x) => (x ? say([x]) : '_'); return b.op + (b.args?.n ?? '') + (b.op === 'key' || b.op === 'held' ? b.args.key : '') + ('test' in b ? `[${q(b.test)}]` : '') + (b.a || b.b ? `[${q(b.a)},${q(b.b)}]` : '') + (b.body ? `(${say(b.body)})` : '') + (b.other ? `(${say(b.other)})` : ''); }).join(' ');
export const end = async () => { await browser.close(); process.exit(failed ? 1 : 0); };
