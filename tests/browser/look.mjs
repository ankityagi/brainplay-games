/* Pictures of the home page with 1 to 5 camera games, at four screen sizes. */
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', args: ['--force-color-profile=srgb'] });
const SIZE = { laptop: [1440, 900], small: [1000, 640], big: [1920, 1080], ipad: [1180, 820], ipadp: [820, 1180], phone: [390, 844] };
const print = (name, buf) => { const s = buf.toString('base64'); for (let i = 0, k = 0; i < s.length; i += 60000, k++) console.log(`PIC ${name}.jpg ${k} ${s.slice(i, i + 60000)}`); };
for (const [size, [width, height]] of Object.entries(SIZE)) {
  const touch = size !== 'laptop'; const c = await b.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('response', (r) => r.status() >= 400 && errs.push(r.status() + ' ' + r.url()));
  await p.addInitScript(() => localStorage.setItem('brainplay:gate', JSON.stringify({ enabled: true, bankSeconds: 1500, freeUntil: null, pinHash: null, usedCodes: [] })));
  await p.goto('http://localhost:4173/'); await p.waitForTimeout(2600); { const k = await p.locator('.bp-kart-svg').boundingBox(); const hit = await p.locator('.bp-jump button').evaluateAll((x, k) => x.filter((b) => { const r = b.getBoundingClientRect(); return r.right > k.x && r.left < k.x + k.width && r.bottom > k.y + 14 && r.top < k.y + k.height; }).map((b) => b.textContent), k); console.log(hit.length ? 'FAIL' : 'ok', size, 'kart clear of the buttons', hit.join()); } print('top-' + size, await p.screenshot({ type: 'jpeg', quality: 78 }));
  for (const n of size === 'small' || size === 'big' ? [1] : [1, 2, 3, 4, 5]) {
    await p.evaluate((n) => {
      const g = document.querySelector('.bp-grid-camera'); const cards = [...g.querySelectorAll('.bp-card')];
      if (n > 1) cards.forEach((x) => { x.classList.remove('bp-card-large'); x.classList.add('bp-card-normal'); });
      for (let i = cards.length; i < n; i++) { const x = cards[0].cloneNode(true); x.querySelector('.bp-sticker')?.remove(); g.insertBefore(x, g.querySelector('.bp-needs')); }
      g.dataset.count = n;
    }, n);
    await p.waitForTimeout(700);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const box = await p.locator('.bp-lawn').boundingBox();
    console.log(errs.length || wide > 0 ? 'FAIL' : 'ok', size, n, 'games, lawn', Math.round(box.height), 'high', wide > 0 ? 'sideways ' + wide : '', errs.join(' '));
    print(`lawn-${size}-${n}`, await p.screenshot({ type: 'jpeg', quality: 62, fullPage: true, clip: { x: 0, y: Math.max(0, box.y + (await p.evaluate(() => scrollY)) - 60), width, height: box.height + 260 } }));
  }
  await c.close();
}
await b.close();
