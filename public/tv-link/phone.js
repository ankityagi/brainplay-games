/* The phone's side of a camera game on a TV: opens the camera, finds the children in the picture right
   here on the phone, and sends only their body points to the TV. The picture lives in the <video>
   element and goes nowhere else. It also shows the TV's buttons, so the phone works as a remote. */
(function () {
  'use strict';
  const { TvLink, FizzTracker } = window;
  const $ = (id) => document.getElementById(id);
  const now = () => performance.now();
  const video = $('cam');
  const BASE = '/fizzquake/vendor/';
  const code = location.hash.slice(1);
  const IDLE = 5 * 60 * 1000; // the camera goes off by itself after this long without a game

  let link = null, state = 'looking', stream = null, facing = 'user';
  let track = { on: false, two: false };
  let trackerJob = null, tracker = null, eyes = [], loaded = 0, run = 0, seq = 0;
  let ui = null, problem = '', usedAt = now(), heard = 0, wake = null, opening = false, talkOk = false, pictureAt = 0;
  const speed = { n: 0, from: now(), fps: 0, ms: 0, took: [] };

  // ---- what the page says ------------------------------------------------------------------------
  const PROBLEM = {
    NotAllowedError: ['The camera is off', 'Tap Turn on the camera and choose Allow. If nothing asks, tap the icon beside the address, open the website settings, set Camera to Allow, and load the page again.'],
    NotFoundError: ['No camera here', 'This device has no camera that the browser can use.'],
    NotReadableError: ['The camera is busy', 'Close other apps that use the camera, then try again.'],
    NoCameraApi: ['This browser can\'t use the camera', 'Open this page in Safari or Chrome.'],
    tracker: ['The camera helper didn\'t load', 'Check the internet and try again.'],
  };
  function show() {
    const on = !!stream;
    let a, b = '';
    if (!TvLink.isSecret(code)) { a = 'Scan the code on your TV'; b = 'Open games.ankityagi.online/tv in the TV\'s browser, then point this phone\'s Camera app at the code it shows.'; }
    else if (problem) [a, b] = PROBLEM[problem] || PROBLEM.NotReadableError;
    else if (state === 'offline') { a = 'No internet'; b = 'The phone needs it for a moment to find the TV.'; }
    else if (!on && state === 'looking') { a = 'Looking for the TV'; b = 'Keep the code showing on the TV.'; }
    else if (!on) { a = 'Found the TV!'; b = 'Next, stand the phone on its side by the TV, facing you.'; }
    else if (state === 'stuck') { a = 'The phone can\'t reach the TV'; b = 'Put both on the same Wi-Fi, not a guest one, and switch off any VPN on the phone. It keeps trying.'; }
    else if (state !== 'linked') { a = 'Joining the TV'; }
    else if (!tracker) { a = 'Getting ready'; b = `${Math.round(loaded * 100)}%. The first time takes a little longer.`; }
    else if (track.on) { a = 'Playing on the TV'; b = 'Leave this page open. Everyone in the picture from head to feet?'; }
    else { a = 'Linked to the TV'; b = 'Start the game here or with the TV remote.'; }
    $('say').textContent = a;
    $('note').textContent = b;
    $('go').hidden = on || !TvLink.isSecret(code) || (state === 'looking' && !problem) || state === 'offline';
    $('go').disabled = opening;
    $('left').hidden = !on;
    $('games').hidden = on; // no way out by accident while playing
    $('small').hidden = !on;
    $('num').hidden = state !== 'linked';
    $('turn').hidden = !on || !video.videoWidth || video.videoWidth >= video.videoHeight;
    const list = state === 'linked' && tracker && ui ? ui.list : [];
    const box = $('buttons'), key = JSON.stringify(list);
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.textContent = '';
      for (const q of list) {
        const el = document.createElement('button');
        el.type = 'button';
        el.textContent = String(q.text).slice(0, 40);
        el.className = `${q.go ? 'go' : ''} ${q.on ? 'on' : ''}`;
        el.addEventListener('click', () => link.words({ k: 'press', id: q.id }));
        box.append(el);
      }
    }
  }
  const tell = () => { if (link) link.words({ k: 'phone', camera: !!stream && !!tracker, load: tracker ? 1 : loaded, ms: Math.round(speed.ms), problem: problem ? PROBLEM[problem][0] : '', track: 1 }); };

  // ---- camera ---------------------------------------------------------------------------------------
  async function openCamera() {
    if (opening) return;
    opening = true;
    problem = '';
    show();
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('none'), { name: 'NoCameraApi' });
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stream = null;
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 960 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
      stream = s;
      s.getVideoTracks()[0].addEventListener('ended', () => { if (stream === s) { closeCamera(); show(); tell(); } });
      video.srcObject = s;
      video.classList.toggle('mirror', facing === 'user');
      await video.play().catch(() => {});
      usedAt = now();
      stayAwake();
    } catch (e) {
      problem = PROBLEM[e && e.name] ? e.name : 'NotReadableError';
      if (e && (e.name === 'OverconstrainedError' || e.name === 'DevicesNotFoundError')) problem = 'NotFoundError';
    }
    opening = false;
    show();
    tell();
    if (!stream) return;
    link.connect();
    try { await getTracker(); } catch (e) { console.warn('TV camera:', e); problem = 'tracker'; closeCamera(); }
    show();
    tell();
    if (stream && tracker) watch();
  }
  function closeCamera() {
    run++;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
    if (wake) wake.release().catch(() => {});
    wake = null;
  }
  async function stayAwake() {
    try {
      if (wake || !navigator.wakeLock || document.visibilityState !== 'visible') return;
      wake = await navigator.wakeLock.request('screen');
      wake.addEventListener('release', () => { wake = null; });
    } catch { wake = null; }
  }

  // ---- the body tracker: the same one the games use ------------------------------------------------------
  const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('script')); document.head.appendChild(s); });
  function getTracker() {
    const step = (k) => { loaded = k; show(); tell(); };
    if (!trackerJob) trackerJob = (async () => {
      step(0.08);
      if (!window.FizzTF) await script(`${BASE}tf.js`);
      step(0.25);
      const t = await FizzTracker.create({ base: BASE, onStep: step });
      eyes = [t.eye(), t.eye()];
      tracker = t;
    })().catch((e) => { trackerJob = null; throw e; });
    return trackerJob;
  }

  const CAMERA_LAG = 70; // ms: the picture reaches the page a moment after it was taken
  /** Waits for a new camera picture and answers when it was taken, on this phone's clock. */
  const nextPicture = () => new Promise((ok) => {
    let done = false;
    const go = (_, info) => {
      if (done) return;
      done = true;
      const t = now();
      const taken = !info ? 0 : info.captureTime || (info.presentationTime ? info.presentationTime - CAMERA_LAG : 0);
      ok(taken && taken < t ? Math.max(taken, t - 1500) : info ? t - CAMERA_LAG : 0);
    };
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(go);
    else requestAnimationFrame(() => go(0, {}));
    setTimeout(() => go(), 300);
  });

  /** Looks at every picture there is time for, while the TV wants them. */
  async function watch() {
    const me = ++run;
    pictureAt = now();
    let bad = 0;
    while (me === run) {
      const taken = await nextPicture();
      if (me !== run) return;
      if (!track.on || !link.isUp()) { pictureAt = now(); if (eyes.length) eyes.forEach((e) => e.forget()); await new Promise((ok) => setTimeout(ok, 60)); continue; }
      usedAt = now();
      const w = video.videoWidth, h = video.videoHeight;
      if (!taken || !w || video.readyState < 2) continue; // no new picture: the TV must see that
      pictureAt = now();
      const kids = [], from = now();
      try {
        // two children: each is looked for in their own half. The TV shows a mirror, so its left is the picture's right.
        for (let i = 0; i < (track.two ? 2 : 1); i++) {
          const seen = now();
          const pts = track.two ? await eyes[i].find(video, w, h, i ? 0 : w / 2, i ? w / 2 : w) : await eyes[0].find(video, w, h);
          kids.push({ seen, pts });
        }
        bad = 0;
      } catch (e) {
        if (++bad > 20) { problem = 'tracker'; closeCamera(); show(); tell(); return; }
        continue;
      }
      if (me !== run) return;
      const t = now();
      link.quick(TvLink.packPicture({ seq: seq++, w, h, taken, sent: t, kids }));
      speed.took.push(t - from);
      speed.n++;
      if (t - speed.from > 1000) {
        speed.fps = (speed.n * 1000) / (t - speed.from);
        speed.ms = speed.took.sort((a, b) => a - b)[speed.took.length >> 1];
        speed.n = 0;
        speed.from = t;
        speed.took = [];
        tell();
      }
    }
  }

  // ---- talking with the TV ----------------------------------------------------------------------------------
  function words(m) {
    heard = now();
    if (m.k === 'track') {
      if (track.two !== !!m.two) eyes.forEach((e) => e.forget());
      track = { on: !!m.on, two: !!m.two };
      usedAt = now();
      show();
    } else if (m.k === 'ui' && Array.isArray(m.list)) { ui = m; show(); }
    else if (m.k === 'say' && talkOk && window.speechSynthesis) {
      try { const u = new SpeechSynthesisUtterance(String(m.text).slice(0, 200)); u.lang = 'en-US'; u.rate = 1.02; u.pitch = 1.15; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* no voice */ }
    } else if (m.k === 'hush' && window.speechSynthesis) speechSynthesis.cancel();
    else if (m.k === 'tvbye') { ui = null; track.on = false; link.drop(); }
  }
  function quick(buf) {
    heard = now();
    const m = TvLink.unpack(buf);
    if (m && m.ping !== undefined) link.quick(TvLink.packPing(m.ping, now()));
  }

  $('go').addEventListener('click', () => {
    // a tap is needed once before the phone may speak for a TV that has no voice
    if (!talkOk && window.speechSynthesis) { try { speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch { /* no voice */ } }
    talkOk = true;
    openCamera();
  });
  $('flip').addEventListener('click', () => {
    facing = facing === 'user' ? 'environment' : 'user';
    $('flip').textContent = facing === 'user' ? 'Use the back camera' : 'Use the front camera';
    openCamera();
  });
  $('num').addEventListener('click', () => link.words({ k: 'numbers' }));
  video.addEventListener('resize', show);

  // a locked phone or another app stops the camera; it comes back when the page does
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !stream) return;
    stayAwake();
    const t = stream.getVideoTracks()[0];
    if (!t || t.readyState === 'ended' || t.muted) openCamera(); else video.play().catch(() => {});
    if (link && link.isUp()) heard = now();
  });
  window.addEventListener('pagehide', () => { if (link) link.words({ k: 'bye' }); closeCamera(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  window.addEventListener('hashchange', () => location.reload());

  setInterval(() => {
    // the TV says something every second: a long silence means the link is gone
    if (link && link.isUp() && document.visibilityState === 'visible' && now() - heard > 5000) { heard = now(); link.drop(); }
    // a camera that stands still (another app had it, or the phone rang) is opened afresh
    if (stream && tracker && track.on && !opening && document.visibilityState === 'visible' && now() - pictureAt > 4000) openCamera();
    if (stream && !track.on && !opening && now() - usedAt > IDLE) { closeCamera(); show(); tell(); }
  }, 1000);

  show();
  if (!TvLink.isSecret(code)) return;
  TvLink.guest(code, {
    state(s) {
      state = s;
      if (s === 'linked') { heard = now(); tell(); }
      if (s === 'lost') { ui = null; track = { on: false, two: false }; }
      show();
    },
    words, quick,
  }).then((l) => { link = l; show(); }).catch((e) => { console.warn('TV camera:', e); problem = 'NoCameraApi'; show(); });
})();
