/* Dino Convoy sound: plays the recordings in assets/sound (made by tools/dino-convoy/sounds.py) where things happen around the player.
   Nothing sounds until wake() runs inside a tap or key press, as browsers ask. */
(function (root) {
  'use strict';

  var ONE = ['trex_1', 'trex_2', 'trex_bite', 'carno_1', 'carno_2', 'trike_1', 'trike_2', 'raptor_1', 'raptor_2', 'raptor_3', 'raptor_4', 'dilo_1', 'dilo_2', 'snarl_1', 'snarl_2', 'die_small', 'die_big',
    'shot_1', 'shot_2', 'shot_3', 'reload_out', 'reload_in', 'empty', 'throw', 'blast', 'thud_1', 'thud_2', 'land', 'scratch_1', 'scratch_2', 'step', 'fall', 'hit', 'gasp', 'bird_1', 'bird_2', 'crow', 'rumble'];
  var BEDS = ['engine', 'road', 'wind', 'fire'], EDGE = 0.15; // beds carry this much extra at both ends
  var CALLS = { raptor: ['raptor_1', 'raptor_2', 'raptor_3', 'raptor_4'], dilo: ['dilo_1', 'dilo_2'], trike: ['trike_1', 'trike_2'], carno: ['carno_1', 'carno_2'], trex: ['trex_1', 'trex_2'] };
  var LOUD = { raptor: 0.42, dilo: 0.46, trike: 0.62, carno: 0.75, trex: 1.0 };
  var SCENE = { forest: { wind: 0.30, birds: ['bird_1', 'bird_2', 'bird_1', 'crow'], vol: 0.20, gap: 5 }, canyon: { wind: 0.46, birds: ['crow'], vol: 0.14, gap: 11 }, volcanic: { wind: 0.34, fire: 0.42, birds: ['rumble'], vol: 0.5, gap: 9 } };

  function createAudio(base) {
    var ctx = null, out = null, muted = false, raw = {}, buf = {}, beds = null, running = false, place = 'forest';
    var ear = { x: 0, z: 0, yaw: 0 }, lastCall = {}, nextBird = 4, clock = 0, lastPick = {};

    // Fetch early, decode once the browser lets sound start
    ONE.concat(BEDS).forEach(function (n) {
      if (typeof fetch !== 'function') return;
      fetch(base + 'sound/' + n + '.mp3').then(function (r) { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(function (b) { raw[n] = b; if (ctx) decode(n); }).catch(function () { /* the game plays on without this one */ });
    });
    function decode(n) {
      var b = raw[n]; if (!b) return; delete raw[n];
      ctx.decodeAudioData(b, function (a) { buf[n] = a; if (running && BEDS.indexOf(n) >= 0) startBeds(); }, function () { /* skip it */ });
    }
    function wake() {
      if (!ctx) {
        var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return null;
        ctx = new AC();
        var squash = ctx.createDynamicsCompressor(); // keeps a blast and three roars at once from crackling
        squash.threshold.value = -14; squash.ratio.value = 5; squash.attack.value = 0.004; squash.release.value = 0.22;
        out = ctx.createGain(); out.gain.value = muted ? 0 : 1; out.connect(squash); squash.connect(ctx.destination);
        Object.keys(raw).forEach(decode);
      }
      if (ctx.state !== 'running' && ctx.resume) { var p = ctx.resume(); if (p && p.catch) p.catch(function () { /* needs another tap */ }); }
      return ctx;
    }

    // o: { vol, rate, vary, at: {x, z}, delay, near } near: metres at which a placed sound has lost half its level
    function play(n, o) {
      if (!ctx || muted || !buf[n]) return;
      o = o || {};
      var s = ctx.createBufferSource(), g = ctx.createGain(), v = o.vol === undefined ? 1 : o.vol, end = g;
      s.buffer = buf[n]; s.playbackRate.value = (o.rate || 1) * (1 + (Math.random() - 0.5) * (o.vary === undefined ? 0.10 : o.vary));
      s.connect(g);
      if (o.at) {
        var dx = o.at.x - ear.x, dz = o.at.z - ear.z, d = Math.sqrt(dx * dx + dz * dz), side = Math.sin(Math.atan2(-dx, -dz) - ear.yaw);
        v *= 1 / (1 + d / (o.near || 14));
        if (d > 14) { var far = ctx.createBiquadFilter(); far.type = 'lowpass'; far.frequency.value = Math.max(1200, 16000 - d * 260); g.connect(far); end = far; } // distance dulls
        if (ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.85, Math.min(0.85, -side * Math.min(1, d / 2.5))); end.connect(p); end = p; }
      }
      if (v < 0.012) return;
      g.gain.value = v; end.connect(out); s.start(ctx.currentTime + (o.delay || 0));
    }
    function pick(list) { var k = list.join(), i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === lastPick[k]) i = (i + 1) % list.length; lastPick[k] = i; return list[i]; }

    // ---- engine, road and weather
    function startBeds() {
      if (!ctx) return;
      beds = beds || {};
      BEDS.forEach(function (n) {
        if (beds[n] || !buf[n]) return;
        var s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[n]; s.loop = true; s.loopStart = EDGE; s.loopEnd = EDGE + 4.2;
        g.gain.value = 0; s.connect(g); g.connect(out); s.start(0, EDGE + Math.random() * 3); beds[n] = { s: s, g: g };
      });
    }
    function startEngine() { running = true; if (wake()) startBeds(); }
    function stopEngine() {
      running = false; if (!beds) return;
      Object.keys(beds).forEach(function (n) { var b = beds[n]; b.g.gain.setTargetAtTime(0, ctx.currentTime, 0.12); b.s.stop(ctx.currentTime + 0.7); });
      beds = null;
    }
    function updateEngine(dt, speed, braking) {
      clock += dt; if (!ctx || !beds) return;
      var S = SCENE[place] || SCENE.forest, now = ctx.currentTime, set = function (n, v, r) { if (beds[n]) { beds[n].g.gain.setTargetAtTime(v, now, 0.12); beds[n].s.playbackRate.setTargetAtTime(r, now, 0.15); } };
      set('engine', braking ? 0.20 : 0.30, Math.max(0.7, 0.55 + speed * 0.026 - (braking ? 0.12 : 0)));
      set('road', 0.10 + speed * 0.009, 0.75 + speed * 0.014);
      set('wind', S.wind, 0.9 + speed * 0.006); set('fire', S.fire || 0, 1);
      nextBird -= dt;
      if (nextBird <= 0) { nextBird = S.gap * (0.6 + Math.random()); var a = Math.random() * 6.28; play(pick(S.birds), { vol: S.vol, at: { x: ear.x + Math.cos(a) * 9, z: ear.z + Math.sin(a) * 9 }, near: 30, vary: 0.2 }); }
    }

    // ---- animals. kind: call (roar while running), bite, snarl, die
    function voice(type, kind, at) {
      var big = type === 'trex' || type === 'carno' || type === 'trike', v = LOUD[type] || 0.45, gap = kind === 'call' ? (type === 'trex' ? 5 : 1.1) : 0.12, key = kind + type;
      if (clock - (lastCall[key] === undefined ? -99 : lastCall[key]) < gap) return;
      lastCall[key] = clock;
      if (kind === 'die') play(big ? 'die_big' : 'die_small', { vol: v * 0.9, at: at, rate: type === 'trex' ? 0.78 : type === 'dilo' ? 0.86 : 1 });
      else if (kind === 'snarl') play(pick(['snarl_1', 'snarl_2']), { vol: 0.55, at: at, rate: type === 'dilo' ? 0.86 : 1.06 });
      else if (kind === 'bite' && type === 'trex') play('trex_bite', { vol: 0.95, at: at });
      else play(pick(CALLS[type] || CALLS.raptor), { vol: v * (kind === 'bite' ? 0.8 : 1), at: at, near: big ? 26 : 16, rate: kind === 'bite' ? 1.12 : 1 });
    }

    return {
      wake: wake, play: play, voice: voice, startEngine: startEngine, stopEngine: stopEngine, updateEngine: updateEngine,
      setPlace: function (b) { place = b; nextBird = 3; },
      listen: function (x, z, yaw) { ear.x = x; ear.z = z; ear.yaw = yaw; },
      shot: function () { play(pick(['shot_1', 'shot_2', 'shot_3']), { vol: 0.34, vary: 0.05 }); },
      step: function (at, near) { play('step', { vol: near, at: at, near: 22 }); },
      thud: function (k) { play(pick(['thud_1', 'thud_2']), { vol: 0.30 * k, vary: 0.25 }); },
      toggleMute: function () { muted = !muted; if (out) out.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04); return muted; },
      isMuted: function () { return muted; },
      ready: function () { return Object.keys(buf).length; }, names: ONE.concat(BEDS),
    };
  }

  root.DinoConvoyAudio = { createAudio: createAudio, NAMES: ONE.concat(BEDS) };
})(typeof window !== 'undefined' ? window : globalThis);
