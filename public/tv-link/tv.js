/* The TV's side of a camera game: the phone is the camera, the TV shows and plays the game.

   The game's own files are used exactly as they are. This file only stands in for the three things a
   TV doesn't have: a camera (navigator.mediaDevices and the #cam element), the body tracker
   (FizzTracker.create) and a picture of the child (a drawn child, from the points the phone sends).
   It must load after the game's parts and before its game.js. */
(function () {
  'use strict';
  const { TvLink, TvQr, FizzTracker, FizzMoves: M, FizzStream: S, FizzEngine: E, FizzArt: A, FizzMusic } = window;
  const $ = (id) => document.getElementById(id);
  const set = (o, k, d) => Object.defineProperty(o, k, Object.assign({ configurable: true }, d));
  const now = () => performance.now();
  const SCREENS = ['home', 'setup', 'load', 'check', 'rest', 'done', 'oops', 'pause'];
  const GONE = 600; // ms without a picture before the child counts as out of sight

  // ---- older TV browsers ------------------------------------------------------------------------
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const q = Math.max(0, Math.min(Array.isArray(r) ? r[0] : r || 0, Math.abs(w) / 2, Math.abs(h) / 2));
      this.moveTo(x + q, y);
      this.arcTo(x + w, y, x + w, y + h, q);
      this.arcTo(x + w, y + h, x, y + h, q);
      this.arcTo(x, y + h, x, y, q);
      this.arcTo(x, y, x + w, y, q);
      this.closePath();
    };
  }
  // A TV's chip is slow for its size: draw about as many pixels as a small laptop has, and stretch them.
  const real = window.devicePixelRatio || 1;
  set(window, 'devicePixelRatio', { get: () => Math.min(real, Math.sqrt(1.15e6 / Math.max(1, window.innerWidth * window.innerHeight))) });

  // ---- the link -----------------------------------------------------------------------------------
  const CODE = 'tvlink.code';
  let code = '';
  try { code = sessionStorage.getItem(CODE) || ''; } catch { /* private window */ }
  if (!TvLink.isSecret(code)) code = TvLink.secret();
  try { sessionStorage.setItem(CODE, code); } catch { /* a new code after a reload, then */ }
  const phonePage = () => `${location.origin}/cam${/\.html$/.test(location.pathname) ? '.html' : ''}#${code}`;

  const clock = TvLink.clock();
  let state = 'offline';
  let phone = {}; // what the phone last said about itself
  let wanted = false; // the game wants pictures
  let two = false;
  let pic = null; // the newest picture's points
  let link = null;
  const waiting = []; // the game, waiting for a camera
  let nextOnes = []; // the game, waiting for the next picture
  const count = { pics: 0, lost: 0, frames: 0, ages: [], hits: [], from: now(), fps: 0, pps: 0, lostShare: 0 };

  function words(m) {
    if (m.k === 'phone') { phone = Object.assign({}, phone, m); showLink(); if (m.track) tellPhone(); }
    else if (m.k === 'press') press(m.id);
    else if (m.k === 'numbers') $('numbers').hidden = !$('numbers').hidden;
    else if (m.k === 'bye' && link) { phone = {}; link.drop(); }
  }
  function quick(buf) {
    const m = TvLink.unpack(buf);
    if (!m) return;
    const t = now();
    if (m.pong !== undefined) { clock.pong(m.pong, m.at, t); return; }
    if (!m.kids || !clock.ready() || !wanted) return;
    if (pic && t - pic.got < 3000 && !TvLink.newer(m.seq, pic.seq)) return; // overtaken by a newer picture
    if (pic && t - pic.got < 3000) count.lost += ((m.seq - pic.seq) & 0xffff) - 1;
    pic = m;
    pic.got = t;
    pic.age = Math.max(0, t - clock.ours(m.taken));
    count.pics++;
    count.ages.push(pic.age);
    if (count.ages.length > 60) count.ages.shift();
    if (m.w && m.h) for (const w of waiting.splice(0)) w.ok(makeStream());
    const go = nextOnes;
    nextOnes = [];
    for (const f of go) f(t, { captureTime: t - pic.age });
  }
  const tellPhone = () => link && link.words({ k: 'track', on: wanted, two });
  setInterval(() => { if (link) link.quick(TvLink.packPing(now())); }, 1000);

  TvLink.host(code, {
    state(s) {
      state = s;
      if (s === 'linked') {
        clock.reset();
        pic = null;
        for (let i = 0; i < 8; i++) setTimeout(() => link && link.quick(TvLink.packPing(now())), i * 60);
        shownUi = '';
        setTimeout(tellPhone, 0);
      }
      if (s === 'lost') { phone = {}; state = 'waiting'; }
      showLink();
    },
    words, quick,
  }).then((l) => { link = l; }).catch((e) => { console.warn('TV link:', e); state = 'none'; showLink(); });
  window.addEventListener('pagehide', () => { if (link) link.words({ k: 'tvbye' }); });

  // ---- a camera that is really the phone ------------------------------------------------------------
  const cam = $('cam');
  set(cam, 'videoWidth', { get: () => (pic ? pic.w : 0) });
  set(cam, 'videoHeight', { get: () => (pic ? pic.h : 0) });
  set(cam, 'readyState', { get: () => (pic ? 4 : 0) });
  set(cam, 'srcObject', { value: null, writable: true });
  cam.play = () => Promise.resolve();
  cam.requestVideoFrameCallback = (f) => { nextOnes.push(f); if (nextOnes.length > 8) nextOnes.shift(); return 0; };

  function makeStream() {
    const track = { kind: 'video', readyState: 'live', addEventListener() {}, removeEventListener() {}, stop() { track.readyState = 'ended'; want(false); } };
    return { getTracks: () => [track], getVideoTracks: () => [track], getAudioTracks: () => [] };
  }
  function want(on) {
    wanted = on;
    if (!on) { pic = null; two = false; for (const w of waiting.splice(0)) w.no(Object.assign(new Error('left'), { name: 'Left' })); }
    tellPhone();
    showLink();
  }
  set(navigator, 'mediaDevices', { value: { getUserMedia: () => new Promise((ok, no) => { want(true); waiting.push({ ok, no }); }) } });
  $('loadBack').addEventListener('click', () => want(false));

  /** A child who isn't there: the game's own rules then say what to do. */
  const nobody = (w) => Array.from({ length: 17 }, () => ({ x: w / 2, y: 0, score: 0 }));
  window.FizzTF = window.FizzTF || {}; // the phone has the real one
  FizzTracker.create = async () => {
    let eyes = 0;
    return {
      backend: 'phone', notes: [],
      eye() {
        eyes++;
        return {
          forget() {},
          async find(_, w, h, from, to) {
            const both = to !== undefined;
            if (both !== two) { two = both; tellPhone(); }
            const which = both && !(from > 0) ? 1 : 0;
            const p = pic, kid = p && p.kids[which], late = p ? now() - p.got : 1e9;
            if (!kid || (p.kids.length > 1) !== both || late > GONE) { const pts = nobody(w); pts.at = now(); return pts; }
            const pts = kid.pts.map((q) => ({ x: q.x, y: q.y, score: q.score }));
            pts.at = clock.ours(kid.seen) + (kid.used ? late : 0);
            kid.used = true;
            return pts;
          },
        };
      },
    };
  };
  // moves are timed by when the phone saw them, so a bumpy network doesn't make hands look fast or slow
  const update = M.update;
  M.update = (body, pts, t) => update(body, pts, pts.at === undefined ? t : pts.at / 1000);

  // ---- the child on the screen --------------------------------------------------------------------
  const stage = $('stage'), sx = stage.getContext('2d');
  const back = $('back');
  const looks = new WeakMap();
  let drawnAt = 0;
  const follow = S.follow;
  S.follow = (map, bodies, vw, vh, w, h, dt, plain) => {
    const m = follow(map, bodies, vw, vh, w, h, dt, plain);
    drawKids(m, bodies, w, h, dt);
    return m;
  };
  function drawKids(map, bodies, w, h, dt) {
    if (stage.width !== w || stage.height !== h) { stage.width = w; stage.height = h; }
    else sx.clearRect(0, 0, w, h);
    drawnAt = now();
    count.frames++;
    bodies.forEach((b, i) => {
      if (!b.seen || !b.raw || !b.unit || !b.anchor) { looks.delete(b); return; }
      const p = whole(b, dt).map((q) => S.put(map, q));
      A.dancer(sx, p, b.unit * map.k, now() / 1000, bodies.length > 1 ? [A.C.berry, A.C.sky][i] : A.C.sun);
    });
  }
  /** All 17 points to draw: steady when the child is still, straight to the new place when they move fast. */
  function whole(b, dt) {
    const u = b.unit, was = looks.get(b);
    const raw = b.raw, ok = (i) => raw[i].score > 0.2;
    const mid = (i, j) => ({ x: (raw[i].x + raw[j].x) / 2, y: (raw[i].y + raw[j].y) / 2 });
    const chest = mid(5, 6), hips = ok(11) && ok(12) ? mid(11, 12) : { x: chest.x, y: chest.y + u };
    const out = raw.map((q, i) => {
      if (ok(i)) return q;
      const s = i % 2 ? -1 : 1;
      // out of the picture or hidden: a likely place, so the drawn child always has legs to stand on
      if (i < 5) return { x: chest.x + (i ? s * 0.12 * u : 0), y: chest.y - 0.62 * u };
      if (i === 7 || i === 8) return { x: chest.x + s * 0.55 * u, y: chest.y + 0.5 * u };
      if (i === 9 || i === 10) { const el = ok(i - 2) ? raw[i - 2] : { x: chest.x + s * 0.55 * u, y: chest.y + 0.5 * u }; return { x: el.x + s * 0.1 * u, y: el.y + 0.45 * u }; }
      if (i === 11 || i === 12) return { x: hips.x + s * 0.24 * u, y: hips.y };
      if (i === 13 || i === 14) return { x: hips.x + s * 0.27 * u, y: hips.y + 0.8 * u };
      const knee = ok(i - 2) ? raw[i - 2] : { x: hips.x + s * 0.27 * u, y: hips.y + 0.8 * u };
      return { x: knee.x + s * 0.03 * u, y: knee.y + 0.74 * u };
    });
    if (was) out.forEach((q, i) => {
      const o = was[i], far = Math.hypot(q.x - o.x, q.y - o.y) / u;
      const k = far > 0.12 ? 1 : 1 - Math.exp(-dt / 0.03);
      out[i] = { x: o.x + (q.x - o.x) * k, y: o.y + (q.y - o.y) * k };
    });
    looks.set(b, out);
    return out;
  }
  /** The place behind the children, painted once. */
  function paintBack() {
    const w = back.width = 960, h = back.height = Math.max(200, Math.round((960 * window.innerHeight) / Math.max(1, window.innerWidth)));
    const x = back.getContext('2d');
    A.volcano(x, w, h, 1.4, 0.2, 0.5, true); // no bubbles: they'd look like ones to pop
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(106,31,125,0.62)');
    g.addColorStop(0.75, 'rgba(106,31,125,0.7)');
    g.addColorStop(1, 'rgba(61,20,102,0.85)');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  }
  window.addEventListener('resize', paintBack);

  // ---- words: the camera to tip or turn is the phone ------------------------------------------------
  const dead = () => wanted && (!pic || now() - pic.got > 1500);
  const fix = (s) => String(s).replace(/(Tip|Turn) the screen/g, '$1 the phone').replace(/^Come back in front of the camera$/, dead() ? 'Check the phone' : '$&');
  for (const id of ['checkSay']) {
    const text = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
    let last = '';
    set($(id), 'textContent', { get: () => last, set(v) { last = v; text.set.call(this, fix(v)); } });
  }
  // a TV without a voice lets the phone do the talking
  const voice = window.speechSynthesis;
  const Say = window.SpeechSynthesisUtterance || function (text) { this.text = text; };
  const hasVoice = () => { try { return !!voice && voice.getVoices().length > 0; } catch { return false; } };
  if (voice && voice.getVoices) voice.getVoices(); // some browsers only start looking for voices when asked
  window.SpeechSynthesisUtterance = Say;
  set(window, 'speechSynthesis', { value: {
    speak(u) { u.text = fix(u.text); if (hasVoice()) voice.speak(u); else if (link) link.words({ k: 'say', text: u.text }); },
    cancel() { if (voice) voice.cancel(); if (!hasVoice() && link) link.words({ k: 'hush' }); },
  } });
  let music = null;
  const create = FizzMusic.create;
  FizzMusic.create = (...a) => (music = create(...a));

  // ---- the screen with the code -------------------------------------------------------------------------
  const STEPS = {
    none: ['This TV\'s browser can\'t link to a phone', 'It may be too old. Try the games on the iPhone or a laptop.'],
    offline: ['Getting the code ready', 'The TV needs the internet for this.'],
    waiting: ['Scan this with the iPhone\'s camera', 'Open the Camera app, point it at the code, and tap the yellow link.'],
    found: ['Phone found!', 'On the phone, tap Turn on the camera.'],
    linking: ['Phone found!', 'Joining it to the TV.'],
    ready: ['Linked!', 'Getting the camera ready.'],
  };
  let qrFor = '';
  function showLink() {
    const url = phonePage();
    if (state !== 'offline' && state !== 'none' && qrFor !== url) {
      qrFor = url;
      for (const c of document.querySelectorAll('canvas.qr')) TvQr.paint(c, url, 560);
    }
    const key = state === 'linked' ? 'ready' : STEPS[state] ? state : 'waiting';
    const [a, b] = STEPS[key];
    $('linkSay').textContent = a;
    $('linkNote').textContent = state === 'linked' && phone.load > 0 && phone.load < 1 ? `Getting the camera ready: ${Math.round(phone.load * 100)}%. The first time takes a little longer.` : state === 'linked' && phone.problem ? phone.problem : b;
    for (const c of document.querySelectorAll('.qrBox')) c.hidden = key === 'none' || key === 'offline' || key === 'ready';
    $('linkDot').dataset.on = state === 'linked' ? 'yes' : state === 'found' ? 'half' : 'no';
    $('linkWord').textContent = state === 'linked' ? 'Phone linked' : 'No phone yet';
    $('camBtn').textContent = state === 'linked' && phone.camera ? 'Start' : 'Next: link the phone';
  }

  // ---- remote control and phone buttons ----------------------------------------------------------------
  const visible = (el) => !!el && !el.hidden && !el.disabled && el.offsetParent !== null;
  const screenNow = () => (!$('needOk').hidden ? $('needOk') : !$('relink').hidden ? $('relink') : SCREENS.map($).find((s) => !s.hidden) || null);
  const buttons = () => {
    const s = screenNow();
    const own = s ? [...s.querySelectorAll('button')] : [];
    return own.concat(s && (s.id === 'needOk' || s.id === 'relink') ? [] : [...$('corner').querySelectorAll('button')]).filter((b) => !b.hidden && (visible(b) || b.getClientRects().length));
  };
  function press(id) {
    if (typeof id !== 'string') return;
    const b = buttons().find((q) => idOf(q) === id);
    if (b) b.click();
  }
  const idOf = (b) => b.id || `speed-${b.dataset.speed}`;
  /** Arrow keys go to the nearest button that way, for a remote that sends arrows. */
  function move(dx, dy) {
    const all = buttons(), at = document.activeElement;
    if (!all.includes(at)) { focusFirst(); return; }
    const c = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    const me = c(at);
    let best = null, least = 1e9;
    for (const b of all) {
      if (b === at) continue;
      const q = c(b), along = (q.x - me.x) * dx + (q.y - me.y) * dy, off = Math.abs((q.x - me.x) * dy) + Math.abs((q.y - me.y) * dx);
      if (along > 4 && along + off * 2.2 < least) { least = along + off * 2.2; best = b; }
    }
    if (best) best.focus();
  }
  function focusFirst() {
    const all = buttons(), b = all.find((q) => q.classList.contains('go')) || all[0];
    if (b) b.focus();
  }
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  window.addEventListener('keydown', (e) => {
    if (music) music.start();
    const a = ARROWS[e.key];
    if (a) { e.preventDefault(); move(...a); }
    else if (e.key === 'Enter' && !buttons().includes(document.activeElement)) { e.preventDefault(); focusFirst(); }
    else if (e.key === 'n' || e.key === '0') $('numbers').hidden = !$('numbers').hidden;
  });
  window.addEventListener('click', () => { if (music) music.start(); });

  let shownUi = '', shownScreen = null;
  /** The phone shows the same buttons as the TV, so either can be used. */
  function mirror() {
    const s = screenNow();
    if (s !== shownScreen) { shownScreen = s; focusFirst(); }
    const list = buttons().filter((b) => b.id !== 'camBtn' && b.id !== 'loadBack').map((b) => ({
      id: idOf(b), text: (b.querySelector('b') || b).textContent.trim() || b.getAttribute('aria-label') || '', go: b.classList.contains('go'),
      on: b.getAttribute('aria-checked') === 'true',
    }));
    if (s && s.id === 'setup') list.push({ id: 'camBtn', text: 'Start', go: true, on: false });
    const ui = JSON.stringify({ k: 'ui', screen: s ? s.id : 'play', list });
    if (ui !== shownUi && link && state === 'linked') { shownUi = ui; link.words(JSON.parse(ui)); }
  }

  // ---- once in a while ---------------------------------------------------------------------------------
  const middle = (list) => { const s = list.slice().sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
  const sense = E.sense;
  E.sense = (s, body, moves, t) => {
    const from = s.events.length;
    sense(s, body, moves, t);
    for (const e of s.events.slice(from)) if (e.type === 'pop' && e.note.kind === 'hand' && e.rating !== 'soft') { count.hits.push((t - e.note.t) * 1000); if (count.hits.length > 40) count.hits.shift(); }
  };
  let deadFor = 0;
  setInterval(() => {
    const t = now();
    const s = SCREENS.map($).find((q) => !q.hidden);
    // the drawn child leaves with the game
    const playing = wanted && !!pic && t - drawnAt < 3000; // a slow TV may take a while between two drawings
    stage.classList.toggle('on', playing);
    back.classList.toggle('on', playing);
    // the phone fell asleep, rang or was put away
    deadFor = dead() && !(s && s.id === 'load') ? deadFor + 250 : 0;
    $('relink').hidden = deadFor < 750;
    // sound needs one press on the TV itself; the phone's buttons don't count as that
    const quiet = wanted && music && !music.running() && s && (s.id === 'load' || s.id === 'check' || s.id === 'rest');
    $('needOk').hidden = !(quiet && music.start() && ++quietFor > 3);
    if (!quiet) quietFor = 0;
    if (t - count.from > 1000) {
      const sec = (t - count.from) / 1000;
      count.fps = count.frames / sec;
      count.pps = count.pics / sec;
      count.lostShare = count.pics ? count.lost / (count.pics + count.lost) : 0;
      count.frames = count.pics = count.lost = 0;
      count.from = t;
      numbers();
    }
    mirror();
  }, 250);
  let quietFor = 0;

  /** For a grown-up who wants to see how fast it all is. */
  function numbers() {
    const trips = clock.trips(), engine = (navigator.userAgent.match(/Chrome\/(\d+)/) || [])[1];
    window.TV_NUMBERS = {
      phonePictures: +count.pps.toFixed(1), phoneFinds: phone.ms || 0, age: Math.round(middle(count.ages)),
      link: trips.length ? +(middle(trips) / 2).toFixed(1) : null, linkWorst: trips.length ? +(trips[trips.length - 1] / 2).toFixed(1) : null,
      lost: +(count.lostShare * 100).toFixed(1), tvDraws: +count.fps.toFixed(1), hits: count.hits.length ? Math.round(middle(count.hits)) : null, size: `${stage.width}x${stage.height}`, engine: engine || '?',
    };
    if ($('numbers').hidden) return;
    const n = window.TV_NUMBERS;
    $('numbers').textContent = [
      `Phone: ${n.phonePictures} pictures a second, finds you in ${n.phoneFinds} ms`,
      `Wi-Fi: ${n.link === null ? '?' : n.link} ms, worst ${n.linkWorst === null ? '?' : n.linkWorst} ms, ${n.lost}% lost`,
      `From your move to the game: ${n.age} ms`,
      `TV: ${n.tvDraws} drawings a second, ${n.size}, Chrome ${n.engine}`,
      n.hits === null ? 'Hits against the beat: none yet' : `Hits against the beat: ${Math.abs(n.hits)} ms ${n.hits < 0 ? 'early' : 'late'}`,
    ].join('\n');
  }

  $('relinkStop').addEventListener('click', () => $('pauseStop').click());
  $('needOkBtn').addEventListener('click', () => { if (music) music.start(); $('needOk').hidden = true; });

  paintBack();
  showLink();
})();
