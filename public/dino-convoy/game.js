/* Dino Convoy page: menus, HUD, camera and the frame loop.
   Rules live in engine.js; dinos, scenery, truck and effects in their own files. */
(function () {
  'use strict';

  var E = window.DinoConvoyEngine, D = window.DinoConvoyDinos, W = window.DinoConvoyWorld, T = window.DinoConvoyTruck, F = window.DinoConvoyFx;
  var me = document.currentScript && document.currentScript.src;
  var ASSETS = (me ? me.replace(/[^/]*$/, '') : '/dino-convoy/') + 'assets/';
  var SAVE_KEY = 'brainplay:dino-convoy:v1';
  var $ = function (id) { return document.getElementById(id); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  function loadSave() {
    try { var s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.stars) return s; } catch (e) { /* ignore */ }
    return { stars: {} };
  }
  function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
  var save = loadSave();
  var audio = window.DinoConvoyAudio.createAudio(ASSETS);

  // ---------------------------------------------------------------- picture
  var renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch (e) {
    $('fatal').style.display = 'grid'; $('fatal-text').textContent = "This browser can't show 3D pictures. Try Safari, Chrome or Edge.";
    return;
  }
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;
  $('canvas-wrap').appendChild(renderer.domElement);
  W.installFog(THREE);

  // Sharpness steps down by itself when a device can't keep up, and the choice is remembered
  var hasTouch = (navigator.maxTouchPoints || 0) > 0;
  var topRatio = Math.min(window.devicePixelRatio || 1, hasTouch ? 1.6 : 2);
  var STEPS = [1, 0.82, 0.66, 0.52], quality = clamp(save.quality || 0, 0, STEPS.length - 1);
  var camera = new THREE.PerspectiveCamera(64, 1, 0.12, 260);
  camera.rotation.order = 'YXZ';
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(topRatio * STEPS[quality]); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w < h ? 78 : 64; camera.updateProjectionMatrix();
  }
  resize(); window.addEventListener('resize', resize);

  // ---------------------------------------------------------------- loading
  var ready = false, wanted = null, done = 0, total = 36;
  function loadTexture(url, srgb) {
    return new Promise(function (ok, no) {
      new THREE.TextureLoader().load(url, function (t) { if (srgb) t.encoding = THREE.sRGBEncoding; ok(t); }, undefined, function () { no(new Error('Could not load ' + url)); });
    });
  }
  function step() { done++; $('load-bar').style.width = Math.min(100, Math.round(done / total * 100)) + '%'; }
  $('load').style.display = 'flex';
  Promise.all([D.load(THREE, ASSETS, loadTexture, step), W.load(THREE, ASSETS, loadTexture, step), T.load(THREE, ASSETS, loadTexture, step)]).then(function () {
    ready = true; $('load').style.display = 'none';
    if (wanted) buildRun(wanted);
  }).catch(function (err) {
    if (window.console) console.error(err);
    $('load').style.display = 'flex'; $('load-text').textContent = "Some pictures didn't load. Check the connection and open the page again.";
  });

  // ---------------------------------------------------------------- a run
  var scene = null, env = null, rig = null, fx = null, game = null, paused = true, players = 1;
  var opts = { level: 1, biome: 'forest' };
  var dinoMeshes = {}, tracers = [], grenades = {}, warmed = {};
  var view = { yaw: 0, look: null, lookT: 0 }, LIMIT = 1.15, jolt = 0, joltSide = 0;
  var hitTimer = 0, bannerTimer = 0, tipsTimer = 0, kick = 0, tremor = 0, hurt = 0, clock = 0;
  var tracerGeo = new THREE.CylinderGeometry(0.013, 0.013, 1, 5); tracerGeo.rotateX(Math.PI / 2);
  var tracerMat = new THREE.MeshBasicMaterial({ color: 0xffdf9e, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, fog: false });
  var gParts = null;

  function grenadeMesh() {
    if (!gParts) {
      var P = []; [[0, -0.075], [0.034, -0.072], [0.052, -0.045], [0.056, 0], [0.050, 0.040], [0.030, 0.064], [0.020, 0.070], [0.020, 0.088], [0, 0.088]].forEach(function (p) { P.push(new THREE.Vector2(p[0], p[1])); });
      gParts = { body: new THREE.LatheGeometry(P, 20), bodyM: new THREE.MeshStandardMaterial({ color: 0x2f3620, roughness: 0.62, metalness: 0.25 }), lever: new THREE.BoxGeometry(0.014, 0.085, 0.006), leverM: new THREE.MeshStandardMaterial({ color: 0x6d6a60, roughness: 0.4, metalness: 0.9 }) };
    }
    var g = new THREE.Group(), b = new THREE.Mesh(gParts.body, gParts.bodyM), l = new THREE.Mesh(gParts.lever, gParts.leverM);
    l.position.set(0.052, 0.052, 0); l.rotation.z = -0.32; b.castShadow = true; g.add(b, l); g.scale.setScalar(1.35); return g;
  }

  function clearRun() {
    Object.keys(dinoMeshes).forEach(function (k) { scene.remove(dinoMeshes[k]); D.releaseDinoMesh(dinoMeshes[k]); });
    dinoMeshes = {}; grenades = {}; tracers = [];
    if (env) { if (env.sun.shadow.map) env.sun.shadow.map.dispose(); env.dispose(); }
    if (fx) fx.dispose();
    env = fx = scene = null;
  }

  function startRun(o) {
    audio.wake(); // sound may only start from a tap or a key press
    if (wanted && ready) return;
    wanted = o; halt();
    $('btn-res-primary').textContent = 'Getting ready';
    $('load').style.display = 'flex'; $('load-text').textContent = 'Getting mission ' + o.level + ' ready'; $('load-text').scrollIntoView({ block: 'nearest' });
    if (ready) setTimeout(function () { buildRun(o); }, 40); // let that line show before the heavy work
  }

  function buildRun(o) {
    wanted = null; $('load').style.display = 'none';
    opts = { level: o.level || 1, biome: o.biome || 'forest', twoPlayer: players === 2 };
    if (scene) clearRun();
    scene = new THREE.Scene();
    game = E.createGame(opts);
    env = W.createEnvironment(THREE, renderer, scene, E, game.state.biome, quality > 1 ? 'low' : 'high');
    rig = rig || T.createPickupTruck(THREE); scene.add(rig.root);
    fx = F.createFx(THREE, scene, env, E);
    controls.setPlayers(players); controls.center();
    audio.setPlace(opts.biome);
    kick = tremor = hurt = jolt = 0; view.yaw = 0; view.look = null; taught = false;
    $('menu-overlay').classList.add('hidden'); $('result-overlay').classList.add('hidden');
    $('hud').style.display = 'block';
    warmUp();
    play();
    showTips(9);
    banner('Mission ' + game.state.level + ' of ' + E.LEVELS.length + ', ' + E.BIOMES[game.state.biome].name, game.state.waveLabel);
  }

  // Draw every dino of this mission once so nothing stutters when it first runs in
  function warmUp() {
    var t = game.state.truck, list = [];
    env.update(t.x, t.z, 0, camera); syncCamera(0);
    D.TYPES.forEach(function (type, i) {
      var m = D.createDinoMesh(THREE, type); m.position.set(t.x + i * 2 - 4, t.y, t.z - 12); scene.add(m); list.push(m);
    });
    fx.explode(t.x, t.y, t.z - 20); fx.update(0.016, game.state, rig, camera);
    renderer.render(scene, camera);
    list.forEach(function (m) { scene.remove(m); D.releaseDinoMesh(m); });
    fx.reset();
    sync(0); renderer.render(scene, camera); // what people actually see first
  }

  function play() {
    paused = false; document.body.classList.add('playing');
    $('crosshair').style.display = 'block'; $('result-overlay').classList.add('hidden');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    controls.release(); audio.startEngine(); last = null; slow = 0; frames = 0;
  }
  function halt() {
    paused = true; document.body.classList.remove('playing'); controls.release(); audio.stopEngine(); $('crosshair').style.display = 'none';
  }

  // ---------------------------------------------------------------- menus
  var hasNext = function () { return game && game.state.level < E.LEVELS.length; };
  function openResult(mode) {
    halt();
    var st = game.state, B = $('btn-res-primary');
    $('stat-score').textContent = st.score.toLocaleString();
    $('stat-kills').textContent = st.kills;
    $('stat-acc').textContent = (st.shotsFired ? Math.min(100, Math.round(st.shotsHit / st.shotsFired * 100)) : 0) + '%';
    $('res-stars').textContent = '';
    $('btn-res-retry').style.display = mode === 'lost' ? 'none' : '';
    if (mode === 'pause') {
      $('res-title').textContent = 'Paused'; $('res-sub').textContent = st.levelName + ', ' + st.waveLabel;
      B.textContent = 'Keep going'; B.onclick = play;
    } else if (mode === 'won') {
      var stars = E.starsForRun(st.truck.hp, st.truck.maxHp, true);
      save.stars[st.level] = Math.max(save.stars[st.level] || 0, stars); writeSave();
      $('res-stars').textContent = '★★★'.slice(0, stars) + '☆☆☆'.slice(stars);
      $('res-title').textContent = hasNext() ? 'You got away!' : 'You outran them all!';
      $('res-sub').textContent = hasNext() ? E.BIOMES[st.biome].name + ' is behind you.' : 'Even the T. rex gave up. All 6 missions are done.';
      B.textContent = hasNext() ? 'Next: ' + E.LEVELS[st.level].name : 'All missions';
      B.onclick = function () { if (hasNext()) { var n = E.LEVELS[game.state.level]; startRun({ level: n.id, biome: n.biome }); } else openMenu(); };
    } else {
      $('res-title').textContent = 'They got you!'; $('res-sub').textContent = 'Shoot the ones climbing on first. An arrow at the edge means one is coming from that side.';
      B.textContent = 'Try again'; B.onclick = function () { startRun(opts); };
    }
    $('result-overlay').classList.remove('hidden');
    if (controls.device === 'keys') B.focus();
  }
  function openMenu() {
    halt(); $('hud').style.display = 'none'; $('result-overlay').classList.add('hidden'); $('menu-overlay').classList.remove('hidden'); missionCards();
    if (controls.device === 'keys') { var k = $('missions-grid').children[0]; if (k) k.focus(); }
  }
  function missionCards() {
    var grid = $('missions-grid'); grid.innerHTML = '';
    E.LEVELS.forEach(function (lv) {
      var n = save.stars[lv.id] || 0, b = document.createElement('button');
      b.className = 'mission-card b-' + lv.biome;
      b.innerHTML = '<span class="m-stars" aria-label="' + n + ' of 3 stars">' + '★★★'.slice(0, n) + '☆☆☆'.slice(n) + '</span><span class="m-title">' + lv.id + '. ' + lv.name + '</span><span class="m-desc">' + lv.subtitle + '</span>';
      b.onclick = function () { startRun({ level: lv.id, biome: lv.biome }); };
      grid.appendChild(b);
    });
  }
  var K = function (s) { return '<kbd>' + s + '</kbd>'; };
  var AIM1 = K('↑') + ' ' + K('←') + ' ' + K('↓') + ' ' + K('→'), TURN1 = K('A') + ' ' + K('D'), AIM2 = K('↑') + ' ' + K('←') + ' ' + K('↓') + ' ' + K('→');
  var HELP =
    '<div class="hk"><h2>Keyboard</h2><div class="p1">' + TURN1 + ' turn left and right<br>' + AIM1 + ' aim</div><div class="p2">Driver: ' + K('W') + ' gas ' + K('S') + ' brake ' + K('A') + ' ' + K('D') + ' steer</div><div class="p2">Gunner: ' + AIM2 + ' aim, hold past the edge to turn</div>' + K('F') + ' or ' + K(',') + ' face the closest dino<br>' + K('Space') + ' or ' + K('Enter') + ' fire, ' + K('G') + ' grenade, ' + K('R') + ' reload<br>' + K('P') + ' pause, ' + K('M') + ' sound</div>' +
    '<div class="ht"><h2>iPad</h2>Hold and drag to aim and fire.<br>Drag to the left or right edge to turn, or tap a warning arrow.<br>Tap the round buttons to reload or throw a grenade.<div class="p2">The driver steers with the pad: up for gas, down to brake.</div></div>' +
    '<div class="hm"><h2>Mouse</h2>Move to aim, hold the left button to fire.<br>Move to the left or right edge to turn.<br>Right button throws a grenade.<div class="p2">The driver uses ' + K('W') + ' ' + K('A') + ' ' + K('S') + ' ' + K('D') + '.</div></div>';
  $('help').innerHTML = HELP; $('help2').innerHTML = HELP;
  function showTips(s) {
    var two = players === 2, d = controls.device;
    $('tips').innerHTML = d === 'touch' ? '<span>Hold and drag to aim and fire</span><span>Drag to an edge to turn</span>' + (two ? '<span>Driver uses the round pad</span>' : '')
      : (d === 'keys' ? '<span>' + (two ? AIM2 + ' aim, past the edge turns' : TURN1 + ' turn</span><span>' + AIM1 + ' aim') + '</span><span>' + K('F') + ' face the closest</span><span>' + K('Space') + ' fire</span>' : '<span>Mouse aims, left button fires</span><span>Move to an edge to turn</span>') + '<span>' + K('G') + ' grenade</span><span>' + K('R') + ' reload</span>' + (two ? '<span>Driver ' + K('W') + ' ' + K('A') + ' ' + K('S') + ' ' + K('D') + '</span>' : '');
    $('tips').classList.add('show'); tipsTimer = s;
  }
  function banner(sub, title) { $('wb-sub').textContent = sub; $('wb-title').textContent = title; $('wave-banner').classList.add('show'); bannerTimer = 2.8; }
  function setPlayers(n) {
    players = n; $('mode-1p').classList.toggle('active', n === 1); $('mode-2p').classList.toggle('active', n === 2); document.body.classList.toggle('two', n === 2);
  }
  $('mode-1p').onclick = function () { setPlayers(1); };
  $('mode-2p').onclick = function () { setPlayers(2); };
  function side(left) { save.lefty = left; document.body.classList.toggle('lefty', !!left); $('btn-side').textContent = left ? 'Buttons on the left' : 'Buttons on the right'; }
  $('btn-side').onclick = function () { side(!save.lefty); writeSave(); };
  side(save.lefty); if (hasTouch) document.body.classList.add('has-touch');
  function mute() { var m = audio.toggleMute(); $('btn-mute').style.opacity = m ? 0.5 : 1; $('btn-mute').setAttribute('aria-pressed', String(m)); if (!m && !paused) audio.startEngine(); }
  $('btn-mute').onclick = function () { mute(); this.blur(); };
  $('btn-pause').onclick = function () { this.blur(); togglePause(); };
  $('btn-res-retry').onclick = function () { startRun(opts); };
  $('btn-res-menu').onclick = openMenu;
  function togglePause() { if (!game || game.state.phase !== 'playing' || !scene) return; if (paused) play(); else openResult('pause'); }
  function autoPause() { if (!paused && game && game.state.phase === 'playing') openResult('pause'); }
  window.addEventListener('blur', autoPause);
  document.addEventListener('visibilitychange', function () { if (document.hidden) autoPause(); });

  // ---------------------------------------------------------------- controls
  var controls = window.DinoConvoyControls.create({
    win: window, doc: document, canvas: renderer.domElement, stick: $('stick'), knob: $('knob'), btnReload: $('btn-reload'), btnGrenade: $('btn-grenade'), cueLeft: $('cue-l'), cueRight: $('cue-r'),
    isPlaying: function () { return !paused && !!game && game.state.phase === 'playing'; },
    canPause: function () { return !!game && game.state.phase === 'playing' && !!scene && $('menu-overlay').classList.contains('hidden'); },
    onReload: function () { game.startReload(); },
    onGrenade: function () { var d = aim(); game.throwGrenade(d.x, d.y, d.z); },
    onLook: lookRound,
    onFireStart: function () { var d = aim(); game.fireBullet(d.x, d.y, d.z); },
    onPause: togglePause, onMute: mute,
    onDevice: function (d) {
      ['mouse', 'keys', 'touch'].forEach(function (n) { document.body.classList.toggle('in-' + n, n === d); });
      if (d === 'touch') document.body.classList.add('has-touch');
      if (!paused) showTips(6);
    },
    menuButtons: function () {
      var box = $('result-overlay').classList.contains('hidden') ? $('menu-overlay') : $('result-overlay');
      return Array.prototype.filter.call(box.querySelectorAll('button'), function (b) { return b.offsetParent !== null; });
    },
  });
  window.focus();

  var ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), aimDir = new THREE.Vector3(0, 0, -1), tv = new THREE.Vector3(), tw = new THREE.Vector3();

  // How far in front of the eye a point is (negative: behind)
  function aheadOf(x, y, z) { var e = camera.matrixWorld.elements; return -((x - camera.position.x) * e[8] + (y - camera.position.y) * e[9] + (z - camera.position.z) * e[10]); }
  function wrap(a) { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; }
  // Which way a dino is from straight behind the truck (+ is the player's left)
  function bearing(d) { return wrap(Math.atan2(camera.position.x - d.x, camera.position.z - d.z) - game.state.truck.yaw); }
  function aboard(d) { return d.state === 'on_deck' || d.state === 'boarding' || d.lungeTimer > 0; }
  // Where the sight points, as a turn from the middle of the view
  function sightAngle(x) { return x * 0.38 + Math.atan(x * Math.tan(camera.fov * Math.PI / 360) * camera.aspect); }

  // Swing round to the most pressing dino. side: -1 left, 1 right, 0 any
  function lookRound(side) {
    var best = null, bs = 1e9, here = view.yaw - sightAngle(controls.x);
    game.state.dinos.forEach(function (d) {
      if (d.state === 'defeated') return;
      var b = bearing(d), off = wrap(b - here); if (side && off * side > 0) return;
      var s = Math.hypot(d.x - camera.position.x, d.z - camera.position.z) - (aboard(d) ? 40 : 0) + (!side && Math.abs(off) < 0.14 ? 30 : 0);
      if (s < bs) { bs = s; best = d; }
    });
    view.look = best; view.lookT = 0;
    if (!best && side) view.push = -side * 0.7;
  }

  function turnView(dt) {
    var d = view.look, before = view.yaw;
    if (controls.turn) { view.yaw -= controls.turn * 2.1 * dt; view.look = null; view.push = 0; }
    else if (view.push) { var p = Math.sign(view.push) * Math.min(Math.abs(view.push), 3 * dt); view.yaw += p; view.push -= p; if (Math.abs(view.push) < 1e-3) view.push = 0; }
    else if (d) {
      view.lookT += dt;
      if (d.state === 'defeated' || view.lookT > 1.2) view.look = null;
      else {
        var hold = controls.aiming(), ease = 1 - Math.exp(-dt * 11);
        if (!hold) {
          controls.x += (0 - controls.x) * ease;
          if (aheadOf(d.x, d.y, d.z) > 0.5) { tv.set(d.x, d.y + d.height * 0.55, d.z).project(camera); controls.y += (clamp(tv.y, -0.8, 0.8) - controls.y) * ease; }
        }
        var off = wrap(bearing(d) - (view.yaw - sightAngle(controls.x))); view.yaw += clamp(off * ease, -5.5 * dt, 5.5 * dt);
        if (Math.abs(off) < 0.03) view.look = null;
      }
    }
    view.yaw = clamp(view.yaw, -LIMIT, LIMIT);
    return view.yaw - before;
  }

  // The dino closest to the sight, measured in half screen heights
  function nearest() {
    var st = game.state, best = null, bd = 0.6;
    for (var i = 0; i < st.dinos.length; i++) {
      var d = st.dinos[i]; if (d.state === 'defeated' || aheadOf(d.x, d.y + d.headOffsetY, d.z) < 0.5) continue;
      var hp = E.headPos(d);
      for (var h = 0; h < 2; h++) {
        if (h) tv.set(d.x, d.y + d.height * 0.52, d.z); else tv.set(hp.x, hp.y, hp.z); var wx = tv.x, wy = tv.y, wz = tv.z; tv.project(camera);
        var dist = Math.hypot((tv.x - controls.x) * camera.aspect, tv.y - controls.y) + (h ? 0.02 : 0);
        if (dist < bd && Math.abs(tv.x) < 1.05 && Math.abs(tv.y) < 1.05) { bd = dist; best = { x: tv.x, y: tv.y, d: dist, wx: wx, wy: wy, wz: wz, far: Math.hypot(wx - camera.position.x, wy - camera.position.y, wz - camera.position.z), id: d.id }; }
      }
    }
    return best;
  }

  // Shots leave the gun, not the eye, so point them at what the sight covers. Keys and fingers get a little help.
  function aim() {
    ndc.set(controls.x, controls.y); ray.setFromCamera(ndc, camera);
    var near = nearest(), far = near && near.d < 0.25 ? near.far : 24, o = game.getGunnerWorldPos(); o.y -= 0.10;
    tw.copy(ray.ray.origin).addScaledVector(ray.ray.direction, Math.max(2, far));
    var help = controls.device === 'mouse' ? 0 : controls.device === 'touch' ? 0.085 : 0.09;
    if (near && near.d < help) { tv.set(near.wx, near.wy, near.wz); tw.lerp(tv, 0.8); }
    aimDir.set(tw.x - o.x, tw.y - o.y, tw.z - o.z).normalize();
    return aimDir;
  }

  // ---------------------------------------------------------------- drawing one moment
  var camL = new THREE.Vector3(), eul = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0), qi = new THREE.Quaternion(), ld = new THREE.Vector3(), mz = new THREE.Vector3();
  function syncCamera(dt) {
    var st = game.state, t = st.truck, b = st.bed, n = function (f, p) { return Math.sin(clock * f + p) * 0.6 + Math.sin(clock * f * 1.73 + p * 2.1) * 0.4; };
    var sh = b.shake * 0.05 + tremor * 0.05;
    camL.set(n(31, 0) * sh * 0.6, 2.0 + b.heave * 0.78 + n(37, 1) * sh * 0.7, -1.0);
    eul.set(t.pitch + b.pitch * 0.72, 0, -(t.roll + b.roll * 0.72), 'YXZ'); camL.applyEuler(eul).applyAxisAngle(UP, t.yaw);
    camera.position.set(t.x + camL.x, t.y + camL.y, t.z + camL.z);
    var rel = view.yaw - controls.x * 0.38, tp = t.pitch * 0.55 + b.pitch * 0.45, tr = -(t.roll * 0.55 + b.roll * 0.45), c = Math.cos(rel), s = Math.sin(rel), j = Math.sin(jolt * Math.PI) * jolt;
    camera.rotation.set(-0.09 + controls.y * 0.28 + tp * c - tr * s + kick * 0.006 + n(1.1, 3) * 0.004 + n(41, 2) * sh * 0.25 - j * 0.05, t.yaw + rel + n(0.9, 5) * 0.004 + j * joltSide * 0.07, tr * c + tp * s + n(29, 4) * sh * 0.3 + j * joltSide * 0.06);
    camera.updateMatrixWorld();
  }

  var lastSpin = 0;
  function sync(dt) {
    var st = game.state, t = st.truck, b = st.bed, i, id, seen;
    kick = Math.max(0, kick - dt * 9); tremor = Math.max(0, tremor - dt * 3.2); jolt = Math.max(0, jolt - dt * 2.6);
    rig.root.position.set(t.x, t.y, t.z); rig.root.rotation.set(0, t.yaw, 0);
    rig.chassis.rotation.set(t.pitch, 0, -t.roll);
    rig.bed.position.set((Math.random() - 0.5) * 0.03 * b.shake, b.heave + (Math.random() - 0.5) * 0.03 * b.shake, 0);
    rig.bed.rotation.set(b.pitch, 0, -b.roll);
    rig.brakeLightMat.emissiveIntensity = t.braking ? 3.2 : 0.7;
    for (i = 0; i < 4; i++) {
      var pv = rig.wheelSteerPivots[i], wo = E.WHEEL_OFFSETS[i];
      pv.position.set(wo.x, clamp(t.wheelGroundY[i] - t.y + 0.48, -0.85, 0.15), wo.z);
      if (wo.front) pv.rotation.y = t.steerAngle;
      rig.wheelMeshes[i].rotation.x = t.wheelSpin;
    }
    syncCamera(dt);

    var dir = aim();
    rig.root.updateMatrixWorld(true); rig.gunPivot.getWorldPosition(mz);
    ld.copy(camera.position).addScaledVector(ray.ray.direction, 24).sub(mz).applyQuaternion(rig.bed.getWorldQuaternion(qi).invert()).normalize();
    // the arm stays in front of the player; the rifle itself swings on to the sight
    var face = view.yaw - controls.x * 0.38; rig.gunPivot.rotation.y = face;
    rig.gunArm.rotation.set(Math.asin(clamp(ld.y, -0.7, 0.7)), wrap(Math.atan2(-ld.x, -ld.z) - face), 0); rig.gunArm.position.x = 0.25 - Math.max(0, controls.x) * 0.24;
    rig.gunBody.position.set(0, 0, b.recoil * 0.045); rig.gunBody.rotation.x = b.recoil * 0.022;
    var flash = st.weapon.muzzleFlash > 0;
    rig.muzzleFlash.visible = flash; if (flash) { rig.muzzleFlash.material.rotation = Math.random() * 6.28; rig.muzzleFlash.scale.setScalar(0.30 + Math.random() * 0.22); }
    rig.muzzleLight.intensity = flash ? 9 : 0;

    env.update(t.x, t.z, st.time, camera);

    seen = {};
    for (i = 0; i < st.dinos.length; i++) {
      var d = st.dinos[i], m = dinoMeshes[d.id]; seen[d.id] = 1;
      if (!m) { m = dinoMeshes[d.id] = D.createDinoMesh(THREE, d.type); scene.add(m); m.userData.steps = Math.floor(d.stridePhase / Math.PI); }
      D.animateDinoMesh(m, d, st.time, t, b, ground);
      if (d.state === 'chasing' && (d.callIn = (d.callIn === undefined ? Math.random() * 3 : d.callIn) - dt) <= 0) { d.callIn = d.boss ? 6 + Math.random() * 3 : 2.5 + Math.random() * 5; m.userData.call = 1; audio.voice(d.type, 'call', d); }
      if (d.state === 'chasing') { // each footfall lifts dirt; heavy ones shake the truck
        var s = Math.floor(d.stridePhase / Math.PI);
        if (s !== m.userData.steps) {
          m.userData.steps = s; var big = d.height > 2.3, sz = d.height / 2, sd = s % 2 ? 1 : -1, cy = Math.cos(d.yaw), sy = Math.sin(d.yaw), w = d.radius * 0.35 * sd, away = Math.hypot(camera.position.x - d.x, camera.position.z - d.z);
          if (away < 45) fx.footfall(m.position.x + cy * w + sy * 0.35 * sz, m.position.z - sy * w + cy * 0.35 * sz, sz, big);
          if (d.boss) { tremor = Math.max(tremor, clamp(1.1 - away / 34, 0, 1)); }
          if (big && away < 45) audio.step(d, d.boss ? 1 : 0.55);
        }
      }
      if (d.state === 'defeated' && !m.userData.fell && d.defeatTimer < 3.0) { m.userData.fell = true; audio.play('fall', { vol: 0.9, at: d, rate: d.height > 2.3 ? 0.8 : 1.15 }); fx.fall(m.position.x, m.position.z, d.height / 2); if (d.height > 2.3) tremor = Math.max(tremor, 0.6); }
      if (d.state !== 'defeated') m.userData.fell = false;
    }
    for (id in dinoMeshes) if (!seen[id]) { scene.remove(dinoMeshes[id]); D.releaseDinoMesh(dinoMeshes[id]); delete dinoMeshes[id]; }

    // tracers start at the muzzle and join the true path within a few metres
    mz.copy(rig.muzzle); rig.gunBody.localToWorld(mz);
    for (i = 0; i < st.bullets.length; i++) {
      var bl = st.bullets[i], tr = tracers[i]; if (!tr) { tr = tracers[i] = new THREE.Mesh(tracerGeo, tracerMat); tr.frustumCulled = false; scene.add(tr); }
      var gone = Math.hypot(bl.x - camera.position.x, bl.y - camera.position.y, bl.z - camera.position.z), k = clamp(1 - gone / 16, 0, 1);
      tr.visible = gone > 1.6; tr.position.set(bl.x, bl.y, bl.z);
      if (k > 0) { tv.set(bl.vx, bl.vy, bl.vz).normalize().multiplyScalar(gone).add(mz); tr.position.lerp(tv, k); }
      tv.set(bl.vx, bl.vy, bl.vz).add(tr.position); tr.lookAt(tv); tr.scale.set(1 + gone * 0.05, 1 + gone * 0.05, Math.min(2.6, gone * 0.5));
    }
    for (; i < tracers.length; i++) tracers[i].visible = false;

    seen = {};
    for (i = 0; i < st.grenades.length; i++) {
      var g = st.grenades[i], gm = grenades[g.id]; seen[g.id] = 1;
      if (!gm) { gm = grenades[g.id] = grenadeMesh(); scene.add(gm); }
      gm.position.set(g.x, g.y, g.z); gm.rotation.set(g.spin, g.spin * 0.7, 0);
    }
    for (id in grenades) if (!seen[id]) { scene.remove(grenades[id]); delete grenades[id]; }
    fx.update(dt, st, rig, camera);
    return dir;
  }
  function ground(x, z) { return E.terrainHeight(x, z, game.state.biome); }

  // ---------------------------------------------------------------- what happened this frame
  var FEATHERED = { raptor: 1 };
  function events() {
    var list = game.drainEvents(), st = game.state, t = st.truck;
    list.forEach(function (ev) {
      switch (ev.type) {
        case 'shoot': audio.shot(); kick = Math.min(1.6, kick + 1);
          mz.copy(rig.muzzle); rig.gunBody.localToWorld(mz); fx.shot(mz, aimDir, t.vx, t.vz);
          tv.set(0.05, 0.02, -0.18); rig.gunBody.localToWorld(tv); fx.shell(tv.x, tv.y, tv.z, t.vx + 1.6 + Math.random(), 1.4 + Math.random(), t.vz + (Math.random() - 0.5)); break;
        case 'reload_start': audio.play('empty', { vol: 0.5 }); audio.play('reload_out', { vol: 0.6, delay: 0.12 }); break;
        case 'reload_done': audio.play('reload_in', { vol: 0.7 }); break;
        case 'grenade_throw': audio.play('throw', { vol: 0.8 }); break;
        case 'grenade_explode': audio.play('blast', { vol: 1.1, at: ev, near: 30 }); fx.explode(ev.x, ev.y, ev.z); tremor = Math.max(tremor, clamp(1.5 - Math.abs(t.z - ev.z) / 26, 0.2, 1)); break;
        case 'suspension_thud': audio.thud(clamp(ev.strength || 0.5, 0.2, 1.2)); break;
        case 'ground_hit': if (t.z - ev.z < 70) fx.dirtHit(ev.x, ev.y, ev.z); break;
        case 'dino_boarded': audio.play('land', { vol: 0.9, at: ev }); audio.voice(ev.dinoType, 'snarl', ev); tv.set(ev.x - t.x, 0, ev.z - t.z).multiplyScalar(0.8); fx.sparks(t.x + tv.x, t.y + 1.2, t.z + tv.z, t.vx, t.vz, 5); break;
        case 'dino_scratch': audio.play(ev.side > 0 ? 'scratch_1' : 'scratch_2', { vol: 0.9, at: ev }); break;
        case 'dino_bite': audio.play('land', { vol: 0.8, at: ev, rate: 0.85 }); audio.voice(ev.dinoType, 'bite', ev); tremor = Math.max(tremor, 0.6); break;
        case 'gunner_hurt': struck(ev); break;
        case 'dino_hit': audio.play('hit', { vol: ev.headshot ? 0.75 : 0.45, rate: ev.headshot ? 1.2 : 1 }); hitTimer = ev.headshot ? 0.2 : 0.13; $('crosshair').className = ev.headshot ? 'crit' : 'hit'; fx.dinoHit(ev.x, ev.y, ev.z, t.vz, false, false); break;
        case 'dino_defeated': audio.play('hit', { vol: 0.8, rate: 0.9 }); audio.voice(ev.dinoType, 'die', ev); hitTimer = 0.22; $('crosshair').className = 'crit'; fx.dinoHit(ev.x, ev.y + 1, ev.z, t.vz, false, true); break;
        case 'boss_spawn': audio.play('trex_1', { vol: 1 }); tremor = 1; banner('Something big is coming', ev.name); break;
        case 'wave_start': banner('Wave ' + ev.wave + ' of ' + st.totalWaves, ev.label.replace(/^Wave \d+: /, '')); break;
        case 'wave_clear': banner('Wave cleared', st.truck.hp >= st.truck.maxHp ? '2 more grenades' : (players === 2 ? 'You get 2 hearts back' : 'You get a heart back') + ' and 2 more grenades'); break;
        case 'level_won': endTimer = 1.8; endMode = 'won'; break;
        case 'game_over': endTimer = 0.45; endMode = 'lost'; break;
      }
    });
  }
  var endTimer = 0, endMode = null, taught = false;

  // Claws or teeth reached the player: slashes across the screen from that side, a jolt, a lost heart
  function struck(ev) {
    var off = wrap(bearing(ev) - (view.yaw - controls.x * 0.38)), left = Math.abs(off) > 0.35 ? off > 0 : ev.side > 0, el = $('slash');
    if (Math.random() < 0.6) audio.play('gasp', { vol: 0.6, delay: 0.08 });
    hurt = 1; jolt = 1; joltSide = left ? -1 : 1;
    $('vignette').style.setProperty('--hx', left ? '72%' : '28%');
    el.setAttribute('class', ''); void el.getBoundingClientRect(); el.setAttribute('class', (left ? 'on' : 'on flip') + (ev.amount > 10 ? ' deep' : ''));
    var h = $('hearts'); h.className = ''; void h.offsetWidth; h.className = 'hit';
  }

  // Arrows at the edges for dinos outside the view: amber when coming, red when they can reach the player
  function cues() {
    var st = game.state, lv = [0, 0], half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect), mid = view.yaw - controls.x * 0.38;
    if (st.phase === 'playing') st.dinos.forEach(function (d) {
      if (d.state === 'defeated' || Math.hypot(d.x - camera.position.x, d.z - camera.position.z) > 27) return;
      var off = wrap(bearing(d) - mid); if (Math.abs(off) < half * 0.9) return;
      var k = off > 0 ? 0 : 1; lv[k] = Math.max(lv[k], aboard(d) ? 2 : 1);
    });
    ['cue-l', 'cue-r'].forEach(function (id, k) { var c = 'cue' + (lv[k] ? ' on' : '') + (lv[k] > 1 ? ' hot' : ''); if (shown[id] !== c) { shown[id] = c; $(id).className = c; } });
    if ((lv[0] || lv[1]) && !taught) { taught = true; banner(lv[0] ? 'Turn left' : 'Turn right', 'One from the side!'); showTips(6); }
  }

  var shown = {};
  function text(id, v) { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }
  function css(id, k, v) { var key = id + k; if (shown[key] !== v) { shown[key] = v; $(id).style[k] = v; } }
  function hud(dt) {
    var st = game.state, t = st.truck, w = st.weapon, i;
    if (shown.hp !== t.hp) {
      shown.hp = t.hp; $('hearts').setAttribute('aria-label', 'Life: ' + t.hp / 20 + ' of ' + t.maxHp / 20 + ' hearts');
      for (i = 0; i < 5; i++) $('hearts').children[i].className = t.hp >= i * 20 + 20 ? 'full' : t.hp > i * 20 ? 'half' : '';
    }
    text('hud-score', st.score.toLocaleString()); text('hud-wave', 'Wave ' + (st.waveIndex + 1) + ' of ' + st.totalWaves); text('hud-mph', Math.round(t.speed * 2.24));
    ['w-fl', 'w-fr', 'w-rl', 'w-rr'].forEach(function (id, k) { css(id, 'height', clamp(Math.round((50 + t.wheelDrop[k] * 140) / 5) * 5, 10, 100) + '%'); });
    text('hud-ammo', w.ammo); text('hud-reload-hint', w.reloading ? 'Reloading' : w.ammo <= 8 ? 'Running low' : 'Rounds');
    var low = !w.reloading && w.ammo <= 8; if (shown.low !== low) { shown.low = low; $('btn-reload').classList.toggle('low', low); }
    text('hud-grenades', w.grenades); var none = w.grenades <= 0; if (shown.none !== none) { shown.none = none; $('btn-grenade').disabled = none; }
    $('reload-arc').style.strokeDasharray = w.reloading ? (107 * (1 - w.reloadTimer / w.reloadDuration)).toFixed(1) + ' 200' : '0 200';
    var boss = null, on = 0, up = 0;
    for (i = 0; i < st.dinos.length; i++) { var d = st.dinos[i]; if (d.state === 'on_deck' || d.state === 'boarding') { on++; if (d.climb >= 1) up++; } if (d.boss && d.state === 'chasing') boss = d; }
    css('deck-alert', 'display', on ? 'block' : 'none'); if (on) text('deck-alert', up ? (up > 1 ? up + ' are scratching you!' : "It's scratching you!") : on > 1 ? on + ' climbing aboard!' : 'Climbing aboard!');
    cues();
    css('boss-bar-wrap', 'display', boss ? 'block' : 'none'); if (boss) { text('boss-name', boss.name); css('boss-bar-fill', 'width', Math.round(boss.hp / boss.maxHp * 100) + '%'); }
    hurt = Math.max(0, hurt - dt * 2.2); css('vignette', 'opacity', Math.max(hurt * 0.9, t.hp <= 20 ? 0.35 + 0.12 * Math.sin(clock * 5) : 0).toFixed(2));
    if (hitTimer > 0) { hitTimer -= dt; if (hitTimer <= 0) $('crosshair').className = ''; }
    $('crosshair').style.transform = 'translate(' + ((controls.x + 1) / 2 * window.innerWidth).toFixed(1) + 'px,' + ((1 - controls.y) / 2 * window.innerHeight).toFixed(1) + 'px)';
    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) $('wave-banner').classList.remove('show'); }
    if (tipsTimer > 0) { tipsTimer -= dt; if (tipsTimer <= 0) $('tips').classList.remove('show'); }
  }

  // ---------------------------------------------------------------- loop
  var last = null, slow = 0, frames = 0, lastYaw = 0;
  function pace(ms) {
    if (ms > 250) return; // a tab switch, not a slow device
    frames++; slow += ms;
    if (frames < 90) return;
    var avg = slow / frames; slow = frames = 0;
    if (avg > 24 && quality < STEPS.length - 1) {
      quality++; save.quality = quality; writeSave(); resize();
      if (quality > 1 && env && env.sun.shadow.mapSize.x > 1024) { env.sun.shadow.mapSize.set(1024, 1024); if (env.sun.shadow.map) { env.sun.shadow.map.dispose(); env.sun.shadow.map = null; } }
    }
  }
  function frame(ts) {
    requestAnimationFrame(frame);
    if (paused || !scene) { last = null; return; }
    var ms = last === null ? 16 : ts - last, dt = Math.min(0.05, ms / 1000); last = ts;
    clock += dt; if (hasTouch || quality || frames) pace(ms); else frames++;
    var playing = game.state.phase === 'playing';
    if (controls.device === 'keys') { // when the truck swings, keep the sight on the same spot of the trail
      var turn = game.state.truck.yaw - lastYaw; if (Math.abs(turn) < 0.2) controls.x = clamp(controls.x + turn / (0.38 + Math.tan(camera.fov * Math.PI / 360) * camera.aspect), -0.98, 0.98);
    }
    controls.update(dt, camera.aspect, controls.device === 'keys' ? nearest() : null);
    lastYaw = game.state.truck.yaw;
    turnView(dt); syncCamera(0);
    if (playing && controls.firing()) { var d = aim(); game.fireBullet(d.x, d.y, d.z); }
    game.update(dt, { steer: controls.steer, throttle: controls.throttle });
    events(); sync(dt); hud(dt);
    audio.listen(camera.position.x, camera.position.z, camera.rotation.y); audio.updateEngine(dt, game.state.truck.speed, game.state.truck.braking);
    renderer.info.reset(); renderer.render(scene, camera);
    if (endTimer > 0) { endTimer -= dt; if (endTimer <= 0) openResult(endMode); }
  }

  missionCards(); setPlayers(1);
  window.DinoConvoyPage = { state: function () { return game && game.state; }, game: function () { return game; }, controls: controls, renderer: renderer, camera: camera, isPaused: function () { return paused; }, view: view, look: lookRound, isReady: function () { return ready; } };
  requestAnimationFrame(frame);
})();
