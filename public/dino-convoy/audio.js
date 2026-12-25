(function (root) {
  'use strict';

  function createAudio() {
    var ctx = null;
    var muted = false;
    var engineOsc1 = null;
    var engineOsc2 = null;
    var engineGain = null;
    var noiseBuf = null;

    function ensureCtx() {
      if (muted) return null;
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        // Pre-bake 1s white noise buffer for gunfire, blasts, and suspension thuds
        var sr = ctx.sampleRate;
        noiseBuf = ctx.createBuffer(1, sr, sr);
        var data = noiseBuf.getChannelData(0);
        for (var i = 0; i < sr; i++) data[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }

    function startEngine() {
      var c = ensureCtx();
      if (!c || engineOsc1) return;
      engineGain = c.createGain();
      engineGain.gain.value = 0.055;
      var filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;

      engineOsc1 = c.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc1.frequency.value = 46;

      engineOsc2 = c.createOscillator();
      engineOsc2.type = 'triangle';
      engineOsc2.frequency.value = 92;

      engineOsc1.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(c.destination);

      engineOsc1.start();
      engineOsc2.start();
    }

    function stopEngine() {
      if (engineOsc1) {
        try {
          engineOsc1.stop();
          engineOsc2.stop();
        } catch (e) { /* ignore */ }
        engineOsc1 = null;
        engineOsc2 = null;
        engineGain = null;
      }
    }

    function updateEngine(speed, braking) {
      if (!engineOsc1 || !ctx) return;
      var baseFreq = 38 + speed * 1.45 - (braking ? 8 : 0);
      engineOsc1.frequency.setTargetAtTime(baseFreq, ctx.currentTime, 0.08);
      engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, ctx.currentTime, 0.08);
      if (engineGain) {
        engineGain.gain.setTargetAtTime(muted ? 0 : 0.055, ctx.currentTime, 0.08);
      }
    }

    function playShot() {
      var c = ensureCtx();
      if (!c) return;
      var now = c.currentTime;

      // Punchy rifle crack (filtered noise + low kick)
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, now);
      bp.frequency.exponentialRampToValueAtTime(320, now + 0.09);
      bp.Q.value = 1.2;

      var g = c.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      src.connect(bp);
      bp.connect(g);
      g.connect(c.destination);
      src.start(now);
      src.stop(now + 0.12);

      var kick = c.createOscillator();
      var kg = c.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(190, now);
      kick.frequency.exponentialRampToValueAtTime(48, now + 0.07);
      kg.gain.setValueAtTime(0.22, now);
      kg.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      kick.connect(kg);
      kg.connect(c.destination);
      kick.start(now);
      kick.stop(now + 0.085);
    }

    function playReload(done) {
      var c = ensureCtx();
      if (!c) return;
      var now = c.currentTime;
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(done ? 680 : 420, now);
      osc.frequency.exponentialRampToValueAtTime(done ? 980 : 280, now + 0.06);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    }

    function playGrenadeThrow() {
      var c = ensureCtx();
      if (!c) return;
      var now = c.currentTime;
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.16);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    }

    function playExplosion() {
      var c = ensureCtx();
      if (!c) return;
      var now = c.currentTime;

      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(620, now);
      lp.frequency.exponentialRampToValueAtTime(75, now + 0.65);

      var g = c.createGain();
      g.gain.setValueAtTime(0.42, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      src.connect(lp);
      lp.connect(g);
      g.connect(c.destination);
      src.start(now);
      src.stop(now + 0.75);

      var boom = c.createOscillator();
      var bg = c.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(110, now);
      boom.frequency.exponentialRampToValueAtTime(28, now + 0.45);
      bg.gain.setValueAtTime(0.4, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      boom.connect(bg);
      bg.connect(c.destination);
      boom.start(now);
      boom.stop(now + 0.5);
    }

    function playSuspensionThud(strength) {
      var c = ensureCtx();
      if (!c) return;
      var now = c.currentTime;
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(92, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.12);
      g.gain.setValueAtTime(0.12 * (strength || 0.5), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    function playTruckHit() {
      var c = ensureCtx();
      if (!c) return;
      var now = c.currentTime;
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.22);
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    // A throat: two slightly detuned voices shaken by a slow rattle, breath on top, all through mouth resonances
    function playRoar(isBoss) {
      var c = ensureCtx();
      if (!c) return;
      var now = c.currentTime, vary = 0.88 + Math.random() * 0.26;
      var dur = isBoss ? 1.9 : 0.48 + Math.random() * 0.18, f = (isBoss ? 58 : 205) * vary;
      var out = c.createGain(), body = c.createGain(), rattle = c.createOscillator(), depth = c.createGain();
      var level = isBoss ? 0.62 : 0.20;
      out.gain.setValueAtTime(0.0001, now);
      out.gain.linearRampToValueAtTime(level, now + dur * 0.14);
      out.gain.linearRampToValueAtTime(level * 0.8, now + dur * 0.55);
      out.gain.exponentialRampToValueAtTime(0.001, now + dur);
      out.connect(c.destination);
      body.gain.value = 0.55; depth.gain.value = 0.45;
      rattle.type = 'sawtooth'; rattle.frequency.setValueAtTime(isBoss ? 24 : 46, now); rattle.frequency.linearRampToValueAtTime(isBoss ? 17 : 34, now + dur);
      rattle.connect(depth); depth.connect(body.gain); rattle.start(now); rattle.stop(now + dur + 0.05);
      [[isBoss ? 190 : 640, 2.2, 1.0], [isBoss ? 420 : 1350, 3.2, 0.75], [isBoss ? 980 : 2700, 2.5, 0.30]].forEach(function (r) {
        var bp = c.createBiquadFilter(), g = c.createGain();
        bp.type = 'bandpass'; bp.Q.value = r[1]; g.gain.value = r[2];
        bp.frequency.setValueAtTime(r[0] * 0.75, now); bp.frequency.linearRampToValueAtTime(r[0] * 1.2, now + dur * 0.3); bp.frequency.linearRampToValueAtTime(r[0] * 0.65, now + dur);
        body.connect(bp); bp.connect(g); g.connect(out);
      });
      if (isBoss) { var low = c.createBiquadFilter(), lg = c.createGain(); low.type = 'lowpass'; low.frequency.value = 110; lg.gain.value = 0.8; body.connect(low); low.connect(lg); lg.connect(out); }
      [1, 1.013, 0.503].forEach(function (m) {
        var o = c.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(f * m * 0.8, now); o.frequency.linearRampToValueAtTime(f * m * 1.25, now + dur * 0.25); o.frequency.exponentialRampToValueAtTime(f * m * 0.62, now + dur);
        o.connect(body); o.start(now); o.stop(now + dur + 0.05);
      });
      var n = c.createBufferSource(), ng = c.createGain(); n.buffer = noiseBuf; n.loop = true; ng.gain.value = isBoss ? 0.9 : 1.1; n.connect(ng); ng.connect(body); n.start(now); n.stop(now + dur + 0.05);
    }

    // A heavy foot landing, felt more than heard
    function playFootstep(near) {
      var c = ensureCtx();
      if (!c || near <= 0.05) return;
      var now = c.currentTime, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(72, now); o.frequency.exponentialRampToValueAtTime(30, now + 0.2);
      g.gain.setValueAtTime(0.5 * near, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      o.connect(g); g.connect(c.destination); o.start(now); o.stop(now + 0.32);
    }

    function playHitMarker(crit) {
      var c = ensureCtx();
      if (!c) return;
      var now = c.currentTime;
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(crit ? 1320 : 880, now);
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    }

    function playDeckLand() {
      var c = ensureCtx();
      if (!c) return;
      var now = c.currentTime;
      // Heavy metallic clank + thud when a dino lands on the steel bed!
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    function playClawScratch() {
      var c = ensureCtx();
      if (!c) return;
      var now = c.currentTime;
      // High-resonance abrasive metallic scrape (claws raking diamond-plate steel!)
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 5.5;
      bp.frequency.setValueAtTime(3400, now);
      bp.frequency.exponentialRampToValueAtTime(1150, now + 0.24);

      var g = c.createGain();
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

      src.connect(bp);
      bp.connect(g);
      g.connect(c.destination);
      src.start(now);
      src.stop(now + 0.27);

      // Subtle predator hiss/snarl layered underneath
      var hiss = c.createOscillator();
      var hg = c.createGain();
      hiss.type = 'sawtooth';
      hiss.frequency.setValueAtTime(310, now);
      hiss.frequency.exponentialRampToValueAtTime(150, now + 0.18);
      hg.gain.setValueAtTime(0.08, now);
      hg.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
      hiss.connect(hg);
      hg.connect(c.destination);
      hiss.start(now);
      hiss.stop(now + 0.21);
    }

    return {
      wake: ensureCtx,
      playFootstep: playFootstep,
      startEngine: startEngine,
      stopEngine: stopEngine,
      updateEngine: updateEngine,
      playShot: playShot,
      playReload: playReload,
      playGrenadeThrow: playGrenadeThrow,
      playExplosion: playExplosion,
      playSuspensionThud: playSuspensionThud,
      playTruckHit: playTruckHit,
      playDeckLand: playDeckLand,
      playClawScratch: playClawScratch,
      playRoar: playRoar,
      playHitMarker: playHitMarker,
      toggleMute: function () {
        muted = !muted;
        if (muted && engineGain && ctx) {
          engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        }
        return muted;
      },
      isMuted: function () { return muted; },
    };
  }

  root.DinoConvoyAudio = { createAudio: createAudio };
})(typeof window !== 'undefined' ? window : globalThis);
