/* Joins a TV and a phone, so the phone can be the camera while the TV plays the game.

   What goes where:
   - The TV makes a secret and shows it as a QR code. It is in the part of the address after the "#",
     which browsers never send to any website.
   - To find each other, both sides use a public meeting point (PeerJS's free one, made for this). It
     passes on the ordinary connection offer and answer, in PeerJS's own words, and hangs up on anything
     else. So it sees both home network addresses, but never the secret. The name to meet under comes from
     the secret, so only a phone that scanned the code knows it.
   - Once joined, each side proves that it knows the secret, for this very line. A line that anyone else
     answered or stands in the middle of can't, and is dropped before a word goes over it.
   - After that the phone talks straight to the TV over the home network. What it sends is body points
     (17 dots a child), never a picture. Nothing goes through a server from then on. */
(function (root) {
  'use strict';
  const MEET = 'wss://0.peerjs.com/peerjs?key=peerjs';
  const POINTS = 17;
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));

  /** A new secret: 128 random bits, written with letters that are safe in an address. */
  function secret() {
    return b64(crypto.getRandomValues(new Uint8Array(16))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  }
  const isSecret = (s) => /^[\w-]{22}$/.test(s);

  /** From the secret: the name to meet under, and the key for the proofs. Neither gives the secret away. */
  async function keysOf(code) {
    const digest = async (what) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`brainplay tv ${what} ${code}`)));
    const name = Array.from((await digest('name')).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
    const key = await crypto.subtle.importKey('raw', await digest('key'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return { name: `bptv${name}`, key };
  }
  /** The fingerprint of a side's own certificate: the browser makes sure that the line really ends there. */
  const print = (d) => { const m = /^a=fingerprint:(.+)$/m.exec((d && d.sdp) || ''); return m ? m[1].trim().toUpperCase() : ''; };
  /** What a side ('phone', which offers, or 'tv', which answers) shows to prove that it knows the secret. */
  async function proof(key, side, offer, answer) {
    if (!print(offer) || !print(answer)) throw new Error('no fingerprint');
    return b64(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${side} ${print(offer)} ${print(answer)}`)));
  }

  /** The meeting point: stays connected under one name and passes offers and answers on. */
  function meet(name, on) {
    const token = secret();
    let ws = null, beat = 0, tries = 0, shut = false, open = false;
    function join() {
      if (shut) return;
      try { ws = new WebSocket(`${root.TV_LINK_MEET || MEET}&id=${name}&token=${token}&version=1.5.5`); } catch { again(); return; }
      const mine = ws;
      mine.onmessage = (e) => {
        let m;
        try { m = JSON.parse(e.data); } catch { return; }
        if (m.type === 'OPEN') {
          open = true;
          tries = 0;
          clearInterval(beat);
          beat = setInterval(() => { if (mine.readyState === 1) mine.send('{"type":"HEARTBEAT"}'); }, 5000);
          on.open && on.open();
        } else if (m.type === 'EXPIRE' || m.type === 'LEAVE') {
          on.missed && on.missed(m.src);
        } else if ((m.type === 'OFFER' || m.type === 'ANSWER') && m.payload && m.payload.sdp && typeof m.payload.sdp.sdp === 'string') {
          on.note(m.type, m.payload.sdp, String(m.payload.connectionId), m.src);
        }
      };
      mine.onclose = (e) => { if (e && e.code === 1008) console.warn('TV link: the meeting point refused a message'); if (ws === mine) again(); };
      mine.onerror = () => {};
    }
    function again() {
      if (open || tries) on.down && on.down();
      open = false;
      clearInterval(beat);
      if (!shut) setTimeout(join, Math.min(8000, 600 * 2 ** tries++));
    }
    join();
    return {
      isOpen: () => open,
      /** kind: OFFER or ANSWER; sdp: the browser's own description; id names this try. */
      send(to, kind, sdp, id) {
        const payload = { sdp: { type: sdp.type, sdp: sdp.sdp }, type: 'data', connectionId: id };
        if (kind === 'OFFER') Object.assign(payload, { label: id, reliable: false, serialization: 'binary' });
        if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: kind, payload, dst: to }));
      },
      close() { shut = true; clearInterval(beat); if (ws) ws.close(); },
    };
  }

  /** Waits until a connection knows its own addresses (at most a moment: they are all on the home network). */
  const gathered = (pc) => Promise.race([wait(1500), new Promise((ok) => {
    if (pc.iceGatheringState === 'complete') { ok(); return; }
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') ok(); });
  })]);

  /** One straight line between the two: `words` always arrive and in order; `quick` ones may be lost but never wait. */
  function line(pc, key, side, on) {
    const ch = { words: null, quick: null };
    let up = false, over = false, met = false, heard = Promise.resolve(), shown;
    const showed = new Promise((ok) => { shown = ok; });
    const sure = (who) => { const [mine, theirs] = [pc.localDescription, pc.remoteDescription]; return side === 'phone' ? proof(key, who, mine, theirs) : proof(key, who, theirs, mine); };
    /** The first word from the other side has to be its proof. */
    async function hear(m) {
      if (over) return;
      if (up) { on.words(m); return; }
      if (typeof m.proof !== 'string' || m.proof !== await sure(side === 'phone' ? 'tv' : 'phone')) { console.warn('TV link: that was not our own phone or TV'); end(); return; }
      await showed; // the other side wants our proof before anything else too
      if (over) return;
      up = true;
      on.up();
    }
    const end = () => { if (over) return; over = true; try { pc.close(); } catch { /* already closed */ } on.end && on.end(up); };
    const add = (c) => {
      ch[c.label] = c;
      c.binaryType = 'arraybuffer';
      const ready = () => {
        if (met || !ch.words || !ch.quick || ch.words.readyState !== 'open' || ch.quick.readyState !== 'open') return;
        met = true;
        sure(side).then((mine) => { ch.words.send(JSON.stringify({ proof: mine })); shown(); }).catch(end);
      };
      c.onopen = ready;
      c.onclose = end;
      c.onmessage = (e) => { if (c.label === 'quick') { if (up) on.quick(e.data); return; } let m; try { m = JSON.parse(e.data); } catch { return; } if (m) heard = heard.then(() => hear(m)).catch(end); };
      ready();
    };
    pc.ondatachannel = (e) => add(e.channel);
    pc.addEventListener('iceconnectionstatechange', () => { if (pc.iceConnectionState === 'failed') end(); });
    return {
      pc, add, end,
      isUp: () => up && !over,
      words(m) { if (up && ch.words && ch.words.readyState === 'open') ch.words.send(JSON.stringify(m)); },
      quick(buf) { if (up && ch.quick && ch.quick.readyState === 'open' && ch.quick.bufferedAmount < 4000) ch.quick.send(buf); },
    };
  }
  const newPc = () => new RTCPeerConnection({ iceServers: [] }); // no outside helpers: phone and TV share a home network

  /**
   * The TV's side. on: { state(s), words(m), quick(buf) }; s is 'waiting' (the code can be scanned),
   * 'offline' (the meeting point can't be reached), 'found' (a phone opened the page), 'linked', 'lost'.
   */
  async function host(code, on) {
    const { name, key } = await keysOf(code);
    let now = null;
    const say = (s) => on.state(s);
    const spot = meet(name, {
      open: () => { if (!now) say('waiting'); },
      down: () => { if (!now) say('offline'); },
      async note(kind, sdp, id, from) {
        if (kind !== 'OFFER') return;
        if (!now) say('found');
        const pc = newPc();
        const mine = line(pc, key, 'tv', {
          up() { const old = now; now = mine; if (old && old !== mine) old.end(); say('linked'); },
          end() { if (now === mine) { now = null; say('lost'); } },
          words: (m) => { if (now === mine) on.words(m); },
          quick: (b) => { if (now === mine) on.quick(b); },
        });
        try {
          await pc.setRemoteDescription({ type: 'offer', sdp: sdp.sdp });
          await pc.setLocalDescription(await pc.createAnswer());
          await gathered(pc);
          spot.send(from, 'ANSWER', pc.localDescription, id);
        } catch (e) { console.warn('TV link:', e); mine.end(); }
        setTimeout(() => { if (!mine.isUp()) mine.end(); }, 15000);
      },
    });
    return {
      words: (m) => now && now.words(m), quick: (b) => now && now.quick(b),
      isUp: () => !!now, drop: () => now && now.end(), close() { spot.close(); if (now) now.end(); },
    };
  }

  /**
   * The phone's side. on: { state(s), words(m), quick(buf) }; s is 'looking', 'offline', 'found' (the TV
   * answered), 'linking', 'linked', 'lost', 'stuck' (they can't reach each other).
   * connect() only works well once the camera is on: until then phones hide their address on the network.
   * So before that the phone makes an offer only to see whether the TV answers, and joins with a new one.
   */
  async function guest(code, on) {
    const { name, key } = await keysOf(code);
    let now = null, found = false, wanted = false, tries = 0, first = null, asked = '';
    const spot = meet(`${name}p${secret().replace(/\W/g, '0').slice(0, 8)}`, {
      open: () => { if (now) return; on.state(found ? 'found' : 'looking'); if (wanted) attempt(); else hello(); }, // already joined: nothing changes
      down: () => { if (!now) on.state('offline'); },
      missed: () => { if (!now && !found) on.state('looking'); },
      async note(kind, sdp, id) {
        if (kind !== 'ANSWER') return;
        if (id === asked) { found = true; forget(); if (!now) on.state('found'); return; }
        if (now && id === now.id && now.pc.signalingState === 'have-local-offer') {
          try { await now.pc.setRemoteDescription({ type: 'answer', sdp: sdp.sdp }); found = true; } catch (e) { console.warn('TV link:', e); }
        }
      },
    });
    const newId = () => `dc_${secret().replace(/[\W_]/g, '').toLowerCase().slice(0, 11)}`;
    /** A connection with both channels and its offer ready to send. */
    async function offering(pc) {
      const chans = [pc.createDataChannel('words'), pc.createDataChannel('quick', { ordered: false, maxRetransmits: 0 })];
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      return chans;
    }
    function forget() { asked = ''; if (first) first.then((pc) => pc.close(), () => {}); first = null; }
    async function hello() {
      if (found || wanted) return;
      try {
        if (!first) first = (async () => { const pc = newPc(); await offering(pc); return pc; })();
        const pc = await first;
        if (found || wanted || !spot.isOpen()) return;
        asked = newId();
        spot.send(name, 'OFFER', pc.localDescription, asked);
      } catch (e) { console.warn('TV link:', e); }
    }
    const asking = setInterval(() => { if (!found && spot.isOpen()) hello(); }, 5000);
    async function attempt() {
      if (now || !wanted || !spot.isOpen()) return;
      forget();
      on.state('linking');
      const pc = newPc();
      const mine = now = line(pc, key, 'phone', {
        up() { tries = 0; on.state('linked'); },
        end(was) {
          if (now !== mine) return;
          now = null;
          if (!wanted) return;
          on.state(was ? 'lost' : ++tries > 2 ? 'stuck' : 'linking');
          setTimeout(attempt, was ? 300 : 1500);
        },
        words: on.words, quick: on.quick,
      });
      mine.id = newId();
      try {
        (await offering(pc)).forEach(mine.add);
        spot.send(name, 'OFFER', pc.localDescription, mine.id);
      } catch (e) { console.warn('TV link:', e); }
      setTimeout(() => { if (now === mine && !mine.isUp()) mine.end(); }, 9000);
    }
    return {
      connect() { wanted = true; attempt(); },
      words: (m) => now && now.words(m), quick: (b) => now && now.quick(b),
      isUp: () => !!now && now.isUp(), drop: () => now && now.end(),
      close() { wanted = false; clearInterval(asking); forget(); spot.close(); if (now) now.end(); },
    };
  }

  // ---- the quick messages ----------------------------------------------------------------------
  const PIC = 1, PING = 2, PONG = 3;
  /** One camera picture's worth of points. Times are the phone's own clock, in milliseconds. kids: [{ pts, seen }] */
  function packPicture(p) {
    const v = new DataView(new ArrayBuffer(24 + p.kids.length * (8 + POINTS * 5)));
    v.setUint8(0, PIC);
    v.setUint8(1, p.kids.length);
    v.setUint16(2, p.seq & 0xffff);
    v.setUint16(4, p.w);
    v.setUint16(6, p.h);
    v.setFloat64(8, p.taken);
    v.setFloat64(16, p.sent);
    let at = 24;
    for (const kid of p.kids) {
      v.setFloat64(at, kid.seen);
      at += 8;
      for (const q of kid.pts) {
        const fit = (n) => Math.max(-32768, Math.min(32767, Math.round(n * 8)));
        v.setInt16(at, fit(q.x));
        v.setInt16(at + 2, fit(q.y));
        v.setUint8(at + 4, Math.max(0, Math.min(255, Math.round(q.score * 255))));
        at += 5;
      }
    }
    return v.buffer;
  }
  function packPing(t, back) {
    const v = new DataView(new ArrayBuffer(back === undefined ? 9 : 17));
    v.setUint8(0, back === undefined ? PING : PONG);
    v.setFloat64(1, t);
    if (back !== undefined) v.setFloat64(9, back);
    return v.buffer;
  }
  function unpack(buf) {
    const v = new DataView(buf);
    if (!v.byteLength) return null;
    const kind = v.getUint8(0);
    if (kind === PING && v.byteLength === 9) return { ping: v.getFloat64(1) };
    if (kind === PONG && v.byteLength === 17) return { pong: v.getFloat64(1), at: v.getFloat64(9) };
    if (kind !== PIC || v.byteLength < 24) return null;
    const n = v.getUint8(1);
    if (n < 1 || n > 2 || v.byteLength !== 24 + n * (8 + POINTS * 5)) return null;
    const p = { seq: v.getUint16(2), w: v.getUint16(4), h: v.getUint16(6), taken: v.getFloat64(8), sent: v.getFloat64(16), kids: [] };
    let at = 24;
    for (let i = 0; i < n; i++) {
      const kid = { seen: v.getFloat64(at), pts: [] };
      at += 8;
      for (let k = 0; k < POINTS; k++, at += 5) kid.pts.push({ x: v.getInt16(at) / 8, y: v.getInt16(at + 2) / 8, score: v.getUint8(at + 4) / 255 });
      p.kids.push(kid);
    }
    return p;
  }
  /** Is picture a newer than picture b? The counter starts over at 65536. */
  const newer = (a, b) => ((a - b) & 0xffff) !== 0 && ((a - b) & 0xffff) < 32768;

  /** Learns how far apart the two devices' clocks are, from the quickest of the last pings. */
  function clock() {
    let seen = [];
    return {
      pong(sent, theirs, now) { seen.push({ trip: now - sent, off: theirs - (sent + now) / 2 }); if (seen.length > 25) seen.shift(); },
      ready: () => seen.length > 0,
      best() { return seen.reduce((a, b) => (b.trip < a.trip ? b : a)); },
      /** Their time in our clock. */
      ours(theirs) { return theirs - this.best().off; },
      trips: () => seen.map((s) => s.trip).sort((a, b) => a - b),
      reset() { seen = []; },
    };
  }

  root.TvLink = { secret, isSecret, keysOf, proof, host, guest, packPicture, packPing, unpack, newer, clock };
})(typeof window !== 'undefined' ? window : globalThis);
