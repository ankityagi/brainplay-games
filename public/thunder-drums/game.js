/* Thunder Drums: screens, camera, and the loop that ties the parts together.
   The camera stream lives only in the <video> element and is stopped as soon as play ends. */
(function () {
  'use strict';
  const { FizzTracker, FizzMoves: M, DrumStrokes: K, DrumSongs, DrumEngine: E, DrumMusic, DrumArt: A, DrumStage: S } = window;
  const { SONGS } = DrumSongs;
  const $ = (id) => document.getElementById(id);
  const video = $('cam');
  const canvas = $('view');
  const ctx = canvas.getContext('2d');
  const BASE = new URL('vendor/', new URL(document.querySelector('script[src*="tracker.js"]').src)).href;
  const KEY = 'thunderdrums.v1';
  const music = DrumMusic.create();
  const snd = music.sounds;
  const fx = A.createFx();
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  let save = { song: SONGS[0].id, kit: 2, best: {}, muted: false, lag: null };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* starts fresh */ }
  if (!SONGS.some((s) => s.id === save.song)) save.song = SONGS[0].id;
  if (save.kit !== 4) save.kit = 2;
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window */ } };
  const songNow = () => SONGS.find((s) => s.id === save.song);
  const bestOf = (id, kit) => save.best[`${id}-${kit}`];

  let screen = 'home';
  let W = 0, H = 0;
  let sharp = 1; // drops on a device that can't keep up
  let slowFor = 0;
  let sideTop = 0;
  let tracker = null;
  let trackerJob = null;
  let stream = null;
  let trackOn = 0;
  let pl = null; // the player: body, strokes, score, drums
  const cam = { w: 0, h: 0 };
  let map = null;
  let chart = null; // the song being played, or the warm-up
  let warmed = false; // has this player done the warm-up since the camera came on?
  let warmTries = 0;
  let pausedFor = '';
  let shake = 0;
  let silentFor = 0;
  let wake = null;
  let picks = { L: 0, R: 0, ready: false, at: 0 };
  const rate = { n: 0, from: 0, fps: 0, age: 0 };
  let delays = []; // how long after each hand stopped its drum was heard, in seconds

  // ---- small helpers ------------------------------------------------------------------------
  function size() {
    const cssW = window.innerWidth, cssH = window.innerHeight;
    // sharp enough on an iPad without drawing more pixels than it can move smoothly
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.4e6 / Math.max(1, cssW * cssH))) * sharp;
    W = Math.max(1, Math.round(cssW * dpr));
    H = Math.max(1, Math.round(cssH * dpr));
    canvas.width = W;
    canvas.height = H;
    map = null;
    if (pl) pl.box = { x0: 0, x1: W };
    const title = document.querySelector('#home h1').getBoundingClientRect();
    if (title.height) sideTop = (title.top * H) / cssH;
  }
  window.addEventListener('resize', size);
  size();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);

  function show(name) {
    screen = name;
    for (const id of ['home', 'setup', 'load', 'check', 'done', 'oops', 'pause']) $(id).hidden = id !== name;
    $('pauseBtn').hidden = name !== 'play';
    if (name === 'setup') drawSteps();
    if (name === 'home') { drawSongs(); size(); }
  }

  /** Says a line out loud, for children who can't read it from across the room. */
  let lastSaid = '';
  let lastSaidAt = 0;
  function say(text, force) {
    if (save.muted || !window.speechSynthesis) return;
    const now = performance.now();
    if (!force && ((text === lastSaid && now - lastSaidAt < 6000) || now - lastSaidAt < 1600)) return;
    lastSaid = text;
    lastSaidAt = now;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = 1.02;
      u.pitch = 1.1;
      window.speechSynthesis.speak(u);
    } catch { /* no voice on this device */ }
  }
  const hush = () => { try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch { /* no voice */ } };

  async function stayAwake(on) {
    try {
      if (on && !wake && navigator.wakeLock && document.visibilityState === 'visible') {
        wake = await navigator.wakeLock.request('screen');
        wake.addEventListener('release', () => { wake = null; });
      } else if (!on && wake) await wake.release();
    } catch { wake = null; }
  }

  // ---- camera and tracker ---------------------------------------------------------------------
  function loadScript(src) {
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = () => no(new Error('script'));
      document.head.appendChild(s);
    });
  }
  const setBar = (k) => { $('loadBar').style.width = `${Math.round(4 + 96 * k)}%`; };
  function getTracker() {
    if (!trackerJob) {
      trackerJob = (async () => {
        setBar(0.08);
        if (!window.FizzTF) await loadScript(BASE + 'tf.js');
        setBar(0.25);
        tracker = await FizzTracker.create({ base: BASE, onStep: setBar, modelSource: window.FIZZ_MODEL });
        return tracker;
      })().catch((e) => { trackerJob = null; throw e; });
    }
    return trackerJob;
  }

  async function openCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('none'), { name: 'NoCameraApi' });
    // as many pictures a second as the camera has: every one of them brings a stroke forward
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, min: 24 } } })
      .catch((e) => { if (e && e.name !== 'OverconstrainedError') throw e; return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } }); });
    if (screen !== 'load') { s.getTracks().forEach((t) => t.stop()); throw Object.assign(new Error('left'), { name: 'Left' }); }
    stream = s;
    s.getVideoTracks()[0].addEventListener('ended', () => { if (stream === s) oops('NotReadableError'); });
    video.srcObject = s;
    await video.play().catch(() => {});
    await new Promise((ok, no) => {
      if (video.videoWidth) { ok(); return; }
      const late = setTimeout(() => no(Object.assign(new Error('no picture'), { name: 'NotReadableError' })), 8000);
      video.addEventListener('loadeddata', () => { clearTimeout(late); ok(); }, { once: true });
    });
  }
  function closeCamera() {
    trackOn++;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
    video.classList.remove('on');
    cam.w = cam.h = 0;
    stayAwake(false);
  }

  // the picture reaches the page a moment after it was taken
  const CAMERA_LAG = 0.07;
  /** Waits for a new camera picture and answers how old it is, in seconds. */
  const nextPicture = () => new Promise((ok) => {
    let done = false;
    const go = (now, info) => {
      if (done) return;
      done = true;
      // some browsers say when the picture was taken; others only when it was shown, a usual delay later
      const taken = !info ? 0 : info.captureTime || (info.presentationTime ? info.presentationTime - CAMERA_LAG * 1000 : 0);
      const age = taken ? (performance.now() - taken) / 1000 : CAMERA_LAG;
      ok(age > 0 ? Math.min(age, 1.5) : CAMERA_LAG);
    };
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(go);
    else requestAnimationFrame(go);
    setTimeout(() => go(), 250);
  });

  /** Looks at every camera picture the device has time for, and plays the drums. */
  async function follow() {
    const me = ++trackOn;
    pl.eye.forget();
    rate.n = 0;
    rate.from = performance.now();
    let bad = 0;
    while (me === trackOn) {
      const age = await nextPicture();
      if (me !== trackOn) return;
      const vw = video.videoWidth, vh = video.videoHeight;
      if (!vw || video.readyState < 2) continue;
      cam.w = vw;
      cam.h = vh;
      const startAt = performance.now();
      const songAt = music.time() - age;
      let pts;
      try {
        pts = await pl.eye.find(video, vw, vh);
        bad = 0;
      } catch (e) {
        if (++bad > 20) { oops('tracker'); return; }
        continue;
      }
      if (me !== trackOn) return;
      for (const p of pts) p.x = vw - p.x; // a mirror
      M.update(pl.body, pts, startAt / 1000);
      M.takeEvents(pl.body);
      hear(songAt);
      rate.n++;
      rate.age += ((performance.now() - startAt) / 1000 + age - rate.age) * 0.1;
      if (startAt - rate.from > 1000) { rate.fps = (rate.n * 1000) / (startAt - rate.from); rate.n = 0; rate.from = startAt; }
    }
  }

  /** The newest picture may hold a stroke: its drum sounds before anything else happens. */
  function hear(songAt) {
    const s = pl.state;
    const playing = screen === 'play' && s;
    const free = screen === 'check' && pl.spot === 'good';
    K.update(pl.strokes, pl.body, songAt, playing ? { L: E.due(s, 'L', songAt), R: E.due(s, 'R', songAt) } : { L: false, R: false });
    for (const e of K.takeEvents(pl.strokes)) {
      if (!playing && !free) continue;
      const kit = playing ? s.chart.kit : 2;
      const lane = K.drumAt(e, playing ? E.wanted(s, e.t) : [], kit === 2);
      const n = playing ? E.strike(s, lane, e.t, e) : null;
      if (e.soft && !n) continue;
      const now = music.time(), at = E.soundAt(n, now);
      music.drum(lane, at, Math.max(0.7, Math.min(1.1, 0.6 + e.speed / 20)));
      pl.hit[lane] = 1;
      if (n) pl.sounded.push({ hand: e.hand, seenT: e.seenT, heard: at + music.outDelay() });
    }
    for (const l of K.takeLandings(pl.strokes)) {
      const i = pl.sounded.findIndex((q) => q.hand === l.hand && q.seenT === l.struckT);
      if (i < 0) continue;
      delays.push(pl.sounded[i].heard - l.t);
      pl.sounded.splice(0, i + 1);
    }
    if (playing) react();
  }

  const OOPS = {
    NotAllowedError: ['The camera is off', 'Thunder Drums needs to see your hands. Press Try again and choose Allow. If nothing asks, open this site\'s settings in the browser, set Camera to Allow, and load the page again.'],
    NotFoundError: ['No camera here', 'This device has no camera that the browser can use. Try Thunder Drums on an iPad or on a laptop with a camera.'],
    NotReadableError: ['The camera stopped', 'Another app may be using it. Close other apps that use the camera, then press Try again.'],
    NoCameraApi: ['No camera here', 'This browser can\'t use the camera on this page. Open the games site in Safari or Chrome and try again.'],
    tracker: ['The drums won\'t start', 'This device could not start the part that follows your hands. Close other tabs and press Try again. An older device may not be able to run this game.'],
  };
  function oops(name) {
    closeCamera();
    music.stop();
    hush();
    chart = null;
    const key = name === 'OverconstrainedError' || name === 'DevicesNotFoundError' ? 'NotFoundError' : name === 'SecurityError' || name === 'PermissionDeniedError' ? 'NotAllowedError' : name === 'AbortError' || name === 'TrackStartError' ? 'NotReadableError' : name;
    const [a, b] = OOPS[key] || OOPS.tracker;
    $('oopsTitle').textContent = a;
    $('oopsSay').textContent = b;
    show('oops');
  }

  async function turnOn() {
    music.start();
    if (window.speechSynthesis && !save.muted) say('Let\'s drum!', true); // a tap is needed once before the voice may speak
    show('load');
    try {
      const camera = openCamera();
      camera.catch(() => {});
      const job = getTracker();
      job.catch(() => {});
      await camera;
      $('loadNote').textContent = 'The first time takes a little longer. After that it works without the internet.';
      await job;
    } catch (e) {
      if (e && e.name === 'Left') return;
      if (screen === 'load') { console.warn('Thunder Drums:', e); oops((e && e.name && OOPS[e.name] ? e.name : e && /Error$/.test(e.name || '') && e.name !== 'Error' && e.name !== 'TypeError' ? e.name : 'tracker')); }
      return;
    }
    if (screen !== 'load') return;
    video.classList.add('on');
    cam.w = video.videoWidth;
    cam.h = video.videoHeight;
    pl = { eye: tracker.eye(), body: M.createBody(), strokes: K.create(), state: null, box: { x0: 0, x1: W }, hit: {}, swing: {}, sounded: [], near: 0, nearFor: 0, stopFor: 0, goodFor: 0, spot: '' };
    warmed = false;
    warmTries = 0;
    stayAwake(true);
    startCheck();
    follow();
  }

  // ---- standing in the right spot ---------------------------------------------------------------
  const SPOT_SAY = {
    nobody: 'Stand where the camera can see you',
    back: 'Take a big step back',
    closer: 'Come a little closer',
    left: 'Step this way ⬅',
    right: 'Step this way ➡',
    higher: 'Tip the screen back a little',
    lower: 'Tip the screen down a little',
    good: 'Both hands up to start!',
  };
  const spoken = (spot) => (spot === 'left' || spot === 'right' ? 'Step to the middle' : SPOT_SAY[spot]);
  function viewOf() {
    const v = Object.assign({}, S.fit(cam.w, cam.h, W, H).view);
    // on a wide screen the picture moves up and down with the player
    if (map && map.vh === cam.h) { v.y0 = map.view.y0; v.y1 = map.view.y1; }
    return v;
  }
  function startCheck() {
    chart = null;
    pl.state = null;
    pl.goodFor = 0;
    pl.body.handsUpFor = 0;
    music.stop();
    show('check');
  }
  function runCheck(dt) {
    pl.spot = M.spot(pl.body, viewOf(), cam.h, 1.3);
    const good = pl.spot === 'good';
    // small wobbles out of the good spot are forgiven once the hands are up
    if (pl.body.handsUpFor > 0.6 && (good || pl.goodFor > 0.4)) { hush(); snd.go(); startSong(); return; }
    pl.goodFor = good ? pl.goodFor + dt : Math.max(0, pl.goodFor - dt);
    const text = SPOT_SAY[pl.spot];
    say(spoken(pl.spot));
    if ($('checkSay').textContent !== text) $('checkSay').textContent = text;
    $('speedNote').textContent = rate.fps ? `Following your hands ${Math.round(rate.fps)} times a second${rate.fps < 14 ? '. That is slow here, so start with 2 drums' : ''}` : 'Getting started';
  }

  // ---- a song -----------------------------------------------------------------------------------
  function startSong() {
    const warm = !warmed;
    chart = warm ? E.warmChart(2) : E.makeChart(save.song, save.kit);
    pl.state = E.createState(chart, { lag: save.lag === null ? music.outDelay() : save.lag });
    pl.hit = {};
    pl.sounded = [];
    pl.near = pl.nearFor = pl.stopFor = 0;
    if (!warm) delays = [];
    fx.clear();
    pausedFor = '';
    music.play({ chart, countIn: E.COUNT_IN, lead: warm ? 1.6 : 1.1 });
    show('play');
    say(warm ? 'Warm up! Hit each drum when the drop lands.' : songNow().name, true);
  }

  const GRADE = { perfect: ['Perfect!', A.C.bolt], good: ['Good!', '#fff'], ok: ['OK', '#cfd6f5'] };
  /** Turns what the rules decided into splashes and lightning. The drums themselves have already sounded. */
  function react() {
    const s = pl.state, pads = pl.pads;
    for (const e of E.drain(s)) {
      if (!pads) continue;
      const d = pads[e.note ? e.note.lane : e.lane];
      if (e.type === 'hit') {
        const [word, color] = GRADE[e.grade];
        fx.splash(d.x, d.y, d.r, d.id, e.grade === 'perfect');
        fx.text(word, d.x, d.y - d.r * 0.9, d.r * 0.62, color);
        if (s.streak >= 10 && e.grade === 'perfect') fx.bolt(d.x + d.way * d.r, H * 0.1, d.x, d.y, H * 0.006);
        if (s.streak % 10 === 0) { snd.streak(); fx.text(`${s.streak} in a row!`, W / 2, H * 0.62, Math.min(H * 0.1, W * 0.1), A.C.bolt, 1.2); }
        if (s.streak === 30 || (s.streak > 30 && s.streak % 40 === 0)) { snd.thunder(); shake = 1; }
      } else if (e.type === 'miss' && d) { fx.drip(d.x, d.y, d.r, true); if (!chart.warm) snd.miss(); }
      else if (e.type === 'extra' && d) { fx.text('Extra hit', d.x, d.y - d.r * 0.9, d.r * 0.5, '#ffb3ba'); snd.extra(); }
    }
    music.grow(Math.min(1, s.streak / 24));
  }

  function playFrame(dt) {
    const t = music.time(), s = pl.state;
    E.tick(s, t, rate.age + (rate.fps ? 1 / rate.fps : 0.1));
    react();
    if (s.over) { if (chart.warm) endWarm(); else endSong(); return; }
    // a phone call or another app can take the sound away, and the clock with it
    silentFor = music.running() ? 0 : silentFor + dt;
    if (silentFor > 1.5) { pause('button'); return; }
    const near = M.tooNear(pl.body, cam.h);
    pl.nearFor = near ? pl.nearFor + dt : Math.max(0, pl.nearFor - dt * 2);
    pl.stopFor = near === 2 ? pl.stopFor + dt : 0;
    if (pl.stopFor > 0.6) { pause('close'); return; }
    if (pl.nearFor > 0.4 && !pl.near) { pl.near = 1; snd.near(); say('Step back'); }
    if (!pl.nearFor) pl.near = 0;
    if (pl.body.lostFor > 2.2) pause('lost');
  }

  function endWarm() {
    const lag = E.learnedLag(pl.state);
    warmTries++;
    if (lag !== null) { save.lag = lag; keep(); }
    else if (warmTries < 2) { say('Once more. Lift your hand high, then hit.', true); startSong(); return; }
    warmed = true;
    startSong();
  }

  const PAUSE = {
    lost: ['Where did you go?', 'Come back in front of the camera and the song goes on.'],
    close: ['Step back', 'You are very close. Walk back to your spot and the song goes on.'],
    button: ['Paused', 'Take your time.'],
  };
  function pause(why) {
    if (screen !== 'play' || pausedFor) return;
    pausedFor = why;
    silentFor = 0;
    pl.goodFor = 0;
    music.hold();
    $('pauseTitle').textContent = PAUSE[why][0];
    $('pauseSay').textContent = PAUSE[why][1];
    if (why === 'lost') say('Come back in front of the camera', true);
    if (why === 'close') say('Too close! Walk back', true);
    show('pause');
  }
  function runPause(dt) {
    if (pausedFor === 'button') return;
    const b = pl.body;
    pl.goodFor = b.seen && b.lostFor === 0 && b.size < M.NEAR.start * cam.h ? pl.goodFor + dt : 0;
    if (pl.goodFor > 0.9) resume();
  }
  function resume() {
    if (!chart) return;
    pausedFor = '';
    pl.nearFor = pl.stopFor = 0;
    pl.strokes = K.create();
    music.go();
    show('play');
  }

  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l3.05 6.5 7.15.9-5.25 4.9 1.35 7.05L12 17.7l-6.3 3.45 1.35-7.05L1.8 9.2l7.15-.9z"/></svg>';
  function drawStars(el, n) {
    el.innerHTML = STAR.repeat(3);
    [...el.children].forEach((s, i) => s.classList.toggle('on', i < n));
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', `${n} of 3 stars`);
  }
  const plural = (n, one, many) => (n === 1 ? one : many);

  const nextSong = () => SONGS[(SONGS.findIndex((s) => s.id === save.song) + 1) % SONGS.length];
  function endSong() {
    const s = pl.state, stars = E.stars(s), wrong = E.mistakes(s);
    const key = `${chart.song.id}-${chart.kit}`, was = save.best[key];
    const best = !was || wrong < was.mistakes;
    save.best[key] = { stars: Math.max(stars, was ? was.stars : 0), mistakes: was ? Math.min(was.mistakes, wrong) : wrong, score: Math.max(s.score, was ? was.score : 0) };
    save.lag = s.lag;
    keep();
    $('doneTitle').textContent = wrong === 0 ? 'Not one mistake!' : stars === 3 ? 'What a drummer!' : stars === 2 ? 'Great drumming!' : stars === 1 ? 'You got the beat!' : 'You finished the song!';
    drawStars($('doneStars'), stars);
    const box = $('doneTally');
    box.textContent = '';
    for (const [n, label, main] of [[wrong, plural(wrong, 'mistake', 'mistakes'), true], [s.hits, `of ${s.notes.length} beats hit`], [s.best, 'in a row'], [s.score, 'points']]) {
      const d = document.createElement('div'), b = document.createElement('b');
      if (main) d.className = 'main';
      b.textContent = String(n);
      d.append(b, label);
      box.append(d);
    }
    const line = !was ? 'Now see who can play it with fewer mistakes.' : best ? `A new best! It was ${was.mistakes}.` : `The best so far is ${was.mistakes} ${plural(was.mistakes, 'mistake', 'mistakes')}.`;
    $('doneSay').textContent = line;
    $('pickLSay').textContent = 'Same song again';
    $('pickRSay').textContent = `Next: ${nextSong().name}`;
    // for a grown-up setting this up: is the sound quick enough here?
    const ms = delays.length > 5 ? Math.round(E.median(delays) * 1000) : null;
    $('delayNote').hidden = ms === null;
    if (ms !== null) $('delayNote').textContent = `Each drum sounded about ${Math.max(0, ms)} thousandths of a second after the hand stopped.${ms > 130 ? ' That is late. Use this device\'s own speaker or a cable, not a wireless one.' : ''}`;
    snd.cheer();
    if (stars) fx.confetti(W, H, 40 * stars);
    picks = { L: 0, R: 0, ready: false, at: performance.now() };
    chart = null;
    say(`${$('doneTitle').textContent} ${wrong} ${plural(wrong, 'mistake', 'mistakes')}.`, true);
    show('done');
  }
  /** One hand held up picks what comes next, so nobody has to walk to the screen. */
  function runDone(dt) {
    if (!stream) return;
    const b = pl.body, up = (h) => !!h && h.y < b.anchor.y - 0.5 * b.unit;
    const L = b.seen && up(b.hands.L), R = b.seen && up(b.hands.R);
    if (performance.now() - picks.at < 1800) return;
    // hands have to come down once after the last hit
    if (!L && !R) picks.ready = true;
    for (const [side, on] of [['L', L && !R], ['R', R && !L]]) {
      picks[side] = picks.ready && on ? picks[side] + dt : Math.max(0, picks[side] - dt * 3);
      $(`pick${side}`).firstElementChild.style.transform = `scaleX(${Math.min(1, picks[side] / 1.1).toFixed(3)})`;
      if (picks[side] >= 1.1) { pick(side); return; }
    }
    if (performance.now() - picks.at > 120000) finish(); // everyone has wandered off: turn the camera off
  }
  function pick(side) {
    if (side === 'R') { save.song = nextSong().id; keep(); }
    hush();
    snd.go();
    fx.clear();
    if (!stream) { turnOn(); return; }
    if (M.spot(pl.body, viewOf(), cam.h, 1.3) === 'good') startSong();
    else startCheck();
  }

  function finish() {
    closeCamera();
    music.stop();
    hush();
    pausedFor = '';
    music.go();
    chart = null;
    fx.clear();
    show('home');
  }

  // ---- drawing ----------------------------------------------------------------------------------
  const demo = { beat: 0.56, notes: [], last: 0, hit: {} };
  (() => {
    const row = ['boom', 'crack', 'boom', 'crash', 'splash', 'crack', 'boom', 'crack', 'boom', 'crack', 'splash', 'crash'];
    row.forEach((lane, i) => demo.notes.push({ t: 2 + i * demo.beat, lane }));
    demo.length = 2 + row.length * demo.beat + 0.6;
  })();
  /** The start screen: the kit plays by itself in the rain. */
  function drawHome(clock, dt) {
    const wide = W > H && window.innerWidth > 760;
    const still = calm.matches;
    A.night(ctx, W, H, clock, still);
    const h = wide ? H : sideTop || H * 0.4;
    const cx = W * (wide ? 0.755 : 0.5), u = Math.min(h * 0.235, W * (wide ? 0.118 : 0.19)), cy = h * 0.5;
    const low = h * (wide ? 0.2 : 0.24), r = u * 0.44;
    // a small phone has no room for the drums above the title
    if (!wide && h < H * 0.2) { A.clouds(ctx, W, H * 0.09, clock, 0); return; }
    const at = { splash: [-1.38, -0.2], boom: [-0.68, 0.86], crack: [0.68, 0.86], crash: [1.38, -0.2] };
    const t = still ? 3.3 : clock % demo.length;
    const pad = (id) => ({ x: cx + at[id][0] * u, y: cy + at[id][1] * u, way: at[id][0] < 0 ? -1 : 1, high: at[id][1] < 0 });
    for (const n of demo.notes) if (t >= n.t && demo.last < n.t && !still) { const p = pad(n.lane); demo.hit[n.lane] = 1; fx.splash(p.x, p.y, r, n.lane, false); if (n.lane === 'crash') fx.bolt(p.x + u * 0.2, low * 0.8, p.x, p.y, H * 0.005); }
    demo.last = t;
    const next = (way) => demo.notes.find((n) => n.t > t - 0.1 && pad(n.lane).way === way);
    for (const id of ['splash', 'crash', 'boom', 'crack']) {
      const p = pad(id);
      demo.hit[id] = Math.max(0, (demo.hit[id] || 0) - dt * 5);
      const due = demo.notes.find((n) => n.lane === id && n.t > t), near = due ? Math.max(0, 1 - (due.t - t) / 0.55) : 0;
      if (p.high) A.cymbal(ctx, p.x, p.y, r * 1.05, id, demo.hit[id], near, clock, p.way);
      else A.drum(ctx, p.x, p.y, r * 1.15, id, demo.hit[id], near);
    }
    const speed = (pad('boom').y - low) / 1.7;
    for (const n of demo.notes) { const p = pad(n.lane), y = p.y - (n.t - t) * speed; if (n.t > t && y > low * 0.5) A.drop(ctx, p.x, y - r * 0.1, r * 0.46, n.lane); }
    // two sticks with nobody holding them: each goes to its next drum, up first and then down
    for (const way of [-1, 1]) {
      const n = next(way), p = n ? pad(n.lane) : pad(way < 0 ? 'boom' : 'crack');
      const k = n ? Math.max(0, Math.min(1, 1 - (n.t - t) / 0.2)) : 0.4;
      demo[way] = demo[way] || { x: p.x, y: p.y };
      const s = demo[way], e = 1 - Math.exp(-dt * 11);
      s.x += (p.x - way * u * 0.34 - s.x) * e;
      s.y += (p.y - u * (0.12 + 0.3 * (1 - k)) - s.y) * (k > 0.05 ? 0.6 : e);
      const a = -1.3 + 1.2 * k * k;
      A.stick(ctx, s.x, s.y, way > 0 ? a : Math.PI - a, u * 0.62, false);
    }
    A.clouds(ctx, W, low, clock, still ? 0 : 0.5 + 0.5 * Math.sin(clock * 0.7));
    fx.draw(ctx, dt);
  }

  function drawCheck(clock) {
    ctx.clearRect(0, 0, W, H);
    A.shade(ctx, W, H);
    if (!map) return;
    const b = pl.body, ok = pl.spot === 'good';
    const at = b.seen && b.anchor ? S.put(map, b.anchor) : null;
    const u = at && ok ? b.unit * map.k : Math.min(0.21 * cam.h * map.k, W / 4);
    A.outline(ctx, at && ok ? at.x : W / 2, at && ok ? at.y : H * 0.4, u, ok ? 1 : 0, clock);
    if (at && ok) {
      const pads = pl.pads = S.layout(map, b, 2, pl.box);
      for (const d of Object.values(pads)) A.drum(ctx, d.x, d.y, d.r, d.id, pl.hit[d.id] || 0, 0);
      A.chevrons(ctx, at.x - 0.75 * u, at.y - 0.95 * u, u * 0.26, -1, clock, A.C.ok);
      A.chevrons(ctx, at.x + 0.75 * u, at.y - 0.95 * u, u * 0.26, -1, clock, A.C.ok);
    }
    if (b.seen && b.anchor) for (const side of ['L', 'R']) {
      const h = b.hands[side];
      if (h) { const p = S.put(map, h); A.stick(ctx, p.x, p.y, side === 'R' ? -1.1 : Math.PI + 1.1, Math.max(b.unit * map.k * 0.5, H * 0.08), false); }
    }
    if (pl.spot === 'back') A.chevrons(ctx, W / 2, H * 0.5, H * 0.09, -1, clock, A.C.bolt);
    if (pl.spot === 'left' || pl.spot === 'right') { ctx.save(); ctx.translate(W / 2, H * 0.55); ctx.rotate(((pl.spot === 'left' ? -1 : 1) * Math.PI) / 2); A.chevrons(ctx, 0, 0, Math.min(H * 0.12, W * 0.08), -1, clock, A.C.bolt); ctx.restore(); }
    A.clouds(ctx, W, H * S.CLOUD, clock, 0);
  }
  /** Keeps the camera picture under the drawing: a mirror, moved and scaled with it. */
  function placeVideo() {
    const d = W / window.innerWidth;
    if (cam.shownW !== cam.w || cam.shownH !== cam.h) {
      cam.shownW = cam.w;
      cam.shownH = cam.h;
      video.style.width = `${cam.w}px`;
      video.style.height = `${cam.h}px`;
    }
    const k = map.k / d;
    video.style.transform = `translate(${((map.ox + cam.w * map.k) / d).toFixed(1)}px, ${(map.oy / d).toFixed(1)}px) scale(${(-k).toFixed(4)}, ${k.toFixed(4)})`;
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const before = last;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const clock = now / 1000;
    if (screen === 'play') {
      slowFor = (now - before) / 1000 > 0.034 ? slowFor + dt : Math.max(0, slowFor - dt * 2);
      if (slowFor > 2 && sharp > 0.5) { sharp -= 0.25; slowFor = 0; size(); }
    }
    shake = Math.max(0, shake - dt * 1.8);
    if (pl) for (const k of Object.keys(pl.hit)) pl.hit[k] = Math.max(0, pl.hit[k] - dt * 5);
    const live = stream && cam.w && pl;
    if (live) {
      map = S.follow(map, pl.body, cam.w, cam.h, W, H, dt, screen === 'check');
      placeVideo();
    }
    if (screen === 'home' || screen === 'setup' || screen === 'load' || screen === 'oops' || (screen === 'done' && !live)) drawHome(clock, dt);
    else if (screen === 'check') { runCheck(dt); if (screen === 'check') drawCheck(clock); }
    else if ((screen === 'play' || screen === 'pause') && chart) {
      if (screen === 'play') playFrame(dt);
      else runPause(dt);
      if (chart && map && (screen === 'play' || screen === 'pause')) {
        ctx.clearRect(0, 0, W, H);
        A.shade(ctx, W, H);
        S.draw(ctx, { players: [pl], map, t: music.time(), outDelay: music.outDelay(), clock, fx, dt: pausedFor ? 0 : dt, shake: calm.matches ? 0 : shake, power: Math.min(1, pl.state.streak / 30), safeRight: 132 * (W / window.innerWidth) });
        if (pl.near) A.words(ctx, 'Step back!', W / 2, H * 0.86, Math.min(H * 0.12, W * 0.12), A.C.bolt);
      }
    } else if (screen === 'done') {
      ctx.clearRect(0, 0, W, H);
      A.shade(ctx, W, H);
      A.clouds(ctx, W, H * S.CLOUD, clock, 0);
      fx.draw(ctx, dt);
      runDone(dt);
    }
  }

  /** The three little pictures on the get-ready screen. */
  function drawSteps() {
    const child = (x, cx, sy, u, L, R) => {
      const limb = (pts, w, c) => { x.strokeStyle = c; x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(cx + a * u, sy + b * u) : x.moveTo(cx + a * u, sy + b * u))); x.stroke(); };
      limb([[-0.2, 1], [-0.24, 2.1]], u * 0.3, '#2b3568');
      limb([[0.2, 1], [0.24, 2.1]], u * 0.3, '#2b3568');
      x.fillStyle = A.LANE.boom.a;
      x.beginPath(); x.roundRect(cx - u * 0.42, sy - u * 0.12, u * 0.84, u * 1.2, u * 0.24); x.fill();
      for (const [e, h] of [L, R]) { const s = e[0] < 0 ? -0.36 : 0.36; limb([[s, 0.02], e], u * 0.22, A.LANE.boom.a); limb([e, h], u * 0.17, '#c98f6b'); }
      x.fillStyle = '#c98f6b';
      x.beginPath(); x.arc(cx, sy - u * 0.52, u * 0.36, 0, 7); x.fill();
      x.fillStyle = '#2b1c14';
      x.beginPath(); x.arc(cx, sy - u * 0.6, u * 0.37, Math.PI, 0); x.fill();
    };
    const tablet = (x, px, py, s, lean) => { x.save(); x.translate(px, py); x.rotate(lean); x.fillStyle = A.C.night; x.beginPath(); x.roundRect(-s * 0.09, -s, s * 0.18, s, s * 0.06); x.fill(); x.fillStyle = A.LANE.crack.a; x.fillRect(s * 0.05, -s * 0.92, s * 0.05, s * 0.84); x.restore(); };
    const table = (x, px, py, tw, h) => { x.fillStyle = '#141b3d'; x.fillRect(px, py, tw, 12); x.fillRect(px + 10, py, 10, h * 0.86 - py); x.fillRect(px + tw - 20, py, 10, h * 0.86 - py); };
    for (const cv of document.querySelectorAll('[data-pic]')) {
      const w = cv.width = 480, h = cv.height = 300, x = cv.getContext('2d');
      x.fillStyle = '#8f9bdc';
      x.fillRect(0, 0, w, h);
      x.fillStyle = '#39407f';
      x.fillRect(0, h * 0.8, w, h * 0.2);
      if (cv.dataset.pic === 'stand') {
        table(x, 130, 190, 220, h);
        x.fillStyle = A.LANE.splash.a;
        x.fillRect(168, 130, 46, 60);
        tablet(x, 236, 190, 118, -0.16);
        x.strokeStyle = '#fff';
        x.lineWidth = 6;
        x.setLineDash([14, 14]);
        for (const a of [-0.42, 0.1]) { x.beginPath(); x.moveTo(246, 82); x.lineTo(246 + 230 * Math.cos(a), 82 + 230 * Math.sin(a)); x.stroke(); }
        x.setLineDash([]);
      } else if (cv.dataset.pic === 'back') {
        table(x, 20, 200, 100, h);
        tablet(x, 84, 200, 84, -0.12);
        x.fillStyle = 'rgba(255,255,255,0.32)';
        x.beginPath(); x.moveTo(92, 124); x.lineTo(w, 10); x.lineTo(w, 262); x.fill();
        child(x, 356, 128, 62, [[-0.6, 0.5], [-0.95, 0.1]], [[0.6, 0.5], [0.95, 0.1]]);
        x.strokeStyle = A.C.ok;
        x.lineWidth = 9;
        x.beginPath(); x.moveTo(306, 278); x.lineTo(406, 278); x.stroke();
        x.strokeStyle = '#fff';
        x.lineWidth = 7;
        x.lineCap = 'round';
        x.setLineDash([2, 18]);
        x.beginPath(); x.moveTo(140, 278); x.lineTo(284, 278); x.stroke();
        x.setLineDash([]);
      } else {
        child(x, 240, 112, 84, [[-0.62, 0.5], [-0.98, -0.12]], [[0.6, 0.55], [0.94, 0.86]]);
        A.drum(x, 144, 208, 46, 'boom', 0, 0);
        A.drum(x, 336, 200, 46, 'crack', 1, 0);
        A.drop(x, 144, 176, 20, 'boom');
        A.chevrons(x, 92, 118, 34, 1, 0.5, '#fff');
        x.globalAlpha = 1;
      }
    }
  }

  function drawSongs() {
    const box = $('songs');
    box.textContent = '';
    for (const s of SONGS) {
      const b = bestOf(s.id, save.kit);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'song';
      el.setAttribute('role', 'radio');
      el.setAttribute('aria-checked', String(save.song === s.id));
      el.innerHTML = '<span><b></b><small></small></span><span class="mini"></span>';
      el.querySelector('b').textContent = s.name;
      el.querySelector('small').textContent = b ? `${s.feel}. Best: ${b.mistakes} ${plural(b.mistakes, 'mistake', 'mistakes')}` : s.feel;
      drawStars(el.querySelector('.mini'), b ? b.stars : 0);
      el.addEventListener('click', () => { save.song = s.id; keep(); for (const o of box.children) o.setAttribute('aria-checked', String(o === el)); music.start(); music.drum('boom', null, 0.8); });
      box.append(el);
    }
    const kits = $('kits');
    kits.textContent = '';
    for (const n of [2, 4]) {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = `${n} drums`;
      el.setAttribute('role', 'radio');
      el.setAttribute('aria-checked', String(save.kit === n));
      el.addEventListener('click', () => { save.kit = n; keep(); music.start(); music.drum(n === 2 ? 'crack' : 'crash', null, 0.7); drawSongs(); });
      kits.append(el);
    }
  }

  function setMuted(v) {
    save.muted = v;
    keep();
    music.mute(v);
    if (v) hush();
    $('soundWaves').setAttribute('d', v ? 'M16 9.500l5 5M21 9.500l-5 5' : 'M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.500a8 8 0 0 1 0 11');
    $('soundBtn').setAttribute('aria-label', v ? 'Sound off' : 'Sound on');
  }

  $('playBtn').addEventListener('click', () => { music.start(); snd.go(); show('setup'); getTracker().catch(() => {}); });
  $('setupBack').addEventListener('click', () => show('home'));
  $('camBtn').addEventListener('click', turnOn);
  $('loadBack').addEventListener('click', () => { closeCamera(); show('home'); });
  $('checkBack').addEventListener('click', finish);
  $('pickL').addEventListener('click', () => pick('L'));
  $('pickR').addEventListener('click', () => pick('R'));
  $('doneHome').addEventListener('click', finish);
  $('oopsBack').addEventListener('click', () => show('home'));
  $('oopsAgain').addEventListener('click', turnOn);
  $('pauseBtn').addEventListener('click', () => pause('button'));
  $('pauseGo').addEventListener('click', resume);
  $('pauseStop').addEventListener('click', finish);
  $('soundBtn').addEventListener('click', () => { music.start(); setMuted(!save.muted); });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { if (screen === 'play') pause('button'); else if (screen === 'pause') resume(); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { if (screen === 'play') pause('button'); hush(); } else if (stream) stayAwake(true);
  });
  window.addEventListener('pagehide', closeCamera);

  setMuted(!!save.muted);
  show('home');
  requestAnimationFrame(frame);
})();
