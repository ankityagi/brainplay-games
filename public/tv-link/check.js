/* Both sides of the TV link on one device, through the real meeting point. */
(async function () {
  'use strict';
  const { TvLink } = window;
  const out = document.getElementById('log'), t0 = Date.now(), lines = {};
  const log = (who, what) => {
    (lines[who] = lines[who] || []).push(`${((Date.now() - t0) / 1000).toFixed(1)} ${what}`);
    out.textContent = Object.entries(lines).map(([w, l]) => `${w}\n  ${l.slice(-14).join('\n  ')}`).join('\n');
  };
  const id = () => TvLink.secret().replace(/\W/g, '0').toLowerCase();
  /** One plain visit to the meeting point: what is sent, what comes back, and when it hangs up. */
  function visit(who, me, every, make) {
    const ws = new WebSocket(`wss://0.peerjs.com/peerjs?key=peerjs&id=${me}&token=${id()}&version=1.5.5`);
    let n = 0;
    const timers = [setInterval(() => ws.readyState === 1 && ws.send('{"type":"HEARTBEAT"}'), 5000)];
    const say = () => { if (ws.readyState === 1) { ws.send(JSON.stringify(make(n++))); log(who, `sent ${n}`); } };
    ws.onmessage = (e) => {
      log(who, `got ${String(e.data).slice(0, 110)}`);
      if (make && /"OPEN"/.test(e.data)) { say(); timers.push(setInterval(say, every)); }
    };
    ws.onclose = (e) => { log(who, `closed ${e.code} ${e.reason}`); timers.forEach(clearInterval); };
    setTimeout(() => ws.close(), 16000);
  }
  const nobody = () => `bptv${id()}`;
  const conn = 'dc_bptvcheck1';
  const cand = { candidate: 'candidate:1 1 udp 2122260223 192.168.1.2 50000 typ host', sdpMid: '0', sdpMLineIndex: 0 };
  const ours = (dst) => (n) => ({ type: 'CANDIDATE', dst, payload: { note: `x${n}` } });
  const theirs = (dst) => () => ({ type: 'CANDIDATE', dst, payload: { candidate: cand, type: 'data', connectionId: conn } });
  const offer = (dst) => () => ({ type: 'OFFER', dst, payload: { sdp: { type: 'offer', sdp: 'v=0' }, type: 'data', connectionId: conn, label: conn, reliable: false, serialization: 'binary' } });
  visit('A silent', nobody());
  visit('B ours, nobody there', nobody(), 3000, ours(nobody()));
  visit('C PeerJS candidate, nobody there', nobody(), 3000, theirs(nobody()));
  visit('D PeerJS offer, nobody there', nobody(), 3000, offer(nobody()));
  const e1 = nobody(), f1 = nobody();
  visit('E1 listens', e1); visit('F1 listens', f1);
  setTimeout(() => { visit('E2 ours, to E1', nobody(), 3000, ours(e1)); visit('F2 PeerJS offer, to F1', nobody(), 3000, offer(f1)); }, 1500);

  const code = TvLink.secret(), nil = () => {};
  const tv = await TvLink.host(code, { state: (s) => log('TV', s), words: (m) => log('TV', `heard ${JSON.stringify(m)}`), quick: nil });
  await new Promise((ok) => setTimeout(ok, 1500));
  const phone = await TvLink.guest(code, { state: (s) => { log('Phone', s); if (s === 'found') phone.connect(); if (s === 'linked') phone.words({ hi: 1 }); }, words: nil, quick: nil });
  setTimeout(() => { document.getElementById('say').textContent = phone.isUp() && tv.isUp() ? 'Linked' : 'Not linked'; phone.close(); tv.close(); }, 17000);
})();
