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
  let two = false; // one child or two
  let kids = []; // the children playing: body, bubbles, score and place on the screen
  const cam = { w: 0, h: 0 };
  let map = null;
  let game = null; // the round being played
  let trip = null; // everything since Play: rounds, moves, ease
  let pausedFor = '';
  let restUntil = 0;
  let restSteps = 0;
  let quake = 0;
  let silentFor = 0;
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
    placeKids();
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

  /** Looks at every camera picture the device has time for, once for each child. */
  async function follow() {
    const me = ++trackOn;
    for (const kid of kids) kid.eye.forget();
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
      for (const kid of kids) {
        // the second child is looked for after the first, in a newer picture, so each has a time of their own
        const seenAt = performance.now();
        const songAt = music.time() - age;
        let pts;
        try {
          // each child is looked for in their own half only, so the two can't be mixed up.
          // The picture is a mirror: the left of the screen is the right of the camera's picture.
          pts = kids.length > 1
            ? await kid.eye.find(video, vw, vh, kid.index ? 0 : vw / 2, kid.index ? vw / 2 : vw)
            : await kid.eye.find(video, vw, vh);
          bad = 0;
        } catch (e) {
          if (++bad > 20) { oops('tracker'); return; }
          continue;
        }
        if (me !== trackOn) return;
        for (const p of pts) p.x = vw - p.x;
        kid.body.fence = two ? { x0: kid.index ? vw / 2 : 0, x1: kid.index ? vw : vw / 2 } : null;
        M.update(kid.body, pts, seenAt / 1000);
        const events = M.takeEvents(kid.body);
        if (screen === 'play' && game) {
          E.sense(kid.state, kid.body, events, songAt);
          react(kid);
        }
      }
      rate.n++;
      if (startAt - rate.from > 1000) { rate.fps = (rate.n * 1000) / (startAt - rate.from); rate.n = 0; rate.from = startAt; }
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

  const NAMES = ['Cherry', 'Blueberry'];
  const KINDS = ['L', 'R'];
  function makeKids() {
    kids = (two ? [0, 1] : [0]).map((index) => ({
      index, name: two ? NAMES[index] : '', kind: two ? KINDS[index] : '', eye: tracker.eye(), body: M.createBody(), state: null,
      box: { x0: 0, x1: W }, score: 0, meter: 0, wins: 0, moves: { swats: 0, jumps: 0, ducks: 0, claps: 0 },
      near: 0, came: true, nearFor: 0, stopFor: 0, drift: '', driftFor: 0, goodFor: 0, bossHit: 0, popStep: index * 3, cued: new Set(),
    }));
    placeKids();
  }
  function placeKids() {
    for (const kid of kids) kid.box = two ? { x0: (kid.index * W) / 2, x1: ((kid.index + 1) * W) / 2 } : { x0: 0, x1: W };
  }
  /** The part of the camera picture that belongs to a child, with no zoom. */
  function viewOf(kid) {
    const v = Object.assign({}, S.fit(cam.w, cam.h, W, H).view);
    // on a wide screen the picture moves up and down with the children
    if (map && map.vh === cam.h && (screen === 'check' || screen === 'back')) { v.y0 = map.view.y0; v.y1 = map.view.y1; }
    if (!two) return v;
    return kid.index ? { x0: cam.w / 2, y0: v.y0, x1: v.x1, y1: v.y1 } : { x0: v.x0, y0: v.y0, x1: cam.w / 2, y1: v.y1 };
  }
  /** The height that nearness is measured against: two children have half the width each, so they stand further back. */
  const tall = () => cam.h * (two ? 0.8 : 1);
  // two players get more air above their heads, so that both have room to jump
  const spotOf = (kid) => M.spot(kid.body, viewOf(kid), tall(), two ? 1.55 : 1.3);

  async function turnOn() {
    music.start();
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
      if (screen === 'load') { console.warn('Fizzquake:', e); oops((e && e.name && OOPS[e.name] ? e.name : e && /Error$/.test(e.name || '') && e.name !== 'Error' && e.name !== 'TypeError' ? e.name : 'tracker')); }
      return;
    }
    if (screen !== 'load') return;
    video.classList.add('on');
    cam.w = video.videoWidth;
    cam.h = video.videoHeight;
    trip = { speed: save.speed, seed: (Date.now() % 100000) + 1, round: 1, ease: 0, rounds: 0 };
    makeKids();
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
  let apart = null; // how the two children's sizes compare, while they still differ
  let triedAt = 0;
  let tried = 0; // how long they have been trying to match
  let matched = false;
  const PATIENCE = 14;
  /** Do both children look the same size? In a small room they may not manage: after a while it is good enough. */
  function sameSize() {
    const now = performance.now() / 1000;
    const lv = M.level(kids[0].body, kids[1].body, tall(), matched);
    matched = lv.ok;
    if (!lv.ok) tried += Math.min(1, now - triedAt);
    triedAt = now;
    apart = lv.ok || tried > PATIENCE ? null : lv;
    return !apart;
  }
  function startCheck() {
    apart = null;
    tried = 0;
    triedAt = performance.now() / 1000;
    matched = false;
    for (const kid of kids) { kid.goodFor = 0; kid.came = true; kid.body.handsUpFor = 0; }
    music.play({ tune: 0, beat: 0.8, calm: true });
    show('check');
  }
  function runCheck(dt) {
    let text = '';
    if (two && cam.h >= cam.w) {
      text = 'Turn the screen on its side for two players';
      say(text);
    } else {
      let ready = 0;
      for (const kid of kids) kid.spot = spotOf(kid);
      // stepping back also gets a taller child's head into the picture, so sizes come before tipping the screen
      const placed = (kid) => kid.spot === 'good' || kid.spot === 'higher' || kid.spot === 'lower';
      if (!two || !kids.every(placed)) apart = null;
      else if (!sameSize()) kids[apart.who].spot = `match ${apart.way}`;
      for (const kid of kids) {
        const good = kid.spot === 'good';
        // small wobbles out of the good spot are forgiven once the hands are up
        if (kid.body.handsUpFor > 0.55 && (good || kid.goodFor > 0.4)) ready++;
        kid.goodFor = good ? kid.goodFor + dt : Math.max(0, kid.goodFor - dt);
      }
      if (ready === kids.length) { hush(); snd.go(); startRound(); return; }
      const lost = kids.find((kid) => kid.spot !== 'good');
      if (two && lost && apart) {
        const other = kids[1 - lost.index].name;
        text = apart.way === 'back' ? `${lost.name}: step back until you look as tall as ${other}` : `${lost.name}: come closer until you look as tall as ${other}`;
        say(text.replace(':', ','));
      } else if (two && lost) {
        text = lost.spot === 'nobody' ? `${lost.name}, stand on ${lost.index ? 'the right' : 'the left'}` : `${lost.name}: ${SPOT_SAY[lost.spot].toLowerCase()}`;
        say(lost.spot === 'nobody' ? text : `${lost.name}, ${spoken(lost.spot)}`);
      } else {
        text = lost ? SPOT_SAY[lost.spot] : two ? 'Everybody, both hands up!' : SPOT_SAY.good;
        say(lost ? spoken(lost.spot) : text);
      }
    }
    if ($('checkSay').textContent !== text) $('checkSay').textContent = text;
    $('speedNote').textContent = rate.fps ? `Following you ${Math.round(rate.fps)} times a second${rate.fps < 12 ? '. That is slow here: try Small Fizz' : ''}` : 'Getting started';
  }

  // ---- rounds -----------------------------------------------------------------------------------
  function startRound() {
    for (const kid of kids) {
      kid.state = E.createState(trip.speed, trip.round, trip.seed, trip.ease, { score: kid.score, meter: kid.meter }, two);
      kid.cued.clear();
      kid.near = kid.nearFor = kid.stopFor = kid.driftFor = 0;
      kid.drift = '';
    }
    const { chart } = kids[0].state;
    game = { chart };
    fx.clear();
    pausedFor = '';
    music.play({ tune: trip.round - 1, beat: chart.beat, countIn: E.COUNT_IN, bossBeat: Math.round(chart.bossFrom / chart.beat), lead: 0.4 });
    show('play');
    if (trip.round === 1) say('Pop the bubbles, but don\'t touch the bombs!', true);
    else if (trip.round === 2) say('Watch out for knives! They take your glove.', true);
  }

  const RATING = { super: ['Super!', '#a9ee3b'], great: ['Great!', '#fff'], pop: ['Pop!', '#fff4da'], soft: ['Swat it!', '#ffb41f'], clap: ['Pop!', '#fff4da'] };
  /** Turns what the rules decided for one child into splashes and sounds. */
  function react(kid) {
    const s = kid.state, body = kid.body;
    if (!map || !body.anchor) { E.drain(s); return; }
    const u = body.unit * map.k;
    const w = kid.box.x1 - kid.box.x0, cx = (kid.box.x0 + kid.box.x1) / 2;
    const boss = S.bossAt(map, body, kid.box, S.heights(map, kids.map((k) => k.body)));
    const padOf = (n) => S.put(map, M.padAt(body, n.lane));
    for (const e of E.drain(s)) {
      if (e.type === 'pop' || e.type === 'miss') {
        const n = e.note;
        const at = S.put(map, n.kind === 'hand' ? M.padAt(body, n.lane) : { x: body.anchor.x, y: body.anchor.y - (n.kind === 'jump' ? 1.55 : 0.6) * body.unit });
        at.y = Math.max(at.y, H * 0.12);
        if (e.type === 'miss') { fx.dud(at.x, at.y, u * 0.36); snd.miss(); continue; }
        const big = n.kind !== 'hand';
        fx.splash(at.x, at.y, u * (big ? 0.5 : 0.38), big ? n.kind : kid.kind || n.lane[1], big);
        const [word, color] = RATING[e.rating];
        fx.text(word, at.x, at.y - u * 0.3, u * 0.36, color);
        if (e.rating === 'soft') snd.soft();
        else snd.pop(kid.popStep++, big || e.rating === 'super');
        if (big) quake = Math.max(quake, 0.7);
        if (e.combo > 0 && e.combo % 10 === 0 && e.rating !== 'soft') { fx.text(`${e.combo} in a row!`, cx, H * 0.6, Math.min(H * 0.075, w * 0.1), '#a9ee3b', 1.2); fx.confetti(W, H, 24); }
      } else if (e.type === 'bomb') {
        const at = padOf(e.note);
        quake = Math.max(quake, 0.8);
        snd.boom();
        fx.splash(at.x, at.y, u * 0.6, 'boss', true);
        fx.text(e.points ? `-${e.points}` : 'Boom!', at.x, Math.max(at.y - u * 0.2, H * 0.12), Math.max(u * 0.62, H * 0.085), '#ff5a36', 1.5);
      } else if (e.type === 'cut') {
        const at = padOf(e.note), way = e.hand === 'L' ? -1 : 1;
        snd.snip();
        fx.fling(at.x, at.y, Math.max(u * 0.31, H * 0.034), e.hand, kid.kind, way);
        fx.text('Glove gone!', cx, H * 0.6, Math.min(H * 0.1, w * 0.13), '#ff5a36', 1.6);
        say(two ? `${kid.name}, use your other hand!` : 'Use your other hand!', true);
      } else if (e.type === 'cleared') {
        const at = padOf(e.note);
        fx.splash(at.x, at.y, u * 0.38, 'dud', false);
      } else if (e.type === 'handBack') {
        const hd = body.hands[e.hand];
        snd.gloveBack();
        if (hd) { const at = S.put(map, hd); fx.splash(at.x, at.y, u * 0.36, kid.kind || e.hand, false); fx.text('Got it back!', at.x, at.y - u * 0.4, Math.max(u * 0.32, H * 0.05), '#a9ee3b', 1); }
      } else if (e.type === 'meterFull') { snd.full(); say(two ? `${kid.name}, big clap!` : 'Big clap!'); }
      else if (e.type === 'bigClap') { quake = 1; snd.quake(); fx.confetti(W, H, 70); fx.text('FIZZQUAKE!', cx, H * 0.42, Math.min(H * 0.16, w * 0.13), '#ffb41f', 1.3); }
      else if (e.type === 'bossIn') { snd.bossIn(); quake = 0.6; }
      else if (e.type === 'bossHit') { kid.bossHit = 1; snd.bossHit(); fx.splash(boss.x + (Math.random() - 0.5) * boss.r * 1.6, boss.y + (Math.random() - 0.5) * boss.r * 1.6, H * 0.04, 'boss', false); }
      else if (e.type === 'bossPop') { quake = 1; snd.quake(); snd.cheer(); fx.splash(boss.x, boss.y, boss.r, 'boss', true); fx.confetti(W, H, 120); fx.text('Popped!', cx, H * 0.4, Math.min(H * 0.15, w * 0.17), '#fff', 1.6); }
    }
  }

  function playFrame(dt) {
    const t = music.time();
    for (const kid of kids) {
      E.tick(kid.state, t);
      react(kid);
    }
    if (kids.every((kid) => kid.state.over)) { endRound(); return; }
    for (const kid of kids) {
      for (const n of kid.state.notes) {
        if (n.kind === 'hand' || E.isTrap(n) || n.state !== 'wait' || kids[0].cued.has(n.id) || n.t - t > game.chart.beat) continue;
        kids[0].cued.add(n.id);
        if (n.kind === 'jump') snd.jumpCue();
        else snd.duckCue();
      }
    }
    // a phone call or another app can take the sound away, and the clock with it
    silentFor = music.running() ? 0 : silentFor + dt;
    if (silentFor > 1.5) { pause('button'); return; }
    for (const kid of kids) {
      const near = M.tooNear(kid.body, tall());
      kid.nearFor = near ? kid.nearFor + dt : Math.max(0, kid.nearFor - dt * 2);
      kid.stopFor = near === 2 ? kid.stopFor + dt : 0;
      if (kid.stopFor > 0.45) { stepBack(); return; }
      if (kid.nearFor > 0.4 && !kid.near) { kid.near = 1; snd.duckCue(); say(`${two ? `${kid.name}, s` : 'S'}tep back`); }
      if (!kid.nearFor) kid.near = 0;
      // drifting out of the side of the picture, or into the other child's half
      const way = near ? '' : M.leaving(kid.body, viewOf(kid));
      kid.driftFor = way ? kid.driftFor + dt : 0;
      kid.drift = kid.driftFor > 1 ? way : '';
      if (kid.body.lostFor > 2.2) { pause('lost', kid); return; }
    }
  }

  /**
   * Too close: the music and the bubbles stop, and a glowing shape shows where to stand. The picture
   * stops zooming, so children see themselves shrink into the shape as they walk back.
   */
  let backFor = 0;
  let backOk = 0;
  function stepBack() {
    pausedFor = 'close';
    backFor = backOk = 0;
    // only the one who came close has to walk back
    for (const kid of kids) { kid.near = 0; kid.came = M.tooNear(kid.body, tall()) > 0; }
    music.hold();
    say('Too close! Walk back into the shape', true);
    show('back');
  }
  const farEnough = (kid) => M.farBack(kid.body, tall(), kid.came);
  function runBack(dt) {
    backFor += dt;
    backOk = kids.every(farEnough) ? backOk + dt : 0;
    if (backOk > 0.8) { hush(); resume(); return; }
    if (backFor > 6) { backFor = 0; backTimes++; say('Walk back into the shape'); }
    if (backTimes > 3) { backTimes = 0; show('play'); pausedFor = ''; pause('button'); }
  }
  let backTimes = 0;

  const PAUSE = {
    lost: ['Where did you go?', 'Come back in front of the camera and the music starts again.'],
    button: ['Paused', 'Take your time.'],
  };
  function pause(why, kid) {
    if (screen !== 'play' || pausedFor) return;
    pausedFor = why;
    silentFor = 0;
    for (const k of kids) { k.goodFor = 0; k.came = k === kid; }
    music.hold();
    $('pauseTitle').textContent = why === 'lost' && two ? `Where did you go, ${kid.name}?` : PAUSE[why][0];
    $('pauseSay').textContent = why === 'lost' && two ? `Come back to the ${kid.index ? 'right' : 'left'} side and the music starts again.` : PAUSE[why][1];
    if (why === 'lost') say(two ? `${kid.name}, come back to the ${kid.index ? 'right' : 'left'}` : 'Come back in front of the camera', true);
    show('pause');
  }
  function runPause(dt) {
    if (pausedFor !== 'lost') return;
    let back = 0;
    for (const kid of kids) {
      kid.goodFor = farEnough(kid) ? kid.goodFor + dt : 0;
      if (kid.goodFor > 0.8) back++;
    }
    if (back === kids.length) resume();
  }
  function resume() {
    if (!game) return;
    pausedFor = '';
    backTimes = 0;
    for (const kid of kids) kid.nearFor = kid.stopFor = 0;
    music.go();
    show('play');
  }

  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l3.05 6.5 7.15.9-5.25 4.9 1.35 7.05L12 17.7l-6.3 3.45 1.35-7.05L1.8 9.2l7.15-.9z"/></svg>';
  const CROWN = '<svg viewBox="0 0 48 32" aria-hidden="true"><path d="M4 28 1 7l12 9L24 2l11 14 12-9-3 21z"/></svg>';
  function drawStars(el, n) {
    el.innerHTML = STAR.repeat(3);
    [...el.children].forEach((s, i) => s.classList.toggle('on', i < n));
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', `${n} of 3 stars`);
  }
  const tally = (el, items) => {
    el.className = 'tally';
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
  /** The two children's results next to each other. */
  function versus(el, rows) {
    el.className = 'versus';
    el.textContent = '';
    const top = Math.max(1, ...rows.map((row) => row.points));
    rows.forEach((row, i) => {
      const d = document.createElement('div');
      d.dataset.side = String(i);
      const name = document.createElement('h3');
      name.textContent = NAMES[i];
      d.append(name);
      const crown = document.createElement('div');
      crown.className = row.points >= top ? 'crown on' : 'crown';
      crown.innerHTML = CROWN;
      d.append(crown);
      const b = document.createElement('b');
      b.textContent = String(row.points);
      const p = document.createElement('p');
      p.textContent = row.line;
      d.append(b, p);
      el.append(d);
    });
  }
  const moveLine = (m) => `${m.swats} ${plural(m.swats, 'swat', 'swats')}, ${m.jumps} ${plural(m.jumps, 'jump', 'jumps')}${m.bombs ? `, ${m.bombs} ${plural(m.bombs, 'bomb', 'bombs')}` : ''}`;

  function endRound() {
    const stars = kids.map((kid) => E.stars(kid.state));
    const gained = kids.map((kid) => kid.state.score - kid.state.startScore);
    for (const kid of kids) {
      kid.score = kid.state.score;
      kid.meter = kid.state.meter;
      for (const k of Object.keys(kid.moves)) kid.moves[k] += kid.state.moves[k];
    }
    trip.rounds++;
    // two children keep one stream, so it eases off for whoever finds it harder
    trip.ease = Math.min(...kids.map((kid) => E.nextEase(kid.state, trip.ease)));
    $('restStars').hidden = two;
    if (two) {
      const won = gained[0] === gained[1] ? -1 : gained[0] > gained[1] ? 0 : 1;
      if (won >= 0) kids[won].wins++;
      $('restTitle').textContent = won < 0 ? 'A tie! Great popping!' : `${NAMES[won]} wins this round!`;
      versus($('restTally'), kids.map((kid, i) => ({ points: gained[i], line: moveLine(Object.assign({ bombs: kid.state.bombs }, kid.state.moves)) })));
    } else {
      const s = kids[0].state;
      if (s.score > (save.best[trip.speed] || 0)) { save.best[trip.speed] = s.score; keep(); }
      $('restTitle').textContent = stars[0] === 3 ? 'What a quake!' : stars[0] === 2 ? 'Fizztastic!' : stars[0] === 1 ? 'Nice popping!' : 'Good warm-up!';
      drawStars($('restStars'), stars[0]);
      tally($('restTally'), [
        [s.moves.swats, plural(s.moves.swats, 'swat', 'swats')],
        [s.moves.jumps, plural(s.moves.jumps, 'jump', 'jumps')],
        [s.moves.ducks + s.moves.claps, 'ducks and claps'],
        [s.score, 'points'],
      ]);
    }
    snd.cheer();
    const rest = E.restAfter(trip.round);
    trip.round++;
    game = null;
    fx.clear();
    restUntil = performance.now() + rest * 1000;
    restSteps = 0;
    music.play({ tune: trip.round - 2, beat: 0.84, calm: true, lead: 1.2 });
    say(`${two ? $('restTitle').textContent : 'Great job.'} ${rest > E.REST ? 'Time for a drink of water.' : 'Shake out your arms and breathe.'}`, true);
    for (const kid of kids) kid.body.handsUpFor = 0;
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
    if (left <= 0 && kids.every((kid) => kid.body.seen && kid.body.handsUpFor > 0.55)) nextRound();
    if (left < -90) finish(); // everyone has wandered off: turn the camera off
  }
  function nextRound() {
    hush();
    snd.go();
    if (kids.every((kid) => spotOf(kid) === 'good') && (!two || tried > PATIENCE || M.level(kids[0].body, kids[1].body, tall(), true).ok)) startRound();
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
    const rounds = `${trip.rounds} ${plural(trip.rounds, 'round', 'rounds')}`;
    if (two) {
      const [a, b] = kids;
      $('doneTitle').textContent = a.score === b.score ? 'It\'s a tie!' : `${a.score > b.score ? a.name : b.name} is the Fizz champion!`;
      versus($('doneTally'), kids.map((kid) => ({ points: kid.score, line: `${moveLine(kid.moves)}, won ${kid.wins}` })));
      $('doneSay').textContent = `You played ${rounds} together.`;
    } else {
      const m = kids[0].moves, score = kids[0].score;
      $('doneTitle').textContent = `You played ${rounds}!`;
      tally($('doneTally'), [[m.swats, plural(m.swats, 'swat', 'swats')], [m.jumps, plural(m.jumps, 'jump', 'jumps')], [m.ducks, plural(m.ducks, 'duck', 'ducks')], [m.claps, plural(m.claps, 'big clap', 'big claps')]]);
      const best = save.best[trip.speed] || 0;
      $('doneSay').textContent = score >= best && best > 0 ? `${score} points. That's your best ${E.SPEEDS[trip.speed].name} yet!` : `${score} points. Your best is ${best}.`;
    }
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

  /** Where a child should end up on the unzoomed picture, and how big. */
  function rightSize(kid) {
    const k = map.k;
    const half = kid.box.x1 - kid.box.x0;
    return Math.min(0.21 * cam.h * k, half / 4);
  }
  function drawSpots(clock, okFor) {
    ctx.clearRect(0, 0, W, H);
    A.shade(ctx, W, H);
    if (two) A.pole(ctx, W / 2, H, Math.min(W * 0.018, H * 0.03), clock);
    if (!map) return;
    for (const kid of kids) {
      const { body } = kid;
      const cx = (kid.box.x0 + kid.box.x1) / 2;
      const u = rightSize(kid);
      const ok = okFor(kid);
      const at = body.seen && body.anchor ? S.put(map, body.anchor) : null;
      const x = !two && at && ok ? at.x : cx;
      // while two children match sizes, both shapes have the size to match, over their own bodies
      const match = screen === 'check' && apart && at;
      if (match) A.fitShape(ctx, at.x, at.y + (body.unit - apart.unit) * map.k * 0.8, apart.unit * map.k, ok ? 1 : 0, clock);
      else A.fitShape(ctx, x, at && ok ? at.y : H * 0.4, at && ok ? body.unit * map.k : u, ok ? 1 : 0, clock);
      if (body.seen && body.anchor) for (const side of ['L', 'R']) {
        const hd = body.hands[side];
        if (!hd) continue;
        const q = S.put(map, hd);
        A.glove(ctx, q.x, q.y, 0, Math.max(body.unit * map.k * 0.31, H * 0.03), side, 0, kid.kind);
      }
      if (match && !ok) A.stepBack(ctx, cx, H * 0.46, Math.min(H * 0.085, (kid.box.x1 - kid.box.x0) * 0.13), clock, apart.way === 'closer');
      else if (body.seen && !farEnough(kid)) A.stepBack(ctx, cx, H * (screen === 'check' ? 0.46 : 0.68), Math.min(H * 0.085, (kid.box.x1 - kid.box.x0) * 0.13), clock);
      if (screen === 'back' && !ok) A.words(ctx, 'Step back!', cx, H * 0.88, H * 0.13, A.C.sun, { max: (kid.box.x1 - kid.box.x0) * 0.86 });
      if (two) A.words(ctx, kid.name, cx, H * 0.06, Math.min(H * 0.07, W * 0.045), A.KIND[kid.kind].a, {});
    }
  }
  function drawCheck(clock) {
    drawSpots(clock, (kid) => kid.spot === 'good');
    if (map) for (const kid of kids) {
      const { body } = kid;
      if (!body.seen || !body.anchor) continue;
      const u = body.unit * map.k;
      const c = S.put(map, body.anchor);
      if (kid.spot === 'good') {
        for (const lane of ['HL', 'HR']) { const p = S.put(map, M.padAt(body, lane)); A.pad(ctx, p.x, p.y, u * 0.42, kid.kind || lane[1], 1, 0.5 + 0.5 * Math.sin(clock * 6)); }
        if (c.y - 1.9 * u > H * 0.16) A.chevrons(ctx, c.x, c.y - 1.9 * u, u * 0.3, -1, clock, A.C.lime);
      } else if (kid.spot === 'left' || kid.spot === 'right') sideArrow(kid, clock);
    }
    A.foam(ctx, W, H, H * 0.93, clock, 0.2);
  }
  function sideArrow(kid, clock) {
    const way = (kid.drift || kid.spot) === 'left' ? -1 : 1;
    ctx.save();
    ctx.translate((kid.box.x0 + kid.box.x1) / 2, H * 0.7);
    ctx.rotate((way * Math.PI) / 2);
    A.chevrons(ctx, 0, 0, Math.min(H * 0.12, W * 0.08), -1, clock, A.C.sun);
    ctx.restore();
  }
  /** Keeps the camera picture under the drawing: a mirror, moved and scaled like the bubbles. */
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
    quake = Math.max(0, quake - dt * 2.2);
    for (const kid of kids) kid.bossHit = Math.max(0, kid.bossHit - dt * 5);
    if (stream && cam.w && kids.length) {
      // no zoom while children find their place, so walking back makes them look smaller
      const plain = screen === 'check' || screen === 'back';
      map = S.follow(map, kids.map((kid) => kid.body), cam.w, cam.h, W, H, dt, plain);
      placeVideo();
    }
    if (screen === 'home' || screen === 'setup' || screen === 'load' || screen === 'done' || screen === 'oops') drawHome(clock, dt);
    else if (screen === 'check') { runCheck(dt); if (screen === 'check') drawCheck(clock); }
    else if (screen === 'back') {
      drawSpots(clock, farEnough);
      runBack(dt);
    } else if ((screen === 'play' || screen === 'pause') && game) {
      if (screen === 'play') playFrame(dt);
      else runPause(dt);
      if (game && map && (screen === 'play' || screen === 'pause')) {
        ctx.clearRect(0, 0, W, H);
        A.shade(ctx, W, H);
        S.draw(ctx, { players: kids, map, t: music.time(), clock, fx, dt: pausedFor ? 0 : dt, quake: calm.matches ? 0 : quake, safeRight: 76 * (W / window.innerWidth) * 1.75 });
        for (const kid of kids) if (kid.drift) sideArrow(kid, clock);
      }
    } else if (screen === 'rest') {
      ctx.clearRect(0, 0, W, H);
      A.shade(ctx, W, H);
      A.foam(ctx, W, H, H * 0.9, clock, 0.2);
      fx.draw(ctx, dt);
      runRest();
    }
  }

  const STEPS = {
    space: ['Two big steps clear all around you. No toys, table corners or little ones close by.', 'Hold both arms out. If your fingers touch, move further apart. Keep the floor clear all around.'],
    back: ['Three big steps, about 6 feet. Put tape on the floor there, so you know where to stay.', 'About 8 feet. The taller one stands further back, until you both look the same size. Put tape on the floor for each of you.'],
  };
  /** The three little pictures on the get-ready screen. */
  function drawSteps() {
    for (const k of Object.keys(STEPS)) $(`step-${k}`).textContent = STEPS[k][two ? 1 : 0];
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
        const stretch = D.pose(1, [{ kind: 'hand', lane: 'ML', t: 1 }, { kind: 'hand', lane: 'MR', t: 1 }], { beat: 0.6 });
        if (two) {
          A.dancer(x, D.place(stretch, w * 0.25, 122, 50), 50, 1, A.C.berry);
          A.dancer(x, D.place(stretch, w * 0.75, 122, 50), 50, 1.4, A.C.sky);
        } else A.dancer(x, D.place(stretch, w / 2, 112, 60), 60, 1);
      } else {
        table(20, 200, 100);
        tablet(84, 200, 84, -0.12);
        x.fillStyle = 'rgba(255,255,255,0.28)';
        x.beginPath();
        x.moveTo(92, 124);
        x.lineTo(w, 10);
        x.lineTo(w, 262);
        x.fill();
        if (two) {
          A.dancer(x, D.place(pose({ handsUp: true }), 296, 158, 35), 35, 1, A.C.berry);
          A.dancer(x, D.place(pose({ handsUp: true }), 424, 112, 52), 52, 1.4, A.C.sky);
        } else A.dancer(x, D.place(pose({ handsUp: true }), 356, 116, 56), 56, 1);
        // tape on the floor, under the feet
        x.strokeStyle = A.C.lime;
        x.lineWidth = 9;
        x.beginPath();
        for (const [a, b] of two ? [[266, 326], [384, 464]] : [[310, 402]]) { x.moveTo(a, 284); x.lineTo(b, 284); }
        x.stroke();
        x.strokeStyle = A.C.ink;
        x.lineWidth = 7;
        x.lineCap = 'round';
        x.setLineDash([2, 18]);
        x.beginPath();
        x.moveTo(140, 278);
        x.lineTo(two ? 240 : 280, 278);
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

  for (const [id, both] of [['playBtn', false], ['playTwoBtn', true]]) $(id).addEventListener('click', () => { two = both; music.start(); snd.go(); show('setup'); getTracker().catch(() => {}); });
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
    if (document.visibilityState === 'hidden') { if (screen === 'play') pause('button'); else if (screen === 'back') { show('play'); pausedFor = ''; pause('button'); } hush(); } else if (stream) stayAwake(true);
  });
  window.addEventListener('pagehide', closeCamera);

  setMuted(!!save.muted);
  show('home');
  requestAnimationFrame(frame);
})();
