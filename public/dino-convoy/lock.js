/* Dino Convoy is for grown-ups. The game's own files load only after the parent code is typed here,
   whichever way this page was opened: inside the site or by its own address.

   Nothing is stored, so play time, free play and a switched-off coin gate don't open it, opening it
   doesn't open anything else, and every fresh load starts locked. It locks again after a minute in
   the background or five minutes without a touch, key or click.

   CODE_HASH is the SHA-256 of 'dino-convoy:' + PARENT_CODE (src/lib/playgate.ts); a test keeps them in
   step. Like the coin gate this runs in the browser: it keeps young kids out, but isn't real security. */
(function (root) {
  'use strict';

  var CODE_HASH = '6c690b229c7fa4d7a2a1f5d4a19eca039d6770a96796688d1d3481ced8fc3685';
  var AWAY_MS = 60 * 1000, IDLE_MS = 5 * 60 * 1000;
  var BASE = '/dino-convoy/';
  var FILES = ['three.min.js', 'engine.js', 'dinos.js', 'world.js', 'truck.js', 'fx.js', 'audio.js', 'controls.js', 'game.js'];

  // tidy the typed code the same way the site's own code box does
  function clean(s) { return String(s).toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'); }

  function matches(text) {
    return Promise.resolve().then(function () {
      return root.crypto.subtle.digest('SHA-256', new TextEncoder().encode('dino-convoy:' + clean(text)));
    }).then(function (d) {
      return Array.prototype.map.call(new Uint8Array(d), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('') === CODE_HASH;
    });
  }

  function start() {
    var doc = root.document, $ = function (id) { return doc.getElementById(id); };
    var form = $('lock-form'), input = $('lock-code'), msg = $('lock-msg'), button = $('lock-go');
    var state = 'locked', last = 0, hiddenAt = null;

    function relock() { root.location.reload(); }

    function loadGame() {
      return FILES.reduce(function (p, f) {
        return p.then(function () {
          return new Promise(function (ok, no) {
            var s = doc.createElement('script'); s.src = BASE + f; s.onload = ok; s.onerror = function () { no(new Error(f)); };
            doc.body.appendChild(s);
          });
        });
      }, Promise.resolve());
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (state !== 'locked' || !input.value.trim()) return;
      var typed = input.value; input.value = ''; state = 'checking'; msg.textContent = '';
      matches(typed).then(function (ok) {
        if (!ok) { state = 'locked'; msg.textContent = "That isn't the parent code."; input.focus(); return; }
        state = 'open'; last = Date.now(); hiddenAt = null; input.blur(); button.disabled = true; msg.textContent = 'Opening\u2026';
        return loadGame().then(function () { $('lock').remove(); });
      }).catch(function () {
        // a half-loaded game never opens: the next try starts from a fresh page
        if (state === 'open') { msg.textContent = "The game didn't load. Reload the page to try again."; return; }
        state = 'locked'; msg.textContent = "This browser can't check the code.";
      });
    });

    ['pointerdown', 'pointermove', 'touchstart', 'keydown'].forEach(function (n) { root.addEventListener(n, function () { last = Date.now(); }, { capture: true, passive: true }); });
    function due() {
      if (state !== 'open') return;
      if (doc.hidden) { if (hiddenAt === null) hiddenAt = Date.now(); if (Date.now() - hiddenAt >= AWAY_MS) relock(); return; }
      var away = hiddenAt === null ? 0 : Date.now() - hiddenAt; hiddenAt = null;
      if (away >= AWAY_MS || Date.now() - last >= IDLE_MS) relock();
    }
    doc.addEventListener('visibilitychange', due);
    root.setInterval(due, 5000);
    // Back and Forward can bring an open page back as it was
    root.addEventListener('pageshow', function (e) { if (e.persisted && state !== 'locked') relock(); });
  }

  root.DinoConvoyLock = { matches: matches, start: start, FILES: FILES, AWAY_MS: AWAY_MS, IDLE_MS: IDLE_MS };
  if (root.document && root.document.getElementById('lock-form')) start();
})(window);
