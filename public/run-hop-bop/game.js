/* Run Hop Bop: screens, camera, and the loop that ties the parts together. The body tracker (its code and
   its model) is Fizzquake's own, loaded from there, so the site carries it once.
   The camera stream lives only in the <video> element and is stopped as soon as play ends. */
(function () {
  'use strict';
  const { FizzTracker, BopArt: A, BopMoves: M, BopEngine: E, BopWorld: World, BopScene: S, BopSound } = window;
  const { clamp } = A;
  const $ = (id) => document.getElementById(id);
  const video = $('cam');
  const canvas = $('view');
  const ctx = canvas.getContext('2d');
  const BASE = new URL('vendor/', new URL(document.querySelector('script[src*="tracker.js"]').src)).href;
  const KEY = 'runhopbop.v1';
  const sound = BopSound.create();
  const snd = sound.sounds;
  const fx = S.createFx();
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const LAST = E.STAGES.length;

  let save = { stars: {}, pick: 1, ease: {}, muted: false, know: { gap: 0, block: 0, step: 0, roller: 0, lift: 0, vent: 0, wide: 0, bridge: 0, foe: 0 } };
  try { const was = JSON.parse(localStorage.getItem(KEY)) || {}; save = Object.assign(save, was, { know: Object.assign(save.know, was.know) }); } catch { /* starts fresh */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window */ } };
  const open = (n) => n === 1 || !!save.stars[n - 1];
  if (!(save.pick >= 1 && save.pick <= LAST) || !open(save.pick)) save.pick = 1;

  let screen = 'home';
  let W = 0, H = 0, L = null, menuL = null;
  let sharp = 1; // drops on a device that can't keep up
  let slowFor = 0;
  let scenery = null;
  let tracker = null, trackerJob = null, stream = null, wake = null;
  let trackOn = 0;
  const cam = { w: 0, h: 0 };
  let map = null;
  let body = M.createBody();
  let game = null; // the stage being played
  let view = S.newView();
  const g = { L: null, W: null, s: null, view, fx, clock: 0, dt: 0, calm: false, shake: 0, fast: 0, live: { land: 0 }, flagAt: {}, bellAt: -9, marks: 1, cue: null, padHit: null };
  let played = 0; // stages since the camera came on
  let company = 0; // how often in a row somebody else was seen next to the child
  let stepsMade = 0;
  const rate = { n: 0, from: 0, fps: 0, late: 0.12 };
  const secs = () => performance.now() / 1000;

  // ---- small helpers ------------------------------------------------------------------------
  function size() {
    const cssW = window.innerWidth, cssH = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1.9e6 / Math.max(1, cssW * cssH))) * sharp;
    W = canvas.width = Math.max(1, Math.round(cssW * dpr));
    H = canvas.height = Math.max(1, Math.round(cssH * dpr));
    L = S.layout(W, H, 140 * dpr); // the two round buttons in the corner
    // behind the menus the hero runs where the cards leave room
    menuL = L.tall ? L : { ...L, ground: H * 0.5, at: 0.7 };
    scenery = null;
    view.set = false;
  }
  function sceneryOf(place) {
    if (!scenery || scenery.place !== place) scenery = World.paint(place, W, H, L.T);
    return scenery;
  }
  window.addEventListener('resize', size);
  size();

  function show(name) {
    screen = name;
    for (const id of ['home', 'setup', 'load', 'check', 'done', 'oops', 'pause']) $(id).hidden = id !== name;
    $('pauseBtn').hidden = name !== 'play';
    document.body.classList.toggle('playing', name === 'play');
    video.classList.toggle('on', !!stream && ['check', 'back', 'play', 'pause'].includes(name));
    video.classList.toggle('mini', name === 'play' || name === 'pause');
    if (stream && cam.w) { fit(); placeVideo(); }
    if (name === 'home') { drawStages(); demo = null; }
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
      u.lang = 'en-US'; u.rate = 1.08; u.pitch = 1.1;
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
        tracker = await FizzTracker.create({ base: BASE, onStep: setBar, modelSource: window.FIZZ_MODEL });
        return tracker;
      })().catch((e) => { trackerJob = null; throw e; });
    }
    return trackerJob;
  }

  async function openCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('none'), { name: 'NoCameraApi' });
    // more pictures a second smear quick feet less, so ask for them where the camera has them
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
    const eye = tracker.eye(), guard = tracker.eye();
    rate.n = 0;
    rate.from = performance.now();
    let bad = 0, lookedAt = 0, side = -1;
    company = 0;
    while (me === trackOn) {
      const age = await nextPicture();
      if (me !== trackOn) return;
      const vw = video.videoWidth, vh = video.videoHeight;
      if (!vw || video.readyState < 2) continue;
      cam.w = vw;
      cam.h = vh;
      const takenAt = secs() - age;
      let pts;
      try { pts = await eye.find(video, vw, vh); bad = 0; } catch { if (++bad > 20) { oops('tracker'); return; } continue; }
      if (me !== trackOn) return;
      for (const p of pts) p.x = vw - p.x; // a mirror
      M.update(body, pts, takenAt);
      const now = secs();
      rate.late += (now - takenAt - rate.late) * 0.1;
      for (const e of M.takeEvents(body)) moved(e);
      if (screen === 'play' && game) E.legs(game, body.cadence);
      rate.n++;
      const ms = performance.now();
      if (ms - rate.from > 1000) { rate.fps = (rate.n * 1000) / (ms - rate.from); rate.n = 0; rate.from = ms; }

      // now and then, a look beside the child: nobody may stand where the fists fly
      if ((screen === 'play' || screen === 'check' || screen === 'back') && body.seen && now - lookedAt > (company ? 0.35 : 1)) {
        lookedAt = now;
        const strip = M.beside(body, company ? side : (side = -side), vw);
        if (strip) {
          try {
            guard.forget();
            const other = await guard.find(video, vw, vh, vw - strip.to, vw - strip.from);
            if (me !== trackOn) return;
            for (const p of other) p.x = vw - p.x;
            company = M.someone(other, body) ? company + 1 : 0;
          } catch { company = 0; }
        } else company = 0;
      }
    }
  }

  const OOPS = {
    NotAllowedError: ['The camera is off', 'Run Hop Bop needs to see you move. Press Try again and choose Allow. If nothing asks, open this site\'s settings in the browser, set Camera to Allow, and load the page again.'],
    NotFoundError: ['No camera here', 'This device has no camera that the browser can use. Try Run Hop Bop on an iPad or on a laptop with a camera.'],
    NotReadableError: ['The camera stopped', 'Another app may be using it. Close other apps that use the camera, then press Try again.'],
    NoCameraApi: ['No camera here', 'This browser can\'t use the camera on this page. Open the games site in Safari or Chrome and try again.'],
    tracker: ['The run is off', 'This device could not start the part that follows your moves. Close other tabs and press Try again. An older device may not be able to run this game.'],
  };
  const SAME = { OverconstrainedError: 'NotFoundError', DevicesNotFoundError: 'NotFoundError', SecurityError: 'NotAllowedError', PermissionDeniedError: 'NotAllowedError', AbortError: 'NotReadableError', TrackStartError: 'NotReadableError' };
  function oops(name) {
    closeCamera();
    hush();
    game = null;
    const [a, b] = OOPS[SAME[name] || name] || OOPS.tracker;
    $('oopsTitle').textContent = a;
    $('oopsSay').textContent = b;
    show('oops');
  }

  async function turnOn() {
    sound.start();
    if (window.speechSynthesis && !save.muted) say('Run, hop, bop!', true); // a tap is needed once before the voice may speak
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
      if (screen === 'load') { console.warn('Run Hop Bop:', e); oops(e && (OOPS[e.name] || SAME[e.name]) ? e.name : 'tracker'); }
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

  // ---- standing in the right spot, and trying the three moves -----------------------------------------
  /** How the camera picture fills the screen, and which part of it shows. */
  function fit() {
    const k = Math.max(W / cam.w, H / cam.h);
    map = { k, ox: (W - cam.w * k) / 2, oy: (H - cam.h * k) / 2 };
  }
  const put = (p) => ({ x: map.ox + p.x * map.k, y: map.oy + p.y * map.k });
  // the child only has to fit the camera's picture, not the part of it that a wide screen shows
  const whole = () => ({ x0: 0, y0: 0, x1: cam.w, y1: cam.h });
  const SPOT_SAY = {
    nobody: 'Stand where the camera can see you', back: 'Take a big step back', closer: 'Come a little closer',
    left: 'Step this way ⬅', right: 'Step this way ➡', higher: 'Tip the screen back a little', feet: 'Step back until your feet show',
    crowd: 'One runner at a time! Make some room',
  };
  const TRY = [
    { is: 'step', n: 6, text: 'Jog on the spot!', say: 'Jog on the spot!' },
    { is: 'jump', n: 1, text: 'Now jump!', say: 'Now jump!' },
    { is: 'punch', n: 2, text: 'Punch the air!', say: 'Now punch the air!' },
  ];
  let goodFor = 0, spotNow = 'nobody', tryNow = 0, tried = 0, feetFor = 0, mimic = null;
  function startCheck() {
    goodFor = tryNow = tried = feetFor = 0;
    mimic = { run: 0, v: 0, air: 0, vy: 0, h: 0, fist: null };
    show('check');
  }
  /** Everything the child's body does arrives here. */
  function moved(e) {
    if (screen === 'check') {
      if (e.type === 'jump') { mimic.vy = 6.5; mimic.air = 1; }
      if (e.type === 'punch') mimic.fist = { hand: e.hand, t: g.clock };
      if (goodFor < 0.6 || e.type !== TRY[tryNow].is) return;
      tried++;
      if (e.type === 'step') snd.step(0.6); else snd.good();
      if (tried >= TRY[tryNow].n) {
        tried = 0;
        tryNow++;
        snd.good();
        if (tryNow >= TRY.length) { tryNow = TRY.length - 1; hush(); startStage(save.pick); }
      }
      return;
    }
    if (screen === 'done') { if (e.type === 'jump') doneJump = secs(); return; }
    if (screen !== 'play' || !game) return;
    if (e.type === 'step') stepsMade++;
    if (e.type === 'jump') { E.jump(game); react(); }
    if (e.type === 'punch') { E.punch(game, e.hand); react(); }
  }
  function runCheck(dt) {
    spotNow = company >= 2 ? 'crowd' : M.spot(body, whole(), cam.h);
    // a table in front of the feet: knees will do, after a good try at showing them
    if (spotNow === 'feet') { feetFor += dt; if (feetFor > 8 && body.kneesSeen) spotNow = 'good'; }
    // moving about changes the shape a little, so only a real walk away starts the count again
    goodFor = spotNow === 'good' ? Math.min(3, goodFor + dt) : Math.max(0, goodFor - dt * (['back', 'feet', 'higher'].includes(spotNow) ? 0.7 : 1.5));
    if (goodFor === 0) { tryNow = 0; tried = 0; }
    const ok = goodFor > 0.6, text = ok ? TRY[tryNow].text : SPOT_SAY[spotNow] || 'Hold still a moment';
    if (ok) say(TRY[tryNow].say); else if (SPOT_SAY[spotNow]) say(spotNow === 'left' || spotNow === 'right' ? 'Step to the middle' : SPOT_SAY[spotNow]);
    if ($('checkSay').textContent !== text) $('checkSay').textContent = text;
    $('checkDots').querySelectorAll('i').forEach((el, i) => el.classList.toggle('on', ok && i < tryNow));
    $('speedNote').textContent = rate.fps ? `Following you ${Math.round(rate.fps)} times a second${rate.fps < 12 ? '. That is slow for quick feet: more light and fewer open tabs help' : ''}` : 'Getting started';
  }

  // ---- playing a stage ---------------------------------------------------------------------------------
  function startStage(n, flag) {
    save.pick = n;
    game = E.createState(n, { flag: flag ?? -1, easy: save.ease[n] || 0, lag: lagNow() });
    view = S.newView();
    Object.assign(g, { view, shake: 0, fast: 0, flagAt: {}, bellAt: -9, cue: null, padHit: null });
    g.live.land = 0;
    fx.clear();
    nearFor = stopFor = driftFor = idleFor = 0;
    pausedFor = '';
    if (!(flag >= 0)) stepsMade = 0;
    combo = 0;
    sound.play(game.lv.place);
    show('play');
    say(`${game.lv.name}! ${game.def.teach}`, true);
  }
  const lagNow = () => clamp(rate.late + 0.04, 0.1, 0.45);

  let combo = 0, comboAt = 0, hits = 0;
  /** Turns what happened in the game into sounds, sparks and words. */
  function react() {
    const s = game, dust = ['rgba(255,255,255,.85)'], T = L.T;
    void T;
    for (const e of E.drain(s)) {
      const x = e.x, y = -e.h;
      if (e.type === 'bell') { combo = g.clock - comboAt < 0.9 ? combo + 1 : 0; comboAt = g.clock; g.bellAt = g.clock; snd.bell(combo); fx.burst(x, y, 6, ['#ffd23f', '#fff'], { k: 'star', v: 3, g: 4, r: 0.06, life: 0.45 }); } else if (e.type === 'jump') { if (e.pad) { snd.spring(); g.padHit = { x, t: g.clock }; } else snd.jump(); fx.burst(x, y, 5, dust, { k: 'dust', v: 1.6, g: -1, r: 0.12, life: 0.4 }); } else if (e.type === 'land') { snd.land(); g.live.land = 1; fx.burst(x - 0.2, y, 5, dust, { k: 'dust', v: 1.8, g: -1, r: 0.12, life: 0.45 }); } else if (e.type === 'edge') snd.edge(); else if (e.type === 'scramble') { snd.phew(); fx.text('Phew!', x, y - 1.9, 0.5, '#fff', 0.8); } else if (e.type === 'phew') { snd.phew(); fx.text('Phew!', x, y - 1.9, 0.5, '#b9f24a', 0.8); } else if (e.type === 'cleared') { know('roller'); fx.text('Hop!', x, y - 1.9, 0.5, '#b9f24a', 0.7); } else if (e.type === 'bump') { snd.bump(); fx.bang(x + 0.4, y - 0.4, 0.4, '#fff', ''); } else if (e.type === 'ouch') {
        hits = 0;
        if (e.why === 'fall') { snd.fall(); if (!['roofs', 'canyon', 'clouds', 'wood'].includes(s.lv.place)) setTimeout(() => snd.splash(), 350); } else { snd.ouch(1); g.shake = 1; fx.burst(x, y - 0.8, 12, ['#ffd23f', '#fff', '#ff9ecb'], { k: 'star', v: 5, r: 0.1 }); }
        if (e.left > 0) say(e.why === 'fall' ? 'Jump at the edge!' : e.why === 'vent' ? 'Stand still when it shoots up!' : e.why === 'roller' ? 'Hop over it!' : e.why === 'stamp' ? 'Jump when it stamps!' : 'Punch faster!', true);
      } else if (e.type === 'heart') { snd.heart(); fx.burst(x, y, 10, ['#ff4668', '#fff'], { k: 'star', v: 4, r: 0.09 }); fx.text('+1', x, y - 0.6, 0.6, '#ff9ab0', 0.9); } else if (e.type === 'flag') { snd.flag(); fx.burst(x, y - 2, 14, ['#ff5d8f', '#ffd23f', '#fff'], { k: 'paper', v: 5, r: 0.11, life: 1 }); fx.text('Flag!', x, y - 2.9, 0.55, '#ffd23f', 1); } else if (e.type === 'bridge') { know('bridge'); say('Run!', true); } else if (e.type === 'plank') { snd.plank(); fx.plank(x, y); } else if (e.type === 'roller') snd.shot(); else if (e.type === 'fight') { hits = 0; snd.grr(); if (e.big) sound.play('boss'); say(e.big ? 'A Big Snag! Box!' : know('foe') < 8 ? 'Box! Punch, punch, punch!' : 'Box!', true); } else if (e.type === 'swish') snd.swish(); else if (e.type === 'hit' || e.type === 'break') {
        hits++;
        snd.hit(hits);
        const side = e.hand === 'L' ? -1 : 1, bx = x - (e.big ? 1.05 : 0.6), by = y - (e.big ? 1.35 : 0.95) + side * 0.12;
        fx.bang(bx, by, e.type === 'break' ? 0.95 : 0.72, e.type === 'break' ? '#ff9a3d' : '#ffd23f', ['Bop!', 'Pow!', 'Biff!', 'Bam!'][hits % 4]);
        fx.burst(bx, by, 6, ['#ffd23f', '#fff'], { k: 'star', v: 5, r: 0.08 });
        g.shake = Math.max(g.shake, e.type === 'break' ? 0.7 : 0.4);
        if (e.type === 'break') { snd.dizzy(); fx.text('Dizzy!', x, y - (e.big ? 3.7 : 2.6), 0.6, '#b9f24a', 0.9); }
      } else if (e.type === 'wind') snd.grr(); else if (e.type === 'lift') { snd.grr(); say('Get ready to jump!', true); } else if (e.type === 'swing') { snd.swing(); } else if (e.type === 'stamp') { snd.stamp(); g.shake = 1; fx.wave(x - 0.9, y); fx.ring(x, y, 2.2, '#fff', 0.45); know('lift'); } else if (e.type === 'down') { snd.down(); snd.cheer(e.big ? 1.6 : 0.7); g.shake = 1; fx.foe(x, y, e.kind, e.big); fx.burst(x, y - 0.9, 22, ['#ffd23f', '#fff', '#ff7bb0', '#7fe3ff'], { k: 'star', v: 7, r: 0.12, life: 0.9 }); fx.text(e.big ? 'K.O.!' : 'Gone!', x, y - 2.3, e.big ? 1.1 : 0.7, '#fff', 1.1); if (e.big) sound.play(s.lv.place); } else if (e.type === 'goal') { sound.soft(true); say('Punch the big bell!', true); } else if (e.type === 'gong') { snd.gong(); snd.win(); snd.cheer(1.6); fx.burst(x + 0.75, y - 2, 60, ['#ffd23f', '#ff5d8f', '#7fe3ff', '#b9f24a', '#fff'], { k: 'paper', v: 9, g: 7, r: 0.14, life: 2 }); fx.ring(x + 0.75, y - 1.8, 3, '#fff3b0', 0.8); g.shake = 1; } else if (e.type === 'out') { snd.lose(); sound.stop(); } else if (e.type === 'back') { snd.tap(); }
    }
  }
  const know = (k) => { save.know[k] = Math.min(20, (save.know[k] || 0) + 1); return save.know[k]; };

  /** The one thing to do now, in a word. */
  let idleFor = 0, cueKey = '';
  function cueNow(dt) {
    const s = game, p = s.hero, set = (key, text, color, small, voice) => {
      if (cueKey !== key) { cueKey = key; g.cue = { text, color, small, at: g.clock }; if (voice) say(voice, true); }
    };
    const learning = (k, n) => (save.know[k] || 0) < n || s.easy > 0 || s.lost > 0;
    const still = s.legs.want === 0 && p.ground;
    idleFor = still && s.phase === 'play' && s.fight < 0 ? idleFor + dt : 0;
    if (s.phase === 'gong') { set('gong', 'Punch the bell!', S.C.GOLD); return; }
    if (s.phase !== 'play') { set('', ''); return; }
    if (s.fight >= 0) {
      const f = s.foes[s.fight], quiet = s.t - Math.max(f.fightT, s.fist ? s.fist.t : -9);
      if (f.act === 'lift') { const left = f.until - s.t; if (left < 0.55 + s.lag) set(`lift${f.at}`, 'Jump!', S.C.GOLD, false, 'Jump!'); else set(`ready${f.at}`, 'Get ready to jump', '#fff', true); return; }
      if (s.t - f.fightT < 1.3 || quiet > 2.2) { set(`box${s.fight}${quiet > 2.2}`, quiet > 2.2 ? 'Punch the air!' : f.big ? 'Box the Big Snag!' : 'Box!', S.C.RED, false, quiet > 2.2 ? 'Punch the air!' : ''); return; }
      if (f.act === 'wind' && s.t - f.at > (f.until - f.at) * 0.45) { set(`stop${f.at}`, 'Punch! Punch!', S.C.RED); return; }
      set('', ''); return;
    }
    const v = Math.max(2, p.vx), list = E.ahead(s);
    const hop = list.find((a) => (a.what === 'gap' || a.what === 'block' || a.what === 'step' || a.what === 'roller') && a.d > -0.5);
    if (hop && p.ground) {
      const at = hop.what === 'gap' ? 0.4 : hop.what === 'roller' ? 1.6 : 1.1, when = (hop.d - at) / (hop.what === 'roller' ? v + hop.v : v), id = hop.what === 'roller' ? 'roller' : hop.what;
      if (hop.what !== 'roller' && when < 0.62 + s.lag && (s.legs.want > 0 || p.vx > 0.5) && learning(id, 7)) { set(`hop${hop.x.toFixed(1)}/${s.lost}`, 'Jump!', S.C.GOLD, false, (save.know[id] || 0) < 5 ? 'Jump!' : ''); return; }
      if (hop.what === 'roller' && when < 0.62 + s.lag && when > -0.1 && learning(id, 7)) { set(`roll${s.rollers.filter((r) => r.over).length}`, 'Jump!', S.C.GOLD, false, 'Jump!'); return; }
      if (still && idleFor > 1.2 && hop.d < 1.6) { set(`edge${hop.x.toFixed(1)}`, 'Jump!', S.C.GOLD, false, 'Jump!'); return; }
    }
    const spout = list.find((a) => a.what === 'vent');
    if (spout && spout.d < 3.6 && spout.d > 0.2) {
      const ph = E.ventPhase(s, spout.vent), left = E.VENT.off - ph;
      if (left < Math.max(0.5, (spout.d + 1.6) / v)) { set(`wait${spout.x}${Math.floor((s.t + spout.vent.off) / (E.VENT.on + E.VENT.off))}`, 'Stand still!', S.C.RED, false, 'Stand still!'); return; }
      if (still && idleFor > 0.1) { set(`go${spout.x}${Math.floor((s.t + spout.vent.off) / (E.VENT.on + E.VENT.off))}`, 'Go!', S.C.LIME, false, 'Go!'); return; }
    }
    const fast = list.find((a) => (a.what === 'gap' && a.w > 3.1 && !s.lv.pads.some((q) => Math.abs(q.x + q.w - a.x) < 0.4)) || a.what === 'bridge');
    if (fast && fast.d < 7 && fast.d > (fast.what === 'gap' ? 2.2 : -99) && s.legs.want < 4.2 && s.legs.want > 0) { set(`fast${fast.x}`, 'Run faster!', S.C.SKY, false, 'Run faster!'); return; }
    if (idleFor > 2.6) { set(`idle${Math.floor(idleFor / 8)}`, 'Jog on the spot to go!', '#fff', true, 'Jog on the spot to go!'); return; }
    set('', '');
  }

  let nearFor = 0, stopFor = 0, driftFor = 0, pausedFor = '';
  let jumped = { x: -9 };
  function playFrame(dt) {
    const s = game, before = s.tally.jumps;
    s.lag = lagNow();
    if (!body.seen || secs() - (body.lastT || 0) > 0.8) E.legs(s, 0);
    const run = Math.floor((s.hero.runT * 2.35) / Math.PI);
    E.tick(s, dt);
    if (s.hero.ground && Math.floor((s.hero.runT * 2.35) / Math.PI) !== run) { snd.step(clamp(s.hero.vx / 6, 0, 1)); if (s.hero.vx > 4.4) fx.burst(s.hero.x - 0.2, -s.hero.h, 1, ['rgba(255,255,255,.7)'], { k: 'dust', v: 1, g: -1, r: 0.1, life: 0.35 }); }
    if (s.tally.jumps !== before) jumped = { x: s.hero.x };
    // got over it: one more jump that this child knows
    if (s.hero.ground && jumped.x > -9 && s.hero.x > jumped.x + 1) { const a = jumped.x; for (const q of s.lv.gaps) if (q.x0 > a - 1 && q.x1 < s.hero.x + 0.3 && q.x0 < s.hero.x) know('gap'); for (const q of s.lv.blocks) if (q.x > a - 0.6 && q.x + q.w < s.hero.x + 0.2) know('block'); jumped = { x: -9 }; }
    react();
    cueNow(dt);
    if (s.over) { endStage(); return; }
    if (company >= 2) { stepBack('crowd'); return; }
    const near = M.tooNear(body, cam.h);
    nearFor = near ? nearFor + dt : Math.max(0, nearFor - dt * 2);
    stopFor = near === 2 ? stopFor + dt : 0;
    if (stopFor > 0.5) { stepBack('close'); return; }
    if (nearFor > 0.4 && nearFor - dt <= 0.4) { snd.warn(); say('Step back', true); }
    driftFor = !near && M.leaving(body, whole()) ? driftFor + dt : 0;
    if (body.lostFor > 2 || secs() - (body.lastT || 0) > 4) pause('lost');
  }

  /** Too close to the screen, or somebody else too close to the child: the game stops, and the big picture shows. */
  let backFor = 0, backOk = 0;
  const STOP = { close: ['Too close! Walk back into the shape', 'Too close! Walk back'], crowd: ['Stop! Somebody is too close. One runner at a time!', 'Make some room!'] };
  function stepBack(why) {
    pausedFor = why;
    backFor = backOk = 0;
    snd.warn();
    say(STOP[why][0], true);
    show('back');
  }
  const farEnough = () => body.seen && body.lostFor === 0 && body.size < M.NEAR.start * cam.h && company === 0;
  function runBack(dt) {
    backFor += dt;
    backOk = farEnough() ? backOk + dt : 0;
    if (backOk > (pausedFor === 'crowd' ? 2 : 0.9)) resume();
    else if (backFor > 6) { backFor = 0; say(STOP[pausedFor === 'crowd' ? 'crowd' : 'close'][0]); }
    if (secs() - (body.lastT || 0) > 6) pause('lost');
  }

  const PAUSE = { lost: ['Where did you go?', 'Come back in front of the camera and the run goes on.'], button: ['Paused', 'Take your time.'] };
  let foundFor = 0;
  function pause(why) {
    if (screen !== 'play' && screen !== 'back') return;
    pausedFor = why;
    foundFor = 0;
    hush();
    [$('pauseTitle').textContent, $('pauseSay').textContent] = PAUSE[why];
    if (why === 'lost') say('Come back in front of the camera', true);
    show('pause');
  }
  function resume() {
    if (!game) return;
    pausedFor = '';
    nearFor = stopFor = 0;
    company = 0;
    hush();
    // walking back into place is not running: the hero waits for fresh steps
    body.steps = []; body.cadence = 0;
    E.legs(game, 0);
    game.best = [];
    if (game.hero.ground) game.hero.vx = 0;
    game.pending = null;
    show('play');
  }

  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.800l3.050 6.500 7.150.9-5.250 4.900 1.350 7.050L12 17.700l-6.300 3.450 1.350-7.050L1.800 9.200l7.150-.9z"/></svg>';
  let next = { n: 1, flag: -1 }, doneAt = 0, doneJump = -9, doneSay = '', lastDone = -1;
  function endStage() {
    const s = game, n = s.n, won = s.phase === 'won', champion = won && n === LAST;
    played++;
    if (won) { save.stars[n] = Math.max(save.stars[n] || 0, s.stars); save.ease[n] = 0; next = { n: champion ? 1 : n + 1, flag: -1 }; } else { save.ease[n] = Math.min(2, (save.ease[n] || 0) + 1); next = { n, flag: s.flag }; }
    if (won) save.pick = next.n;
    keep();
    const title = champion ? 'You won back every bell!' : won ? `${s.lv.name} done!` : 'Out of hearts!';
    $('doneTitle').textContent = title;
    $('doneStars').innerHTML = STAR.repeat(3);
    [...$('doneStars').children].forEach((el, i) => el.classList.toggle('on', i < s.stars));
    $('doneStars').setAttribute('role', 'img');
    $('doneStars').setAttribute('aria-label', `${s.stars} of 3 stars`);
    $('doneStars').hidden = !won;
    const box = $('doneTally');
    box.textContent = '';
    for (const [v, one, many] of [[stepsMade, 'step you ran', 'steps you ran'], [s.tally.jumps, 'jump', 'jumps'], [s.tally.foes, 'Snaggle boxed', 'Snaggles boxed'], [s.got, 'bell', 'bells']]) {
      const d = document.createElement('div'), b = document.createElement('b');
      b.textContent = String(v);
      d.append(b, v === 1 ? one : many);
      box.append(d);
    }
    const to = E.STAGES[next.n - 1];
    $('doneGo').textContent = won ? (champion ? 'Play again' : `Go to ${to.name}`) : 'Try again';
    doneSay = won ? (champion ? 'run it all again' : `go to ${to.name}`) : next.flag >= 0 ? 'go on from the flag' : 'try again';
    doneAt = performance.now();
    doneJump = lastDone = -1;
    show('done');
    if (won) snd.cheer(1.2);
    say(`${title} ${played % 3 === 0 ? 'Time for a drink of water.' : ''}`, true);
  }
  /** A breather, then a jump starts the next stage, so nobody has to walk to the screen. */
  function runDone() {
    const rest = played % 3 === 0 ? 25 : 8;
    const left = Math.ceil(rest - (performance.now() - doneAt) / 1000);
    const text = left > 0 ? (rest > 10 ? `Get a drink of water. ${left}` : `Catch your breath. ${left}`) : `Jump to ${doneSay}!`;
    if ($('doneSay').textContent !== text) $('doneSay').textContent = text;
    if (left <= 0 && lastDone !== 0) { lastDone = 0; doneJump = -9; say(text, true); }
    if (left <= 0 && stream && body.seen && secs() - doneJump < 0.6) goNext();
    if (left < -120) leave(); // everyone has wandered off: turn the camera off
  }
  function goNext() {
    save.pick = next.n;
    keep();
    if (!stream) { turnOn(); return; }
    if (M.spot(body, whole(), cam.h) === 'back') { startCheck(); return; }
    startStage(next.n, next.flag);
  }
  function leave() {
    if (screen === 'done') { save.pick = next.n; keep(); }
    closeCamera();
    hush();
    game = null;
    pausedFor = '';
    fx.clear();
    sound.play(E.STAGES[save.pick - 1].place);
    show('home');
  }

  // ---- drawing ----------------------------------------------------------------------------------
  function easeView(s, dt, at) {
    S.follow(view, at || L, s, dt);
    g.fast += (Math.max(0, (s.hero.vx - 4.4) / 1.6) - g.fast) * (1 - Math.exp(-dt * 6));
    g.live.land = Math.max(0, g.live.land - dt * 5);
    g.shake = Math.max(0, g.shake - dt * 3.5);
  }
  function paint(s, dt, hud, at) {
    Object.assign(g, { L: at || L, W: sceneryOf(s.lv.place), s, dt, calm: calm.matches, marks: s.n <= 2 || s.easy > 0 ? 1 : (save.know.gap || 0) < 14 ? 0.8 : 0 });
    S.drawStage(ctx, g);
    if (!hud) return;
    S.drawHud(ctx, g);
    S.drawBanner(ctx, g);
    if (s.t > 2.6 || s.fight >= 0) S.drawCue(ctx, g);
    if (nearFor > 0.4) A.words(ctx, 'Step back a little', W / 2, H * 0.9, Math.min(H * 0.08, W * 0.07), '#fff', { max: W * 0.8 });
    else if (driftFor > 1) A.words(ctx, M.leaving(body, whole()) === 'left' ? '⬅ Step this way' : 'Step this way ➡', W / 2, H * 0.9, Math.min(H * 0.08, W * 0.07), '#fff', { max: W * 0.8 });
  }

  /** Behind the menus the hero runs through the chosen stage by themselves. */
  let demo = null;
  function drawDemo(dt) {
    const n = save.pick;
    if (!demo || demo.n !== n || demo.s.over || demo.s.t > 26) { demo = { n, s: E.createState(n, { lag: 0 }), hand: 'L', next: 0 }; view = g.view = S.newView(); demo.s.t = 4; fx.clear(); g.flagAt = {}; }
    const s = demo.s, p = s.hero;
    if (!calm.matches || demo.s.time < 0.5) {
      let c = 2.9;
      const list = E.ahead(s), hop = list.find((a) => ['gap', 'block', 'step', 'roller'].includes(a.what) && a.d > -0.3), spout = list.find((a) => a.what === 'vent');
      if (spout && spout.d < 1.8 && spout.d > 0.3 && E.VENT.off - E.ventPhase(s, spout.vent) < 1.1) c = 0;
      if (hop && hop.d < 6 && hop.w > 3) c = 4.3;
      if (s.bridges.some((b) => b.on)) c = 4.3;
      E.legs(s, c);
      if (hop && p.ground && hop.d < (hop.what === 'gap' ? 0.5 : hop.what === 'roller' ? 2.7 : 1.2)) E.jump(s);
      if (s.fight >= 0) { const f = s.foes[s.fight]; if (f.act === 'lift' && f.until - s.t < 0.15 && p.ground) E.jump(s); else if (f.act !== 'lift' && s.t > demo.next && s.t - f.fightT > 0.7) { demo.hand = demo.hand === 'L' ? 'R' : 'L'; E.punch(s, demo.hand); demo.next = s.t + 0.42; } }
      E.tick(s, dt);
    }
    for (const e of E.drain(s)) { if (e.type === 'hit' || e.type === 'break') fx.bang(e.x - (e.big ? 1.05 : 0.6), -e.h - 0.95, 0.7, '#ffd23f', 'Bop!'); if (e.type === 'down') fx.foe(e.x, -e.h, e.kind, e.big); if (e.type === 'plank') fx.plank(e.x, -e.h); if (e.type === 'land') g.live.land = 1; if (e.type === 'bell') fx.burst(e.x, -e.h, 5, ['#ffd23f', '#fff'], { k: 'star', v: 3, g: 4, r: 0.06, life: 0.4 }); if (e.type === 'jump' && e.pad) g.padHit = { x: e.x, t: g.clock }; }
    easeView(s, dt, menuL);
    paint(s, dt, false, menuL);
  }

  /** The dashed shape to stand in, and the hero who does what the child does. */
  function drawMirror(dt) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(42,31,61,.3)';
    ctx.fillRect(0, 0, W, H);
    if (!map) return;
    const ok = screen === 'check' ? goodFor > 0.6 : farEnough(), seen = body.seen && body.anchor;
    const u = ok && seen ? body.unit * map.k : 0.205 * cam.h * map.k, at = ok && seen ? put(body.anchor) : { x: W / 2, y: map.oy + cam.h * map.k * 0.33 };
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.lineWidth = Math.max(5, H * 0.011);
    ctx.lineCap = 'round';
    ctx.setLineDash([H * 0.028, H * 0.026]);
    ctx.lineDashOffset = calm.matches ? 0 : -g.clock * H * 0.04;
    ctx.strokeStyle = ok ? S.C.LIME : '#fff';
    ctx.beginPath(); ctx.arc(0, -0.62 * u, 0.42 * u, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-0.3 * u, -0.32 * u); ctx.bezierCurveTo(-0.85 * u, -0.1 * u, -0.8 * u, 0.6 * u, -0.6 * u, 1.15 * u); ctx.lineTo(-0.55 * u, 2.62 * u); ctx.lineTo(0.55 * u, 2.62 * u); ctx.lineTo(0.6 * u, 1.15 * u); ctx.bezierCurveTo(0.8 * u, 0.6 * u, 0.85 * u, -0.1 * u, 0.3 * u, -0.32 * u); ctx.stroke();
    ctx.restore();
    if (screen === 'check' && mimic) {
      const want = E.speedOf(body.cadence);
      mimic.v += (want - mimic.v) * (1 - Math.exp(-dt * 9)); mimic.run += mimic.v * dt * 2.35;
      if (mimic.air) { mimic.vy -= 20 * dt; mimic.h += mimic.vy * dt; if (mimic.h <= 0) { mimic.h = 0; mimic.air = 0; } }
      const fist = mimic.fist && g.clock - mimic.fist.t < 0.28 ? { hand: mimic.fist.hand, k: (g.clock - mimic.fist.t) / 0.28 } : null, z = Math.min(H * 0.19, W * 0.17), bx = Math.max(z * 1.05, W * 0.13), by = H * 0.8;
      ctx.save(); ctx.translate(bx, by); A.dab(ctx, 0, 0, z * 0.95, z * 0.2, 'rgba(42,31,61,.75)'); A.dab(ctx, 0, -z * 0.03, z * 0.86, z * 0.15, S.C.GOLD);
      ctx.translate(0, -mimic.h * z); ctx.scale(z, z); A.hero(ctx, { t: g.clock, v: mimic.v, run: mimic.run, air: !!mimic.air, vy: mimic.vy, fist, box: !!fist || (ok && tryNow === 2 && mimic.v < 0.4 && !mimic.air) }); ctx.restore();
    }
    if (screen === 'back') A.words(ctx, ok ? 'Great, stay there!' : STOP[pausedFor === 'crowd' ? 'crowd' : 'close'][1], W / 2, H * 0.86, Math.min(H * 0.13, W * 0.1), ok ? S.C.LIME : '#fff', { max: W * 0.92 });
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
      ox = window.innerWidth - cam.w * k - 14; oy = window.innerHeight - cam.h * k - 14;
      video.style.borderRadius = `${14 / k}px`;
      video.style.outlineWidth = `${3 / k}px`;
    } else { k = map.k / d; ox = map.ox / d; oy = map.oy / d; video.style.borderRadius = '0'; }
    video.style.transform = `translate(${(ox + cam.w * k).toFixed(1)}px, ${oy.toFixed(1)}px) scale(${(-k).toFixed(4)}, ${k.toFixed(4)})`;
  }

  let last = 0;
  function frame(ms) {
    requestAnimationFrame(frame);
    const real = (ms - last) / 1000;
    last = ms;
    const dt = clamp(real, 0, 0.05);
    if (!dt) return;
    g.clock += dt;
    // too slow to be fun: fewer dots, same game
    if (screen === 'play' && real > 0.03 && real < 0.5) { slowFor += real; if (slowFor > 3 && sharp > 0.55) { sharp *= 0.8; slowFor = 0; size(); } } else slowFor = Math.max(0, slowFor - dt * 0.5);
    if (stream && cam.w && (screen === 'check' || screen === 'back' || screen === 'play' || screen === 'pause')) { fit(); placeVideo(); }
    if (screen === 'check') { runCheck(dt); if (screen === 'check') { drawMirror(dt); return; } }
    if (screen === 'back') { runBack(dt); if (screen === 'back') { drawMirror(dt); return; } }
    if (screen === 'play' && game) { playFrame(dt); if (!game || screen !== 'play') return; easeView(game, dt); paint(game, dt, true); return; }
    if (screen === 'pause' && game) {
      if (pausedFor === 'lost') { foundFor = body.seen && body.lostFor === 0 && secs() - (body.lastT || 0) < 1 ? foundFor + dt : 0; if (foundFor > 1) { resume(); return; } }
      paint(game, 0, false); return;
    }
    if (screen === 'done') { runDone(); if (screen === 'done' && game) { easeView(game, dt); paint(game, dt, false); } return; }
    drawDemo(dt);
  }

  // ---- the home and get-ready pictures ------------------------------------------------------------------
  const thumbs = {};
  function thumb(n) {
    if (thumbs[n]) return thumbs[n];
    const w = 264, h = 150, T = 44, st = E.STAGES[n - 1], c = A.makeCanvas(w, h), x = c.getContext('2d'), P = World.paint(st.place, w, h, T);
    World.drawBack(x, P, n * 2.3, 0);
    x.save(); x.scale(T, T);
    const y = (h * 0.76) / T, W1 = w / T;
    World.drawPit(x, P, 0, W1, y + 0.55, 1, 1);
    World.drawGround(x, P, { x0: -1, x1: W1 * 0.54 }, y, 2); World.drawGround(x, P, { x0: W1 * 0.76, x1: W1 + 1 }, y, 2);
    x.save(); x.translate(W1 * 0.89, y); x.scale(0.78, 0.78); A.foe(x, n === 5 || n === LAST ? 'boss' : st.foe, { t: n, act: 'guard' }); x.restore();
    x.restore();
    return (thumbs[n] = c);
  }
  function drawStages() {
    const box = $('stages');
    if (!box.children.length) for (let n = 1; n <= LAST; n++) {
      const el = document.createElement('button'), cv = document.createElement('canvas'), b = document.createElement('b'), small = document.createElement('small');
      el.type = 'button'; el.className = 'stage'; cv.width = 264; cv.height = 150;
      cv.getContext('2d').drawImage(thumb(n), 0, 0);
      b.textContent = `${n}. ${E.STAGES[n - 1].name}`;
      el.append(cv, b, small);
      el.setAttribute('role', 'radio');
      el.addEventListener('click', () => { if (!open(n)) return; save.pick = n; keep(); sound.start(); snd.tap(); sound.play(E.STAGES[n - 1].place); drawStages(); });
      box.append(el);
    }
    [...box.children].forEach((el, i) => {
      const n = i + 1, st = save.stars[n] || 0;
      el.disabled = !open(n);
      el.setAttribute('aria-checked', String(save.pick === n));
      el.querySelector('small').textContent = st ? '★'.repeat(st) + '☆'.repeat(3 - st) : open(n) ? 'Ready' : 'Locked';
      el.querySelector('small').className = st ? 'gold' : '';
    });
    box.children[save.pick - 1].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /** The four little pictures on the get-ready screen. */
  function drawSteps() {
    const P = World.paint('hills', 480, 300, 100);
    for (const cv of document.querySelectorAll('[data-pic]')) {
      const w = cv.width = 480, h = cv.height = 300, x = cv.getContext('2d'), kind = cv.dataset.pic;
      World.drawBack(x, P, { space: 0, jog: 4, jump: 9, box: 15 }[kind], 0);
      x.save(); x.scale(100, 100);
      const y = 2.5;
      const hero = (px, o, up, z) => { x.save(); x.translate(px, y - (up || 0)); x.scale(z || 1.12, z || 1.12); A.shadow(x, 0.45, 1); A.hero(x, Object.assign({ t: 1 }, o)); x.restore(); };
      const go = (a, b, c, d) => { A.stroke(x, [[a, b], [c, d]], 0.17, A.INK); A.stroke(x, [[a, b], [c, d]], 0.09, '#fff'); };
      if (kind === 'jump') { World.drawPit(x, P, 0, 4.8, y + 0.3, 1, 1); World.drawGround(x, P, { x0: -1, x1: 1.5 }, y, 1); World.drawGround(x, P, { x0: 3.3, x1: 6 }, y, 1); hero(2.35, { air: true, vy: 5 }, 0.62); A.stroke(x, [[1.05, 1.7], [1.35, 0.6], [2.0, 0.5]], 0.09, '#fff', true); } else World.drawGround(x, P, { x0: -1, x1: 6 }, y, 1);
      if (kind === 'space') {
        hero(3.45, {}, 0, 0.98); x.setLineDash([0.16, 0.12]); x.strokeStyle = '#fff'; x.lineWidth = 0.075; x.beginPath(); x.ellipse(3.45, y + 0.02, 1.1, 0.2, 0, 0, 7); x.stroke(); x.setLineDash([]);
        A.solid(x, A.rounded(0.2, 0.7, 1.2, 0.8, 0.08), A.INK, { line: 0 }); A.solid(x, A.rounded(0.28, 0.78, 1.04, 0.64, 0.04), '#7fd6f5', { line: 0 }); A.solid(x, A.rounded(0.1, 1.7, 1.4, 0.13, 0.04), '#8a5532', { line: 0.03 }); for (const q of [0.24, 1.26]) A.solid(x, A.rounded(q, 1.8, 0.11, 0.72, 0.03), '#8a5532', { line: 0.03 }); A.stroke(x, [[0.8, 1.45], [0.8, 1.7]], 0.12, A.INK); A.dab(x, 0.8, 0.735, 0.03, 0.03, '#fff'); x.setLineDash([0.02, 0.18]); A.stroke(x, [[1.6, 2.66], [2.35, 2.66]], 0.08, '#fff'); x.setLineDash([]);
      } else if (kind === 'jog') { hero(1.35, { v: 2, run: 0.6 }, 0, 0.98); hero(3.35, { v: 6, run: 0.3 }, 0, 0.98); go(1.98, 2.02, 2.2, 2.02); for (const q of [0, 0.3]) go(4.0 + q, 1.75 + q * 0.6, 4.35 + q * 0.6, 1.75 + q * 0.6); } else if (kind === 'box') { hero(1.55, { box: true, fist: { hand: 'R', k: 0.45 } }); x.save(); x.translate(3.6, y); A.foe(x, 'tuft', { t: 1, act: 'guard', hit: 0.9 }); x.restore(); A.solid(x, A.starPath(2.78, 1.38, 0.36, 10, 0.6, 0.2), '#ffd23f', { line: 0.04 }); }
      x.restore();
      void w; void h;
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

  $('playBtn').addEventListener('click', () => { sound.start(); snd.tap(); sound.play(E.STAGES[save.pick - 1].place); show('setup'); getTracker().catch(() => {}); });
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
