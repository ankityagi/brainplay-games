/* Hand Slam: screens, camera, and the loop that ties the parts together.
   The camera stream lives only in the <video> element and is stopped as soon as play ends. */
(function () {
  'use strict';
  const { SlamTracker, SlamMoves: M, SlamEngine: E, SlamCourt: Court, SlamPlayers: P, SlamScene: S, SlamSound } = window;
  const $ = (id) => document.getElementById(id);
  const video = $('cam');
  const canvas = $('view');
  const ctx = canvas.getContext('2d');
  const BASE = new URL('vendor/', new URL(document.querySelector('script[src*="tracker.js"]').src)).href;
  const KEY = 'handslam.v1';
  const sound = SlamSound.create();
  const snd = sound.sounds;
  const fx = S.createFx();
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const RALLY = E.FOES.length; // the last choice on the title screen

  let save = { stars: {}, pick: 0, kit: 0, best: 0, ease: {}, muted: false };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* starts fresh */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window */ } };
  const open = (i) => i === 0 || i === RALLY || !!save.stars[E.FOES[i - 1].id];
  if (!(save.pick >= 0 && save.pick <= RALLY) || !open(save.pick)) save.pick = 0;
  if (!P.KITS[save.kit]) save.kit = 0;

  let screen = 'home';
  let W = 0, H = 0;
  let sharp = 1; // drops on a device that can't keep up
  let slowFor = 0;
  let L = null; // how the court sits on this screen
  let painted = { key: '' };
  let tracker = null, trackerJob = null, stream = null, wake = null;
  let trackOn = 0;
  const cam = { w: 0, h: 0 };
  let map = null;
  let body = M.createBody();
  let match = null;
  let hand = 'R';
  let J = null;
  let trail = []; // where the racquet's head has just been
  let mood = '', moodFor = 0;
  let shake = 0;
  let pausedFor = '';
  let played = 0; // matches since the camera came on
  let doneAt = 0;
  const rate = { n: 0, from: 0, fps: 0, late: 0.12 };

  // ---- small helpers ------------------------------------------------------------------------
  function size() {
    const cssW = window.innerWidth, cssH = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.2e6 / Math.max(1, cssW * cssH))) * sharp;
    W = canvas.width = Math.max(1, Math.round(cssW * dpr));
    H = canvas.height = Math.max(1, Math.round(cssH * dpr));
    L = Court.lens(W, H);
    painted = { key: '' };
  }
  /** The empty court for this place, painted once. */
  function courtOf(place) {
    const key = `${place} ${W} ${H}`;
    if (painted.key !== key) painted = { key, bg: Court.paint(W, H, place), net: Court.paintNet(W, H, place) };
    return painted;
  }
  window.addEventListener('resize', size);
  size();

  function show(name) {
    screen = name;
    for (const id of ['home', 'setup', 'load', 'check', 'done', 'oops', 'pause']) $(id).hidden = id !== name;
    $('pauseBtn').hidden = name !== 'play';
    video.classList.toggle('on', !!stream && ['check', 'back', 'play', 'pause'].includes(name));
    video.classList.toggle('mini', name === 'play' || name === 'pause');
    if (stream && cam.w) { fit(); placeVideo(); }
    if (name === 'home') { drawFoes(); demo = null; }
    if (name === 'setup') drawSteps();
    sound.soft(name !== 'home');
  }

  /** Says a line out loud, for children who can't read it from across the room. */
  let lastSaid = '', lastSaidAt = 0;
  function say(text, force) {
    if (save.muted || !window.speechSynthesis) return;
    const now = performance.now();
    if (!force && ((text === lastSaid && now - lastSaidAt < 6000) || now - lastSaidAt < 1600)) return;
    lastSaid = text;
    lastSaidAt = now;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US'; u.rate = 1.02; u.pitch = 1.1;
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
      s.src = src; s.onload = ok; s.onerror = () => no(new Error('script'));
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
        tracker = await SlamTracker.create({ base: BASE, onStep: setBar, modelSource: window.SLAM_MODEL });
        return tracker;
      })().catch((e) => { trackerJob = null; throw e; });
    }
    return trackerJob;
  }

  async function openCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('none'), { name: 'NoCameraApi' });
    // more pictures a second smear a fast hand less, so ask for them where the camera has them
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 }, frameRate: { ideal: 60, min: 15 } } })
      .catch((e) => { if (e && e.name === 'OverconstrainedError') return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user' } }); throw e; });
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

  const CAMERA_LAG = 0.07; // the picture reaches the page a moment after it was taken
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

  /** Looks at every camera picture the device has time for. */
  async function follow() {
    const me = ++trackOn;
    const eye = tracker.eye();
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
      const takenAt = performance.now() / 1000 - age;
      let pts;
      try { pts = await eye.find(video, vw, vh); bad = 0; } catch { if (++bad > 20) { oops('tracker'); return; } continue; }
      if (me !== trackOn) return;
      for (const p of pts) p.x = vw - p.x; // a mirror
      M.update(body, pts, takenAt);
      const now = performance.now();
      rate.late += (now / 1000 - takenAt - rate.late) * 0.1;
      for (const e of M.takeEvents(body)) if (screen === 'play' && match) {
        // the match runs on: say when the hand was where, not when it was noticed
        moveYou();
        E.swing(match, Object.assign({}, e, { pts: e.pts.map((p) => ({ x: p.x, y: p.y, t: match.t - (now / 1000 - p.t) })) }));
        react();
      }
      rate.n++;
      if (now - rate.from > 1000) { rate.fps = (rate.n * 1000) / (now - rate.from); rate.n = 0; rate.from = now; }
    }
  }

  const OOPS = {
    NotAllowedError: ['The camera is off', 'Hand Slam needs to see you swing. Press Try again and choose Allow. If nothing asks, open this site\'s settings in the browser, set Camera to Allow, and load the page again.'],
    NotFoundError: ['No camera here', 'This device has no camera that the browser can use. Try Hand Slam on an iPad or on a laptop with a camera.'],
    NotReadableError: ['The camera stopped', 'Another app may be using it. Close other apps that use the camera, then press Try again.'],
    NoCameraApi: ['No camera here', 'This browser can\'t use the camera on this page. Open the games site in Safari or Chrome and try again.'],
    tracker: ['Rain stopped play', 'This device could not start the part that follows your moves. Close other tabs and press Try again. An older device may not be able to run this game.'],
  };
  const SAME = { OverconstrainedError: 'NotFoundError', DevicesNotFoundError: 'NotFoundError', SecurityError: 'NotAllowedError', PermissionDeniedError: 'NotAllowedError', AbortError: 'NotReadableError', TrackStartError: 'NotReadableError' };
  function oops(name) {
    closeCamera();
    hush();
    match = null;
    const [a, b] = OOPS[SAME[name] || name] || OOPS.tracker;
    $('oopsTitle').textContent = a;
    $('oopsSay').textContent = b;
    show('oops');
  }

  async function turnOn() {
    sound.start();
    if (window.speechSynthesis && !save.muted) say('Here we go!', true); // a tap is needed once before the voice may speak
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
      if (screen === 'load') { console.warn('Hand Slam:', e); oops(e && (OOPS[e.name] || SAME[e.name]) ? e.name : 'tracker'); }
      return;
    }
    if (screen !== 'load') return;
    cam.w = video.videoWidth;
    cam.h = video.videoHeight;
    body = M.createBody();
    played = 0;
    stayAwake(true);
    startCheck();
    follow();
  }

  // ---- standing in the right spot, and choosing the racquet hand -----------------------------------
  /** How the camera picture fills the screen, and which part of it shows. */
  function fit() {
    const k = Math.max(W / cam.w, H / cam.h);
    const ox = (W - cam.w * k) / 2, oy = (H - cam.h * k) / 2;
    map = { k, ox, oy, view: { x0: -ox / k, y0: -oy / k, x1: (W - ox) / k, y1: (H - oy) / k } };
  }
  const put = (p) => ({ x: map.ox + p.x * map.k, y: map.oy + p.y * map.k });
  const palm = (k) => put({ x: body.anchor.x + body.hands[k].x * body.unit, y: body.anchor.y + body.hands[k].y * body.unit });
  // the child only has to fit the camera's picture, not the part of it that a wide screen shows
  const whole = () => ({ x0: 0, y0: 0, x1: cam.w, y1: cam.h });
  const SPOT_SAY = {
    nobody: 'Stand where the camera can see you', back: 'Take a big step back', closer: 'Come a little closer',
    left: 'Step this way ⬅', right: 'Step this way ➡', higher: 'Tip the screen back a little', lower: 'Tip the screen down a little',
    good: 'Raise your racquet hand!',
  };
  const spoken = (k) => (k === 'left' || k === 'right' ? 'Step to the middle' : SPOT_SAY[k]);
  let goodFor = 0, spotNow = 'nobody';
  function startCheck() {
    goodFor = 0;
    body.up.L = body.up.R = 0;
    show('check');
  }
  const raised = (least) => (body.seen && body.up.L > least ? 'L' : body.seen && body.up.R > least ? 'R' : '');
  function runCheck(dt) {
    spotNow = M.spot(body, whole(), cam.h);
    goodFor = spotNow === 'good' ? goodFor + dt : Math.max(0, goodFor - dt);
    const up = raised(0.6);
    if (up && goodFor > 0.3) { hand = up; hush(); snd.win(); startMatch(); return; }
    const text = SPOT_SAY[spotNow];
    say(spoken(spotNow));
    if ($('checkSay').textContent !== text) $('checkSay').textContent = text;
    $('speedNote').textContent = rate.fps ? `Following you ${Math.round(rate.fps)} times a second${rate.fps < 12 ? '. That is slow for fast swings: more light and fewer open tabs help' : ''}` : 'Getting started';
  }

  // ---- the match --------------------------------------------------------------------------------
  const foeNow = () => (save.pick === RALLY ? 'machine' : E.FOES[save.pick]);
  function startMatch() {
    const foe = foeNow();
    const id = foe === 'machine' ? 'machine' : foe.id;
    match = E.createMatch({ foe, seed: (Date.now() % 100000) + 1, hand, ease: save.ease[id] || 0 });
    J = null;
    trail = [];
    body.grip = hand;
    M.setHome(body, cam.w, cam.h);
    mood = '';
    pausedFor = '';
    fx.clear();
    nearFor = stopFor = driftFor = 0;
    sound.play(match.foe.place);
    show('play');
    say(foe === 'machine' ? 'Keep the ball going!' : `You against ${match.foe.name}, ${match.foe.kind}!`, true);
  }

  /** The player on the court goes where the child goes: left, right, forward and back. */
  function moveYou() {
    if (!body.seen || body.lostFor > 0) return;
    const p = M.place(body, cam.w, cam.h);
    E.place(match, p.x, p.y);
    match.room = M.space(body, cam.w);
  }

  const setMood = (m, secs) => { mood = m; moodFor = secs; };
  const NICE = { super: ['Super shot!', '#d9f22e'], good: ['Nice!', '#fffbe9'], weak: ['Just got it!', '#ffb41f'] };
  const spot = (at) => L.put(at.x, at.y, at.z);
  const MISS = { early: 'Too early!', late: 'Too late!', high: 'Swing higher!', low: 'Swing lower!', by: 'Just missed!', serve: 'Swing down through the ball!' };
  let whooshAt = 0, stepSaid = '';
  /** Turns what happened in the match into sounds, sparks and words. */
  function react() {
    const s = match;
    const quiet = performance.now() - whooshAt < 700; // a fidgeting hand shouldn't rattle
    const whoosh = () => { if (!quiet) { whooshAt = performance.now(); snd.whoosh(); } };
    const big = Math.min(H * 0.1, W * 0.09);
    for (const e of E.drain(s)) {
      if (e.type === 'hit') {
        const p = spot(e.at);
        snd.hit(e.grade === 'super' ? 1 : e.grade === 'good' ? 0.5 : 0.15);
        fx.ring(p.x, p.y, 0.32 * p.k, e.grade === 'super' ? '#d9f22e' : '#fff');
        fx.burst(p.x, p.y, 0.32 * p.k, ['#d9f22e', '#fff', '#ffd23f'], e.grade === 'super' ? 22 : 9);
        if (e.grade === 'super') shake = 0.8;
        if (e.stroke !== 'serve') { const [t, c] = NICE[e.grade]; fx.text(e.grade === 'good' ? S.STROKE[e.stroke] : t, p.x, p.y - 0.75 * p.k, big * (e.grade === 'super' ? 0.95 : 0.7), c, 0.8); }
      } else if (e.type === 'foeHit') snd.foeHit();
      else if (e.type === 'coming') { stepSaid = ''; snd.cue(e.high); if (e.high && s.tally.smash < 2) say('High ball! Reach up!', true); }
      else if (e.type === 'bounce') { snd.bounce(); const p = L.put(e.at.x, e.at.y, 0); fx.dust(p.x, p.y, 0.2 * p.k, '#fff'); }
      else if (e.type === 'whoosh') whoosh();
      else if (e.type === 'miss') { const t = e.step ? '' : MISS[e.why]; if (t) fx.text(t, W / 2, H * 0.6, big * 0.8, '#ffb41f', 0.9); }
      else if (e.type === 'yourServe') { if (s.tally.serves < 2) say('Your serve! Reach up and swing down!'); }
      else if (e.type === 'foeMiss') { setMood(e.gets ? 'sad' : 'wow', 2.4); }
      else if (e.type === 'point') point(e, big);
      else if (e.type === 'matchOver') { if (e.won) { snd.game(); fx.confetti(W, H, 130); setMood('sad', 9); } else setMood('happy', 9); }
    }
  }
  function point(e, big) {
    const s = match, mine = e.who === 'you';
    if (mine) { snd.win(); if (e.why === 'winner') fx.confetti(W, H, 24); } else { snd.lose(); setMood('happy', 2.4); }
    if (s.mode === 'rally') {
      fx.text(e.lives > 0 ? `${e.lives} ${e.lives === 1 ? 'ball' : 'balls'} left` : `${s.hits} in the rally!`, W / 2, H * 0.52, big * 1.15, '#fffbe9', 2);
      say(e.lives > 0 ? `${e.lives} ${e.lives === 1 ? 'ball' : 'balls'} left` : `${s.hits} hits!`, true);
      return;
    }
    const head = e.match ? (mine ? 'You win!' : `${s.foe.name} wins`) : e.game ? (mine ? 'Your game!' : `${s.foe.name}'s game`) : mine ? (e.why === 'winner' ? 'Winner!' : `${s.foe.name} missed!`) : 'So close!';
    fx.text(head, W / 2, H * 0.5, big * 1.35, mine ? '#d9f22e' : '#ffb41f', 2.2);
    const call = e.game ? '' : E.call(s);
    if (call) fx.text(call, W / 2, H * 0.64, big * 0.8, '#fffbe9', 2.2);
    say(call ? `${mine ? 'Point!' : ''} ${call}` : head, true);
  }

  const STEP_SAY = { left: 'Step left!', right: 'Step right!', closer: 'Step closer!', back: 'Step back!' };
  let nearFor = 0, stopFor = 0, driftFor = 0;
  function playFrame(dt) {
    match.wait = Math.min(0.6, Math.max(0.2, rate.late + 0.06 + 2 / Math.max(8, rate.fps || 24)));
    moveYou();
    E.tick(match, dt);
    react();
    if (match.phase === 'point' || match.phase === 'ready' || match.phase === 'serve') M.settle(body, cam.w, cam.h, dt);
    const step = E.stepTo(match);
    if (step && !stepSaid && match.t - match.coming.t0 > 0.3) { stepSaid = step; if (played < 2) say(STEP_SAY[step], true); }
    if (match.over) { endMatch(); return; }
    const near = M.tooNear(body, cam.h);
    nearFor = near ? nearFor + dt : Math.max(0, nearFor - dt * 2);
    match.near = near > 0;
    stopFor = near === 2 ? stopFor + dt : 0;
    if (stopFor > 0.45) { stepBack(); return; }
    if (nearFor > 0.4 && nearFor - dt <= 0.4) { snd.warn(); say('Step back'); }
    driftFor = !near && M.leaving(body, whole()) ? driftFor + dt : 0;
    if (body.lostFor > 2.2 || performance.now() / 1000 - (body.lastT || 0) > 4) pause('lost');
  }

  /** Too close: the ball stops, and the big picture shows where to walk back to. */
  let backFor = 0, backOk = 0;
  function stepBack() {
    pausedFor = 'close';
    backFor = backOk = 0;
    snd.warn();
    say('Too close! Walk back into the shape', true);
    show('back');
  }
  const farEnough = () => body.seen && body.lostFor === 0 && body.size < M.NEAR.start * cam.h;
  function runBack(dt) {
    backFor += dt;
    backOk = farEnough() ? backOk + dt : 0;
    if (backOk > 0.9) resume();
    else if (backFor > 6) { backFor = 0; say('Walk back into the shape'); }
  }

  const PAUSE = { lost: ['Where did you go?', 'Come back in front of the camera and the match goes on.'], button: ['Paused', 'Take your time.'] };
  function pause(why) {
    if (screen !== 'play' && screen !== 'back') return;
    pausedFor = why;
    goodFor = 0;
    hush();
    [$('pauseTitle').textContent, $('pauseSay').textContent] = PAUSE[why];
    if (why === 'lost') say('Come back in front of the camera', true);
    show('pause');
  }
  function resume() {
    if (!match) return;
    pausedFor = '';
    nearFor = stopFor = 0;
    hush();
    // a ball in the air when play stopped is played again
    if (match.phase === 'in' || match.phase === 'out' || match.phase === 'foeServe') E.replay(match);
    show('play');
  }

  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.800l3.050 6.500 7.150.9-5.250 4.900 1.350 7.050L12 17.700l-6.300 3.450 1.350-7.050L1.800 9.200l7.150-.9z"/></svg>';
  const plural = (n, one, many) => (n === 1 ? one : many);
  let nextPick = 0;
  function endMatch() {
    const s = match, stars = E.stars(s), rally = s.mode === 'rally';
    const id = rally ? 'machine' : s.foe.id;
    played++;
    let title, nextSay;
    nextPick = save.pick;
    if (rally) {
      const record = s.hits > save.best;
      if (record) save.best = s.hits;
      title = record && s.hits > 5 ? `New record: ${s.hits}!` : `${s.hits} ${plural(s.hits, 'hit', 'hits')} in the rally`;
      nextSay = 'rally again';
    } else {
      const first = !save.stars[id];
      if (s.won) save.stars[id] = Math.max(save.stars[id] || 0, stars);
      save.ease[id] = E.nextEase(s, save.ease[id] || 0);
      const champion = s.won && save.pick === RALLY - 1;
      title = s.won ? (champion ? 'You are the champion!' : `You beat ${s.foe.name}!`) : `${s.foe.name} wins this time`;
      if (s.won && !champion) nextPick = save.pick + 1;
      nextSay = s.won && !champion ? `play ${E.FOES[nextPick].name}, ${E.FOES[nextPick].kind}` : s.won ? 'play again' : `play ${s.foe.name} again`;
      if (first && champion) save.champion = true;
    }
    keep();
    $('doneTitle').textContent = title;
    $('doneStars').innerHTML = STAR.repeat(3);
    [...$('doneStars').children].forEach((el, i) => el.classList.toggle('on', i < stars));
    $('doneStars').setAttribute('role', 'img');
    $('doneStars').setAttribute('aria-label', `${stars} of 3 stars`);
    $('doneStars').hidden = !rally && !s.won;
    const t = s.tally, box = $('doneTally');
    box.textContent = '';
    for (const [n, label] of [[t.hits + t.serves, plural(t.hits + t.serves, 'ball hit', 'balls hit')], [s.supers, plural(s.supers, 'super shot', 'super shots')], [t.longest, 'longest rally'], rally ? [save.best, 'best ever'] : [t.back + t.smash, 'backhands and smashes']]) {
      const d = document.createElement('div'), b = document.createElement('b');
      b.textContent = String(n);
      d.append(b, label);
      box.append(d);
    }
    $('doneGo').textContent = rally ? 'Again' : s.won && nextPick !== save.pick ? `Play ${E.FOES[nextPick].name}` : 'Play again';
    doneSay = nextSay;
    doneAt = performance.now();
    body.up.L = body.up.R = 0;
    lastDone = -1;
    show('done');
    say(`${title} ${played % 3 === 0 ? 'Time for a drink of water.' : ''}`, true);
  }
  let doneSay = '', lastDone = -1;
  /** A short breather, then a raised hand starts the next match, so nobody has to walk to the screen. */
  function runDone() {
    const rest = played % 3 === 0 ? 30 : 8;
    const left = Math.ceil(rest - (performance.now() - doneAt) / 1000);
    const text = left > 0 ? (rest > 10 ? `Get a drink of water. ${left}` : `Shake out your arm. ${left}`) : `Raise your racquet hand to ${doneSay}!`;
    if ($('doneSay').textContent !== text) $('doneSay').textContent = text;
    if (left <= 0 && lastDone !== 0) { lastDone = 0; say(text, true); body.up.L = body.up.R = 0; }
    if (left <= 0 && stream && raised(0.6)) goNext();
    if (left < -120) leave(); // everyone has wandered off: turn the camera off
  }
  function goNext() {
    save.pick = nextPick;
    keep();
    if (!stream) { turnOn(); return; }
    const up = raised(0.3);
    if (up && M.spot(body, whole(), cam.h) === 'good') { hand = up; hush(); startMatch(); } else startCheck();
  }
  function leave() {
    if (nextPick !== save.pick && screen === 'done') { save.pick = nextPick; keep(); }
    closeCamera();
    hush();
    match = null;
    pausedFor = '';
    fx.clear();
    sound.play(E.FOES[0].place);
    show('home');
  }

  // ---- drawing ----------------------------------------------------------------------------------
  /** Behind the menus, a player who never misses rallies with whoever is chosen. */
  let demo = null;
  function drawDemo(clock, dt) {
    const foe = foeNow();
    const id = foe === 'machine' ? 'machine' : foe.id;
    if (!demo || demo.id !== id) {
      demo = { id, s: E.createMatch({ foe: Object.assign({}, foe === 'machine' ? E.MACHINE : foe, { slip: 0, run: 9, reach: 9, lob: 0 }), seed: 11, hand: 'R' }), J: null, swing: null, x: 0, y: E.YOU.home, n: 0 };
      demo.s.server = 'foe';
      demo.s.until = 0.4;
    }
    const s = demo.s;
    // steps to every ball and swings when it is there
    const c = s.coming, go = c ? c.stand : { x: s.you.x * 0.5, y: E.YOU.home }, walk = 1 - Math.exp(-dt / 0.22);
    demo.x += (go.x - demo.x) * walk;
    demo.y += (go.y - demo.y) * walk;
    E.place(s, demo.x / E.YOU.step, (demo.y - E.YOU.home) / E.YOU.stride);
    if (!calm.matches || s.t < 2.6) E.tick(s, dt);
    if (s.phase === 'in' && s.t >= s.coming.tHit) {
      const q = E.ballAt(s.ball, s.t), at = { x: (q.x - s.you.x) / E.YOU.torso, y: (E.YOU.shoulder - q.z) / E.YOU.torso }, way = -Math.sign(at.x) || -1;
      const from = { x: at.x - way * 0.6, y: at.y }, to = { x: at.x + way * 0.5 * (1 + Math.sin(s.shots * 2.4)), y: at.y };
      E.swing(s, { id: ++demo.n, speed: 10, done: true, pts: [{ t: s.t - 0.06, x: from.x, y: from.y }, { t: s.t, x: to.x, y: to.y }] });
    }
    s.shots = Math.min(s.shots, 6);
    for (const e of E.drain(s)) if (e.type === 'hit') { const side = Math.sign(e.at.x - s.you.x) || 1; demo.swing = { t: 0, stroke: e.stroke, side, from: { x: side, y: 0.2 } }; }
    demo.J = S.joints(null, 'R', clock, dt, demo.J);
    const sw = demo.swing;
    if (sw) { sw.t += dt; sw.k = sw.t / 0.42; if (sw.k > 1) demo.swing = null; }
    const { bg, net } = courtOf(s.foe.place);
    S.draw(ctx, { L, bg, net, s, hand: 'R', kit: P.KITS[save.kit], clock, dt, fx, J: demo.J, swing: demo.swing, hud: false, shake: 0 });
  }

  function drawMatch(clock, dt) {
    const s = match;
    const { bg, net } = courtOf(s.foe.place);
    J = S.joints(body, hand, clock, dt, J);
    const h = J[hand === 'R' ? 'hR' : 'hL'], way = M.pointing(h, hand), far = 0.5 / P.T;
    if (dt > 0) trail.push({ x: h.x + way.x * far, y: h.y + way.y * far, t: clock });
    while (trail.length && clock - trail[0].t > 0.22) trail.shift();
    S.draw(ctx, {
      L, bg, net, s, hand, kit: P.KITS[save.kit], clock, dt: pausedFor ? 0 : dt, fx, J, trail, mood, shake: calm.matches ? 0 : shake,
      near: nearFor > 0.4, drift: driftFor > 1 ? M.leaving(body, whole()) : '',
    });
  }

  /** The dashed shape to stand in, and the racquet in the hand that goes up. */
  function drawMirror(clock) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(18,38,47,.28)';
    ctx.fillRect(0, 0, W, H);
    if (!map) return;
    const ok = screen === 'check' ? spotNow === 'good' : farEnough();
    const seen = body.seen && body.anchor;
    const u = ok && seen ? body.unit * map.k : Math.min(0.21 * cam.h * map.k, W / 4);
    const at = ok && seen ? put(body.anchor) : { x: W / 2, y: H * 0.36 };
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.lineWidth = Math.max(5, H * 0.011);
    ctx.lineCap = 'round';
    ctx.setLineDash([H * 0.028, H * 0.026]);
    ctx.lineDashOffset = calm.matches ? 0 : -clock * H * 0.04;
    ctx.strokeStyle = ok ? S.C.LIME : '#fff';
    ctx.beginPath(); ctx.arc(0, -0.62 * u, 0.42 * u, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-0.3 * u, -0.32 * u); ctx.bezierCurveTo(-0.85 * u, -0.1 * u, -0.8 * u, 0.6 * u, -0.55 * u, 1.15 * u); ctx.lineTo(-0.5 * u, 2.5 * u); ctx.moveTo(0.3 * u, -0.32 * u); ctx.bezierCurveTo(0.85 * u, -0.1 * u, 0.8 * u, 0.6 * u, 0.55 * u, 1.15 * u); ctx.lineTo(0.5 * u, 2.5 * u); ctx.stroke();
    ctx.restore();
    if (seen) for (const k of ['L', 'R']) {
      const h = body.hands[k];
      if (!h.seen) continue;
      const p = palm(k), up = body.up[k] > 0.05;
      if (up && screen === 'check') P.racquet(ctx, p.x, p.y, -Math.PI / 2 + (k === 'R' ? 0.2 : -0.2), body.unit * map.k * 1.35, S.C.LIME);
      else Court.blob(ctx, p.x, p.y, u * 0.12, u * 0.12, S.C.LIME);
    }
    if (screen === 'back') S.words(ctx, ok ? 'Great, stay there!' : 'Too close! Walk back', W / 2, H * 0.86, Math.min(H * 0.13, W * 0.1), ok ? S.C.LIME : '#fff', { max: W * 0.92 });
  }

  /** Puts the camera picture under the drawing (large), or in the corner (small), always as a mirror. */
  function placeVideo() {
    const d = W / window.innerWidth;
    if (cam.shownW !== cam.w || cam.shownH !== cam.h) {
      cam.shownW = cam.w; cam.shownH = cam.h;
      video.style.width = `${cam.w}px`;
      video.style.height = `${cam.h}px`;
    }
    let k, ox, oy;
    if (video.classList.contains('mini')) {
      k = Math.min((window.innerHeight * 0.2) / cam.h, (window.innerWidth * 0.2) / cam.w);
      ox = 14; oy = 14;
      video.style.borderRadius = `${16 / k}px`;
      video.style.outlineWidth = `${3 / k}px`;
    } else { k = map.k / d; ox = map.ox / d; oy = map.oy / d; video.style.borderRadius = '0'; }
    video.style.transform = `translate(${(ox + cam.w * k).toFixed(1)}px, ${oy.toFixed(1)}px) scale(${(-k).toFixed(4)}, ${k.toFixed(4)})`;
    canvas.style.zIndex = screen === 'check' || screen === 'back' ? 1 : 0;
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
    shake = Math.max(0, shake - dt * 3);
    if (moodFor > 0 && (moodFor -= dt) <= 0) mood = '';
    if (stream && cam.w) { fit(); placeVideo(); }
    if (screen === 'check') { runCheck(dt); if (screen === 'check') drawMirror(clock); } else if (screen === 'back') { runBack(dt); if (screen === 'back') drawMirror(clock); } else if ((screen === 'play' || screen === 'pause' || screen === 'done') && match) {
      if (screen === 'play') playFrame(dt);
      else if (screen === 'pause' && pausedFor === 'lost') { goodFor = farEnough() ? goodFor + dt : 0; if (goodFor > 0.8) resume(); } else if (screen === 'done') runDone();
      if (match) drawMatch(clock, screen === 'pause' ? 0 : dt);
    } else drawDemo(clock, dt);
  }

  // ---- the title and get-ready screens ------------------------------------------------------------
  function drawFoes() {
    const box = $('foes');
    box.textContent = '';
    [...E.FOES, E.MACHINE].forEach((foe, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'foe';
      el.dataset.foe = foe.id;
      el.setAttribute('role', 'radio');
      el.setAttribute('aria-checked', String(save.pick === i));
      el.disabled = !open(i);
      const cv = document.createElement('canvas'), x = cv.getContext('2d'), n = 240;
      cv.width = cv.height = n;
      const c = Court.PLACES[foe.place];
      x.fillStyle = c.sky[1]; x.fillRect(0, 0, n, n);
      x.fillStyle = c.inner; x.fillRect(0, n * 0.7, n, n * 0.3);
      P.foe(x, foe.id, n / 2, n * 0.92, n * 0.3, { clock: 1.1, run: 0, swing: 0, side: 1, mood: save.stars[foe.id] ? 'sad' : '', look: { x: 0, y: 0.3 } });
      const b = document.createElement('b'), sm = document.createElement('small');
      b.textContent = i === RALLY ? 'Rally' : foe.name;
      if (i === RALLY) sm.textContent = save.best ? `Best ${save.best}` : 'Keep it going';
      else if (el.disabled) sm.textContent = `Beat ${E.FOES[i - 1].name} first`;
      else if (save.stars[foe.id]) { sm.className = 'mini-stars'; sm.textContent = '★'.repeat(save.stars[foe.id]); sm.setAttribute('aria-label', `${save.stars[foe.id]} stars`); } else sm.textContent = foe.kind;
      el.append(cv, b, sm);
      el.addEventListener('click', () => { save.pick = i; keep(); sound.start(); snd.tap(); sound.play(foe.place); for (const o of box.children) o.setAttribute('aria-checked', String(o === el)); });
      box.append(el);
    });
    const kits = $('kits');
    kits.textContent = '';
    P.KITS.forEach((k, i) => {
      const el = document.createElement('button');
      el.type = 'button'; el.className = 'kit';
      el.style.setProperty('--c', k.shirt);
      el.setAttribute('role', 'radio');
      el.setAttribute('aria-label', k.name);
      el.setAttribute('aria-checked', String(save.kit === i));
      el.addEventListener('click', () => { save.kit = i; keep(); sound.start(); snd.tap(); for (const o of kits.children) o.setAttribute('aria-checked', String(o === el)); });
      kits.append(el);
    });
  }

  /** The three little pictures on the get-ready screen. */
  function drawSteps() {
    const kit = P.KITS[save.kit];
    for (const cv of document.querySelectorAll('[data-pic]')) {
      const w = cv.width = 480, h = cv.height = 300, x = cv.getContext('2d');
      x.fillStyle = '#9adbe0'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#2b776e'; x.fillRect(0, h * 0.72, w, h * 0.28);
      const wide = P.readyPose(0, 'R');
      if (cv.dataset.pic === 'space') {
        x.strokeStyle = S.C.LIME; x.lineWidth = 7; x.setLineDash([16, 12]);
        x.beginPath(); x.ellipse(w / 2, h * 0.9, 205, 27, 0, 0, 7); x.stroke(); x.setLineDash([]);
        Object.assign(wide, { eL: { x: -0.95, y: 0.02 }, eR: { x: 0.95, y: 0.02 }, hL: { x: -1.5, y: 0 }, hR: { x: 1.5, y: 0 } });
        P.hero(x, w / 2, h * 0.92, 160, wide, { kit, clock: 0, run: 0, hand: '' });
      } else if (cv.dataset.pic === 'back') {
        Court.box(x, 26, 40, 132, 84, 8, S.C.INK); Court.box(x, 34, 48, 116, 68, 4, '#4fb0e8');
        Court.box(x, 20, 190, 130, 12, 4, '#7a5a3c'); Court.box(x, 32, 200, 10, 70, 2, '#7a5a3c'); Court.box(x, 128, 200, 10, 70, 2, '#7a5a3c');
        x.save(); x.translate(96, 190); x.rotate(-0.12); Court.box(x, -6, -52, 12, 52, 4, S.C.INK); x.restore();
        x.fillStyle = 'rgba(255,255,255,.32)'; x.beginPath(); x.moveTo(104, 150); x.lineTo(w, 30); x.lineTo(w, 290); x.fill();
        P.hero(x, 372, h * 0.93, 142, P.readyPose(0, 'R'), { kit, clock: 0, run: 0, hand: '' });
        x.strokeStyle = S.C.LIME; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); x.moveTo(322, 288); x.lineTo(422, 288); x.stroke();
        x.strokeStyle = '#fff'; x.lineWidth = 7; x.setLineDash([2, 18]); x.beginPath(); x.moveTo(160, 282); x.lineTo(300, 282); x.stroke(); x.setLineDash([]);
      } else {
        const p = P.swingPose(P.readyPose(0, 'R'), 'R', 'fore', 1, 0.12, { x: 1.1, y: 0.1 });
        P.hero(x, 180, h * 0.95, 165, p.J, { kit, clock: 0, run: 0, hand: 'R', ang: p.ang });
        x.strokeStyle = '#fff'; x.lineWidth = 8; x.beginPath(); x.arc(352, 128, 42, 0, 7); x.stroke();
        P.ball(x, 352, 128, 19, 0.4);
        x.strokeStyle = S.C.INK; x.lineWidth = 9; x.lineCap = 'round'; x.lineJoin = 'round';
        x.beginPath(); x.moveTo(440, 62); x.quadraticCurveTo(352, 14, 262, 52); x.stroke(); x.beginPath(); x.moveTo(288, 26); x.lineTo(260, 53); x.lineTo(296, 68); x.stroke();
      }
    }
  }

  function setMuted(v) {
    save.muted = v;
    keep();
    sound.mute(v);
    if (v) hush();
    $('soundWaves').setAttribute('d', v ? 'M16 9.500l5 5M21 9.500l-5 5' : 'M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.500a8 8 0 0 1 0 11');
    $('soundBtn').setAttribute('aria-label', v ? 'Sound off' : 'Sound on');
  }

  $('playBtn').addEventListener('click', () => { sound.start(); snd.tap(); show('setup'); getTracker().catch(() => {}); });
  $('setupBack').addEventListener('click', () => show('home'));
  $('camBtn').addEventListener('click', turnOn);
  $('loadBack').addEventListener('click', leave);
  $('checkBack').addEventListener('click', leave);
  $('doneHome').addEventListener('click', leave);
  $('doneGo').addEventListener('click', goNext);
  $('oopsBack').addEventListener('click', () => show('home'));
  $('oopsAgain').addEventListener('click', turnOn);
  $('pauseBtn').addEventListener('click', () => pause('button'));
  $('pauseGo').addEventListener('click', resume);
  $('pauseStop').addEventListener('click', leave);
  $('soundBtn').addEventListener('click', () => { sound.start(); setMuted(!save.muted); });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { if (screen === 'play') pause('button'); else if (screen === 'pause') resume(); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { pause('button'); sound.hold(); hush(); } else { sound.go(); if (stream) stayAwake(true); }
  });
  window.addEventListener('pagehide', closeCamera);

  setMuted(!!save.muted);
  show('home');
  requestAnimationFrame(frame);
})();
