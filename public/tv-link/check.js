/* Both sides of the TV link on one device, through the real meeting point: do they find each other, join
   and hear each other? Nothing but a test word goes over the line. First the same line is tried without
   the meeting point: where even that fails, this browser can't reach itself, and only the finding counts. */
(async function () {
  'use strict';
  const { TvLink } = window;
  const say = document.getElementById('say'), out = document.getElementById('log'), t0 = Date.now();
  const log = (who, what) => { out.textContent += `${((Date.now() - t0) / 1000).toFixed(1)}  ${who}: ${what}\n`; };
  const warn = console.warn;
  console.warn = (...a) => { log('Warning', a.map(String).join(' ')); warn.apply(console, a); };
  const Pc = window.RTCPeerConnection, far = Pc.prototype.setRemoteDescription;
  const kinds = (d) => (d.sdp.match(/^a=candidate:.*$/gm) || []).map((l) => (/\.local /.test(l) ? 'hidden' : 'plain')).join(', ') || 'none';
  Pc.prototype.setRemoteDescription = function (d) { log('Arrived', `${d.type}, addresses: ${kinds(d)}`); return far.call(this, d); };
  async function alone() {
    const a = new Pc({ iceServers: [] }), b = new Pc({ iceServers: [] }), c = a.createDataChannel('x');
    const all = (pc) => new Promise((ok) => { setTimeout(ok, 1500); pc.onicecandidate = (e) => { if (!e.candidate) ok(); }; });
    const open = new Promise((ok) => { c.onopen = () => ok(true); setTimeout(() => ok(false), 8000); });
    let got = all(a);
    await a.setLocalDescription(await a.createOffer());
    await got;
    await b.setRemoteDescription(a.localDescription);
    got = all(b);
    await b.setLocalDescription(await b.createAnswer());
    await got;
    await a.setRemoteDescription(b.localDescription);
    log('Alone', await open ? 'linked' : 'not linked');
    a.close();
    b.close();
  }
  await alone().catch((e) => log('Alone', String(e)));
  // a browser that gives out no address at all still shows whether one would get through
  const own = Object.getOwnPropertyDescriptor(Pc.prototype, 'localDescription');
  if (own) Object.defineProperty(Pc.prototype, 'localDescription', { configurable: true, get() {
    const d = own.get.call(this);
    return d && !/^a=candidate/m.test(d.sdp) ? { type: d.type, sdp: `${d.sdp}a=candidate:1 1 udp 2122260223 192.168.1.2 50000 typ host generation 0\r\n` } : d;
  } });
  const code = TvLink.secret(), quick = () => {};
  let heard = 0, tv = null, phone = null;
  const word = (who) => (m) => { log(who, `heard ${JSON.stringify(m)}`); if (++heard === 2) say.textContent = 'Linked'; };
  tv = await TvLink.host(code, { state(s) { log('TV', s); if (s === 'linked') tv.words({ from: 'TV' }); }, words: word('TV'), quick });
  phone = await TvLink.guest(code, { state(s) { log('Phone', s); if (s === 'found') setTimeout(() => phone.connect(), 1000); if (s === 'linked') phone.words({ from: 'phone' }); }, words: word('Phone'), quick });
  setTimeout(() => { if (heard < 2) say.textContent = 'Not linked'; log('Check', 'over'); phone.close(); tv.close(); }, 25000);
})();
