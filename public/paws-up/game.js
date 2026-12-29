/* Paws Up: screens, camera, and the loop that ties the parts together. The body tracker (its code and
   its model) is Fizzquake's own, loaded from there, so the site carries it once.
   The camera stream lives only in the <video> element and is stopped as soon as play ends. */
(function () {
  'use strict';
  const { FizzTracker, PawsInk: I, PawsMoves: M, PawsEngine: E, PawsBoxers: B, PawsRing: Ring, PawsScene: S, PawsSound } = window;
  const { clamp, lerp } = I;
  const $ = (id) => document.getElementById(id);
  const video = $('cam');
  const canvas = $('view');
  const ctx = canvas.getContext('2d');
  const BASE = new URL('vendor/', new URL(document.querySelector('script[src*="tracker.js"]').src)).href;
  const KEY = 'pawsup.v1';
  const sound = PawsSound.create();
  const snd = sound.sounds;
  const fx = S.createFx();
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const LAST = E.FOES.length - 1;

  let save = { stars: {}, pick: 0, hero: 'ziggy', ease: {}, muted: false, learned: { any: 0, duck: 0, lean: 0 } };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* starts fresh */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window */ } };
  const open = (i) => i === 0 || !!save.stars[E.FOES[i - 1].id];
  if (!(save.pick >= 0 && save.pick <= LAST) || !open(save.pick)) save.pick = 0;
  if (!B.HEROES.includes(save.hero)) save.hero = B.HEROES[0];

  let screen = 'home';
  let W = 0, H = 0;
  let sharp = 1; // drops on a device that can't keep up
  let slowFor = 0;
  let L = null; // how everything sits on this screen
  let painted = { key: '' };
  let tracker = null, trackerJob = null, stream = null, wake = null;
  let trackOn = 0;
  const cam = { w: 0, h: 0 };
  let map = null;
  let body = M.createBody();
  let fight = null;
  const live = { duck: 0, lean: 0, punch: { L: 0, R: 0 }, miss: { L: null, R: null }, out: { L: 0, R: 0 } };
  const view = { x: 0, y: 0 };
  let ghosts = { you: 1, them: 1 };
  let shake = 0, flash = 0;
  let pausedFor = '';
  let played = 0; // fights since the camera came on
  let doneAt = 0;
  let company = 0; // how often in a row somebody else was seen next to the child
  const rate = { n: 0, from: 0, fps: 0, late: 0.12 };
  const secs = () => performance.now() / 1000;

  // ---- small helpers ------------------------------------------------------------------------
  function size() {
    const cssW = window.innerWidth, cssH = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1.9e6 / Math.max(1, cssW * cssH))) * sharp;
    W = canvas.width = Math.max(1, Math.round(cssW * dpr));
    H = canvas.height = Math.max(1, Math.round(cssH * dpr));
    L = S.layout(W, H);
    painted = { key: '' };
  }
  function ringOf(place) {
    const key = `${place} ${W} ${H}`;
    if (painted.key !== key) painted = { key, bg: Ring.paint(W, H, place) };
    return painted.bg;
  }
  window.addEventListener('resize', size);
  size();

  function show(name) {
    screen = name;
    for (const id of ['home', 'setup', 'load', 'check', 'done', 'oops', 'pause']) $(id).hidden = id !== name;
    $('pauseBtn').hidden = name !== 'play';
    document.body.classList.toggle('boxing', name === 'play'); // the score is on top, so the buttons move down
    video.classList.toggle('on', !!stream && ['check', 'back', 'play', 'pause'].includes(name));
    video.classList.toggle('mini', name === 'play' || name === 'pause');
    if (stream && cam.w) { fit(); placeVideo(); }
    if (name === 'home') { drawChoices(); demo = null; }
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
    // more pictures a second smear a fast fist less, so ask for them where the camera has them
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
      const d = M.dodge(body);
      // the fight runs on: say when it was, not when it was noticed
      if (screen === 'play' && fight) E.body(fight, { t: fightTimeAt(takenAt), duck: d.duck, lean: d.lean });
      for (const e of M.takeEvents(body)) punched(e);
      rate.n++;
      const ms = performance.now();
      if (ms - rate.from > 1000) { rate.fps = (rate.n * 1000) / (ms - rate.from); rate.n = 0; rate.from = ms; }

      // now and then, a look beside the child: nobody may stand where the fists fly
      if ((screen === 'play' || screen === 'check' || screen === 'back') && body.seen && now - lookedAt > (company ? 0.35 : 0.9)) {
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
    NotAllowedError: ['The camera is off', 'Paws Up needs to see you box. Press Try again and choose Allow. If nothing asks, open this site\'s settings in the browser, set Camera to Allow, and load the page again.'],
    NotFoundError: ['No camera here', 'This device has no camera that the browser can use. Try Paws Up on an iPad or on a laptop with a camera.'],
    NotReadableError: ['The camera stopped', 'Another app may be using it. Close other apps that use the camera, then press Try again.'],
    NoCameraApi: ['No camera here', 'This browser can\'t use the camera on this page. Open the games site in Safari or Chrome and try again.'],
    tracker: ['The fight is off', 'This device could not start the part that follows your moves. Close other tabs and press Try again. An older device may not be able to run this game.'],
  };
  const SAME = { OverconstrainedError: 'NotFoundError', DevicesNotFoundError: 'NotFoundError', SecurityError: 'NotAllowedError', PermissionDeniedError: 'NotAllowedError', AbortError: 'NotReadableError', TrackStartError: 'NotReadableError' };
  function oops(name) {
    closeCamera();
    hush();
    fight = null;
    const [a, b] = OOPS[SAME[name] || name] || OOPS.tracker;
    $('oopsTitle').textContent = a;
    $('oopsSay').textContent = b;
    show('oops');
  }

  async function turnOn() {
    sound.start();
    if (window.speechSynthesis && !save.muted) say('Paws up!', true); // a tap is needed once before the voice may speak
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
      if (screen === 'load') { console.warn('Paws Up:', e); oops(e && (OOPS[e.name] || SAME[e.name]) ? e.name : 'tracker'); }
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

  // ---- standing in the right spot, and the first punches ---------------------------------------------
  /** How the camera picture fills the screen, and which part of it shows. */
  function fit() {
    const k = Math.max(W / cam.w, H / cam.h);
    map = { k, ox: (W - cam.w * k) / 2, oy: (H - cam.h * k) / 2 };
  }
  const put = (p) => ({ x: map.ox + p.x * map.k, y: map.oy + p.y * map.k });
  // the child only has to fit the camera's picture, not the part of it that a wide screen shows
  const whole = () => ({ x0: 0, y0: 0, x1: cam.w, y1: cam.h });
  const NEED = 3; // punches that start the fight
  const SPOT_SAY = {
    nobody: 'Stand where the camera can see you', back: 'Take a big step back', closer: 'Come a little closer',
    left: 'Step this way ⬅', right: 'Step this way ➡', higher: 'Tip the screen back a little', lower: 'Tip the screen down a little',
    crowd: 'One boxer at a time! Make some room', good: 'Punch the air 3 times!',
  };
  const spoken = (k) => (k === 'left' || k === 'right' ? 'Step to the middle' : k === 'good' ? 'Punch the air three times to start!' : SPOT_SAY[k]);
  let goodFor = 0, spotNow = 'nobody', warmUp = 0;
  function startCheck() {
    goodFor = 0;
    warmUp = 0;
    show('check');
  }
  function punched(e) {
    live.punch[e.hand] = 1;
    if (screen === 'check') {
      if (goodFor < 0.5) return;
      warmUp++;
      snd.hit(0.3, warmUp + 1);
      const a = body.arms[e.hand], p = put({ x: body.anchor.x + a.x * body.unit, y: body.anchor.y + a.y * body.unit });
      fx.bang(p.x, p.y, H * 0.09, '#ffd52e', String(Math.min(warmUp, NEED)));
      return;
    }
    if (screen !== 'play' || !fight) { live.punch[e.hand] = 0; return; }
    E.punch(fight, { t: fight.t, hand: e.hand });
    react();
  }
  const raised = (least) => body.seen && Math.max(body.arms.L.up, body.arms.R.up) > least;
  function runCheck(dt) {
    spotNow = company >= 2 ? 'crowd' : M.spot(body, whole(), cam.h);
    // a punch changes the shape a little, so only a real walk away starts the count again
    goodFor = spotNow === 'good' ? Math.min(3, goodFor + dt) : Math.max(0, goodFor - dt);
    if (goodFor === 0) warmUp = 0;
    if (warmUp >= NEED) { hush(); startFight(); return; }
    const text = spotNow === 'good' || goodFor > 0.8 ? (warmUp ? `${NEED - warmUp} more!` : SPOT_SAY.good) : SPOT_SAY[spotNow];
    if (!warmUp) say(spoken(spotNow));
    if ($('checkSay').textContent !== text) $('checkSay').textContent = text;
    $('speedNote').textContent = rate.fps ? `Following you ${Math.round(rate.fps)} times a second${rate.fps < 12 ? '. That is slow for fast fists: more light and fewer open tabs help' : ''}` : 'Getting started';
  }

  // ---- the fight --------------------------------------------------------------------------------------
  function startFight() {
    const foe = E.FOES[save.pick];
    fight = E.createFight({ foe, seed: (Date.now() % 100000) + 1, ease: save.ease[foe.id] || 0, learned: save.learned });
    ghosts = { you: 1, them: 1 };
    live.punch.L = live.punch.R = 0;
    pausedFor = '';
    fx.clear();
    shake = flash = 0;
    nearFor = stopFor = driftFor = 0;
    sound.play(foe.place);
    show('play');
    snd.cheer(1);
    say(`You against ${foe.name}, ${foe.kind}!`, true);
  }

  const CALL = { duck: 'Duck!', lean: 'Lean!', any: 'Dodge!' };
  const WAIT = { duck: 'Duck down low!', lean: 'Lean to one side!', any: 'Duck, or lean to the side!' };
  let head = { x: 0, y: 0 };
  /** Turns what happened in the fight into sounds, sparks and words. */
  function react() {
    const s = fight, big = L.big, u = L.u;
    for (const e of E.drain(s)) {
      const side = e.hand === 'L' ? -1 : 1, hx = head.x + side * u * 0.22, hy = head.y;
      if (e.hand) live.miss[e.hand] = null;
      if (e.type === 'landed') {
        const sup = e.kind === 'super', op = e.kind === 'open';
        if (sup) snd.super(); else snd.hit(op ? 1 : 0.4, op ? e.combo : 1);
        fx.bang(hx, hy, u * (sup ? 1.1 : op ? 0.6 : 0.4), sup ? '#ff7a2f' : '#ffd52e', sup ? 'Super!' : op ? ['Pow!', 'Bam!', 'Wham!', 'Bop!'][e.combo % 4] : '');
        fx.stars(hx, hy, u * 0.3, sup ? 18 : op ? 6 : 2, ['#ffd52e', '#fff', '#6fe3ff']);
        shake = Math.max(shake, sup ? 1 : op ? 0.32 : 0.12);
        if (e.combo >= 4 && op) fx.text(`${e.combo} in a row!`, W / 2, H * 0.56, big * 0.72, '#fff', 0.7);
      } else if (e.type === 'blocked') {
        snd.block();
        fx.bang(hx, hy + u * 0.1, u * 0.3, '#d5dbe8', '');
        if (s.tally.blocked % 5 === 2) fx.text(e.side === 'both' ? 'Blocked! Wait and dodge' : 'Blocked! Use the other hand', W / 2, H * 0.56, big * 0.62, '#fff', 1.1);
      } else if (e.type === 'slipped') {
        snd.swish();
        const d = s.slip.side, moved = s.t - s.slip.t0 > 0.05 || s.act.kind === 'dance';
        live.miss[e.hand] = { x: head.x - d * u * (moved ? 0.75 : 0.25), y: head.y - u * (s.slip.low ? (moved ? 0.8 : 0.45) : 0) }; // over the head, or past the ear
        fx.dust(head.x, L.feet, u * 0.3, 3);
        if (s.tally.slipped % 3 === 1) fx.text(s.tally.slipped % 9 === 4 ? 'Dodge first, then punch!' : ['Too quick!', 'Missed!', 'Nope!'][s.tally.slipped % 4 % 3], W / 2, H * 0.56, big * 0.66, '#fff', 0.9);
      } else if (e.type === 'dance') { snd.swish(); fx.dust(head.x, L.feet, u * 0.4, 6); fx.text('Watch out!', W / 2, H * 0.56, big * 0.8, '#ffb21f', 0.8); } else if (e.type === 'whiff') snd.swish();
      else if (e.type === 'wind') { snd.wind(e.dodge); if ((save.learned[e.dodge] || 0) < 6 && !(e.dodge === 'any' && save.learned.any > 2)) say(CALL[e.dodge], true); } else if (e.type === 'waiting') say(WAIT[e.dodge], true);
      else if (e.type === 'strike') snd.strike();
      else if (e.type === 'dodged') { snd.dodge(e.streak); for (const k of Object.keys(save.learned)) save.learned[k] = Math.min(9, s.learned[k]); if (e.streak > 1 || e.last) fx.text(e.streak > 1 ? `${e.streak} dodges!` : 'Nice dodge!', W / 2, H * 0.3, big * 0.7, S.C.LIME, 0.8); } else if (e.type === 'charged') { snd.charged(); fx.text('Super punch ready!', W / 2, H * 0.4, big * 0.9, S.C.GOLD, 1.2); say('Super punch!', true); } else if (e.type === 'hurt') {
        snd.ouch(e.graze ? 0.5 : 1);
        shake = Math.max(shake, e.graze ? 0.35 : 1);
        flash = e.graze ? 0.45 : 1;
        fx.stars(W / 2 - e.side * u * 0.3, H * 0.42, u * 0.34, e.graze ? 4 : 11, ['#ffd52e', '#fff', '#ff9ecb']);
        if (e.graze) fx.text('Almost!', W / 2, H * 0.34, big * 0.75, '#fff', 0.8);
      } else if (e.type === 'open') snd.dizzy();
      else if (e.type === 'round') { snd.count(1); say(`Round ${e.n}`, true); } else if (e.type === 'bell') { snd.bell(1); say('Box!', true); } else if (e.type === 'down') { snd.fall(); if (e.who === 'them') snd.cheer(1.2); shake = 0.8; } else if (e.type === 'count') { snd.count(e.n); say(String(e.n), true); } else if (e.type === 'time') { snd.bell(3); fx.text('Time!', W / 2, H * 0.6, big, '#fff', 1.4); } else if (e.type === 'roundOver') {
        if (e.why === 'ko') snd.bell(3);
        if (e.who === 'you') { fx.confetti(W, H, 70); snd.cheer(1.4); } else snd.lose();
        if (!e.last) say(e.who === 'you' ? 'You win the round!' : `${s.foe.name} wins the round. Shake out your arms!`, true);
      }
    }
  }

  let nearFor = 0, stopFor = 0, driftFor = 0;
  // On a slow device the fight runs slower than the clock on the wall, so remember which moment was when.
  const ticks = [];
  function fightTimeAt(real) {
    let t = fight.t;
    for (let i = ticks.length - 1; i >= 0 && ticks[i].fight === fight && ticks[i].real > real; i--) t = ticks[i].from;
    return t;
  }
  function playFrame(dt) {
    fight.wait = Math.min(0.5, Math.max(0.16, rate.late + 0.08));
    const from = fight.t;
    E.tick(fight, dt);
    ticks.push({ fight, real: secs(), from });
    if (ticks.length > 90) ticks.shift();
    react();
    if (fight.over) { endFight(); return; }
    if (company >= 2) { stepBack('crowd'); return; }
    const near = M.tooNear(body, cam.h);
    nearFor = near ? nearFor + dt : Math.max(0, nearFor - dt * 2);
    stopFor = near === 2 ? stopFor + dt : 0;
    if (stopFor > 0.45) { stepBack('close'); return; }
    if (nearFor > 0.4 && nearFor - dt <= 0.4) { snd.warn(); say('Step back'); }
    driftFor = !near && M.leaving(body, whole()) ? driftFor + dt : 0;
    if (body.lostFor > 2.2 || secs() - (body.lastT || 0) > 4) pause('lost');
  }

  /** Too close to the screen, or somebody else too close to the child: the fight stops, and the big picture shows. */
  let backFor = 0, backOk = 0;
  const STOP = { close: ['Too close! Walk back into the shape', 'Too close! Walk back'], crowd: ['Stop! Somebody is too close. One boxer at a time!', 'Make some room!'] };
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
  }

  const PAUSE = { lost: ['Where did you go?', 'Come back in front of the camera and the fight goes on.'], button: ['Paused', 'Take your time.'] };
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
    if (!fight) return;
    pausedFor = '';
    nearFor = stopFor = 0;
    company = 0;
    hush();
    E.settleDown(fight); // a punch that was on its way when play stopped never lands
    show('play');
  }

  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.800l3.050 6.500 7.150.9-5.250 4.900 1.350 7.050L12 17.700l-6.300 3.450 1.350-7.050L1.800 9.200l7.150-.9z"/></svg>';
  let nextPick = 0, doneSay = '', lastDone = -1;
  function endFight() {
    const s = fight, stars = E.stars(s), id = s.foe.id, champion = s.won && save.pick === LAST;
    played++;
    nextPick = save.pick;
    if (s.won) { save.stars[id] = Math.max(save.stars[id] || 0, stars); snd.win(); } else snd.lose();
    save.ease[id] = E.nextEase(s, save.ease[id] || 0);
    if (s.won && !champion) nextPick = save.pick + 1;
    const next = E.FOES[nextPick];
    keep();
    const title = champion ? 'You are the champion!' : s.won ? `You beat ${s.foe.name}!` : `${s.foe.name} wins this time`;
    $('doneTitle').textContent = title;
    $('doneStars').innerHTML = STAR.repeat(3);
    [...$('doneStars').children].forEach((el, i) => el.classList.toggle('on', i < stars));
    $('doneStars').setAttribute('role', 'img');
    $('doneStars').setAttribute('aria-label', `${stars} of 3 stars`);
    $('doneStars').hidden = !s.won;
    const t = s.tally, box = $('doneTally');
    box.textContent = '';
    for (const [n, one, many] of [[t.landed, 'punch landed', 'punches landed'], [t.dodged, 'dodge', 'dodges'], [t.best, 'hit in a row', 'hits in a row'], [t.supers, 'super punch', 'super punches']]) {
      const d = document.createElement('div'), b = document.createElement('b');
      b.textContent = String(n);
      d.append(b, n === 1 ? one : many);
      box.append(d);
    }
    drawFace($('doneFace'), save.hero, { hurt: s.won ? Math.min(3, E.hurtOf(s.you)) : 4, face: { mood: s.won ? 'happy' : 'sad', look: { x: 0, y: 0 } } });
    $('doneGo').textContent = s.won && !champion ? `Box ${next.name}` : 'Box again';
    doneSay = s.won && !champion ? `box ${next.name}, ${next.kind}` : `box ${s.foe.name} again`;
    doneAt = performance.now();
    lastDone = -1;
    show('done');
    if (s.won) fx.confetti(W, H, 120);
    say(`${title} ${played % 3 === 0 ? 'Time for a drink of water.' : ''}`, true);
  }
  /** A breather, then a raised hand starts the next fight, so nobody has to walk to the screen. */
  function runDone() {
    const rest = played % 3 === 0 ? 30 : 10;
    const left = Math.ceil(rest - (performance.now() - doneAt) / 1000);
    const text = left > 0 ? (rest > 10 ? `Get a drink of water. ${left}` : `Shake out your arms. ${left}`) : `Raise a hand to ${doneSay}!`;
    if ($('doneSay').textContent !== text) $('doneSay').textContent = text;
    if (left <= 0 && lastDone !== 0) { lastDone = 0; say(text, true); body.arms.L.up = body.arms.R.up = 0; }
    if (left <= 0 && stream && raised(0.7)) goNext();
    if (left < -120) leave(); // everyone has wandered off: turn the camera off
  }
  function goNext() {
    save.pick = nextPick;
    keep();
    if (!stream) { turnOn(); return; }
    startCheck();
  }
  function leave() {
    if (nextPick !== save.pick && screen === 'done') { save.pick = nextPick; keep(); }
    closeCamera();
    hush();
    fight = null;
    pausedFor = '';
    fx.clear();
    sound.play(E.FOES[save.pick].place);
    show('home');
  }

  // ---- drawing ----------------------------------------------------------------------------------
  /** The child's moves, eased a little, so the view glides and the small animal doesn't shiver. */
  function easeLive(dt, duck, lean) {
    const k = 1 - Math.exp(-dt / 0.055), dead = (v) => (Math.abs(v) < 0.18 ? 0 : v);
    live.duck += (clamp(dead(duck), 0, 1.6) - live.duck) * k;
    live.lean += (clamp(dead(lean), -1.6, 1.6) - live.lean) * k;
    const move = calm.matches ? 0.45 : 1;
    view.x += (live.lean * move - view.x) * k;
    view.y += (live.duck * move - view.y) * k;
    for (const h of ['L', 'R']) live.punch[h] = Math.max(0, live.punch[h] - dt / 0.24);
  }

  /** Behind the menus, somebody who boxes well takes on whoever is chosen. */
  let demo = null;
  function drawDemo(clock, dt) {
    const foe = E.FOES[save.pick];
    if (!demo || demo.id !== foe.id || demo.s.over) {
      demo = { id: foe.id, s: E.createFight({ foe, seed: 7, learned: { any: 1, duck: 1, lean: 1 } }), next: 0, hand: 'L', duck: 0, lean: 0 };
      demo.s.phase = 'fight'; demo.s.act = { kind: 'ready', t0: 0, t1: 1.4, guard: '' };
    }
    const s = demo.s, a = s.act;
    s.clock = 40; s.you.power = 90; s.them.power = 80;
    if (!calm.matches || s.t < 1) E.tick(s, dt);
    const away = (a.kind === 'wind' && a.t1 - s.t < 0.2) || a.kind === 'strike';
    easeLive(dt, away && a.dodge === 'duck' ? 1.3 : 0, away && a.dodge !== 'duck' ? (a.side > 0 ? -1.3 : 1.3) : 0);
    E.body(s, { t: s.t, duck: live.duck, lean: live.lean });
    if (a.kind === 'open' && s.t > demo.next) { demo.hand = demo.hand === 'L' ? 'R' : 'L'; E.punch(s, { t: s.t, hand: demo.hand }); live.punch[demo.hand] = 1; demo.next = s.t + 0.36; }
    for (const e of E.drain(s)) if (e.type === 'landed') fx.bang(head.x + (e.hand === 'L' ? -1 : 1) * L.u * 0.2, head.y, L.u * 0.5, '#ffd52e', '');
    paint(s, clock, dt, false);
  }
  function paint(s, clock, dt, hud) {
    const g = {
      L, bg: ringOf(s.foe.place), s, hero: save.hero, clock, dt: pausedFor ? 0 : dt, fx, live, view, shake: calm.matches ? 0 : shake, flash: calm.matches ? flash * 0.4 : flash, ghosts, hud,
      hints: (q) => (save.learned[q.act.dodge] || 0) < 9 || q.foe.id === 'noodle', near: nearFor > 0.4, drift: driftFor > 1 ? M.leaving(body, whole()) : '',
    };
    S.draw(ctx, g);
    head = g.head;
  }

  /** The dashed shape to stand in, with gloves on the child's own hands. */
  function drawMirror(clock, dt) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(43,19,48,.3)';
    ctx.fillRect(0, 0, W, H);
    if (!map) return;
    const ok = screen === 'check' ? spotNow === 'good' || goodFor > 0.8 : farEnough();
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
    if (seen && (screen === 'check' || pausedFor === 'close')) for (const [k, i, d] of [['L', 9, -1], ['R', 10, 1]]) {
      const p = body.raw[i];
      if (p.score < 0.2) continue;
      const q = put(p), r = body.unit * map.k * (0.24 + 0.14 * live.punch[k]);
      B.glove(ctx, q.x, q.y, r, 0, d, B.ANIMALS[save.hero].glove, { line: 0.09 });
    }
    easeLive(dt, 0, 0);
    fx.draw(ctx, dt);
    if (screen === 'back') I.words(ctx, ok ? 'Great, stay there!' : STOP[pausedFor === 'crowd' ? 'crowd' : 'close'][1], W / 2, H * 0.86, Math.min(H * 0.13, W * 0.1), ok ? S.C.LIME : '#fff', { max: W * 0.92 });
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
      k = Math.min((window.innerHeight * 0.17) / cam.h, (window.innerWidth * 0.17) / cam.w);
      ox = window.innerWidth - cam.w * k - 14; oy = window.innerHeight - cam.h * k - 14;
      video.style.borderRadius = `${14 / k}px`;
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
    flash = Math.max(0, flash - dt * 2.2);
    if (stream && cam.w) { fit(); placeVideo(); }
    if (screen === 'check') { runCheck(dt); if (screen === 'check') drawMirror(clock, dt); } else if (screen === 'back') { runBack(dt); if (screen === 'back') drawMirror(clock, dt); } else if ((screen === 'play' || screen === 'pause' || screen === 'done') && fight) {
      if (screen === 'play') playFrame(dt);
      else if (screen === 'pause' && pausedFor === 'lost') { goodFor = farEnough() ? goodFor + dt : 0; if (goodFor > 0.8) resume(); } else if (screen === 'done') runDone();
      if (!fight) return;
      const d = M.dodge(body), on = screen === 'play';
      easeLive(dt, on ? d.duck : 0, on ? d.lean : 0);
      for (const k of ['you', 'them']) ghosts[k] = Math.max(fight[k].power / E.FULL, lerp(ghosts[k], fight[k].power / E.FULL, dt * 2.4));
      if (screen !== 'check') paint(fight, clock, screen === 'pause' ? 0 : dt, screen !== 'done');
    } else drawDemo(clock, dt);
  }

  // ---- the title and get-ready screens ------------------------------------------------------------
  function drawFace(cv, id, o, back) {
    const n = 260, x = cv.getContext('2d'), c = B.ANIMALS[id];
    cv.width = cv.height = n;
    if (back) { x.fillStyle = back; x.fillRect(0, 0, n, n); }
    const crab = c.claws, u = n * (crab ? 0.4 : c.small ? 0.5 : 0.46);
    x.save();
    if (crab) { x.translate(n / 2, n * 0.62); x.scale(u, u); x.translate(0, c.tall * 0.62); c.body(x, c, { clock: 1, hurt: 0, face: {} }); x.restore(); x.save(); }
    B.portrait(x, id, n / 2, n * ({ clawdia: 0.68, peck: 0.62, boomer: 0.7, titan: 0.58, grizz: 0.62, clover: 0.74, ziggy: 0.64 }[id] || 0.58), u * (id === 'boomer' ? 0.86 : id === 'clover' ? 0.84 : 1), o);
    x.restore();
  }
  function drawChoices() {
    const box = $('foes');
    box.textContent = '';
    E.FOES.forEach((foe, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'foe';
      el.dataset.foe = foe.id;
      el.setAttribute('role', 'radio');
      el.setAttribute('aria-checked', String(save.pick === i));
      el.disabled = !open(i);
      const cv = document.createElement('canvas'), stars = save.stars[foe.id];
      drawFace(cv, foe.id, { hurt: stars ? 2 : 0, face: { mood: stars ? 'calm' : 'mad', look: { x: 0, y: 0.1 } } }, Ring.PLACES[foe.place].sky[1]);
      const b = document.createElement('b'), sm = document.createElement('small');
      b.textContent = `${i + 1}. ${foe.name}`;
      if (el.disabled) sm.textContent = `Beat ${E.FOES[i - 1].name} first`;
      else if (stars) { sm.className = 'mini-stars'; sm.textContent = '★'.repeat(stars); sm.setAttribute('aria-label', `${stars} stars`); } else sm.textContent = foe.kind;
      el.append(cv, b, sm);
      el.addEventListener('click', () => { save.pick = i; keep(); sound.start(); snd.tap(); sound.play(foe.place); for (const o of box.children) o.setAttribute('aria-checked', String(o === el)); });
      box.append(el);
    });
    const heroes = $('heroes');
    heroes.textContent = '';
    for (const id of B.HEROES) {
      const c = B.ANIMALS[id], el = document.createElement('button'), cv = document.createElement('canvas'), b = document.createElement('b');
      el.type = 'button'; el.className = 'hero';
      el.dataset.hero = id;
      el.setAttribute('role', 'radio');
      el.setAttribute('aria-checked', String(save.hero === id));
      drawFace(cv, id, { hurt: 0, face: { mood: 'happy', look: { x: 0, y: 0 } } });
      b.textContent = `${c.name} the ${c.kind}`;
      el.append(cv, b);
      el.addEventListener('click', () => { save.hero = id; keep(); sound.start(); snd.tap(); for (const o of heroes.children) o.setAttribute('aria-checked', String(o === el)); });
      heroes.append(el);
    }
  }

  /** The four little pictures on the get-ready screen. */
  function drawSteps() {
    const rest = B.REST(B.ANIMALS[save.hero]), base = { clock: 1, hurt: 0, face: { mood: 'happy', look: { x: 0, y: 0 } } };
    for (const cv of document.querySelectorAll('[data-pic]')) {
      const w = cv.width = 480, h = cv.height = 300, x = cv.getContext('2d'), u = 118;
      x.fillStyle = '#8fd8d2'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#e8b45e'; x.fillRect(0, h * 0.78, w, h * 0.22);
      const ring = (cx, r) => { x.strokeStyle = S.C.LIME; x.lineWidth = 7; x.setLineDash([16, 12]); x.beginPath(); x.ellipse(cx, h * 0.92, r, 22, 0, 0, 7); x.stroke(); x.setLineDash([]); };
      const go = (a, b, c, d) => { I.stroke(x, [[a, b], [c, d]], 20, I.INK); I.stroke(x, [[a, b], [c, d]], 10, '#fff'); };
      if (cv.dataset.pic === 'space') {
        ring(w / 2, 215);
        S.place(x, save.hero, w / 2, h * 0.93, u, Object.assign({}, base, { L: { x: -1.32, y: rest.L.y + 0.1, s: 1, a: -1.4 }, R: { x: 1.32, y: rest.R.y + 0.1, s: 1, a: 1.4 } }));
      } else if (cv.dataset.pic === 'back') {
        I.solid(x, I.rounded(22, 46, 128, 82, 8), I.INK, { line: 0 }); I.solid(x, I.rounded(31, 55, 110, 64, 4), '#ff8a2b', { line: 0 });
        I.solid(x, I.rounded(18, 196, 138, 13, 4), '#7a4a2b', { line: 3 }); I.solid(x, I.rounded(32, 206, 10, 66, 2), '#7a4a2b', { line: 3 }); I.solid(x, I.rounded(130, 206, 10, 66, 2), '#7a4a2b', { line: 3 });
        x.save(); x.translate(94, 196); x.rotate(-0.12); I.solid(x, I.rounded(-6, -52, 12, 52, 4), '#2f62d8', { line: 3 }); x.restore();
        x.fillStyle = 'rgba(255,255,255,.34)'; x.beginPath(); x.moveTo(102, 156); x.lineTo(w, 30); x.lineTo(w, 296); x.fill();
        S.place(x, save.hero, 380, h * 0.93, u * 0.94, base);
        x.strokeStyle = '#fff'; x.lineWidth = 7; x.lineCap = 'round'; x.setLineDash([2, 18]); x.beginPath(); x.moveTo(168, 280); x.lineTo(300, 280); x.stroke(); x.setLineDash([]);
      } else if (cv.dataset.pic === 'punch') {
        S.place(x, save.hero, w / 2 - 30, h * 0.95, u * 1.05, Object.assign({}, base, { face: { mood: 'mad', look: { x: 0.3, y: 0 } }, lean: -0.1, R: { x: 0.72, y: rest.R.y - 0.05, s: 1.9 } }));
        I.solid(x, I.starPath(w * 0.83, h * 0.3, 40, 9, 0.6, 0.2), '#ffd52e', { line: 4 }); go(w * 0.66, h * 0.86, w * 0.9, h * 0.86);
      } else {
        S.place(x, save.hero, w * 0.27, h * 0.95, u * 0.92, Object.assign({}, base, { face: { mood: 'wow', look: { x: 0, y: -0.6 } }, crouch: 0.85 }));
        S.place(x, save.hero, w * 0.74, h * 0.95, u * 0.92, Object.assign({}, base, { face: { mood: 'wow', look: { x: -0.6, y: 0 } }, lean: 0.42, dx: 0.12 }));
        const A = (cx, cy, a) => { x.save(); x.translate(cx, cy); x.rotate(a); I.solid(x, I.poly([[24, 0], [0, -22], [0, -9], [-22, -9], [-22, 9], [0, 9], [0, 22]]), a ? '#6fe3ff' : '#ffb21f', { line: 3.5 }); x.restore(); };
        A(w * 0.27, h * 0.13, Math.PI / 2); A(w * 0.6, h * 0.13, 0);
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

  $('playBtn').addEventListener('click', () => { sound.start(); snd.tap(); sound.play(E.FOES[save.pick].place); show('setup'); getTracker().catch(() => {}); });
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
