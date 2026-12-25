/* BrainPlay game controllers.

   One script on the site's page drives everything from a game controller (or a homemade one that
   types keys): the site's own pages, the stage games, and the standalone games in their frame.

   - In a game, controller buttons press the keys that game already listens for, so the games
     themselves don't know about controllers. Each game's buttons are in GAMES and STAGE_GAMES below.
   - On any menu, the D-pad moves a yellow highlight and the bottom button presses it.
   - Controllers the browser doesn't recognise (most cheap USB ones) get a short set-up screen, and
     the answers are saved on this device under "brainplay:pads".

   Buttons are named by where they sit, because the letters on them differ between makers:
   a = bottom, b = right, x = left, y = top. */
(function () {
  'use strict';

  /* ================= Reading a controller (no page needed, tested in tests/controller.test.ts) ================= */
  const BUTTONS = ['up', 'down', 'left', 'right', 'a', 'b', 'x', 'y', 'l', 'r', 'start', 'select'];
  const DIRS = ['up', 'down', 'left', 'right'];
  const STICK = {
    up: [{ a: 1, s: -1 }], down: [{ a: 1, s: 1 }], left: [{ a: 0, s: -1 }], right: [{ a: 0, s: 1 }],
  };
  // Controllers the browser knows (Xbox, PlayStation, Switch, 8BitDo): W3C "standard" layout.
  const STANDARD = {
    a: [{ b: 0 }], b: [{ b: 1 }], x: [{ b: 2 }], y: [{ b: 3 }],
    l: [{ b: 4 }, { b: 6 }], r: [{ b: 5 }, { b: 7 }], select: [{ b: 8 }], start: [{ b: 9 }],
    up: [{ b: 12 }, ...STICK.up], down: [{ b: 13 }, ...STICK.down],
    left: [{ b: 14 }, ...STICK.left], right: [{ b: 15 }, ...STICK.right],
  };
  // Best guess for the common cheap SNES-style USB pads, used only until set-up is done or if it is skipped.
  const GUESS = {
    a: [{ b: 2 }], b: [{ b: 1 }], x: [{ b: 3 }], y: [{ b: 0 }],
    l: [{ b: 4 }], r: [{ b: 5 }], select: [{ b: 8 }], start: [{ b: 9 }],
    up: [...STICK.up, { h: 9, d: 0 }], right: [...STICK.right, { h: 9, d: 2 }],
    down: [...STICK.down, { h: 9, d: 4 }], left: [...STICK.left, { h: 9, d: 6 }],
  };

  /** Some pads report the D-pad as one axis with 8 set values (0 = up, going clockwise). -1 = not pressed. */
  function hatDir(v) {
    if (!(v >= -1.05 && v <= 1.05)) return -1;
    const i = Math.round((v + 1) * 3.5);
    return Math.abs(i / 3.5 - 1 - v) < 0.1 ? i : -1;
  }
  function bindingOn(pad, bind) {
    if (bind.b != null) { const b = pad.buttons[bind.b]; return !!b && (b.pressed || b.value > 0.5); }
    if (bind.h != null) {
      const v = pad.axes[bind.h];
      if (v == null) return false;
      const d = hatDir(v);
      if (d < 0) return false;
      const gap = Math.abs(d - bind.d);
      return Math.min(gap, 8 - gap) <= 1; // up-right counts as up and as right
    }
    const v = pad.axes[bind.a];
    return v != null && v >= -1.05 && v <= 1.05 && v * bind.s > 0.5;
  }
  function readPad(pad, map) {
    const out = {};
    for (const k of BUTTONS) out[k] = (map[k] || []).some((b) => bindingOn(pad, b));
    return out;
  }
  function mapFor(pad, saved) {
    const own = saved && saved[pad.id];
    if (own) {
      if (pad.mapping !== 'standard') return own;
      const m = {};
      for (const k of BUTTONS) m[k] = [...(own[k] || []), ...(STICK[k] || [])];
      return m;
    }
    return pad.mapping === 'standard' ? STANDARD : GUESS;
  }
  /** Which button or axis was just pressed, compared with the controller at rest. */
  function findPress(pad, rest) {
    for (let i = 0; i < pad.buttons.length; i++) {
      const on = pad.buttons[i].pressed || pad.buttons[i].value > 0.5;
      if (on && !rest.buttons[i]) return { b: i };
    }
    for (let i = 0; i < pad.axes.length; i++) {
      const v = pad.axes[i], r = rest.axes[i] || 0;
      if (Math.abs(v - r) < 0.6 && !(Math.abs(r) > 1.05 && hatDir(v) >= 0)) continue;
      if (Math.abs(r) > 1.05) { const d = hatDir(v); if (d >= 0 && d % 2 === 0) return { h: i, d }; continue; }
      if (Math.abs(v) > 0.5 && Math.abs(v) <= 1.05) return { a: i, s: v > 0 ? 1 : -1, v };
    }
    return null;
  }
  function restOf(pad) {
    return { buttons: [...pad.buttons].map((b) => b.pressed || b.value > 0.5), axes: [...pad.axes] };
  }
  const sameBind = (p, q) => !!p && !!q && p.b === q.b && p.a === q.a && p.s === q.s && p.h === q.h && p.d === q.d;

  /** The set-up questions as a small state machine: feed it the controller each frame. */
  function createSetup() {
    const S = { i: 0, map: {}, rest: { buttons: [], axes: [] }, wait: 'idle', last: null, done: false, note: '' };
    S.step = () => BUTTONS[S.i];
    S.feed = (pad) => {
      if (S.done) return;
      if (S.wait === 'idle') { // whatever button opened this screen has to be let go first
        if (!pad.buttons.some((b) => b.pressed || b.value > 0.5)) { S.rest = restOf(pad); S.wait = 'press'; }
        return;
      }
      if (S.wait === 'release') {
        const still = pad.buttons.some((b, i) => (b.pressed || b.value > 0.5) && !S.rest.buttons[i]) ||
          (S.last && S.last.b == null && bindingOn(pad, S.last));
        if (still) return;
        const L = S.last;
        // an axis that rests outside -1..1 is an 8-way D-pad, not a stick
        if (L && L.a != null && Math.abs(pad.axes[L.a]) > 1.05) {
          const d = hatDir(L.v);
          S.map[L.key] = d >= 0 ? [{ h: L.a, d }] : S.map[L.key];
        }
        S.rest = restOf(pad); S.last = null; S.wait = 'press';
        if (S.i >= BUTTONS.length) S.done = true;
        return;
      }
      const p = findPress(pad, S.rest);
      if (!p) return;
      const key = S.step();
      const bind = p.b != null ? { b: p.b } : p.h != null ? { h: p.h, d: p.d } : { a: p.a, s: p.s };
      const used = BUTTONS.find((k) => S.map[k] && S.map[k].some((q) => sameBind(q, bind)));
      S.last = Object.assign({ key }, p); S.wait = 'release';
      if (used) {
        // pressing left again means "I don't have that button"
        if (used === 'left' && S.i >= 4) { S.last = Object.assign({}, p, { key: used }); S.note = ''; S.i++; }
        else S.note = 'That one is already in use. Try a different button.';
        return;
      }
      S.note = ''; S.map[key] = [bind]; S.i++;
    };
    return S;
  }

  /** Which box to move the highlight to. Boxes are {x, y, w, h}; returns an index or -1. */
  function pickNext(boxes, cur, dir) {
    let best = -1, bestScore = Infinity;
    const cx = cur.x + cur.w / 2, cy = cur.y + cur.h / 2;
    const across = dir === 'left' || dir === 'right';
    boxes.forEach((r, i) => {
      const rx = r.x + r.w / 2, ry = r.y + r.h / 2;
      let along, gap, off;
      if (across) {
        along = dir === 'right' ? r.x - (cur.x + cur.w) : cur.x - (r.x + r.w);
        if ((dir === 'right' ? rx - cx : cx - rx) <= 2 || along < -Math.min(r.w, cur.w) / 2) return;
        gap = Math.max(0, r.y - (cur.y + cur.h), cur.y - (r.y + r.h));
        if (gap > 0) return; // left and right stay on the same row
        off = Math.abs(ry - cy);
      } else {
        along = dir === 'down' ? r.y - (cur.y + cur.h) : cur.y - (r.y + r.h);
        if ((dir === 'down' ? ry - cy : cy - ry) <= 2 || along < -Math.min(r.h, cur.h) / 2) return;
        gap = Math.max(0, r.x - (cur.x + cur.w), cur.x - (r.x + r.w));
        off = Math.abs(rx - cx);
      }
      const score = Math.max(0, along) + gap * 0.4 + off * 0.15;
      if (score < bestScore) { bestScore = score; best = i; }
    });
    return best;
  }
  function nearest(boxes, to) {
    let best = -1, d = Infinity;
    boxes.forEach((r, i) => {
      const k = Math.hypot(r.x + r.w / 2 - to.x - to.w / 2, r.y + r.h / 2 - to.y - to.h / 2);
      if (k < d) { d = k; best = i; }
    });
    return best;
  }

  /* ================= Buttons for each game ================= */
  const P1 = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' };
  const P2 = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
  const DRIVE1 = { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', a: 'KeyW', b: 'KeyS', y: 'KeyC', l: 'KeyR' };
  const DRIVE2 = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', a: 'ArrowUp', b: 'ArrowDown', y: 'KeyC', l: 'Slash' };
  const splitScreen = (w, d) => d.body.classList.contains('two');
  const toStart = (el, d) => (el.closest('#trackList') ? d.getElementById('startBtn') : null);
  // Menus that already use left and right to change level: only take those keys once the highlight is showing.
  const levelKeys = (e, lit) => lit || e.key === 'ArrowUp' || e.key === 'ArrowDown';

  /* Standalone games, by folder. menus: screen id -> { back: button to press for "back" ('home' leaves
     the game), main: what to highlight first }. keys: controller button -> keyboard code. */
  const GAMES = {
    'zoom-valley': {
      menus: {
        menu: { back: 'home', main: '#startBtn', after: toStart, takeKeys: levelKeys },
        pause: { back: '#resumeBtn', main: '#resumeBtn', nativeEsc: true },
        finish: { back: '#levelsBtn', main: '#nextBtn:not([hidden]), #againBtn' },
      },
      two: splitScreen, keys: DRIVE1, keys2: DRIVE2,
      hint: [['dpad', 'steer'], ['a', 'go'], ['b', 'brake'], ['y', 'camera'], ['l', 'back on road'], ['start', 'pause']],
    },
    'dino-trucks': {
      menus: {
        menu: { back: 'home', main: '#startBtn', after: toStart, takeKeys: levelKeys },
        pause: { back: '#resumeBtn', main: '#resumeBtn', nativeEsc: true },
        finish: { back: '#levelsBtn', main: '#nextBtn:not([hidden]), #againBtn' },
      },
      two: splitScreen,
      keys: Object.assign({ x: 'KeyF', r: 'KeyF' }, DRIVE1), keys2: Object.assign({ x: 'KeyL', r: 'KeyL' }, DRIVE2),
      hint: [['dpad', 'steer'], ['a', 'go'], ['b', 'brake'], ['x', 'attack'], ['l', 'back on road'], ['start', 'pause']],
    },
    'dino-duel': {
      menus: {
        sTitle: { back: 'home', main: '#mode1', ownKeys: true },
        sSelect: { back: '#selBack', main: '.dino-card', ownKeys: true },
        sLevels: { back: '#lvlBack', main: '.lvl:not(:disabled)', ownKeys: true },
        sPause: { back: '#resumeBtn', main: '#resumeBtn', nativeEsc: true },
        sResult: { back: '#resBtns button:last-child', main: '#resBtns button', ownKeys: true },
      },
      two: (w) => !!w.DinoDuel && w.DinoDuel.state().mode === '2p',
      keys: Object.assign({ a: 'KeyF', b: 'KeyG', x: 'KeyF', y: 'KeyW', l: 'KeyS', r: 'KeyS' }, P1),
      keys2: Object.assign({ a: 'KeyK', b: 'KeyL', x: 'KeyK', y: 'ArrowUp', l: 'ArrowDown', r: 'ArrowDown' }, P2),
      hint: [['dpad', 'move, up jumps, down blocks'], ['a', 'hit'], ['b', 'power move'], ['l', 'block'], ['start', 'pause']],
    },
    cricket: {
      menus: {
        menu: { back: 'home', main: '#startBtn' },
        pause: { back: '#resumeBtn', main: '#resumeBtn', nativeEsc: true },
        over: { back: '#menuBtn', main: '#againBtn' },
      },
      keys: Object.assign({ a: 'Space', b: 'Space', x: 'Space', y: 'Space' }, P2),
      hint: [['dpad', 'move'], ['a', 'swing the bat'], ['start', 'pause']],
    },
    'jelly-jam': {
      menus: {
        menu: { back: 'home', main: '#playBtn' },
        pause: { back: '#resumeBtn', main: '#resumeBtn', nativeEsc: true },
        result: { back: '#levelsBtn', main: '#nextBtn:not([hidden]), #againBtn' },
      },
      keys: { left: 'ArrowLeft', right: 'ArrowRight', down: 'ArrowDown', up: 'ArrowUp', a: 'KeyX', b: 'KeyZ', x: 'Space', y: 'Space', l: 'KeyZ', r: 'KeyX' },
      hint: [['dpad', 'move, down is faster'], ['a', 'turn'], ['b', 'turn back'], ['x', 'drop'], ['start', 'pause']],
    },
    'court-kings': {
      menus: {
        sTitle: { back: 'home', main: '#btnSeason' },
        sLevels: { back: '#lvlBack', main: '.lvl:not(:disabled)' },
        sDrills: { back: '#drillBack', main: '.lvl' },
        sPause: { back: '#resumeBtn', main: '#resumeBtn', nativeEsc: true },
        sResult: { back: '#resBtns button:last-child', main: '#resBtns button' },
      },
      keys: Object.assign({ a: 'Space', b: 'KeyE', x: 'KeyR', y: 'KeyQ', l: 'KeyQ', r: 'KeyQ' }, P1),
      hint: [['dpad', 'move'], ['a', 'hold to shoot'], ['b', 'pass'], ['x', 'dribble move or steal'], ['y', 'guard'], ['start', 'pause']],
    },
    'leaf-leap': {
      menus: {
        menu: { back: 'home', main: '#playBtn' },
        pause: { back: '#resumeBtn', main: '#resumeBtn', nativeEsc: true },
        result: { back: '#levelsBtn', main: '#nextBtn:not([hidden]), #againBtn' },
      },
      keys: { left: 'ArrowLeft', right: 'ArrowRight', a: 'Space', b: 'Space', x: 'Space', y: 'Space' },
      hint: [['dpad', 'run'], ['a', 'jump, hold to glide'], ['start', 'pause']],
    },
  };
  // A standalone game added later still gets arrows, a main button and pause.
  const ANY_GAME = { menus: {}, keys: Object.assign({ a: 'Space', b: 'Enter' }, P2), hint: [['dpad', 'move'], ['a', 'main button'], ['start', 'pause']] };

  /* Stage games drawn by the site itself. Games not listed here (the quizzes) are plain menus. */
  const STAGE_GAMES = {
    snake: { keys: P2, hint: [['dpad', 'steer'], ['start', 'pause']] },
    blaster: {
      keys: { left: 'ArrowLeft', right: 'ArrowRight', a: 'Space', b: 'Space', x: 'Space', y: 'Space', r: 'Space', l: 'Space' },
      hint: [['dpad', 'aim'], ['a', 'fire'], ['start', 'pause']],
    },
    dino: { keys: P2, hint: [['dpad', 'move'], ['start', 'pause']], ask: '[data-testid="encounter"]' },
    roboshooter: {
      keys: Object.assign({ a: 'Space', b: 'Space', x: 'Space', y: 'Space', r: 'Space', l: 'Space' }, P2),
      hint: [['dpad', 'aim'], ['a', 'fire'], ['start', 'pause']], ask: '[data-testid="reload-overlay"]',
    },
    sudoku: { keys: Object.assign({ x: 'Backspace' }, P2), hint: [['dpad', 'pick a square'], ['a', 'choose a number'], ['x', 'erase'], ['start', 'menu']], numbers: '[data-testid="number-pad"]' },
    map: { cursor: 'svg[aria-label="World map"]', hint: [['dpad', 'move the pointer'], ['a', 'pick the country'], ['start', 'menu']] },
  };

  const BrainPad = {
    BUTTONS, STANDARD, GUESS, GAMES, STAGE_GAMES,
    hatDir, readPad, mapFor, findPress, restOf, createSetup, pickNext, nearest,
  };
  if (typeof window === 'undefined') { globalThis.BrainPad = BrainPad; return; }
  window.BrainPad = BrainPad;

  /* ================= The page ================= */
  const W = window, D = document;
  const PADS_KEY = 'brainplay:pads', TV_KEY = 'brainplay:tv';
  const REPEAT_WAIT = 380, REPEAT_EVERY = 130;
  const load = (k, d) => { try { return JSON.parse(W.localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const store = (k, v) => { try { W.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private window: works until closed */ } };
  let saved = load(PADS_KEY, {});
  let tvPref = load(TV_KEY, 'auto'); // auto | on | off

  const slots = [];            // slots[0] is player 1's controller number, slots[1] player 2's
  const now = new Map();       // controller number -> buttons held
  const blocked = new Map();   // controller number -> buttons to ignore until let go
  const repeat = new Map();    // "controller:dir" -> next time to move the highlight again
  let padMode = false;         // a controller is in use
  let sentKeys = new Set(), sentTo = null;
  let ctxId = '';
  const bothHeld = {};         // controller number -> seconds both main buttons have been down
  let numbersOpen = false;     // sudoku's number pad
  let lit = null;              // highlighted element
  const places = new Map();    // menu id -> where the highlight last was
  let lastGame = '';

  const CSS = `
[data-bp-lit]{outline:5px solid #ffd23f!important;outline-offset:3px!important;box-shadow:0 0 0 9px rgba(8,12,24,.85),0 0 26px 8px rgba(255,210,63,.55)!important;border-radius:12px;scroll-margin:110px;position:relative;z-index:1}
path[data-bp-lit]{outline:none!important;fill:#ffd23f!important}
html.bp-pad .dino-card:focus{outline:5px solid #ff8a96!important;outline-offset:3px}
html.bp-pad #keysHint,html.bp-pad #ctrlBar{display:none!important}`;
  const TOP_CSS = `
html.bp-tv{font-size:clamp(16px,1.17vw,26px)}
html.bp-tv [data-testid="mini-board"]{width:44vh;height:44vh;grid-template-rows:repeat(8,minmax(0,1fr))}
html.bp-tv [data-testid="mini-board"]>div{font-size:4.4vh;line-height:1}
html.bp-tv div:has([data-testid="mini-board"])+.grid{grid-template-columns:repeat(4,minmax(0,1fr));max-width:64rem}
html.bp-tv [data-game-frame]{width:calc(100%/var(--bp-scale));height:calc(100%/var(--bp-scale));transform:scale(var(--bp-scale));transform-origin:0 0}
#bp-hint,#bp-toast,#bp-over{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#f1f5f9;box-sizing:border-box}
#bp-hint{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9000;display:flex;flex-wrap:wrap;justify-content:center;gap:8px 24px;max-width:94vw;padding:12px 24px;border-radius:18px;background:rgba(8,12,24,.88);font-size:clamp(17px,1.25vw,28px);font-weight:700;pointer-events:none;transition:opacity .5s}
#bp-hint[hidden],#bp-toast[hidden],#bp-over[hidden]{display:none}
#bp-hint.off{opacity:0}
.bp-tip{display:inline-flex;align-items:center;gap:.45em}
.bp-key{height:1.7em;width:1.7em;flex:none}
.bp-word{border:2px solid #94a3b8;border-radius:.5em;padding:0 .45em;font-size:.8em;line-height:1.6}
#bp-toast{position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:9600;max-width:92vw;padding:14px 26px;border-radius:18px;background:#ffd23f;color:#3a2400;font-size:clamp(18px,1.35vw,30px);font-weight:800;text-align:center;pointer-events:none}
#bp-over{position:fixed;inset:0;z-index:9500;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(3,6,16,.82);overflow-y:auto}
#bp-over .bp-box{margin:auto;width:min(94vw,38em);padding:1.4em 1.6em;border-radius:22px;border:1px solid #334155;background:#0f172a;font-size:clamp(17px,1.25vw,28px);display:grid;gap:.9em;text-align:center}
#bp-over h2{margin:0;font-size:1.6em;font-weight:800}
#bp-over p{margin:0;color:#cbd5e1;line-height:1.4}
#bp-over button{font:inherit;font-weight:700;color:inherit;cursor:pointer;border:1px solid #475569;border-radius:12px;background:#1e293b;padding:.55em .9em}
#bp-over button.go{background:#ffd23f;color:#3a2400;border-color:#ffd23f}
#bp-over .bp-list{display:grid;gap:.6em}
#bp-over .bp-help{display:flex;flex-wrap:wrap;justify-content:center;gap:.4em 1.2em;color:#cbd5e1;font-size:.88em}
#bp-over .bp-keys{display:grid;grid-template-columns:repeat(8,1fr);gap:.4em}
#bp-over .bp-keys button{padding:.45em 0}
#bp-over .bp-typed{min-height:1.5em;font-size:1.8em;font-weight:800;letter-spacing:.18em;font-family:ui-monospace,Menlo,monospace}
#bp-over .bp-big{font-size:3.4em;line-height:1;display:flex;justify-content:center}
#bp-cursor{position:fixed;left:0;top:0;z-index:8900;width:46px;height:46px;margin:-23px 0 0 -23px;border:5px solid #ffd23f;border-radius:50%;box-shadow:0 0 0 3px rgba(8,12,24,.85),inset 0 0 0 3px rgba(8,12,24,.85);pointer-events:none}
#bp-cursor::after{content:"";position:absolute;left:50%;top:50%;width:8px;height:8px;margin:-4px;border-radius:50%;background:#ffd23f}`;

  function addStyle(doc, css) {
    if (doc.getElementById('bp-style')) return;
    const s = doc.createElement('style');
    s.id = 'bp-style'; s.textContent = css; (doc.head || doc.documentElement).appendChild(s);
  }
  function piece(id) {
    let el = D.getElementById(id);
    if (!el) { el = D.createElement('div'); el.id = id; el.hidden = true; D.body.appendChild(el); }
    return el;
  }

  /* ---------- Pictures of the buttons ---------- */
  function glyph(k) {
    if (k === 'dpad') {
      return '<svg class="bp-key" viewBox="0 0 24 24" aria-label="direction pad"><path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" fill="#cbd5e1"/></svg>';
    }
    if (DIRS.includes(k)) {
      const turn = { up: 0, right: 90, down: 180, left: 270 }[k];
      return '<svg class="bp-key" viewBox="0 0 24 24" aria-label="' + k + '"><path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" fill="#475569"/><path d="M12 1l5 8H7z" fill="#ffd23f" transform="rotate(' + turn + ' 12 12)"/></svg>';
    }
    const at = { a: [12, 19], b: [19, 12], x: [5, 12], y: [12, 5] };
    if (at[k]) {
      const names = { a: 'bottom button', b: 'right button', x: 'left button', y: 'top button' };
      return '<svg class="bp-key" viewBox="0 0 24 24" aria-label="' + names[k] + '">' + Object.keys(at).map((n) =>
        '<circle cx="' + at[n][0] + '" cy="' + at[n][1] + '" r="' + (n === k ? 5 : 3.6) + '" fill="' + (n === k ? '#ffd23f' : '#475569') + '"/>').join('') + '</svg>';
    }
    return '<span class="bp-word">' + { l: 'L', r: 'R', start: 'START', select: 'SELECT' }[k] + '</span>';
  }
  const tips = (list) => list.map(([k, t]) => '<span class="bp-tip">' + glyph(k) + '<span>' + t + '</span></span>').join('');

  let hintTimer = 0, toastTimer = 0;
  function showHint(ctx) {
    const el = piece('bp-hint');
    clearTimeout(hintTimer);
    if (!padMode || !ctx.hint || overlay.view) { el.hidden = true; return; }
    el.innerHTML = tips(ctx.hint); el.hidden = false; el.classList.remove('off');
    hintTimer = setTimeout(() => el.classList.add('off'), 8000);
  }
  function toast(text, ms) {
    const el = piece('bp-toast');
    el.setAttribute('role', 'status'); el.textContent = text; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, ms || 4500);
  }

  /* ---------- Big text for the TV ---------- */
  function syncTv() {
    const on = tvPref === 'on' || (tvPref === 'auto' && padMode && W.innerWidth >= 1100);
    D.documentElement.classList.toggle('bp-tv', on);
    D.documentElement.classList.toggle('bp-pad', padMode);
    D.documentElement.style.setProperty('--bp-scale', String(Math.max(1, Math.min(1.7, W.innerWidth / 1480)).toFixed(3)));
    const f = frameNow();
    if (f) f.doc.documentElement.classList.toggle('bp-pad', padMode);
  }

  // Controller presses don't count as activity to the computer, so ask it to keep the screen on.
  let wake = null, lastPress = 0;
  function keepAwake(t) {
    lastPress = t;
    if (wake || !navigator.wakeLock) return;
    wake = navigator.wakeLock.request('screen');
    wake.then((w) => { w.addEventListener('release', () => { wake = null; }); }, () => { setTimeout(() => { wake = null; }, 30000); });
  }
  function maybeSleep(t) {
    if (wake && t - lastPress > 300000) { wake.then((w) => w.release(), () => {}); wake = null; }
  }

  /* ---------- Pressing keys in a game ---------- */
  function sendKey(win, type, code) {
    const key = code.startsWith('Key') ? code.slice(3).toLowerCase() : { Space: ' ', Slash: '/' }[code] || code;
    let e;
    try { e = new win.KeyboardEvent(type, { code, key, bubbles: true, cancelable: true }); } catch (err) { return; }
    e.bpSent = true;
    const d = win.document;
    (d.activeElement || d.body || win).dispatchEvent(e);
  }
  function tapKey(win, code) { sendKey(win, 'keydown', code); sendKey(win, 'keyup', code); }
  function setKeys(win, want) {
    if (sentTo && sentTo !== win) dropKeys();
    for (const c of sentKeys) if (!want.has(c)) sendKey(win, 'keyup', c);
    for (const c of want) if (!sentKeys.has(c)) sendKey(win, 'keydown', c);
    sentKeys = want; sentTo = win;
  }
  function dropKeys() {
    if (sentTo) { try { for (const c of sentKeys) sendKey(sentTo, 'keyup', c); } catch (e) { /* that page is gone */ } }
    sentKeys = new Set(); sentTo = null;
  }

  /* ---------- Where are we? ---------- */
  const shown = (el) => !!el && el.getClientRects().length > 0;
  function frameNow() {
    const el = D.querySelector('iframe[data-game-frame]');
    if (!el) return null;
    let win, doc;
    try { win = el.contentWindow; doc = win && win.document; } catch (e) { return null; }
    if (!doc || !doc.body || win.location.href === 'about:blank' || doc.readyState === 'loading') return null;
    if (!doc.bpReady) {
      doc.bpReady = true;
      addStyle(doc, CSS);
      win.addEventListener('keydown', (e) => onKey(e), true);
      win.addEventListener('keyup', onKeyUp, true);
      win.addEventListener('pointerdown', unlight, true);
      doc.documentElement.classList.toggle('bp-pad', padMode);
    }
    return { el, win, doc };
  }
  const route = () => W.location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  const go = (path) => { W.location.hash = '#/' + path; };
  const MENU_HINT = [['dpad', 'move'], ['a', 'choose'], ['b', 'back'], ['start', 'menu']];

  function context() {
    if (overlay.view === 'setup') return { id: 'over:setup', kind: 'raw' };
    if (overlay.view) return { id: 'over:' + overlay.view, kind: 'menu', win: W, doc: D, root: piece('bp-over'), back: overlay.back, start: overlay.start, esc: overlay.close };

    const parts = route();
    if (parts.length && parts[0] !== 'parent') lastGame = parts[0];
    if (D.querySelector('iframe[data-game-frame]')) return frameContext();

    const modal = D.querySelector('[data-testid="result-modal"]');
    const page = { win: W, doc: D, start: () => overlay.open('menu'), esc: () => overlay.open('menu') };
    if (modal) return Object.assign(page, { id: 'result', kind: 'menu', root: modal, back: () => go(parts[0]), hint: MENU_HINT });
    const root = D.getElementById('root') || D.body;
    if (!parts.length) return Object.assign(page, { id: 'home', kind: 'menu', root, main: lastGame ? 'a[href="#/' + lastGame + '"]' : 'section a[href]', hint: [['dpad', 'move'], ['a', 'choose'], ['start', 'menu']] });
    if (parts[1] !== 'stage' || D.querySelector('main #play-code')) {
      const links = 'main a[href^="#/' + parts[0] + '/stage/"]';
      const all = D.querySelectorAll(links);
      return Object.assign(page, { id: 'page:' + parts.join('/'), kind: 'menu', root, back: () => go(''), esc: () => go(''), first: all[all.length - 1], main: 'main input, form input', hint: MENU_HINT });
    }
    const g = STAGE_GAMES[parts[0]];
    const main = D.querySelector('main') || root;
    const id = 'stage:' + parts[0];
    if (!g) return Object.assign(page, { id, kind: 'menu', root: main, back: page.start, hint: [['dpad', 'move'], ['a', 'choose'], ['start', 'menu']] });
    if (g.cursor) return Object.assign(page, { id, kind: 'cursor', area: D.querySelector(g.cursor), hint: g.hint });
    const ask = g.ask && D.querySelector(g.ask);
    if (ask) return Object.assign(page, { id: id + ':ask', kind: 'menu', root: ask, takeEnter: true, hint: [['dpad', 'move'], ['a', 'choose']] });
    const numbers = g.numbers && D.querySelector(g.numbers);
    if (numbers && numbersOpen) {
      const close = () => { numbersOpen = false; };
      return Object.assign(page, { id: id + ':numbers', kind: 'menu', root: numbers, back: close, esc: close, after: close, takeEnter: true, hint: [['dpad', 'move'], ['a', 'choose'], ['b', 'back']] });
    }
    return Object.assign(page, {
      id, kind: 'play', keys: g.keys, keys2: null, hint: g.hint, repeatDirs: parts[0] === 'sudoku',
      press: (b) => {
        const begin = D.querySelector('[data-testid="start-stage"]');
        if (b === 'a' && begin) { begin.click(); return true; }
        if (b === 'a' && numbers) { numbersOpen = true; return true; }
        return false;
      },
    });
  }

  function frameContext() {
    const f = frameNow();
    if (!f) return { id: 'loading', kind: 'none' };
    const slug = f.win.location.pathname.split('/').filter(Boolean)[0];
    const g = GAMES[slug] || ANY_GAME;
    const $ = (s) => f.doc.querySelector(s);
    const press = (s) => { if (s === 'home') { go(''); return; } const el = $(s); if (el) el.click(); };
    const base = { win: f.win, doc: f.doc };
    const ids = Object.keys(g.menus);
    const open = ids.find((id) => { const el = f.doc.getElementById(id); return el && !el.hidden; });
    const two = !!(g.two && g.two(f.win, f.doc));
    if (open) {
      const m = g.menus[open], root = f.doc.getElementById(open), back = () => press(m.back);
      if (slug === 'dino-duel' && open === 'sSelect' && $('#selSub kbd:nth-of-type(3)')) return pickDinos(base, $, back);
      return Object.assign(base, {
        id: slug + ':' + open, kind: 'menu', root, back, main: m.main, start: () => press(m.main),
        after: m.after && ((el) => { const n = m.after(el, f.doc); if (n) light(n); }),
        ownKeys: m.ownKeys, takeKeys: m.takeKeys, esc: m.nativeEsc ? null : back,
        hint: [['dpad', 'move'], ['a', 'choose'], ['b', m.back === 'home' ? 'all games' : 'back']],
      });
    }
    // the game couldn't start (no 3D graphics): only the way out matters
    if (ids.length && !ids.some((id) => f.doc.getElementById(id))) return Object.assign(base, { id: slug + ':off', kind: 'menu', root: f.doc.body, back: () => go(''), hint: [['b', 'all games']] });
    return Object.assign(base, { id: slug + ':play', kind: 'play', keys: g.keys, keys2: two ? g.keys2 : null, hint: g.hint, start: () => tapKey(f.win, 'Escape'), pausable: true });
  }

  /* Dino Duel, two players choosing: each controller moves its own marker. One controller picks for both in turn. */
  function pickDinos(base, $, back) {
    const alone = slots.filter((s) => s != null).length < 2;
    const one = Object.assign({ a: 'KeyF' }, P1), two = Object.assign({ a: 'KeyK' }, P2);
    const second = alone && !!$('.dino-card.p1');
    return Object.assign(base, {
      id: 'dino-duel:pick2', kind: 'play', keys: second ? two : one, keys2: alone ? null : two, ownKeys: true,
      hint: [['dpad', 'move'], ['a', 'pick, then fight'], ['b', 'back']], start: () => { const b = $('#selGo'); if (!b.disabled) b.click(); },
      press: (b) => {
        const go2 = $('#selGo');
        if (b === 'a' && !go2.disabled) { go2.click(); return true; }
        if (b === 'b') { back(); return true; }
        return false;
      },
    });
  }

  /* ---------- The highlight ---------- */
  const PICK = 'a[href],button,input,select,textarea';
  function choices(ctx) {
    const here = W.location.origin;
    return [...ctx.root.querySelectorAll(PICK)].filter((el) =>
      !el.disabled && shown(el) && !(el.tagName === 'A' && el.origin !== here)); // other sites can't be driven from here
  }
  const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  function unlight() { if (lit) { lit.removeAttribute('data-bp-lit'); lit = null; } }
  function light(el) {
    if (!el) return;
    if (lit !== el) unlight();
    lit = el; el.setAttribute('data-bp-lit', '');
    try { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* old browser */ }
  }
  const litIn = (ctx) => !!lit && lit.isConnected && !lit.disabled && ctx.root.contains(lit) && shown(lit);
  function ensureLit(ctx) {
    if (litIn(ctx)) { places.set(ctx.id, box(lit)); return; }
    const list = choices(ctx);
    if (!list.length) { unlight(); return; }
    const was = places.get(ctx.id), active = ctx.doc.activeElement;
    const main = ctx.first || (ctx.main && [...ctx.root.querySelectorAll(ctx.main)].find((el) => !el.disabled && shown(el)));
    light(list.includes(active) ? active : was ? list[nearest(list.map(box), was)] : main || list[0]);
  }
  function move(ctx, dir) {
    if (!litIn(ctx)) { ensureLit(ctx); return; }
    const list = choices(ctx).filter((el) => el !== lit);
    const i = pickNext(list.map(box), box(lit), dir);
    if (i >= 0) { light(list[i]); places.set(ctx.id, box(lit)); }
    else if (dir === 'up' || dir === 'down') scrollBit(ctx, dir === 'up' ? -1 : 1);
  }
  function scrollBit(ctx, s) {
    let el = lit;
    while (el && el !== ctx.doc.body && !(el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(ctx.win.getComputedStyle(el).overflowY))) el = el.parentElement;
    (el && el !== ctx.doc.body ? el : ctx.win).scrollBy({ top: s * 220, behavior: 'smooth' });
  }
  function choose(ctx) {
    if (!litIn(ctx)) { ensureLit(ctx); return; }
    const el = lit;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') { overlay.type(el); return; }
    places.set(ctx.id, box(el));
    el.click();
    if (ctx.after) ctx.after(el);
  }

  /* ---------- Pointer for the World Map ---------- */
  const cur = { x: 0, y: 0, held: 0, el: null, over: null, keys: new Set() };
  function moveCursor(ctx, dirs, dt) {
    if (!ctx.area) return;
    const r = ctx.area.getBoundingClientRect();
    const el = piece('bp-cursor');
    if (el.hidden) { el.hidden = false; if (!cur.x) { cur.x = r.left + r.width / 2; cur.y = r.top + r.height / 2; } }
    const dx = (dirs.has('right') ? 1 : 0) - (dirs.has('left') ? 1 : 0), dy = (dirs.has('down') ? 1 : 0) - (dirs.has('up') ? 1 : 0);
    cur.held = dx || dy ? cur.held + dt : 0;
    const speed = r.width * (0.1 + 0.34 * Math.min(1, cur.held / 0.7)) / (dx && dy ? 1.41 : 1); // slow taps for small countries
    cur.x = Math.max(r.left, Math.min(r.right - 1, cur.x + dx * speed * dt));
    cur.y = Math.max(r.top, Math.min(r.bottom - 1, cur.y + dy * speed * dt));
    el.style.transform = 'translate(' + cur.x + 'px,' + cur.y + 'px)';
    const over = countryAt();
    if (over !== cur.over) { if (cur.over) cur.over.removeAttribute('data-bp-lit'); if (over) over.setAttribute('data-bp-lit', ''); cur.over = over; }
  }
  function countryAt() {
    const at = (x, y) => { const e = D.elementFromPoint(x, y); return e && e.tagName.toLowerCase() === 'path' ? e : null; };
    let hit = at(cur.x, cur.y);
    for (let ring = 8; !hit && ring <= 16; ring += 8) for (let i = 0; !hit && i < 8; i++) hit = at(cur.x + Math.cos(i * 0.785) * ring, cur.y + Math.sin(i * 0.785) * ring);
    return hit;
  }
  function clickCursor() { const el = countryAt(); if (el) el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }
  function hideCursor() { const el = D.getElementById('bp-cursor'); if (el) el.hidden = true; if (cur.over) cur.over.removeAttribute('data-bp-lit'); cur.over = null; cur.keys.clear(); }

  /* ---------- The controller menu, typing and set-up ---------- */
  const setPaused = (on) => {
    if ((D.documentElement.dataset.bpPaused === '1') === on) return;
    if (on) D.documentElement.dataset.bpPaused = '1'; else delete D.documentElement.dataset.bpPaused;
    W.dispatchEvent(new CustomEvent('brainplay:pause'));
  };
  const overlay = {
    view: '', input: null, setup: null, pad: null, since: 0, resume: false,
    open(view, padIndex) {
      const ctx = overlay.view ? null : context();
      if (ctx && ctx.pausable) { dropKeys(); tapKey(ctx.win, 'Escape'); overlay.resume = true; }
      if (padIndex != null) overlay.pad = padIndex;
      overlay.view = view; setPaused(true); unlight();
      piece('bp-over').hidden = false; piece('bp-over').scrollTop = 0;
      overlay.draw();
      if (view !== 'setup') ensureLit(context());
    },
    close() {
      if (!overlay.view) return;
      const view = overlay.view, input = overlay.input, resume = overlay.resume;
      overlay.view = ''; overlay.input = null; overlay.setup = null; overlay.resume = false;
      piece('bp-over').hidden = true; piece('bp-over').innerHTML = ''; unlight(); setPaused(false);
      const f = frameNow();
      if (f) { f.el.focus(); if (resume) { const r = f.doc.getElementById('resumeBtn'); if (r && shown(r)) r.click(); } }
      if (view === 'keys' && input && input.isConnected) light(input);
    },
    back() { if (overlay.view === 'keys' && overlay.input.value) overlay.key('del'); else overlay.close(); },
    start() { if (overlay.view === 'keys') overlay.key('done'); else overlay.close(); },
    draw() {
      const el = piece('bp-over');
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      if (overlay.view === 'menu') el.innerHTML = '<div class="bp-box">' + menuHtml() + '</div>';
      if (overlay.view === 'keys') el.innerHTML = '<div class="bp-box">' + keysHtml(overlay.input) + '</div>';
      const t = el.querySelector('.bp-typed');
      if (t) t.textContent = typed(overlay.input);
      if (overlay.view === 'setup') el.innerHTML = '<div class="bp-box">' + setupHtml(overlay.setup) + '</div>';
    },
    type(input) { overlay.input = input; overlay.open('keys'); },
    key(k) {
      const input = overlay.input;
      if (!input) return;
      if (k === 'done') {
        const form = input.form, value = input.value;
        overlay.close();
        const next = form && [...form.querySelectorAll('input')].find((i) => !i.value && i !== input);
        if (value && next) light(next);
        else if (value && form) { if (form.requestSubmit) form.requestSubmit(); else form.querySelector('[type="submit"]').click(); }
        return;
      }
      const v = k === 'del' ? input.value.slice(0, -1) : input.value + k;
      if (input.maxLength > 0 && v.length > input.maxLength) return;
      // React only notices a new value set through the browser's own setter
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, v);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const t = piece('bp-over').querySelector('.bp-typed');
      if (t) t.textContent = typed(input);
    },
    startSetup(index) {
      const pad = padAt(index);
      if (!pad) { toast('Press any button on the controller first.'); return; }
      overlay.setup = createSetup(); overlay.since = performance.now();
      overlay.open('setup', index);
    },
  };
  function menuHtml() {
    const parts = route(), items = [], stage = parts[1] === 'stage';
    items.push(['close', stage || D.querySelector('iframe[data-game-frame]') ? 'Keep playing' : 'Close', 'go']);
    if (stage) {
      if (D.querySelector('[data-testid="finish-stage"]')) items.push(['finish', 'Finish stage now']);
      items.push(['again', 'Start this stage again'], ['stages', 'Choose a stage']);
    }
    if (parts.length) items.push(['home', 'All games']);
    if (slots[0] != null && slots[1] != null) items.push(['swap', 'Swap player 1 and player 2']);
    if (anyPad()) items.push(['setup', 'Set up this controller']);
    items.push(['tv', 'Big text for TV: ' + { auto: 'when a controller is on', on: 'always', off: 'never' }[tvPref]]);
    const f = frameNow(), slug = f && f.win.location.pathname.split('/').filter(Boolean)[0];
    const g = f ? GAMES[slug] || ANY_GAME : stage && STAGE_GAMES[parts[0]];
    return '<h2>Menu</h2>' + (g ? '<div class="bp-help">' + tips(g.hint) + '</div>' : '') +
      '<div class="bp-list">' + items.map(([k, t, c]) => '<button type="button" data-do="' + k + '" class="' + (c || '') + '">' + t + '</button>').join('') + '</div>';
  }
  const typed = (i) => (i.type === 'password' ? '•'.repeat(i.value.length) : i.value) || ' ';
  function keysHtml(input) {
    if (!input) return '';
    const chars = input.type === 'password' || input.inputMode === 'numeric' ? '1234567890' : '1234567890ABCDEFGHJKLMNPQRSTUVWXYZ';
    const label = input.labels && input.labels[0] ? input.labels[0].textContent : 'Type here';
    const esc = D.createElement('i'); esc.textContent = label;
    return '<h2>' + esc.innerHTML + '</h2><div class="bp-typed" aria-live="polite"></div><div class="bp-keys">' +
      [...chars].map((c) => '<button type="button" data-key="' + c + '">' + c + '</button>').join('') +
      '<button type="button" data-key="del" aria-label="Erase" style="grid-column:span 3">⌫</button><button type="button" class="go" data-key="done" style="grid-column:span 3">Done</button></div>';
  }
  const SETUP_TEXT = {
    up: 'Press UP on the direction pad', down: 'Now DOWN', left: 'Now LEFT', right: 'Now RIGHT',
    a: 'Press the BOTTOM button: jump, shoot and OK', b: 'Press the RIGHT button: back', x: 'Press the LEFT button', y: 'Press the TOP button',
    l: 'Press the left shoulder button (L)', r: 'Press the right shoulder button (R)', start: 'Press START: pause and menu', select: 'Press SELECT',
  };
  function setupHtml(S) {
    const k = S.step() || 'a';
    return '<h2>Set up your controller</h2><div class="bp-big">' + glyph(k) + '</div><p style="font-size:1.25em;font-weight:800;color:#f1f5f9">' + SETUP_TEXT[k] + '</p>' +
      '<p>' + (S.note || (S.i >= 4 ? 'No button like that? Press LEFT on the direction pad to skip it.' : 'You only do this once on this computer.')) + '</p>' +
      '<p style="font-size:.85em">' + (Math.min(S.i, 11) + 1) + ' of ' + BUTTONS.length + '</p>';
  }
  function runSetup(pad, t) {
    const S = overlay.setup, i = S.i, note = S.note;
    S.feed(pad);
    if (S.i !== i || S.note !== note) { overlay.since = t; if (S.i < BUTTONS.length) overlay.draw(); }
    if (S.done) {
      saved = Object.assign({}, saved, { [pad.id]: S.map }); store(PADS_KEY, saved);
      overlay.close(); holdOff(); toast('Your controller is ready!');
    } else if (t - overlay.since > 30000) { overlay.close(); holdOff(); toast('Set-up stopped. Start it again from the menu.'); }
  }
  D.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('#bp-over button');
    if (!b) return;
    if (b.dataset.key) { overlay.key(b.dataset.key); return; }
    const what = b.dataset.do, parts = route();
    if (what === 'tv') { tvPref = { auto: 'on', on: 'off', off: 'auto' }[tvPref]; store(TV_KEY, tvPref); syncTv(); overlay.draw(); light(piece('bp-over').querySelector('[data-do="tv"]')); return; }
    if (what === 'setup') { overlay.startSetup(overlay.pad != null && padAt(overlay.pad) ? overlay.pad : slots.find((s) => s != null)); return; }
    if (what === 'swap') { [slots[0], slots[1]] = [slots[1], slots[0]]; toast('Players swapped.'); }
    if (what === 'finish') { const f = D.querySelector('[data-testid="finish-stage"]'); overlay.close(); if (f) f.click(); return; }
    if (what === 'home' || what === 'stages') overlay.resume = false; // leaving, so don't restart the game behind the menu
    overlay.close();
    if (what === 'again') W.dispatchEvent(new CustomEvent('brainplay:restart'));
    if (what === 'stages') go(parts[0]);
    if (what === 'home') go('');
  });

  /* ---------- Real keys: arrows and Enter work on every menu ---------- */
  const eaten = new Set();
  let keyCtx = '';
  function onKey(e) {
    if (e.bpSent || e.ctrlKey || e.metaKey || e.altKey) return;
    const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
    const ok = e.key === 'Enter' || e.key === ' ', esc = e.key === 'Escape';
    if (!dir && !ok && !esc) { if (overlay.view === 'keys' && !e.repeat) typeKey(e); return; }
    const ctx = context();
    const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); eaten.add(e.code); };
    if (ctx.kind === 'raw') { eat(); if (esc) overlay.close(); return; }
    if (ctx.ownKeys && !(esc && ctx.esc)) return;
    const field = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '');
    if (field && !(dir === 'up' || dir === 'down' || esc)) return;
    if (esc) { if (ctx.esc && !e.repeat) { eat(); ctx.esc(); } return; }
    if (ctx.kind === 'menu') {
      const on = litIn(ctx) && ctx.doc.activeElement === lit;
      if (dir) {
        if (ctx.takeKeys && !ctx.takeKeys(e, on)) return;
        eat();
        if (e.repeat && keyCtx !== ctx.id) return; // still holding an arrow from the game
        keyCtx = ctx.id;
        if (!on) { const a = ctx.doc.activeElement; if (a && a !== lit && ctx.root.contains(a) && a.matches(PICK)) light(a); }
        move(ctx, dir);
      } else if (on || (ctx.takeEnter && lit)) { eat(); if (!e.repeat) choose(ctx); }
      return;
    }
    if (ctx.kind === 'cursor') { eat(); if (dir) cur.keys.add(dir); else if (!e.repeat) clickCursor(); wakeLoop(); return; }
    if (ok && !e.repeat && ctx.press && !(e.target.closest && e.target.closest('[data-testid="number-pad"]')) && ctx.press('a')) {
      eat();
      const next = context();
      if (next.kind === 'menu') ensureLit(next);
    }
  }
  function typeKey(e) {
    if (e.key === 'Backspace') overlay.key('del');
    else if (/^[a-z0-9-]$/i.test(e.key)) overlay.key(e.key.toUpperCase());
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }
  function onKeyUp(e) {
    if (e.bpSent) return;
    const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
    if (dir) { cur.keys.delete(dir); keyCtx = ''; }
    if (eaten.delete(e.code) && (e.key === ' ' || e.key === 'Enter')) e.preventDefault(); // some browsers click on key-up
  }
  W.addEventListener('keydown', onKey, true);
  W.addEventListener('keyup', onKeyUp, true);
  W.addEventListener('pointerdown', unlight, true);

  /* ---------- Players ---------- */
  const pads = () => { try { return [...navigator.getGamepads()].filter((p) => p && p.connected !== false); } catch (e) { return []; } };
  const padAt = (i) => pads().find((p) => p.index === i);
  const anyPad = () => slots.some((s) => s != null);
  function join(pad) {
    let n = slots.findIndex((s) => s == null);
    if (n < 0) n = slots.length;
    slots[n] = pad.index; blocked.set(pad.index, new Set(BUTTONS));
    const first = !padMode;
    padMode = true; syncTv(); ctxId = '';
    if (pad.mapping !== 'standard' && !saved[pad.id]) { overlay.startSetup(pad.index); return; }
    const quiet = first && navigator.userActivation && !navigator.userActivation.hasBeenActive;
    toast('Player ' + (n + 1) + ' is ready!' + (quiet ? ' No sound? Click the page once with the mouse.' : ''), quiet ? 9000 : 4500);
  }
  function leave(index) {
    const n = slots.indexOf(index);
    if (n < 0) return;
    slots[n] = null; now.delete(index); blocked.delete(index);
    if (overlay.view === 'setup' && overlay.pad === index) overlay.close();
    toast('Player ' + (n + 1) + '’s controller is off.');
    const ctx = context();
    if (ctx.pausable) { dropKeys(); tapKey(ctx.win, 'Escape'); }
    else if (ctx.kind === 'play' && !overlay.view) overlay.open('menu');
    if (!anyPad()) { padMode = false; syncTv(); unlight(); showHint({}); }
  }
  /** Ignore everything held right now until it is let go, so one press can't act twice. */
  function holdOff(keepDirs) {
    for (const [i, st] of now) for (const k of BUTTONS) if (st[k] && !(keepDirs && DIRS.includes(k))) blocked.get(i).add(k);
    repeat.clear();
  }

  /* ---------- Every frame ---------- */
  let looping = false, lastT = 0;
  function wakeLoop() { if (!looping) { looping = true; lastT = performance.now(); W.requestAnimationFrame(frame); } }
  function frame(t) {
    const list = pads();
    if (!list.length && !anyPad() && !cur.keys.size) { looping = false; return; }
    W.requestAnimationFrame(frame);
    tick(t, list);
  }
  function tick(t, list) {
    const dt = Math.min(0.05, Math.max(0, (t - lastT) / 1000)); lastT = t;
    for (const i of slots.slice()) if (i != null && !list.some((p) => p.index === i)) leave(i);

    if (overlay.view === 'setup') {
      const p = list.find((q) => q.index === overlay.pad);
      if (p) runSetup(p, t); else overlay.close();
      return;
    }

    const edges = []; // [button, controller number]
    for (const p of list) {
      const map = mapFor(p, saved), st = readPad(p, map);
      // no Start button (a small homemade controller): holding the two main buttons for a second is Start
      bothHeld[p.index] = !(map.start || []).length && st.a && st.b ? (bothHeld[p.index] || 0) + dt : 0;
      if (bothHeld[p.index] > 1) st.start = true;
      if (!slots.includes(p.index)) {
        // any button joins the game; a drifting stick alone doesn't
        if (p.buttons.some((b) => b.pressed || b.value > 0.5) || (saved[p.id] && BUTTONS.some((k) => st[k]))) { join(p); if (overlay.view === 'setup') return; }
        else continue;
      }
      const was = now.get(p.index) || {}, off = blocked.get(p.index);
      for (const k of [...off]) if (!st[k]) off.delete(k);
      now.set(p.index, st);
      for (const k of BUTTONS) {
        if (!st[k]) continue;
        keepAwake(t);
        if (!was[k] && !off.has(k)) edges.push([k, p.index]);
      }
    }
    maybeSleep(t);

    let ctx = context();
    if (ctx.id !== ctxId) {
      const wasMenu = ctxId.startsWith('over:') || !ctxId;
      dropKeys(); ctxId = ctx.id; numbersOpen = numbersOpen && ctx.id.endsWith(':numbers');
      holdOff(ctx.kind === 'play' && !wasMenu);
      if (ctx.kind !== 'cursor') hideCursor();
      if (ctx.kind !== 'menu') unlight();
      syncTv(); showHint(ctx);
      return; // presses made on the old screen don't carry over
    }
    if (ctx.kind === 'none') return;
    if (ctx.kind === 'menu' && padMode) ensureLit(ctx);

    for (const [k, i] of edges) {
      if (k === 'select' && !overlay.view) { overlay.open('menu', i); return; }
      if (k === 'start' && ctx.start) { overlay.pad = i; ctx.start(); return; }
      if (ctx.kind === 'menu') {
        if (k === 'a') { choose(ctx); return; }
        if (k === 'b' && ctx.back) { ctx.back(); return; }
      }
      if (ctx.kind === 'cursor' && k === 'a') { clickCursor(); return; }
      if (ctx.kind === 'play' && ctx.press && ctx.press(k)) { blocked.get(i).add(k); return; }
    }

    if (ctx.kind === 'menu') {
      for (const [i, st] of now) for (const d of DIRS) {
        const key = i + d;
        if (!st[d] || blocked.get(i).has(d)) { repeat.delete(key); continue; }
        const at = repeat.get(key);
        if (at == null) { repeat.set(key, t + REPEAT_WAIT); move(ctx, d); }
        else if (t >= at) { repeat.set(key, t + REPEAT_EVERY); move(ctx, d); }
      }
    } else if (ctx.kind === 'cursor') {
      const dirs = new Set(cur.keys);
      for (const [i, st] of now) for (const d of DIRS) if (st[d] && !blocked.get(i).has(d)) dirs.add(d);
      moveCursor(ctx, dirs, dt);
    } else if (ctx.kind === 'play') {
      const want = new Set();
      for (const [i, st] of now) {
        const n = slots.indexOf(i);
        if (ctx.keys2 && n > 1) continue; // only two can play
        const keys = ctx.keys2 && n === 1 ? ctx.keys2 : ctx.keys;
        for (const k of BUTTONS) if (st[k] && keys[k] && !blocked.get(i).has(k)) want.add(keys[k]);
      }
      if (ctx.repeatDirs) for (const c of want) {
        const at = repeat.get(c);
        if (!sentKeys.has(c)) repeat.set(c, t + REPEAT_WAIT);
        else if (t >= at) { repeat.set(c, t + REPEAT_EVERY); if (c.startsWith('Arrow')) sendKey(ctx.win, 'keydown', c); }
      }
      setKeys(ctx.win, want);
    }
  }

  function begin() {
    addStyle(D, CSS + TOP_CSS); syncTv(); wakeLoop();
    W.addEventListener('gamepadconnected', wakeLoop);
    W.addEventListener('gamepaddisconnected', wakeLoop);
    W.addEventListener('resize', syncTv);
    W.addEventListener('hashchange', () => { numbersOpen = false; if (overlay.view) { overlay.resume = false; overlay.close(); } });
    D.addEventListener('visibilitychange', () => { if (D.hidden) dropKeys(); });
    setInterval(() => { 
      if (!looping && pads().length) wakeLoop();
      if (!looping && !piece('bp-cursor').hidden && context().kind !== 'cursor') hideCursor();
    }, 700);
    // keys pressed inside a game's frame are heard there, not here
    D.addEventListener('load', (e) => { if (e.target.matches && e.target.matches('iframe[data-game-frame]')) frameNow(); }, true);
  }
  Object.assign(BrainPad, { slots, context, overlay, tick, lit: () => lit });
  if (D.body) begin(); else D.addEventListener('DOMContentLoaded', begin);
})();
