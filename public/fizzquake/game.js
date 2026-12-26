/* Fizzquake: screens, camera, and the loop that ties the parts together.
   The camera stream lives only in the <video> element and is stopped as soon as play ends. */
(function () {
  'use strict';
  const { FizzTracker, FizzMoves: M, FizzEngine: E, FizzDancer: D, FizzMusic, FizzArt: A, FizzStream: S } = window;
  const $ = (id) => document.getElementById(id);
  const video = $('cam');
  const canvas = $('view');
  const ctx = canvas.getContext('2d');
  const BASE = new URL('vendor/', new URL(document.querySelector('script[src*="tracker.js"]').src)).href;
  const KEY = 'fizzquake.v1';
  const music = FizzMusic.create();
  const snd = music.sounds;
  const fx = A.createFx();
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  let save = { speed: 'slow', best: {}, muted: false };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* starts fresh */ }
  if (!E.SPEEDS[save.speed]) save.speed = 'slow';
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window */ } };

  let screen = 'home';
  let W = 0, H = 0;
  let sharp = 1; // drops on a device that can't keep up
  let slowFor = 0;
  let sideTop = 0;
  let tracker = null;
  let trackerJob = null;
  let stream = null;
  let trackOn = 0;
  let body = M.createBody();
  let map = null;
  let game = null; // the round being played
  let trip = null; // everything since Play: rounds, moves, ease
  let pausedFor = '';
  let goodFor = 0;
  let restUntil = 0;
  let restSteps = 0;
  let quake = 0;
  let silentFor = 0;
  let bossHit = 0;
  let popStep = 0;
  let wake = null;
  const rate = { n: 0, from: 0, fps: 0 };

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
    const title = document.querySelector('#home h1').getBoundingClientRect();
    if (title.height) sideTop = ((title.top + title.height * 0.5) * H) / cssH;
  }
  window.addEventListener('resize', size);
  size();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);

  function show(name) {
    screen = name;
    for (const id of ['home', 'setup', 'load', 'check', 'rest', 'done', 'oops', 'pause']) $(id).hidden = id !== name;
    $('pauseBtn').hidden = name !== 'play';
    if (name === 'setup') drawSteps();
    if (name === 'home') { drawSpeeds(); size(); }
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
      u.pitch = 1.15;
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
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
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
    body = M.createBody();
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
      // some browsers say when the picture was taken; otherwise a usual delay is assumed
      const age = info && info.captureTime ? (performance.now() - info.captureTime) / 1000 : CAMERA_LAG;
      ok(age > 0 && age < 0.5 ? age : CAMERA_LAG);
    };
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(go);
    else requestAnimationFrame(go);
    setTimeout(() => go(), 250);
  });

  /** Looks at every camera picture the device has time for. */
  async function follow() {
    const me = ++trackOn;
    tracker.forget();
    rate.n = 0;
    rate.from = performance.now();
    let bad = 0;
    while (me === trackOn) {
      const age = await nextPicture();
      if (me !== trackOn) return;
      const vw = video.videoWidth, vh = video.videoHeight;
      if (!vw || video.readyState < 2) continue;
      const seenAt = performance.now();
      const songAt = music.time() - age;
      let pts;
      try {
        pts = await tracker.find(video, vw, vh);
        bad = 0;
      } catch (e) {
        if (++bad > 20) { oops('tracker'); return; }
        continue;
      }
      if (me !== trackOn) return;
      if (!map || map.vw !== vw || map.vh !== vh) { map = Object.assign(S.fit(vw, vh, W, H), { vw, vh }); }
      for (const p of pts) p.x = vw - p.x; // a mirror, like the picture on the screen
      M.update(body, pts, seenAt / 1000);
      rate.n++;
      if (seenAt - rate.from > 1000) { rate.fps = (rate.n * 1000) / (seenAt - rate.from); rate.n = 0; rate.from = seenAt; }
      sensed(songAt);
    }
  }

  function sensed(songAt) {
    const events = M.takeEvents(body);
    if (screen === 'play' && game && !pausedFor) {
      E.sense(game.state, body, events, songAt);
      react();
    }
  }

  const OOPS = {
    NotAllowedError: ['The camera is off', 'Fizzquake needs to see you move. Press Try again and choose Allow. If nothing asks, open this site\'s settings in the browser, set Camera to Allow, and load the page again.'],
    NotFoundError: ['No camera here', 'This device has no camera that the browser can use. Try Fizzquake on an iPad or on a laptop with a camera.'],
    NotReadableError: ['The camera stopped', 'Another app may be using it. Close other apps that use the camera, then press Try again.'],
    NoCameraApi: ['No camera here', 'This browser can\'t use the camera on this page. Open the games site in Safari or Chrome and try again.'],
    tracker: ['The soda went flat', 'This device could not start the part that follows your moves. Close other tabs and press Try again. An older device may not be able to run this game.'],
  };
  function oops(name) {
    closeCamera();
    music.stop();
    hush();
    game = null;
    const key = name === 'OverconstrainedError' || name === 'DevicesNotFoundError' ? 'NotFoundError' : name === 'SecurityError' || name === 'PermissionDeniedError' ? 'NotAllowedError' : name === 'AbortError' || name === 'TrackStartError' ? 'NotReadableError' : name;
    const [a, b] = OOPS[key] || OOPS.tracker;
    $('oopsTitle').textContent = a;
    $('oopsSay').textContent = b;
    show('oops');
  }

  async function turnOn() {
    music.start();
    if (window.speechSynthesis && !save.muted) say('Here we go!', true); // a tap is needed once before the voice may speak
    show('load');
    try {
      const cam = openCamera();
      cam.catch(() => {});
      const job = getTracker();
      job.catch(() => {});
      await cam;
      $('loadNote').textContent = 'The first time takes a little longer. After that it works without the internet.';
      await job;
    } catch (e) {
      if (e && e.name === 'Left') return;
      if (screen === 'load') { console.warn('Fizzquake:', e); oops((e && e.name && OOPS[e.name] ? e.name : e && /Error$/.test(e.name || '') && e.name !== 'Error' && e.name !== 'TypeError' ? e.name : 'tracker')); }
      return;
    }
    if (screen !== 'load') return;
    video.classList.add('on');
    trip = { speed: save.speed, seed: (Date.now() % 100000) + 1, round: 1, ease: 0, score: 0, meter: 0, moves: { swats: 0, jumps: 0, ducks: 0, claps: 0 }, rounds: 0 };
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
  function startCheck() {
    goodFor = 0;
    music.play({ tune: 0, beat: 0.8, calm: true });
    show('check');
  }
  function runCheck(dt) {
    if (!map) { $('checkSay').textContent = 'Looking for you'; return; }
    const spot = M.spot(body, map.view);
    const text = SPOT_SAY[spot];
    if ($('checkSay').textContent !== text) $('checkSay').textContent = text;
    say(spot === 'left' || spot === 'right' ? 'Step to the middle' : text);
    $('speedNote').textContent = rate.fps ? `Following you ${Math.round(rate.fps)} times a second${rate.fps < 12 ? '. That is slow here: try Small Fizz' : ''}` : 'Getting started';
    // small wobbles out of the good spot are forgiven once the hands are up
    if (body.handsUpFor > 0.55 && (spot === 'good' || goodFor > 0.4)) { hush(); snd.go(); startRound(); return; }
    goodFor = spot === 'good' ? goodFor + dt : Math.max(0, goodFor - dt);
  }

  // ---- rounds -----------------------------------------------------------------------------------
  function startRound() {
    const state = E.createState(trip.speed, trip.round, trip.seed, trip.ease, { score: trip.score, meter: trip.meter });
    game = { state, cued: new Set(), startedAt: performance.now() };
    fx.clear();
    pausedFor = '';
    popStep = 0;
    music.play({ tune: trip.round - 1, beat: state.chart.beat, countIn: E.COUNT_IN, bossBeat: Math.round(state.chart.bossFrom / state.chart.beat), lead: 0.4 });
    show('play');
  }

  const RATING = { super: ['Super!', '#a9ee3b'], great: ['Great!', '#fff'], pop: ['Pop!', '#fff4da'], soft: ['Swat it!', '#ffb41f'], clap: ['Pop!', '#fff4da'] };
  /** Turns what the rules decided into splashes and sounds. */
  function react() {
    const s = game.state;
    if (!map || !body.anchor) { E.drain(s); return; }
    const u = body.unit * map.k;
    for (const e of E.drain(s)) {
      if (e.type === 'pop' || e.type === 'miss') {
        const n = e.note;
        const at = S.put(map, n.kind === 'hand' ? M.padAt(body, n.lane) : { x: body.anchor.x, y: body.anchor.y - (n.kind === 'jump' ? 1.55 : 0.6) * body.unit });
        at.y = Math.max(at.y, H * 0.12);
        if (e.type === 'miss') { fx.dud(at.x, at.y, u * 0.36); snd.miss(); continue; }
        const big = n.kind !== 'hand';
        fx.splash(at.x, at.y, u * (big ? 0.5 : 0.38), big ? n.kind : n.lane[1], big);
        const [word, color] = RATING[e.rating];
        fx.text(word, at.x, at.y - u * 0.3, u * 0.36, color);
        if (e.rating === 'soft') snd.soft();
        else snd.pop(popStep++, big || e.rating === 'super');
        if (big) quake = Math.max(quake, 0.7);
        if (e.combo > 0 && e.combo % 10 === 0 && e.rating !== 'soft') { fx.text(`${e.combo} in a row!`, W / 2, H * 0.6, H * 0.075, '#a9ee3b', 1.2); fx.confetti(W, H, 24); }
      } else if (e.type === 'meterFull') { snd.full(); say('Big clap!'); }
      else if (e.type === 'bigClap') { quake = 1; snd.quake(); fx.confetti(W, H, 70); fx.text('FIZZQUAKE!', W / 2, H * 0.42, Math.min(H * 0.16, W * 0.13), '#ffb41f', 1.3); }
      else if (e.type === 'bossIn') { snd.bossIn(); quake = 0.6; }
      else if (e.type === 'bossHit') { bossHit = 1; snd.bossHit(); fx.splash(W / 2 + (Math.random() - 0.5) * H * 0.3, H * 0.2 + (Math.random() - 0.5) * H * 0.2, H * 0.04, 'boss', false); }
      else if (e.type === 'bossPop') { quake = 1; snd.quake(); snd.cheer(); fx.splash(W / 2, H * 0.2, H * 0.14, 'boss', true); fx.confetti(W, H, 120); fx.text('Popped!', W / 2, H * 0.4, H * 0.15, '#fff', 1.6); }
      else if (e.type === 'over') endRound();
    }
  }

  function playFrame(dt) {
    const s = game.state;
    const t = music.time();
    if (!pausedFor) {
      E.tick(s, t);
      react();
      if (screen !== 'play') return;
      for (const n of s.notes) {
        if (n.kind === 'hand' || n.state !== 'wait' || game.cued.has(n.id) || n.t - t > s.chart.beat) continue;
        game.cued.add(n.id);
        if (n.kind === 'jump') snd.jumpCue();
        else snd.duckCue();
      }
      // a phone call or another app can take the sound away, and the clock with it
      silentFor = music.running() ? 0 : silentFor + dt;
      if (silentFor > 1.5) pause('button');
      else if (body.lostFor > 2.2) pause('lost');
      else if (map && M.tooClose(body, map.view)) pause('close');
    } else if (pausedFor === 'lost' && body.seen && body.lostFor === 0 && map && !M.tooClose(body, map.view)) {
      goodFor += dt;
      if (goodFor > 0.8) resume();
    } else if (pausedFor === 'close' && map && body.seen && !M.tooClose(body, map.view) && body.unit < 0.4 * (map.view.y1 - map.view.y0)) {
      goodFor += dt;
      if (goodFor > 0.8) resume();
    } else goodFor = 0;
  }

  const PAUSE = {
    lost: ['Where did you go?', 'Come back in front of the camera and the music starts again.'],
    close: ['Too close!', 'Step back, so you don\'t bump the screen.'],
    button: ['Paused', 'Take your time.'],
  };
  function pause(why) {
    if (screen !== 'play' || pausedFor) return;
    pausedFor = why;
    silentFor = 0;
    goodFor = 0;
    music.hold();
    $('pauseTitle').textContent = PAUSE[why][0];
    $('pauseSay').textContent = PAUSE[why][1];
    if (why !== 'button') say(why === 'lost' ? 'Come back in front of the camera' : 'Too close. Step back', true);
    show('pause');
  }
  function resume() {
    if (!game) return;
    pausedFor = '';
    music.go();
    show('play');
  }

  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.800l3.050 6.500 7.150.900-5.250 4.900 1.350 7.050L12 17.700l-6.300 3.450 1.350-7.050L1.800 9.200l7.150-.900z"/></svg>';
  const tally = (el, items) => {
    el.textContent = '';
    for (const [n, label] of items) {
      const d = document.createElement('div');
      const b = document.createElement('b');
      b.textContent = String(n);
      d.append(b, label);
      el.append(d);
    }
  };
  const plural = (n, one, many) => (n === 1 ? one : many);

  function endRound() {
    const s = game.state;
    const stars = E.stars(s);
    trip.score = s.score;
    trip.meter = s.meter;
    trip.rounds++;
    for (const k of Object.keys(trip.moves)) trip.moves[k] += s.moves[k];
    trip.ease = E.nextEase(s, trip.ease);
    const better = trip.score > (save.best[trip.speed] || 0);
    if (better) { save.best[trip.speed] = trip.score; keep(); }
    $('restTitle').textContent = stars === 3 ? 'What a quake!' : stars === 2 ? 'Fizztastic!' : stars === 1 ? 'Nice popping!' : 'Good warm-up!';
    $('restStars').innerHTML = STAR.repeat(3);
    [...$('restStars').children].forEach((el, i) => el.classList.toggle('on', i < stars));
    $('restStars').setAttribute('role', 'img');
    $('restStars').setAttribute('aria-label', `${stars} of 3 stars`);
    tally($('restTally'), [
      [s.moves.swats, plural(s.moves.swats, 'swat', 'swats')],
      [s.moves.jumps, plural(s.moves.jumps, 'jump', 'jumps')],
      [s.moves.ducks + s.moves.claps, 'ducks and claps'],
      [s.score, 'points'],
    ]);
    snd.cheer();
    const rest = E.restAfter(trip.round);
    trip.round++;
    game = null;
    fx.clear();
    restUntil = performance.now() + rest * 1000;
    restSteps = 0;
    music.play({ tune: trip.round - 2, beat: 0.84, calm: true, lead: 1.2 });
    say(rest > E.REST ? 'Great job. Time for a drink of water.' : 'Great job. Shake out your arms and breathe.', true);
    body.handsUpFor = 0;
    show('rest');
  }

  function runRest() {
    const left = Math.ceil((restUntil - performance.now()) / 1000);
    const long = E.restAfter(trip.round - 1) > E.REST;
    const text = left > 0
      ? (long ? `Get a drink of water. ${left}` : `${left > 14 ? 'Shake out your arms' : 'Slow breath in, and out'}. ${left}`)
      : 'Both hands up for the next round!';
    if ($('restSay').textContent !== text) $('restSay').textContent = text;
    // a real rest first; a grown-up can still press the button
    $('restGo').hidden = left > (long ? 25 : 12);
    if (left <= 0 && restSteps === 0) { restSteps = 1; say('Both hands up for the next round!', true); }
    if (left <= 0 && body.seen && body.handsUpFor > 0.55) nextRound();
    if (left < -90) finish(); // everyone has wandered off: turn the camera off
  }
  function nextRound() {
    hush();
    snd.go();
    if (map && M.spot(body, map.view) === 'good') startRound();
    else startCheck();
  }

  function finish() {
    closeCamera();
    music.stop();
    hush();
    pausedFor = '';
    music.go();
    game = null;
    fx.clear();
    if (!trip || !trip.rounds) { show('home'); return; }
    const m = trip.moves;
    $('doneTitle').textContent = `You played ${trip.rounds} ${plural(trip.rounds, 'round', 'rounds')}!`;
    tally($('doneTally'), [[m.swats, plural(m.swats, 'swat', 'swats')], [m.jumps, plural(m.jumps, 'jump', 'jumps')], [m.ducks, plural(m.ducks, 'duck', 'ducks')], [m.claps, plural(m.claps, 'big clap', 'big claps')]]);
    const best = save.best[trip.speed] || 0;
    $('doneSay').textContent = trip.score >= best && best > 0 ? `${trip.score} points. That's your best ${E.SPEEDS[trip.speed].name} yet!` : `${trip.score} points. Your best is ${best}.`;
    show('done');
  }

  // ---- drawing ----------------------------------------------------------------------------------
  const demo = { notes: [], beat: 0.62, from: 0 };
  (() => {
    const lanes = ['HL', 'MR', 'HR', 'ML', 'UP', 'LR', 'HL', 'HR', 'DOWN', 'ML', 'MR', 'UP'];
    lanes.forEach((lane, i) => demo.notes.push({ id: i, t: 1.4 + i * 1.24, lane, kind: lane === 'UP' ? 'jump' : lane === 'DOWN' ? 'duck' : 'hand' }));
    demo.length = 1.4 + lanes.length * 1.24 + 0.4;
  })();
  function drawHome(clock, dt) {
    const wide = W > H && window.innerWidth > 760;
    const at = wide ? 0.74 : 0.5;
    ctx.save();
    const h = wide ? H : Math.max(H * 0.36, sideTop || H * 0.6);
    A.volcano(ctx, W, h, clock, 0.4 + 0.4 * Math.sin(clock), at);
    if (!wide) { ctx.fillStyle = '#5a1c58'; ctx.fillRect(0, h - 1, W, H - h + 2); }
    const t = calm.matches ? 1.42 : clock % demo.length;
    const u = Math.min(h * 0.135, W * (wide ? 0.075 : 0.13));
    const cx = W * at, cy = h * (wide ? 0.62 : 0.6);
    for (const n of demo.notes) {
      const d = n.t - t;
      if (d < -0.02 || d > 2.2) continue;
      const go = 1 - d / 2.2;
      if (n.kind === 'hand') {
        const p = { x: cx + M.PADS[n.lane].x * u, y: cy + M.PADS[n.lane].y * u };
        const side = n.lane[1] === 'L' ? -1 : 1;
        A.pad(ctx, p.x, p.y, u * 0.4, n.lane[1], go, 0);
        A.bubble(ctx, p.x + side * d * u * 2.1, p.y - d * d * u * 0.35, u * 0.36 * Math.min(1, go * 3), n.lane[1], d < 0.5 ? 3 : n.id % 3, clock, 0);
      } else if (n.kind === 'jump') A.raft(ctx, cx, cy - 1.7 * u - d * u * 1.8, u * 0.95, clock, go);
      else A.beam(ctx, cx + d * u * 3.4, cy - 0.55 * u, u, clock, u * 2.6);
    }
    for (const n of demo.notes) if (t >= n.t && demo.last < n.t && !calm.matches) {
      const p = n.kind === 'hand' ? M.PADS[n.lane] : { x: 0, y: n.kind === 'jump' ? -1.7 : -0.55 };
      if (n.kind !== 'duck') fx.splash(cx + p.x * u, cy + p.y * u, u * 0.36, n.kind === 'hand' ? n.lane[1] : 'jump', false);
    }
    demo.last = t;
    A.dancer(ctx, D.place(D.pose(t, demo.notes, { beat: demo.beat }), cx, cy, u), u, clock);
    fx.draw(ctx, dt);
    ctx.restore();
  }

  function drawCheck(clock) {
    ctx.clearRect(0, 0, W, H);
    A.shade(ctx, W, H);
    if (map && body.seen && body.anchor) {
      const u = body.unit * map.k;
      const c = S.put(map, body.anchor);
      const good = M.spot(body, map.view) === 'good';
      for (const lane of ['HL', 'HR']) A.pad(ctx, c.x + M.PADS[lane].x * u, c.y + M.PADS[lane].y * u, u * 0.42, lane[1], good ? 1 : 0.1, 0.5 + 0.5 * Math.sin(clock * 6));
      for (const side of ['L', 'R']) {
        const hd = body.hands[side];
        if (!hd) continue;
        const q = S.put(map, hd);
        A.glove(ctx, q.x, q.y, 0, Math.max(u * 0.31, H * 0.026), side, 0);
      }
      if (good) A.chevrons(ctx, c.x, c.y - 1.75 * u, u * 0.3, -1, clock, A.C.lime);
    }
    A.foam(ctx, W, H, H * 0.93, clock, 0.2);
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
    quake = Math.max(0, quake - dt * 2.2);
    bossHit = Math.max(0, bossHit - dt * 5);
    if (map && (map.w !== W || map.h !== H)) map = null;
    if (screen === 'home' || screen === 'setup' || screen === 'load' || screen === 'done' || screen === 'oops') drawHome(clock, dt);
    else if (screen === 'check') { drawCheck(clock); runCheck(dt); }
    else if ((screen === 'play' || screen === 'pause') && game) {
      playFrame(dt);
      if (game && (screen === 'play' || screen === 'pause')) {
        ctx.clearRect(0, 0, W, H);
        A.shade(ctx, W, H);
        if (map && body.anchor) S.draw(ctx, { state: game.state, body, map, t: music.time(), clock, fx, dt: pausedFor ? 0 : dt, quake: calm.matches ? 0 : quake, bossHit, safeRight: 76 * (W / window.innerWidth) * 1.75 });
      }
    } else if (screen === 'rest') {
      ctx.clearRect(0, 0, W, H);
      A.shade(ctx, W, H);
      A.foam(ctx, W, H, H * 0.9, clock, 0.2);
      fx.draw(ctx, dt);
      runRest();
    }
  }

  /** The three little pictures on the get-ready screen. */
  function drawSteps() {
    for (const cv of document.querySelectorAll('[data-pic]')) {
      const w = cv.width = 480, h = cv.height = 300, x = cv.getContext('2d');
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ff8f5c');
      g.addColorStop(1, '#ffc56b');
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      x.fillStyle = '#a3246f';
      x.fillRect(0, h * 0.8, w, h * 0.2);
      const pose = (o) => D.pose(0.3, [], Object.assign({ beat: 0.6 }, o));
      const tablet = (px, py, s, lean) => { x.save(); x.translate(px, py); x.rotate(lean); x.fillStyle = A.C.ink; x.beginPath(); x.roundRect(-s * 0.09, -s, s * 0.18, s, s * 0.06); x.fill(); x.fillStyle = A.C.sky; x.fillRect(s * 0.05, -s * 0.92, s * 0.05, s * 0.84); x.restore(); };
      const table = (px, py, tw) => { x.fillStyle = '#5a1c58'; x.fillRect(px, py, tw, 12); x.fillRect(px + 10, py, 10, h * 0.86 - py); x.fillRect(px + tw - 20, py, 10, h * 0.86 - py); };
      if (cv.dataset.pic === 'stand') {
        table(130, 190, 220);
        x.fillStyle = A.C.berry;
        x.fillRect(168, 130, 46, 60);
        tablet(236, 190, 118, -0.16);
        x.strokeStyle = 'rgba(255,255,255,0.75)';
        x.lineWidth = 6;
        x.setLineDash([14, 14]);
        for (const a of [-0.42, 0.1]) { x.beginPath(); x.moveTo(246, 82); x.lineTo(246 + 230 * Math.cos(a), 82 + 230 * Math.sin(a)); x.stroke(); }
        x.setLineDash([]);
      } else if (cv.dataset.pic === 'space') {
        x.fillStyle = 'rgba(255,255,255,0.3)';
        x.beginPath();
        x.ellipse(w / 2, h * 0.88, 200, 30, 0, 0, 7);
        x.fill();
        x.strokeStyle = '#fff';
        x.lineWidth = 6;
        x.setLineDash([16, 12]);
        x.stroke();
        x.setLineDash([]);
        const wide = pose({});
        const stretch = D.pose(1, [{ kind: 'hand', lane: 'ML', t: 1 }, { kind: 'hand', lane: 'MR', t: 1 }], { beat: 0.6 });
        A.dancer(x, D.place(stretch || wide, w / 2, 112, 60), 60, 1);
      } else {
        table(20, 200, 100);
        tablet(84, 200, 84, -0.12);
        x.fillStyle = 'rgba(255,255,255,0.28)';
        x.beginPath();
        x.moveTo(92, 124);
        x.lineTo(w, 10);
        x.lineTo(w, 262);
        x.fill();
        A.dancer(x, D.place(pose({ handsUp: true }), 356, 116, 56), 56, 1);
        x.strokeStyle = A.C.ink;
        x.lineWidth = 7;
        x.lineCap = 'round';
        x.setLineDash([2, 18]);
        x.beginPath();
        x.moveTo(140, 278);
        x.lineTo(300, 278);
        x.stroke();
        x.setLineDash([]);
      }
    }
  }

  const SPEED_LOOK = { slow: ['#dcff8f', '#6fbf1c', 30, 'Slow and easy'], mid: ['#ffe08a', '#f08a00', 40, 'Keep moving'], fast: ['#ff9fc0', '#e01257', 50, 'Super quick'] };
  function drawSpeeds() {
    const box = $('speeds');
    box.textContent = '';
    for (const sp of Object.values(E.SPEEDS)) {
      const [a, b, s, line] = SPEED_LOOK[sp.id];
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'speed';
      el.dataset.speed = sp.id;
      el.setAttribute('role', 'radio');
      el.setAttribute('aria-checked', String(save.speed === sp.id));
      el.innerHTML = `<span class="dot"><i style="--a:${a};--b:${b};width:${s}px;height:${s}px"></i></span><b></b><small></small>`;
      el.querySelector('b').textContent = sp.name;
      el.querySelector('small').textContent = save.best[sp.id] ? `Best ${save.best[sp.id]}` : line;
      el.addEventListener('click', () => { save.speed = sp.id; keep(); for (const o of box.children) o.setAttribute('aria-checked', String(o === el)); music.start(); snd.tick(); });
      box.append(el);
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
  $('restStop').addEventListener('click', finish);
  $('restGo').addEventListener('click', nextRound);
  $('doneHome').addEventListener('click', () => show('home'));
  $('doneAgain').addEventListener('click', turnOn);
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
