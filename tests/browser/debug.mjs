import { t, press, put, end, S } from './lib.mjs';
await t('debug', 'ipad', async (p) => {
  p.on('console', (m) => console.log('note', m.text()));
  await p.goto(S + '/#/coding'); await press(p, p.locator('.cq-make')); await p.waitForSelector('.cq-stack'); await p.waitForTimeout(500);
  await p.evaluate(() => { for (const n of ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel', 'click', 'gotpointercapture', 'lostpointercapture']) window.addEventListener(n, (e) => console.log(n, e.pointerId ?? '', e.target.className?.baseVal ?? e.target.className ?? e.target.nodeName, Math.round(performance.now())), true); });
  await put(p, 'steer', 'move', '[data-list^="stack:"]', 1); console.log('note ---- after drag'); await p.waitForTimeout(700);
  await press(p, p.locator('.cq-cats button', { hasText: 'Show' })); await p.waitForTimeout(400); console.log('note ---- again');
  await press(p, p.locator('.cq-cats button', { hasText: 'Game' })); await p.waitForTimeout(400); console.log('note', await p.locator('.cq-cats .is-on').innerText());
});
await end();
