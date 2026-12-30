/* Joins a TV and a phone, so the phone can be the camera while the TV plays the game.

   What goes where:
   - The TV makes a secret and shows it as a QR code. It is in the part of the address after the "#",
     which browsers never send to any website.
   - To find each other, both sides leave short notes at a public meeting point (PeerJS's free one,
     made for this). The notes hold only how to connect, and they are locked with the secret, so the
     meeting point can't read them.
   - After that the phone talks straight to the TV over the home network. What it sends is body points
     (17 dots a child), never a picture. Nothing goes through a server from then on. */
(function (root) {
  'use strict';
  const MEET = 'wss://0.peerjs.com/peerjs?key=peerjs';
  const POINTS = 17;
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  /** A new secret: 128 random bits, written with letters that are safe in an address. */
  function secret() {
    return b64(crypto.getRandomValues(new Uint8Array(16))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  }
  const isSecret = (s) => /^[\w-]{22}$/.test(s);

  /** From the secret: the name to meet under, and the key that locks the notes. Neither gives the secret away. */
  async function keysOf(code) {
    const digest = async (what) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`brainplay tv ${what} ${code}`)));
    const name = Array.from((await digest('name')).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
    const key = await crypto.subtle.importKey('raw', (await digest('key')).slice(0, 16), 'AES-GCM', false, ['encrypt', 'decrypt']);
    return { name: `bptv${name}`, key };
  }
  async function lock(key, note) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const shut = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(note))));
    const all = new Uint8Array(12 + shut.length);
    all.set(iv);
    all.set(shut, 12);
    return b64(all);
  }
  async function unlock(key, text) {
    const all = unb64(text);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12))));
  }

  /** The meeting point: stays connected under one name and passes locked notes on. */
  function meet(name, key, on) {
    const token = secret();
    let ws = null, beat = 0, tries = 0, shut = false, open = false;
    function join() {
      if (shut) return;
      try { ws = new WebSocket(`${root.TV_LINK_MEET || MEET}&id=${name}&token=${token}&version=1.5.5`); } catch { again(); return; }
      const mine = ws;
      mine.onmessage = async (e) => {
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
        } else if (m.payload && typeof m.payload.note === 'string') {
          let note = null;
          try { note = await unlock(key, m.payload.note); } catch { return; } // not from our own phone or TV
          on.note(note, m.src);
        }
      };
      mine.onclose = () => { if (ws === mine) again(); };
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
      /** kind: OFFER, ANSWER or CANDIDATE, the only words the meeting point passes on. */
      async send(to, kind, note) {
        const text = await lock(key, note);
        if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: kind, dst: to, payload: { note: text } }));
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
  function line(pc, on) {
    const ch = { words: null, quick: null };
    let up = false, over = false;
    const end = () => { if (over) return; over = true; try { pc.close(); } catch { /* already closed */ } on.end && on.end(up); };
    const add = (c) => {
      ch[c.label] = c;
      c.binaryType = 'arraybuffer';
      const ready = () => { if (!up && ch.words && ch.quick && ch.words.readyState === 'open' && ch.quick.readyState === 'open') { up = true; on.up(); } };
      c.onopen = ready;
      c.onclose = end;
      c.onmessage = (e) => { if (c.label === 'quick') on.quick(e.data); else { let m; try { m = JSON.parse(e.data); } catch { return; } on.words(m); } };
      ready();
    };
    pc.ondatachannel = (e) => add(e.channel);
    pc.addEventListener('iceconnectionstatechange', () => { if (pc.iceConnectionState === 'failed') end(); });
    return {
      pc, add, end,
      isUp: () => up && !over,
      words(m) { if (ch.words && ch.words.readyState === 'open') ch.words.send(JSON.stringify(m)); },
      quick(buf) { if (ch.quick && ch.quick.readyState === 'open' && ch.quick.bufferedAmount < 4000) ch.quick.send(buf); },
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
    const spot = meet(name, key, {
      open: () => { if (!now) say('waiting'); },
      down: () => { if (!now) say('offline'); },
      async note(note, from) {
        if (note.hello) { spot.send(from, 'CANDIDATE', { here: 1 }); if (!now) say('found'); return; }
        if (!note.offer) return;
        const pc = newPc();
        const mine = line(pc, {
          up() { const old = now; now = mine; if (old && old !== mine) old.end(); say('linked'); },
          end() { if (now === mine) { now = null; say('lost'); } },
          words: (m) => { if (now === mine) on.words(m); },
          quick: (b) => { if (now === mine) on.quick(b); },
        });
        try {
          await pc.setRemoteDescription({ type: 'offer', sdp: note.offer });
          await pc.setLocalDescription(await pc.createAnswer());
          await gathered(pc);
          await spot.send(from, 'ANSWER', { answer: pc.localDescription.sdp, n: note.n });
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
   */
  async function guest(code, on) {
    const { name, key } = await keysOf(code);
    let now = null, found = false, wanted = false, trying = 0, tries = 0;
    const spot = meet(`${name}p${secret().replace(/\W/g, '0').slice(0, 8)}`, key, {
      open: () => { if (now) return; on.state('looking'); hello(); if (wanted) attempt(); }, // already joined: nothing changes
      down: () => { if (!now) on.state('offline'); },
      missed: () => { if (!now && !found) on.state('looking'); },
      async note(note) {
        if (note.here) { if (!found || !wanted) { found = true; if (!now) on.state('found'); } return; }
        if (note.answer && now && note.n === now.n && now.pc.signalingState === 'have-local-offer') {
          try { await now.pc.setRemoteDescription({ type: 'answer', sdp: note.answer }); } catch (e) { console.warn('TV link:', e); }
        }
      },
    });
    function hello() { spot.send(name, 'CANDIDATE', { hello: 1 }); }
    const asking = setInterval(() => { if (!found && spot.isOpen()) hello(); }, 3000);
    async function attempt() {
      if (now || !wanted || !spot.isOpen()) return;
      const n = ++trying;
      on.state('linking');
      const pc = newPc();
      const mine = now = line(pc, {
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
      mine.n = n;
      mine.add(pc.createDataChannel('words'));
      mine.add(pc.createDataChannel('quick', { ordered: false, maxRetransmits: 0 }));
      try {
        await pc.setLocalDescription(await pc.createOffer());
        await gathered(pc);
        await spot.send(name, 'OFFER', { offer: pc.localDescription.sdp, n });
      } catch (e) { console.warn('TV link:', e); }
      setTimeout(() => { if (now === mine && !mine.isUp()) mine.end(); }, 9000);
    }
    return {
      connect() { wanted = true; attempt(); },
      words: (m) => now && now.words(m), quick: (b) => now && now.quick(b),
      isUp: () => !!now && now.isUp(), drop: () => now && now.end(),
      close() { wanted = false; clearInterval(asking); spot.close(); if (now) now.end(); },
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

  root.TvLink = { secret, isSecret, keysOf, lock, unlock, host, guest, packPicture, packPing, unpack, newer, clock };
})(typeof window !== 'undefined' ? window : globalThis);
