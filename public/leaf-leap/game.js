/*
 * Leaf Leap page: saved progress, worlds and tunes, sound, menus, controls and the main loop.
 * The rules live in engine.js and the drawing in art.js.
 */
'use strict';
const E = window.LeafEngine;
const $ = (id) => document.getElementById(id);
const canvas = $('view');
const ctx = canvas.getContext('2d');

/* ---------- Saved progress ---------- */
const Save = {
  key: 'leafLeap.v1',
  data: { unlocked: 1, stars: {}, best: {}, gems: {}, score: {}, muted: false },
  load() {
    try { const raw = localStorage.getItem(this.key); if (raw) Object.assign(this.data, JSON.parse(raw)); } catch (e) { /* storage unavailable */ }
    this.data.gems = this.data.gems || {};
    this.data.score = this.data.score || {};
  },
  store() { try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) { /* storage unavailable */ } },
};
Save.load();

/* ---------- Worlds: colors and a little tune for each ---------- */
const THEMES = {
  meadow: {
    label: 'Sunny Meadow', sky: ['#4fb8f5', '#a9e2ff', '#e8f8ff'], haze: 'rgba(220,245,255,0.55)',
    far: '#8fb9d8', farCap: '#f4fbff', mid: '#7dcf72', midDark: '#5cae57', near: '#4fae4a', tree: '#3f9a43', trunk: '#8a5a33',
    dirt: '#b07a45', dirtDark: '#7d5230', dirtLine: '#5f3c22', top: '#6fdc4f', topDark: '#3fa63a', topLight: '#b6f27a',
    block: '#c9cfd6', blockDark: '#8e97a3', blockLight: '#f2f5f8', blockTop: '#6fdc4f',
    cloud: '#ffffff', cloudShade: '#c8dcf5', thorn: '#2f7d36', thornLight: '#8fd86a', thornTip: '#fff7c2',
    liquid: ['#58c6ff', '#1f7fd0'], liquidTop: '#d9f6ff', crumble: '#ecc98b', crumbleDark: '#b08a46',
    music: { bpm: 132, melody: [72, 0, 76, 79, 0, 76, 72, 0, 74, 0, 77, 81, 0, 77, 74, 0, 72, 0, 76, 79, 84, 0, 81, 79, 77, 76, 74, 0, 72, 0, 0, 0],
      bass: [48, 0, 0, 0, 55, 0, 0, 0, 50, 0, 0, 0, 57, 0, 0, 0, 48, 0, 0, 0, 53, 0, 0, 0, 55, 0, 0, 0, 48, 0, 0, 0] },
  },
  cave: {
    label: 'Crystal Caves', sky: ['#0d0822', '#231546', '#3b2266'], haze: 'rgba(120,90,200,0.25)',
    far: '#1f1440', farCap: '#3b2b74', mid: '#2c1d56', midDark: '#221646', near: '#3a2870', tree: '#5ad6e6', trunk: '#2a1d55',
    dirt: '#4b3b78', dirtDark: '#30245a', dirtLine: '#1f163e', top: '#9a83e8', topDark: '#6b58b8', topLight: '#d0c2ff',
    block: '#5fd8e6', blockDark: '#2a8a9a', blockLight: '#c9fbff', blockTop: '#9ff3ff',
    cloud: '#d8ccff', cloudShade: '#9d8ad8', thorn: '#6fd0ef', thornLight: '#cff6ff', thornTip: '#ffffff',
    liquid: ['#3d7bff', '#1a2f9a'], liquidTop: '#a9c4ff', crumble: '#a491d6', crumbleDark: '#655296',
    music: { bpm: 110, melody: [69, 0, 72, 0, 76, 0, 74, 72, 0, 0, 71, 0, 74, 0, 72, 71, 69, 0, 72, 0, 76, 0, 79, 77, 76, 74, 72, 0, 71, 0, 0, 0],
      bass: [45, 0, 0, 0, 45, 0, 0, 0, 43, 0, 0, 0, 43, 0, 0, 0, 41, 0, 0, 0, 41, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0, 0] },
  },
  clouds: {
    label: 'Cloud Tops', sky: ['#8fb6ff', '#ffc4de', '#ffe8c9'], haze: 'rgba(255,240,250,0.5)',
    far: '#c9b8f0', farCap: '#ffffff', mid: '#ffffff', midDark: '#ecdff7', near: '#ffffff', tree: '#ff9ccb', trunk: '#b88bd6',
    dirt: '#eef1fb', dirtDark: '#cfd6ec', dirtLine: '#aab3d6', top: '#ffffff', topDark: '#dfe6f7', topLight: '#ffffff',
    block: '#ffd76e', blockDark: '#d4982c', blockLight: '#fff3c4', blockTop: '#fff1b0',
    cloud: '#ffffff', cloudShade: '#c9d3f2', thorn: '#8a96c8', thornLight: '#d9def5', thornTip: '#ffffff',
    liquid: ['#8fd3ff', '#4a9ae0'], liquidTop: '#f0faff', crumble: '#f7deaa', crumbleDark: '#c7a55c',
    music: { bpm: 120, melody: [79, 0, 0, 76, 0, 0, 74, 0, 72, 0, 74, 76, 0, 0, 0, 0, 81, 0, 0, 79, 0, 0, 76, 0, 74, 0, 76, 72, 0, 0, 0, 0],
      bass: [53, 0, 0, 0, 0, 0, 0, 0, 48, 0, 0, 0, 0, 0, 0, 0, 50, 0, 0, 0, 0, 0, 0, 0, 55, 0, 0, 0, 0, 0, 0, 0] },
  },
  ember: {
    label: 'Ember Hills', sky: ['#1c0716', '#6a1630', '#ff8a3d'], haze: 'rgba(255,120,60,0.18)',
    far: '#4a1426', farCap: '#ff6a2a', mid: '#33101c', midDark: '#260b15', near: '#2a0d16', tree: '#3a1a1a', trunk: '#1d0b0b',
    dirt: '#3d2b2b', dirtDark: '#261a1a', dirtLine: '#140c0c', top: '#6e4a3c', topDark: '#4a3128', topLight: '#a3735d',
    block: '#6f4a3c', blockDark: '#3d2620', blockLight: '#a8786a', blockTop: '#ff8c3a',
    cloud: '#ffd2b0', cloudShade: '#d39a7a', thorn: '#ff9e3a', thornLight: '#ffd27a', thornTip: '#fff4cf',
    liquid: ['#ff7a1f', '#c41d0b'], liquidTop: '#ffe066', crumble: '#9a6b52', crumbleDark: '#5c3c2c',
    music: { bpm: 144, melody: [64, 0, 67, 64, 69, 0, 67, 64, 62, 0, 64, 67, 0, 64, 62, 0, 64, 0, 67, 64, 71, 0, 69, 67, 69, 67, 64, 62, 64, 0, 0, 0],
      bass: [40, 0, 40, 0, 40, 0, 40, 0, 38, 0, 38, 0, 38, 0, 38, 0, 36, 0, 36, 0, 36, 0, 36, 0, 38, 0, 38, 0, 43, 0, 43, 0] },
  },
};

/* ---------- Sound (beeps and a tune made in the browser) ---------- */
const Sound = {
  ctx: null,
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); } catch (e) { this.ctx = null; }
  },
  tone(freq, dur, type, vol, when, slide) {
    if (Save.data.muted || !this.ctx) return;
    this.at(freq, dur, type, vol, this.ctx.currentTime + (when || 0), slide);
  },
  at(freq, dur, type, vol, t, slide) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  },
  jump() { this.tone(420, 0.14, 'square', 0.045, 0, 760); },
  glide() { this.tone(900, 0.25, 'triangle', 0.035, 0, 600); },
  seed() { this.tone(988, 0.07, 'triangle', 0.08); this.tone(1319, 0.12, 'triangle', 0.08, 0.06); },
  gem() { [1046, 1319, 1568, 2093].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.09, i * 0.06)); },
  stomp(combo) { const k = Math.pow(1.12, Math.min(8, combo || 1) - 1); this.tone(260 * k, 0.12, 'square', 0.07, 0, 120 * k); this.tone(660 * k, 0.1, 'triangle', 0.08, 0.05, 990 * k); },
  spring() { this.tone(220, 0.35, 'sine', 0.14, 0, 880); },
  hurt() { this.tone(330, 0.25, 'sawtooth', 0.07, 0, 140); },
  fall() { this.tone(600, 0.5, 'triangle', 0.1, 0, 120); },
  land() { this.tone(140, 0.08, 'sine', 0.1, 0, 90); },
  bonk() { this.tone(200, 0.06, 'square', 0.05); },
  crack() { this.tone(160, 0.08, 'sawtooth', 0.04, 0, 90); },
  berry() { [784, 988, 1175].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.09, i * 0.06)); },
  power() { [523, 659, 784, 1046, 1319, 1568].forEach((f, i) => this.tone(f, 0.14, 'square', 0.05, i * 0.05)); },
  bossHit() { this.tone(180, 0.3, 'sawtooth', 0.1, 0, 70); this.tone(880, 0.15, 'triangle', 0.08, 0.05, 1320); },
  bossDown() { [392, 523, 659, 784, 1046, 1319].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.12, i * 0.09)); },
  thud() { this.tone(90, 0.2, 'sine', 0.16, 0, 50); },
  locked() { this.tone(300, 0.12, 'square', 0.05); this.tone(240, 0.16, 'square', 0.05, 0.1); },
  checkpoint() { [523, 784, 1046].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.1, i * 0.08)); },
  win() { [523, 659, 784, 1046, 880, 1046, 1319].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.12, i * 0.1)); },
  over() { [440, 370, 311, 262].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.12, i * 0.16)); },
};

const Music = {
  on: false, step: 0, next: 0, timer: 0, theme: 'meadow',
  start(theme) {
    this.stop();
    this.theme = theme;
    if (!Sound.ctx || Save.data.muted) return;
    this.on = true;
    this.step = 0;
    this.next = Sound.ctx.currentTime + 0.15;
    this.timer = setInterval(() => this.pump(), 60);
  },
  stop() { this.on = false; clearInterval(this.timer); this.timer = 0; },
  pump() {
    if (!this.on || !Sound.ctx || Save.data.muted) return;
    const m = THEMES[this.theme].music;
    const fast = S.game && S.game.powerT > 0 ? 1.25 : 1;
    const beat = 60 / (m.bpm * fast) / 2;
    const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
    while (this.next < Sound.ctx.currentTime + 0.25) {
      const i = this.step % m.melody.length;
      if (m.melody[i]) Sound.at(midi(m.melody[i]), beat * 0.9, fast > 1 ? 'square' : 'triangle', fast > 1 ? 0.025 : 0.04, this.next);
      const b = m.bass[i % m.bass.length];
      if (b) Sound.at(midi(b), beat * 1.8, 'sine', 0.06, this.next);
      this.next += beat;
      this.step++;
    }
  },
};

function refreshSoundButtons() {
  $('soundBtn').textContent = Save.data.muted ? '🔇 Sound off' : '🔊 Sound on';
  $('soundBtn2').textContent = Save.data.muted ? '🔇' : '🔊';
}
function toggleSound() {
  Save.data.muted = !Save.data.muted;
  Save.store();
  refreshSoundButtons();
  Sound.ensure();
  if (Save.data.muted) Music.stop();
  else if (S.screen === 'play' && S.game) Music.start(S.game.lv.theme);
}
$('soundBtn').onclick = toggleSound;
$('soundBtn2').onclick = toggleSound;

/* ---------- State ---------- */
const S = {
  screen: 'menu', // menu | play | pause | result
  game: null,
  level: 1,
  cam: 0,
  particles: [],
  popups: [],
  shake: 0,
  squash: 0,
  hitstop: 0,
  springAnim: [],
  bannerT: 0,
  iris: 0, // 0..1 opening at the start of a stage
  endTimer: 0,
  ending: null,
  deco: [],
  t: 0,
  menuDemo: null,
  scoreShown: 0,
};
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const reduceMotion = !!matchMedia('(prefers-reduced-motion: reduce)').matches;
refreshSoundButtons();

/* ---------- Layout ---------- */
let L = { W: 800, H: 600, T: 40, oy: 0, availH: 600 };
let DPR = 1;
function layout() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  const W = window.innerWidth || 800, H = window.innerHeight || 600;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  const portrait = H > W * 1.1;
  const pad = isTouch && portrait ? Math.min(140, Math.max(0, H - 260)) : 0;
  const availH = H - pad;
  const T = Math.max(12, Math.floor(Math.min(availH / E.ROWS, W / 11)));
  L = { W, H, T, availH, oy: Math.round(availH - E.ROWS * T) };
}

function fmtTime(sec) { const s = Math.floor(sec); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

/* ---------- Camera ---------- */
function updateCamera(s, dt, snap) {
  const T = L.T, view = L.W / T, p = s.p;
  const look = p.facing * Math.min(2, 1 + Math.abs(p.vx) * 0.12);
  const target = clamp(p.x + p.w / 2 - view * 0.42 + look, 0, Math.max(0, s.lv.w - view));
  S.cam = snap ? target : S.cam + (target - S.cam) * Math.min(1, dt * 5);
}

/* ---------- Game flow ---------- */
function startGame(level) {
  Sound.ensure();
  S.level = level;
  S.game = E.createState({ level });
  S.deco = buildDeco(S.game.lv);
  S.particles = []; S.popups = []; S.springAnim = [];
  S.ending = null; S.shake = 0; S.squash = 0; S.hitstop = 0; S.bannerT = 3.2; S.iris = 0; S.scoreShown = 0;
  clearInput();
  updateCamera(S.game, 0, true);
  show('play');
  Music.start(S.game.lv.theme);
  showKeysHint();
  canvas.focus();
}

function handleEvents() {
  const s = S.game, th = THEMES[s.lv.theme];
  for (const e of E.drainEvents(s)) {
    if (e.type === 'jump') { Sound.jump(); burst(e.x, e.y, 6, ['rgba(255,255,255,0.8)'], 2.5, 0.07, 0.35, 1); }
    else if (e.type === 'glide') { Sound.glide(); burst(s.p.x + 0.35, s.p.y - 0.1, 4, ['#6fdc4f', '#b6f27a'], 1.5, 0.08, 0.6, 0, 'leaf'); }
    else if (e.type === 'land') { if (e.hard) Sound.land(); S.squash = e.hard ? 1 : 0.6; burst(e.x, e.y, e.hard ? 10 : 6, ['rgba(255,255,255,0.75)'], 2.4, 0.07, 0.35, 0.5); }
    else if (e.type === 'seed') { Sound.seed(); burst(e.x, e.y, 8, ['#ffd23f', '#fff3a8'], 3, 0.06, 0.5, 0, 'spark'); }
    else if (e.type === 'gem') { Sound.gem(); S.hitstop = 0.06; burst(e.x, e.y, 22, ['#8ff0ff', '#ffffff', '#b9a0ff'], 5, 0.08, 0.9, 0, 'spark'); popup(e.x, e.y - 0.6, 'Glow gem! +' + e.points, '#8ff0ff', true); }
    else if (e.type === 'berry') { Sound.berry(); burst(e.x, e.y, 12, ['#ff4f6a', '#ffb3c0'], 3, 0.08, 0.6, 0, 'spark'); popup(e.x, e.y - 0.5, '+1 heart', '#ff8fa0'); }
    else if (e.type === 'power') { Sound.power(); S.hitstop = 0.08; burst(e.x, e.y, 30, ['#ffe34d', '#ff8fc7', '#8ff0ff', '#ffffff'], 6, 0.08, 1, 0, 'spark'); popup(e.x, e.y - 0.7, 'Sun Bloom!', '#ffe34d', true); }
    else if (e.type === 'powerEnd') popup(s.p.x + 0.35, s.p.y - 0.4, 'Glow is over', '#ffffff');
    else if (e.type === 'stomp') {
      Sound.stomp(e.combo); S.shake = 0.12; S.hitstop = 0.05;
      burst(e.x, e.y, 14, e.kind === 'bug' ? ['#c9a3ff', '#8a4fd6', '#ffffff'] : ['#e8eefc', '#b8c4e0', '#ffffff'], 4.5, 0.09, 0.5);
      burst(e.x, e.y, 5, ['#ffe34d'], 3, 0.07, 0.5, 0, 'star');
      popup(e.x, e.y - 0.7, (e.combo > 1 ? 'x' + e.combo + '  ' : '') + '+' + e.points, e.combo > 2 ? '#ffe34d' : '#ffffff', e.combo > 2);
    }
    else if (e.type === 'bossHit') { Sound.bossHit(); S.shake = 0.35; S.hitstop = 0.12; burst(e.x, e.y, 20, ['#ff8aa6', '#ffffff', '#ffe34d'], 6, 0.1, 0.7, 0, 'star'); popup(e.x, e.y - 0.6, e.hp === 1 ? 'One more!' : 'Bonk! +' + e.points, '#ffe34d', true); }
    else if (e.type === 'bossDown') { Sound.bossDown(); S.shake = 0.6; S.hitstop = 0.2; burst(e.x, e.y, 60, ['#ff8aa6', '#ffe34d', '#8ff0ff', '#5ccf4a', '#ffffff'], 8, 0.1, 1.4, 2, 'confetti'); popup(e.x, e.y - 1.2, 'You beat the Grumble King!', '#ffe34d', true); }
    else if (e.type === 'bossLand') { Sound.thud(); S.shake = Math.max(S.shake, 0.18); burst(e.x, e.y, 10, ['rgba(255,255,255,0.7)'], 3, 0.1, 0.4, 0.5); }
    else if (e.type === 'locked') { Sound.locked(); popup(e.x, e.y - 1.5, 'Beat the Grumble King first!', '#ffffff', true); }
    else if (e.type === 'spring') {
      Sound.spring();
      const i = s.lv.springs.findIndex((sp) => Math.abs(sp.x + 0.5 - e.x) < 0.01 && Math.abs(sp.y + 0.5 - e.y) < 0.01);
      if (i >= 0) S.springAnim[i] = 1;
      burst(e.x, e.y, 8, ['#ffffff', '#ff8a98'], 3, 0.07, 0.4, 1);
    }
    else if (e.type === 'hurt') { Sound.hurt(); S.shake = 0.3; S.hitstop = 0.08; burst(e.x, e.y, 12, ['#ff5a6e', '#ffffff'], 4, 0.09, 0.5); }
    else if (e.type === 'fall' && e.why === 'bite') { Sound.hurt(); S.shake = 0.35; S.hitstop = 0.1; burst(e.x, e.y, 20, ['#ff5a6e', '#ffffff', '#45d9a5'], 5, 0.1, 0.7, 1, 'leaf'); }
    else if (e.type === 'fall') { Sound.fall(); S.shake = 0.2; burst(e.x, e.y, 16, e.why === 'splash' ? [th.liquidTop, '#ffffff', th.liquid[0]] : ['#45d9a5', '#ffffff'], 5, 0.1, 0.7, 2); }
    else if (e.type === 'respawn') { burst(e.x, e.y - 0.5, 16, ['#5ccf4a', '#ffffff', '#ffd23f'], 3, 0.08, 0.6, 0, 'leaf'); }
    else if (e.type === 'checkpoint') { Sound.checkpoint(); burst(e.x, e.y - 1.6, 18, ['#ff8fc7', '#ffffff', '#ffd23f'], 3.5, 0.08, 0.8, 0, 'spark'); popup(e.x, e.y - 2.4, 'Checkpoint!', '#ffffff'); }
    else if (e.type === 'crack') Sound.crack();
    else if (e.type === 'crumble') burst(e.c + 0.5, e.r + 0.5, 10, [th.crumble, th.crumbleDark], 2, 0.12, 0.8);
    else if (e.type === 'bonk') Sound.bonk();
    else if (e.type === 'win') {
      Music.stop(); Sound.win();
      S.ending = { kind: 'won', t: 0 }; S.endTimer = 2.4;
      const g = s.lv.goal;
      burst(g.x + 0.5, g.y - 1.8, 70, ['#ff6fa8', '#ffd23f', '#5ccf4a', '#3ec6ff', '#ffffff'], 8, 0.1, 1.6, 3, 'confetti');
      popup(g.x + 0.5, g.y - 3.6, 'Bonus +' + s.bonus, '#ffe34d', true);
    } else if (e.type === 'over') {
      Music.stop(); Sound.over();
      S.ending = { kind: 'over', t: 0 }; S.endTimer = 1.3;
    }
  }
}

function finish() {
  const s = S.game, won = s.phase === 'won';
  S.ending = null;
  const k = String(S.level);
  $('resSeeds').textContent = s.seeds + '/' + s.lv.seeds.length;
  $('resGems').textContent = s.gems + '/' + s.lv.gems.length;
  $('resTime').textContent = fmtTime(s.time);
  $('resScore').textContent = String(s.score);
  $('nextBtn').hidden = !won || S.level >= E.LEVEL_COUNT;
  if (won) {
    const prevScore = Save.data.score[k] || 0;
    Save.data.stars[k] = Math.max(Save.data.stars[k] || 0, s.stars);
    const prevBest = Save.data.best[k];
    if (!prevBest || s.time < prevBest) Save.data.best[k] = Math.round(s.time * 10) / 10;
    const had = Save.data.gems[k] || [];
    Save.data.gems[k] = s.gemsTaken.map((g, i) => !!(g || had[i]));
    Save.data.score[k] = Math.max(prevScore, s.score);
    Save.data.unlocked = Math.max(Save.data.unlocked, Math.min(E.LEVEL_COUNT, S.level + 1));
    $('resTitle').textContent = S.level === E.LEVEL_COUNT ? 'You beat Leaf Leap!' : 'Stage ' + S.level + ' done!';
    $('resStars').innerHTML = '<b>' + '★'.repeat(s.stars) + '</b>' + '★'.repeat(3 - s.stars);
    const tips = [];
    if (prevScore && s.score > prevScore) tips.push('New best score!');
    if (s.stars < 3) tips.push('Grab ' + Math.ceil(s.lv.seeds.length * E.STAR_SEEDS.three) + ' sun seeds for 3 stars.');
    if (s.gems < s.lv.gems.length) tips.push('Look up high and over gaps for the hidden glow gems.');
    if (!tips.length) tips.push('Every gem and three stars. Amazing!');
    $('resSub').textContent = tips.join(' ');
  } else {
    $('resTitle').textContent = 'Out of hearts!';
    $('resStars').innerHTML = '';
    $('resSub').textContent = 'Pip made it ' + Math.round(clamp((s.p.x / s.lv.goal.x) * 100, 0, 99)) + '% of the way through stage ' + S.level + '. Try again!';
  }
  Save.store();
  show('result');
  (won && !$('nextBtn').hidden ? $('nextBtn') : $('againBtn')).focus();
}

function show(screen) {
  S.screen = screen;
  $('menu').hidden = screen !== 'menu';
  $('pause').hidden = screen !== 'pause';
  $('result').hidden = screen !== 'result';
  $('corner').hidden = screen !== 'play';
  $('touch').hidden = !(isTouch && screen === 'play');
  if (screen !== 'play') { $('keysHint').hidden = true; clearInput(); }
  if (screen === 'menu') { Music.stop(); S.menuDemo = null; renderMenu(); }
  layout();
}

function pauseGame() {
  if (S.screen !== 'play' || S.ending) return;
  Music.stop();
  show('pause');
  $('resumeBtn').focus();
}
function resumeGame() { show('play'); Music.start(S.game.lv.theme); canvas.focus(); }

function renderMenu() {
  const box = $('worlds');
  box.innerHTML = '';
  const groups = [['meadow', [1, 2, 3]], ['cave', [4, 5, 6]], ['clouds', [7, 8]], ['ember', [9, 10]]];
  const target = Math.min(Save.data.unlocked, E.LEVEL_COUNT);
  groups.forEach(([theme, ids], gi) => {
    const w = document.createElement('div');
    w.className = 'world' + (ids.length === 2 ? ' w4' : '');
    const label = document.createElement('div');
    label.className = 'wn';
    label.textContent = 'World ' + (gi + 1) + ': ' + THEMES[theme].label;
    w.appendChild(label);
    const grid = document.createElement('div');
    grid.className = 'levels';
    for (const n of ids) {
      const st = Save.data.stars[n] || 0, open = n <= Save.data.unlocked;
      const gems = (Save.data.gems[n] || []).filter(Boolean).length;
      const boss = E.LEVELS[n - 1].bossHp ? ' 👑' : '';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lvl' + (n === target ? ' cur' : '');
      b.disabled = !open;
      b.innerHTML = '<span class="n">' + (open ? n : '🔒') + '</span><span class="nm">' + E.LEVELS[n - 1].name + boss + '</span><span class="st"><b>' + '★'.repeat(st) + '</b>' + '★'.repeat(3 - st) +
        '<i><b>' + '◆'.repeat(gems) + '</b>' + '◇'.repeat(3 - gems) + '</i></span>';
      b.onclick = () => startGame(n);
      grid.appendChild(b);
    }
    w.appendChild(grid);
    box.appendChild(w);
  });
  $('playBtn').textContent = 'Play stage ' + target;
  $('playBtn').onclick = () => startGame(target);
  $('howKeys').innerHTML = isTouch
    ? '<b>Buttons:</b> ◀ ▶ run, <b>Jump</b> to jump. Hold Jump to jump higher and glide.'
    : '<b>Keys:</b> <kbd>←</kbd><kbd>→</kbd> run, <kbd>Space</kbd> or <kbd>↑</kbd> jump (hold to glide), <kbd>P</kbd> pause';
}

$('pauseBtn').onclick = pauseGame;
$('resumeBtn').onclick = resumeGame;
$('restartBtn').onclick = () => startGame(S.level);
$('quitBtn').onclick = () => show('menu');
$('levelsBtn').onclick = () => show('menu');
$('againBtn').onclick = () => startGame(S.level);
$('nextBtn').onclick = () => startGame(S.level + 1);

let hintTimer = 0;
function showKeysHint() {
  const h = $('keysHint');
  if (isTouch) { h.hidden = true; return; }
  h.innerHTML = '<kbd>←</kbd><kbd>→</kbd> run &nbsp; <kbd>Space</kbd> jump, hold to glide &nbsp; <kbd>P</kbd> pause &nbsp; <kbd>M</kbd> sound';
  h.hidden = false;
  h.classList.remove('fade');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => h.classList.add('fade'), 6000);
}

/* ---------- Controls ---------- */
const held = { left: new Set(), right: new Set(), jump: new Set() };
function syncInput() {
  if (!S.game) return;
  S.game.input.left = held.left.size > 0;
  S.game.input.right = held.right.size > 0;
  S.game.input.jump = held.jump.size > 0;
}
function act(name, src, down) {
  if (!held[name]) return;
  if (down) held[name].add(src); else held[name].delete(src);
  syncInput();
}
function clearInput() {
  held.left.clear(); held.right.clear(); held.jump.clear();
  syncInput();
  for (const b of document.querySelectorAll('#touch button.on')) b.classList.remove('on');
}

const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyZ: 'jump', KeyK: 'jump',
};
window.addEventListener('keydown', (e) => {
  Sound.ensure();
  if (S.screen === 'play') {
    if (e.code === 'KeyP' || e.code === 'Escape') { e.preventDefault(); pauseGame(); return; }
    if (e.code === 'KeyM') { toggleSound(); return; }
    const a = KEYS[e.code];
    if (a) { e.preventDefault(); act(a, e.code, true); }
  } else if (S.screen === 'pause' && (e.code === 'KeyP' || e.code === 'Escape')) {
    e.preventDefault(); resumeGame();
  } else if (S.screen === 'menu' && e.code === 'Enter' && document.activeElement === canvas) {
    $('playBtn').click();
  }
});
window.addEventListener('keyup', (e) => {
  const a = KEYS[e.code];
  if (a) act(a, e.code, false);
});
window.addEventListener('blur', pauseGame);
window.addEventListener('resize', layout);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

for (const btn of document.querySelectorAll('#touch button')) {
  const a = btn.dataset.act;
  const down = (e) => { e.preventDefault(); Sound.ensure(); btn.classList.add('on'); act(a, 'touch' + e.pointerId, true); try { btn.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } };
  const up = (e) => { e.preventDefault(); btn.classList.remove('on'); act(a, 'touch' + e.pointerId, false); };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('lostpointercapture', up);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

/* ---------- Main loop ---------- */
function update(dt) {
  S.t += dt;
  const s = S.game;
  if (!s || S.screen !== 'play') return;
  if (S.hitstop > 0) S.hitstop = Math.max(0, S.hitstop - dt);
  else E.step(s, dt);
  handleEvents();
  if (S.ending) {
    S.ending.t += dt;
    S.endTimer -= dt;
    if (S.endTimer <= 0) finish();
  }
  S.iris = Math.min(1, S.iris + dt * 1.6);
  S.bannerT = Math.max(0, S.bannerT - dt);
  S.shake = Math.max(0, S.shake - dt);
  S.squash = Math.max(0, S.squash - dt * 6);
  for (let i = 0; i < S.springAnim.length; i++) if (S.springAnim[i]) S.springAnim[i] = Math.max(0, S.springAnim[i] - dt * 3);
  updateCamera(s, dt, false);
}

/* The menu shows a calm, slowly scrolling first stage behind it. */
function menuScene(dt) {
  if (!S.menuDemo) { S.menuDemo = E.createState({ level: 1 }); S.deco = buildDeco(S.menuDemo.lv); }
  const d = S.menuDemo;
  d.t += dt;
  const view = L.W / L.T, span = Math.max(1, d.lv.w - view);
  S.cam = (Math.sin(S.t * 0.04) * 0.5 + 0.5) * span;
  d.p.x = -10;
  drawWorld(d, dt);
}

function render(dt) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!S.game || S.screen === 'menu') { menuScene(dt); return; }
  drawWorld(S.game, S.screen === 'play' ? dt : 0);
  drawHud(S.game);
  drawIris(S.game);
}

layout();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  update(dt);
  render(dt);
  requestAnimationFrame(frame);
}
show('menu');
requestAnimationFrame(frame);

/* Test hooks (used by automated checks; harmless for players) */
window.LeafLeap = {
  engine: E,
  start: (level) => { startGame(level); S.iris = 1; },
  state: () => S.game,
  screen: () => S.screen,
  step(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) update(1 / 60); render(0); },
  press(name, down) { act(name, 'test', down); },
  save: Save,
};
