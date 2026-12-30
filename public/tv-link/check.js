/* Both sides of the TV link on one device, through the real meeting point: do they find each other, join
   and hear each other? Nothing but a test word goes over the line. */
(async function () {
  'use strict';
  const { TvLink } = window;
  const say = document.getElementById('say'), out = document.getElementById('log'), t0 = Date.now();
  const log = (who, what) => { out.textContent += `${((Date.now() - t0) / 1000).toFixed(1)}  ${who}: ${what}\n`; };
  const warn = console.warn;
  console.warn = (...a) => { log('Warning', a.map(String).join(' ')); warn.apply(console, a); };
  const code = TvLink.secret(), quick = () => {};
  let heard = 0, tv = null, phone = null;
  const word = (who) => (m) => { log(who, `heard ${JSON.stringify(m)}`); if (++heard === 2) say.textContent = 'Linked'; };
  tv = await TvLink.host(code, { state(s) { log('TV', s); if (s === 'linked') tv.words({ from: 'TV' }); }, words: word('TV'), quick });
  phone = await TvLink.guest(code, { state(s) { log('Phone', s); if (s === 'found') setTimeout(() => phone.connect(), 1000); if (s === 'linked') phone.words({ from: 'phone' }); }, words: word('Phone'), quick });
  setTimeout(() => { if (heard < 2) say.textContent = 'Not linked'; log('Check', 'over'); phone.close(); tv.close(); }, 25000);
})();
