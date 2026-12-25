/* Dino Convoy controls: keyboard, touch and mouse all drive the same few actions.
   Knows nothing about drawing; the page passes in what it needs. */
(function (root) {
  'use strict';

  // One player: A and D turn, the arrows aim. Two players: the driver has WASD, the gunner the arrows.
  // Pushing the sight to the edge of the screen turns too, with keys, finger or mouse.
  var KEYS = {
    1: { aim: { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', KeyW: 'u', KeyS: 'd' }, turn: { KeyA: -1, KeyD: 1 }, drive: {} },
    2: { aim: { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' }, turn: {}, drive: { KeyA: 'l', KeyD: 'r', KeyW: 'u', KeyS: 'd' } },
  };
  var LOOK = { KeyF: 1, Comma: 1 }; // swing round to the closest dino
  var EDGE = { mouse: 0.70, touch: 0.58, keys: 0.55 }; // where the edge starts, 0 middle .. 1 rim
  var FIRE = { Space: 1, Enter: 1, NumpadEnter: 1 }, GRENADE = { KeyG: 1, Slash: 1 }, RELOAD = { KeyR: 1, Period: 1 };
  var FINGER_GAP = 58; // the sight sits above the fingertip so it stays visible

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* o: { doc, win, canvas, stick, knob, btnReload, btnGrenade, cueLeft, cueRight, isPlaying(), canPause(), onReload(), onGrenade(), onLook(side), onPause(), onMute(), onFireStart(), onDevice(name), menuButtons() } */
  function create(o) {
    var win = o.win, doc = o.doc;
    var held = {}, mouseDown = false, aimTouch = null, stickTouch = null, players = 1, speed = 0, turning = 0, inside = true;
    var S = {
      device: 'mouse', // mouse | keys | touch: decides hints and how much the sight helps
      x: 0, y: 0, // sight, -1..1 across the screen, up is +y
      turn: 0, // how hard the player is turning, -1 left .. 1 right
      steer: 0, throttle: 0,
    };

    function device(d) { if (S.device !== d) { S.device = d; o.onDevice(d); } }
    function setPx(px, py) { S.x = clamp(px / win.innerWidth, 0, 1) * 2 - 1; S.y = 1 - clamp(py / win.innerHeight, 0, 1) * 2; }
    function release() { held = {}; mouseDown = false; aimTouch = null; stickTouch = null; speed = turning = 0; S.turn = S.steer = S.throttle = 0; knob(0, 0); }
    function knob(x, y) { if (o.knob) o.knob.style.transform = 'translate(' + x * 52 + 'px,' + y * 52 + 'px)'; }
    function firing() { if (mouseDown || aimTouch !== null) return true; for (var k in FIRE) if (held[k]) return true; return false; }

    // ---- keyboard
    win.addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var c = e.code, playing = o.isPlaying();
      if (c === 'KeyM' && !e.repeat) { o.onMute(); return; }
      if ((c === 'KeyP' || c === 'Escape') && !e.repeat && o.canPause()) { e.preventDefault(); device('keys'); o.onPause(); return; }
      if (playing) {
        var map = KEYS[players], used = map.aim[c] || map.turn[c] || map.drive[c] || LOOK[c] || FIRE[c] || GRENADE[c] || RELOAD[c];
        if (!used) return;
        e.preventDefault();
        if (map.aim[c] || map.turn[c] || LOOK[c] || FIRE[c]) device('keys');
        if (e.repeat) return; // a key still down from a menu must not start firing
        held[c] = true;
        if (LOOK[c]) o.onLook(0); else if (GRENADE[c]) o.onGrenade(); else if (RELOAD[c]) o.onReload(); else if (FIRE[c]) o.onFireStart();
        return;
      }
      if (/^Arrow/.test(c)) { e.preventDefault(); device('keys'); moveFocus(c); }
      else if (c === 'Tab' || c === 'Enter' || c === 'Space') device('keys');
    });
    win.addEventListener('keyup', function (e) { delete held[e.code]; });

    // Arrow keys walk the menu to the nearest button that way
    function moveFocus(c) {
      var list = o.menuButtons(); if (!list.length) return;
      var cur = doc.activeElement, i = list.indexOf(cur);
      if (i < 0) { list[0].focus(); return; }
      var a = cur.getBoundingClientRect(), ax = (a.left + a.right) / 2, ay = (a.top + a.bottom) / 2;
      var dx = c === 'ArrowRight' ? 1 : c === 'ArrowLeft' ? -1 : 0, dy = c === 'ArrowDown' ? 1 : c === 'ArrowUp' ? -1 : 0, best = null, bd = 1e9;
      list.forEach(function (b) {
        if (b === cur) return;
        var r = b.getBoundingClientRect(), x = (r.left + r.right) / 2 - ax, y = (r.top + r.bottom) / 2 - ay, along = x * dx + y * dy, off = Math.abs(x * dy) + Math.abs(y * dx);
        if (along < 8 || (dx && off > (a.height + r.height) / 2)) return;
        var d = along + off * (dy ? 0.35 : 2); if (d < bd) { bd = d; best = b; }
      });
      if (best) { best.focus(); if (best.scrollIntoView) best.scrollIntoView({ block: 'nearest' }); }
    }

    // ---- mouse
    var lastTouch = -1e9, now = function () { return win.performance.now(); };
    win.addEventListener('mousemove', function (e) {
      if (now() - lastTouch < 900) return; // browsers send a pretend mouse after each touch
      if (e.movementX === 0 && e.movementY === 0) return;
      device('mouse'); inside = true; setPx(e.clientX, e.clientY);
    });
    doc.addEventListener('mouseleave', function () { inside = false; });
    o.canvas.addEventListener('mousedown', function (e) {
      if (!o.isPlaying() || now() - lastTouch < 900) return;
      device('mouse'); setPx(e.clientX, e.clientY);
      if (e.button === 0) { mouseDown = true; o.onFireStart(); } else if (e.button === 2) o.onGrenade();
    });
    win.addEventListener('mouseup', function (e) { if (e.button === 0) mouseDown = false; });
    win.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // ---- touch: one finger aims and fires, others work the buttons and the driver pad
    function onTouch(el, type, f) { el.addEventListener(type, function (e) { lastTouch = now(); f(e); }, { passive: false }); }
    onTouch(o.canvas, 'touchstart', function (e) {
      if (e.cancelable) e.preventDefault();
      if (!o.isPlaying()) return;
      device('touch');
      if (aimTouch === null) { var t = e.changedTouches[0]; aimTouch = t.identifier; setPx(t.clientX, t.clientY - FINGER_GAP); o.onFireStart(); }
    });
    onTouch(o.canvas, 'touchmove', function (e) {
      if (e.cancelable) e.preventDefault();
      for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; if (t.identifier === aimTouch) setPx(t.clientX, t.clientY - FINGER_GAP); }
    });
    function liftAim(e) { for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === aimTouch) aimTouch = null; }
    onTouch(o.canvas, 'touchend', liftAim); onTouch(o.canvas, 'touchcancel', liftAim);

    function action(btn, fn) {
      onTouch(btn, 'touchstart', function (e) { if (e.cancelable) e.preventDefault(); e.stopPropagation(); device('touch'); btn.classList.add('down'); if (o.isPlaying()) fn(); });
      var up = function () { btn.classList.remove('down'); };
      onTouch(btn, 'touchend', up); onTouch(btn, 'touchcancel', up);
      btn.addEventListener('click', function () { if (o.isPlaying()) fn(); if (btn.blur) btn.blur(); });
    }
    action(o.btnReload, o.onReload); action(o.btnGrenade, o.onGrenade);

    if (o.cueLeft) { action(o.cueLeft, function () { o.onLook(-1); }); action(o.cueRight, function () { o.onLook(1); }); }

    if (o.stick) {
      var stickTo = function (t) {
        var r = o.stick.getBoundingClientRect(), k = (r.width || 176) * 0.36, x = (t.clientX - (r.left + r.right) / 2) / k, y = (t.clientY - (r.top + r.bottom) / 2) / k, l = Math.hypot(x, y);
        if (l > 1) { x /= l; y /= l; }
        knob(x, y);
        var dead = function (v) { return Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84; };
        S.steer = -dead(x); S.throttle = -dead(y);
      };
      onTouch(o.stick, 'touchstart', function (e) { if (e.cancelable) e.preventDefault(); e.stopPropagation(); device('touch'); if (stickTouch === null) { stickTouch = e.changedTouches[0].identifier; stickTo(e.changedTouches[0]); } });
      onTouch(o.stick, 'touchmove', function (e) { if (e.cancelable) e.preventDefault(); for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === stickTouch) stickTo(e.changedTouches[i]); });
      var lift = function (e) { for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === stickTouch) { stickTouch = null; S.steer = S.throttle = 0; knob(0, 0); } };
      onTouch(o.stick, 'touchend', lift); onTouch(o.stick, 'touchcancel', lift);
    }
    doc.addEventListener('gesturestart', function (e) { e.preventDefault(); });

    // Moves the sight from held keys. near: { x, y, d } of the closest dino to the sight in half screen heights, or null
    S.update = function (dt, aspect, near) {
      var map = KEYS[players], ax = 0, ay = 0;
      for (var c in map.aim) if (held[c]) { var a = map.aim[c]; if (a === 'l') ax = Math.max(-1, ax - 1); if (a === 'r') ax = Math.min(1, ax + 1); if (a === 'u') ay = 1; if (a === 'd') ay = ay === 1 ? 0 : -1; }
      if (S.device === 'keys') {
        if (ax || ay) {
          // a tap nudges, holding speeds up, and the sight slows as it crosses a dino
          speed = Math.min(2.3, Math.max(0.5, speed + dt * 5));
          var v = speed * (near && near.d < 0.20 ? 0.45 : 1) * (ax && ay ? 0.72 : 1);
          S.x += ax * v * dt / aspect; S.y += ay * v * dt;
        } else speed = 0;
        if (near && near.d < 0.28) { // follow a dino the sight is already on
          var pull = 1 - Math.exp(-dt * (ax || ay ? 2.2 : 5.5));
          S.x += (near.x - S.x) * pull; S.y += (near.y - S.y) * pull;
        }
        S.x = clamp(S.x, -0.98, 0.98); S.y = clamp(S.y, -0.9, 0.9);
      }
      // turning: held keys, or the sight pushed toward an edge
      var want = 0, e = EDGE[S.device], over = clamp((Math.abs(S.x) - e) / (0.96 - e), 0, 1) * Math.sign(S.x);
      for (c in map.turn) if (held[c]) want += map.turn[c];
      if (!want && over) {
        if (S.device === 'mouse') want = inside ? over : 0;
        else if (S.device === 'touch') want = aimTouch !== null ? over : 0;
        else if (ax === Math.sign(over)) want = over;
        else if (!ax && near && near.d < 0.24) want = over * 0.6; // stay with a dino that runs out of view
      }
      turning += (want - turning) * (1 - Math.exp(-dt * (Math.abs(want) > Math.abs(turning) ? 9 : 16)));
      S.turn = Math.abs(turning) < 0.01 ? 0 : turning;
      if (players === 2 && stickTouch === null) {
        S.steer = (held.KeyA ? 1 : 0) - (held.KeyD ? 1 : 0); S.throttle = (held.KeyW ? 1 : 0) - (held.KeyS ? 1 : 0);
      }
      if (players === 1) S.steer = S.throttle = 0;
    };
    S.aiming = function () { return S.device === 'mouse' || aimTouch !== null; };
    S.firing = firing; S.release = release;
    S.setPlayers = function (n) { players = n; release(); };
    S.center = function () { S.x = 0; S.y = 0.05; };
    return S;
  }

  root.DinoConvoyControls = { create: create, KEYS: KEYS };
})(typeof window !== 'undefined' ? window : globalThis);
