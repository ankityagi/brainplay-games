/*
 * Leaf Leap game rules: stage maps, running, jumping, bugs, springs, lifts and crumbly blocks.
 * No drawing and no page code here, so the page (index.html) and the unit tests share it.
 * Everything that changes during play lives in one plain state object, so a test can copy it
 * (cloneState) and try many moves from the same moment. Exposes globalThis.LeafEngine.
 *
 * Units are tiles. x grows to the right, y grows downward, and a stage is ROWS tiles tall.
 */
(function (root) {
  'use strict';

  const ROWS = 14;
  const LEVEL_COUNT = 10;
  /** Physics runs in fixed small steps so fast falls never pass through a floor. */
  const DT = 1 / 120;
  const EPS = 1e-6;

  const PHYS = {
    gravity: 40,
    jumpV: 16.5, // about 3.4 tiles high
    springV: 25, // about 7.8 tiles high
    stompBounce: 11,
    run: 7.5,
    accelGround: 70,
    accelAir: 45,
    friction: 60,
    maxFall: 20,
    coyote: 0.1, // a jump still works just after running off an edge
    buffer: 0.12, // a jump pressed just before landing still happens
    cut: 0.45, // letting go of jump early makes a small hop
    glideFall: 3.6, // holding jump while falling opens Pip's leaf and floats down slowly
    powerRun: 9.5, // running speed while the Sun Bloom glows
  };

  const HERO = { w: 0.7, h: 0.9 };
  const HEARTS = 3;
  const HURT_TIME = 1.5;
  const RESPAWN_TIME = 0.9;
  const MOVER_W = 3;
  const MOVER_H = 0.5;
  const CRUMBLE = { delay: 0.45, back: 3 };
  /** Share of sun seeds that earns 3 and 2 stars; finishing always earns 1. */
  const STAR_SEEDS = { three: 0.8, two: 0.5 };
  const POWER_TIME = 8;
  const BOSS = { w: 2.2, h: 1.9, hitTime: 1.0, hopV: 10 };
  const SCORE = { seed: 10, berry: 50, gem: 500, power: 200, stomp: 100, bossHit: 300, bossDown: 2000, finish: 1000, heart: 300 };

  /*
   * Stage pieces. Rows are listed top to bottom and sit on the bottom of the stage
   * (missing rows on top are empty sky). Every row in a piece must be the same width.
   *   .  empty          #  ground          =  block           -  cloud (jump up through it)
   *   ^  thorns         W  water or lava   X  crumbly block   S  spring
   *   o  sun seed       H  heart berry     C  checkpoint bud  F  Bloom Gate (finish)
   *   P  Pip's start    G  Grumblebug      B  Puffwing
   *   M  sliding platform (4 tiles)        N  sliding platform (6 tiles)
   *   V  lift (4 tiles up)                 U  lift (6 tiles up)
   *   D  glow gem (3 hidden in each stage)  I  Sun Bloom (a short glow: bugs pop on touch)
   *   K  Grumble King (stomp him to open the Bloom Gate)
   */
  const CHUNKS = {
    start: [
      '.......',
      '..P....',
      '#######',
      '#######',
    ],
    goal: [
      '............',
      '........F...',
      '############',
      '############',
    ],
    cp: [
      '......',
      '..C...',
      '######',
      '######',
    ],
    heart: [
      '......',
      '...H..',
      '######',
      '######',
    ],
    flat: [
      '.o.o..',
      '######',
      '######',
    ],
    flatlong: [
      '.o..o..o..',
      '##########',
      '##########',
    ],
    gap2: [
      '...oo...',
      '........',
      '###..###',
      '###..###',
    ],
    gap3: [
      '...ooo...',
      '.........',
      '###...###',
      '###...###',
    ],
    gap4: [
      '....oo....',
      '..........',
      '###....###',
      '###....###',
    ],
    gap5: [
      '....ooo....',
      '...........',
      '###.....###',
      '###.....###',
    ],
    steps: [
      '..........',
      '.......o..',
      '......####',
      '...o..####',
      '..########',
      '##########',
      '##########',
    ],
    thorns: [
      '....o....',
      '.........',
      '...^^^...',
      '#########',
      '#########',
    ],
    bug: [
      '...o..o...',
      '.....G....',
      '##########',
      '##########',
    ],
    bug2: [
      '..o....o....o.',
      '...G......G...',
      '##############',
      '##############',
    ],
    plats: [
      '......oo....',
      '.....===....',
      '..oo........',
      '.===......o.',
      '..........==',
      '############',
      '############',
    ],
    spring: [
      '......ooo.',
      '..........',
      '.......===',
      '..........',
      '..........',
      '..........',
      '...S......',
      '##########',
      '##########',
    ],
    clouds: [
      '.......oo...',
      '......---...',
      '..oo........',
      '.----.......',
      '............',
      '############',
      '############',
    ],
    zigzag: [
      '.........ooo',
      '........----',
      '............',
      '....----....',
      '............',
      '.----.......',
      '............',
      '############',
      '############',
    ],
    tallwall: [
      '......ooo.',
      '.....#####',
      '.....#####',
      '.....#####',
      '.....#####',
      '.....#####',
      '..S..#####',
      '##########',
      '##########',
    ],
    mover: [
      '.....ooo......',
      '..............',
      '##M.........##',
      '##..........##',
    ],
    moverN: [
      '......ooo.......',
      '................',
      '##N...........##',
      '##WWWWWWWWWWWW##',
    ],
    lift: [
      '.......ooo',
      '......####',
      '......####',
      '......####',
      '......####',
      '......####',
      '##V...####',
      '##....####',
    ],
    liftU: [
      '........ooo',
      '.......####',
      '.......####',
      '.......####',
      '.......####',
      '.......####',
      '.......####',
      '.......####',
      '##U....####',
      '##WWWWW####',
    ],
    crumble: [
      '....oooo....',
      '............',
      '##XXXXXXXX##',
      '##........##',
    ],
    crumbleLava: [
      '.....oooo.....',
      '..............',
      '##XXXXXXXXXX##',
      '##WWWWWWWWWW##',
    ],
    lava: [
      '.....oo.....',
      '....====....',
      '............',
      '##........##',
      '##WWWWWWWW##',
    ],
    lavahops: [
      '....o....o....o...',
      '...==...==...==...',
      '..................',
      '##..............##',
      '##WWWWWWWWWWWWWW##',
    ],
    buzz: [
      '..........',
      '....B.....',
      '..........',
      '..........',
      '###....###',
      '###....###',
    ],
    buzz2: [
      '....o.....o.....',
      '...B......B.....',
      '................',
      '................',
      '###..==..==..###',
      '###..........###',
    ],
    tunnel: [
      '##############',
      '##############',
      '..............',
      '...o...o...o..',
      '......G.......',
      '##############',
      '##############',
    ],
    spikes2: [
      '...o....o...',
      '............',
      '..===..===..',
      '............',
      '##^^^^^^^^##',
      '############',
    ],
    gemHigh: [
      '....D...',
      '........',
      '........',
      '...==...',
      '........',
      '.==.....',
      '........',
      '########',
      '########',
    ],
    gemSpringHigh: [
      '....D.....',
      '..........',
      '..........',
      '..........',
      '..........',
      '..........',
      '..........',
      '..........',
      '..S.......',
      '##########',
      '##########',
    ],
    gemGap: [
      '.....D.....',
      '...........',
      '...........',
      '...........',
      '###.....###',
      '###.....###',
    ],
    gemGapLava: [
      '.....D.....',
      '...........',
      '...........',
      '...........',
      '###.....###',
      '###WWWWW###',
    ],
    power: [
      '......',
      '...I..',
      '######',
      '######',
    ],
    arena: [
      '........................',
      '..=..................=..',
      '..=..................=..',
      '.==.......K........====.',
      '########################',
      '########################',
    ],
    bugplats: [
      '....o.....o...',
      '....G.....G...',
      '...====..====.',
      '..............',
      '##^^^^^^^^^^##',
      '##############',
    ],
    pitbugs: [
      '........o.....o...',
      '........G......G..',
      '####...####...####',
      '####...####...####',
    ],
    pillars: [
      '.........o........',
      '......o..=........',
      '......=..=....o...',
      '..o...=..=....=...',
      '..=...=..=....=...',
      '###...=..=....=###',
      '###...=..=....=###',
    ],
    thornrun: [
      '....o....o....o.',
      '...==...==...==.',
      '................',
      '..^^^^^^^^^^^^..',
      '################',
      '################',
    ],
    crumbleSteps: [
      '.........o......',
      '........XXX.....',
      '....o...........',
      '...XXX..........',
      '................',
      '##...........###',
      '##...........###',
    ],
    buzzGap: [
      '..............',
      '......B.......',
      '.....o.o......',
      '..............',
      '####.....#####',
      '####.....#####',
    ],
    tightPlats: [
      '.........o........',
      '.........=...o....',
      '.....o.......=....',
      '.....=............',
      '.o............o...',
      '#=............=.##',
      '#...............##',
    ],
    climb: [
      '.......ooo..',
      '.....#######',
      '.....#######',
      '==...#######',
      '.....#######',
      '.....#######',
      '...==#######',
      '.....#######',
      '.....#######',
      '############',
      '############',
    ],
  };

  /** Ten stages, easy to hard: longer, faster bugs, wider gaps, then lifts, crumbly blocks and lava. */
  const LEVELS = [
    {
      id: 1, name: 'Sunny Start', theme: 'meadow', enemySpeed: 1.5,
      teach: 'Run and jump',
      chunks: ['start', 'flatlong', 'gap2', 'gemHigh', 'flat', 'bug', 'steps', 'cp', 'flatlong', 'gemGap', 'gap2', 'plats', 'bug', 'gap3', 'gemHigh', 'flat', 'goal'],
    },
    {
      id: 2, name: 'Thorny Trail', theme: 'meadow', enemySpeed: 1.7,
      teach: 'Hop over thorns',
      chunks: ['start', 'flat', 'thorns', 'gemHigh', 'gap3', 'steps', 'bug', 'cp', 'plats', 'thorns', 'gemGap', 'gap3', 'bug2', 'heart', 'flat', 'gemSpringHigh', 'gap3', 'goal'],
    },
    {
      id: 3, name: 'Bouncy Hills', theme: 'meadow', enemySpeed: 2.1,
      teach: 'Springs, clouds and the Sun Bloom',
      chunks: ['start', 'flat', 'spring', 'gemSpringHigh', 'gap4', 'pitbugs', 'clouds', 'bug2', 'cp', 'thornrun', 'tallwall', 'gemGap', 'tightPlats', 'power', 'pillars', 'bug2', 'zigzag', 'gemHigh', 'gap4', 'goal'],
    },
    {
      id: 4, name: 'Crystal Cave', theme: 'cave', enemySpeed: 2.4,
      teach: 'Ride sliding platforms',
      chunks: ['start', 'tunnel', 'gemHigh', 'pitbugs', 'mover', 'buzzGap', 'cp', 'crumbleSteps', 'bug2', 'tunnel', 'gemGap', 'tightPlats', 'climb', 'mover', 'heart', 'gemSpringHigh', 'pillars', 'buzzGap', 'goal'],
    },
    {
      id: 5, name: 'Glow Tunnels', theme: 'cave', enemySpeed: 2.6, bossHp: 4,
      teach: 'Ride the lifts, then beat the Grumble King',
      chunks: ['start', 'lift', 'thornrun', 'gemGap', 'mover', 'spikes2', 'pitbugs', 'cp', 'tunnel', 'buzzGap', 'gemHigh', 'climb', 'lift', 'bugplats', 'tightPlats', 'gemSpringHigh', 'crumbleSteps', 'heart', 'cp', 'arena', 'goal'],
    },
    {
      id: 6, name: 'Crumble Caverns', theme: 'cave', enemySpeed: 2.8,
      teach: 'Keep moving on crumbly blocks',
      chunks: ['start', 'crumble', 'gemGap', 'crumbleSteps', 'spikes2', 'pitbugs', 'cp', 'crumble', 'mover', 'gemSpringHigh', 'buzzGap', 'power', 'bugplats', 'climb', 'gap5', 'cp', 'crumbleSteps', 'tightPlats', 'gemHigh', 'pillars', 'crumble', 'goal'],
    },
    {
      id: 7, name: 'Cloud Tops', theme: 'clouds', enemySpeed: 3.0,
      teach: 'Big jumps in the sky',
      chunks: ['start', 'clouds', 'mover', 'gemSpringHigh', 'buzz2', 'zigzag', 'pillars', 'cp', 'spring', 'crumbleSteps', 'gemGap', 'gap5', 'buzzGap', 'bug2', 'tallwall', 'cp', 'tightPlats', 'thornrun', 'gemHigh', 'mover', 'pitbugs', 'goal'],
    },
    {
      id: 8, name: 'Windy Heights', theme: 'clouds', enemySpeed: 3.2,
      teach: 'Everything so far, faster',
      chunks: ['start', 'zigzag', 'gemGap', 'gap5', 'buzz2', 'crumbleSteps', 'pitbugs', 'cp', 'power', 'climb', 'mover', 'gemHigh', 'bugplats', 'buzzGap', 'cp', 'pillars', 'gap5', 'gemSpringHigh', 'tightPlats', 'buzz2', 'thornrun', 'goal'],
    },
    {
      id: 9, name: 'Ember Hills', theme: 'ember', enemySpeed: 3.4,
      teach: 'Hop over the lava',
      chunks: ['start', 'lava', 'gemGapLava', 'lavahops', 'pitbugs', 'bug2', 'cp', 'crumbleLava', 'moverN', 'gemHigh', 'buzz2', 'liftU', 'cp', 'buzzGap', 'gemSpringHigh', 'tightPlats', 'lavahops', 'crumbleLava', 'gap5', 'goal'],
    },
    {
      id: 10, name: 'Starfall Summit', theme: 'ember', enemySpeed: 3.6, bossHp: 5,
      teach: 'The final climb and the Grumble King',
      chunks: ['start', 'lava', 'gemGapLava', 'bugplats', 'crumbleLava', 'liftU', 'pitbugs', 'cp', 'lavahops', 'moverN', 'gemSpringHigh', 'buzz2', 'tallwall', 'crumbleLava', 'cp', 'power', 'bugplats', 'climb', 'gemHigh', 'lavahops', 'buzzGap', 'tightPlats', 'gap5', 'heart', 'cp', 'arena', 'goal'],
    },
  ];

  const MOVER_KINDS = {
    M: { axis: 'x', range: 4, period: 4 },
    N: { axis: 'x', range: 6, period: 5 },
    V: { axis: 'y', range: 4, period: 4 },
    U: { axis: 'y', range: 6, period: 5 },
  };

  function padChunk(name) {
    const lines = CHUNKS[name];
    if (!lines) throw new Error('Unknown stage piece: ' + name);
    const w = lines[0].length;
    for (const l of lines) if (l.length !== w) throw new Error('Stage piece ' + name + ' has rows of different widths');
    if (lines.length > ROWS) throw new Error('Stage piece ' + name + ' is too tall');
    const out = [];
    for (let i = lines.length; i < ROWS; i++) out.push('.'.repeat(w));
    return out.concat(lines);
  }

  /** Turns a stage's pieces into one tile map plus lists of the things placed on it. */
  function buildLevel(n) {
    const def = LEVELS[n - 1];
    if (!def) throw new Error('No stage ' + n);
    const rows = [];
    for (let r = 0; r < ROWS; r++) rows.push('');
    for (const name of def.chunks) {
      const c = padChunk(name);
      for (let r = 0; r < ROWS; r++) rows[r] += c[r];
    }
    const w = rows[0].length;
    const tiles = rows.map((r) => r.split(''));
    const lv = {
      id: def.id, name: def.name, theme: def.theme, enemySpeed: def.enemySpeed,
      w, h: ROWS, tiles,
      start: null, goal: null,
      bossHp: def.bossHp || 3,
      seeds: [], berries: [], gems: [], powers: [], enemies: [], movers: [], springs: [], checkpoints: [],
    };
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < w; c++) {
        const ch = tiles[r][c];
        let clear = true;
        if (ch === 'P') lv.start = { x: c + 0.5, y: r + 1 };
        else if (ch === 'F') lv.goal = { x: c, y: r };
        else if (ch === 'o') lv.seeds.push({ x: c + 0.5, y: r + 0.5 });
        else if (ch === 'H') lv.berries.push({ x: c + 0.5, y: r + 0.5 });
        else if (ch === 'D') lv.gems.push({ x: c + 0.5, y: r + 0.5 });
        else if (ch === 'I') lv.powers.push({ x: c + 0.5, y: r + 0.5 });
        else if (ch === 'K') lv.enemies.push({ kind: 'boss', x: c, y: r + 1 - BOSS.h, w: BOSS.w, h: BOSS.h });
        else if (ch === 'G') lv.enemies.push({ kind: 'bug', x: c + 0.05, y: r + 0.2, w: 0.9, h: 0.8 });
        else if (ch === 'B') lv.enemies.push({ kind: 'puff', x: c + 0.05, y: r + 0.1, w: 0.9, h: 0.8 });
        else if (MOVER_KINDS[ch]) lv.movers.push(Object.assign({ x0: c, y0: r }, MOVER_KINDS[ch]));
        else if (ch === 'S') lv.springs.push({ x: c, y: r });
        else if (ch === 'C') lv.checkpoints.push({ x: c + 0.5, y: r + 1 });
        else clear = false;
        if (clear) tiles[r][c] = '.';
      }
    }
    lv.checkpoints.sort((a, b) => a.x - b.x);
    return lv;
  }

  function moverPos(m, t) {
    const k = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / m.period);
    return m.axis === 'x' ? { x: m.x0 + k * m.range, y: m.y0 } : { x: m.x0, y: m.y0 - k * m.range };
  }

  function tileAt(s, c, r) {
    if (r < 0 || r >= ROWS || c < 0 || c >= s.lv.w) return '.';
    return s.lv.tiles[r][c];
  }

  function isSolid(s, c, r) {
    if (c < 0 || c >= s.lv.w) return true; // the stage's two ends are walls
    if (r < 0 || r >= ROWS) return false;
    const ch = s.lv.tiles[r][c];
    if (ch === '#' || ch === '=') return true;
    if (ch === 'X') {
      const k = s.crumble[c + ',' + r];
      return !(k && k.gone);
    }
    return false;
  }

  function moveX(s, b, dx) {
    if (!dx) return false;
    b.x += dx;
    const top = Math.floor(b.y + EPS), bot = Math.floor(b.y + b.h - EPS);
    if (dx > 0) {
      const c = Math.floor(b.x + b.w - EPS);
      for (let r = top; r <= bot; r++) if (isSolid(s, c, r)) { b.x = c - b.w; return true; }
    } else {
      const c = Math.floor(b.x + EPS);
      for (let r = top; r <= bot; r++) if (isSolid(s, c, r)) { b.x = c + 1; return true; }
    }
    return false;
  }

  function moveY(s, b, dy, prevBottom, useMovers) {
    const out = { landed: false, mover: -1, bonk: false };
    if (!dy) return out;
    b.y += dy;
    const l = Math.floor(b.x + EPS), rgt = Math.floor(b.x + b.w - EPS);
    if (dy > 0) {
      const row = Math.floor(b.y + b.h - EPS);
      if (row >= 0 && row < ROWS) {
        for (let c = l; c <= rgt; c++) {
          if (isSolid(s, c, row) || (tileAt(s, c, row) === '-' && prevBottom <= row + 0.02)) {
            b.y = row - b.h;
            out.landed = true;
            return out;
          }
        }
      }
      if (useMovers) {
        const ms = s.lv.movers;
        for (let i = 0; i < ms.length; i++) {
          const m = moverPos(ms[i], s.t);
          if (b.x + b.w > m.x + 0.02 && b.x < m.x + MOVER_W - 0.02 && prevBottom <= m.y + 0.06 && b.y + b.h >= m.y) {
            b.y = m.y - b.h;
            out.landed = true;
            out.mover = i;
            return out;
          }
        }
      }
    } else {
      const row = Math.floor(b.y + EPS);
      for (let c = l; c <= rgt; c++) {
        if (isSolid(s, c, row)) { b.y = row + 1; out.bonk = true; return out; }
      }
    }
    return out;
  }

  function overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function approach(v, target, step) {
    if (v < target) return Math.min(target, v + step);
    if (v > target) return Math.max(target, v - step);
    return v;
  }

  function starsForSeeds(got, total) {
    if (!total) return 3;
    const f = got / total;
    if (f >= STAR_SEEDS.three - EPS) return 3;
    if (f >= STAR_SEEDS.two - EPS) return 2;
    return 1;
  }

  function createState(opts) {
    opts = opts || {};
    const lv = opts.levelData || buildLevel(opts.level || 1);
    const p = {
      x: lv.start.x - HERO.w / 2, y: lv.start.y - HERO.h, w: HERO.w, h: HERO.h,
      vx: 0, vy: 0, ground: false, onMover: -1, coyote: 0, buffer: 0, jumping: false, facing: 1, hurtT: 0, gliding: false,
    };
    return {
      lv,
      level: lv.id,
      t: 0,
      acc: 0,
      time: 0,
      phase: 'play', // play | respawn | won | over
      timer: 0,
      p,
      input: { left: false, right: false, jump: false },
      prevJump: false,
      hearts: HEARTS,
      seedsTaken: lv.seeds.map(() => false),
      seeds: 0,
      berriesTaken: lv.berries.map(() => false),
      gemsTaken: lv.gems.map(() => false),
      gems: 0,
      powersTaken: lv.powers.map(() => false),
      powerT: 0,
      score: 0,
      combo: 0,
      enemies: opts.noEnemies ? [] : lv.enemies.map((e, i) => ({
        kind: e.kind, x: e.x, y: e.y, w: e.w, h: e.h, vy: 0, dir: -1, alive: true, deadT: 0, baseY: e.y, ph: i * 1.7,
        hp: e.kind === 'boss' ? lv.bossHp : 1, maxHp: e.kind === 'boss' ? lv.bossHp : 1, hitT: 0, hopT: 2,
      })),
      enemySpeed: opts.enemySpeed || lv.enemySpeed || 2,
      crumble: {},
      checkpoint: -1,
      stomps: 0,
      falls: 0,
      bites: 0,
      lastLoss: '',
      stars: 0,
      events: [],
    };
  }

  function cloneState(s) {
    const lv = s.lv;
    s.lv = null;
    const c = JSON.parse(JSON.stringify(s));
    s.lv = lv;
    c.lv = lv;
    return c;
  }

  function ev(s, type, extra) {
    const e = Object.assign({ type }, extra || {});
    s.events.push(e);
    if (s.events.length > 200) s.events.shift();
  }

  function respawnPoint(s) {
    return s.checkpoint >= 0 ? s.lv.checkpoints[s.checkpoint] : s.lv.start;
  }

  function hurt(s, fromX) {
    const p = s.p;
    s.hearts -= 1;
    p.hurtT = HURT_TIME;
    p.vy = -9;
    p.vx = (p.x + p.w / 2 < fromX ? -1 : 1) * 6;
    p.ground = false;
    p.onMover = -1;
    p.jumping = false;
    ev(s, 'hurt', { x: p.x + p.w / 2, y: p.y + p.h / 2 });
    if (s.hearts <= 0) { s.phase = 'over'; ev(s, 'over'); }
  }

  function fall(s, why) {
    const p = s.p;
    s.hearts -= 1;
    s.falls += 1;
    if (why === 'bite') s.bites += 1;
    s.lastLoss = why;
    ev(s, 'fall', { why, x: p.x + p.w / 2, y: Math.min(ROWS - 0.5, p.y + p.h / 2) });
    if (s.hearts <= 0) { s.phase = 'over'; ev(s, 'over'); return; }
    s.phase = 'respawn';
    s.timer = RESPAWN_TIME;
  }

  function respawn(s) {
    const p = s.p, at = respawnPoint(s);
    p.x = at.x - p.w / 2;
    p.y = at.y - p.h;
    p.vx = 0; p.vy = 0;
    p.ground = false; p.onMover = -1; p.jumping = false; p.buffer = 0; p.coyote = 0;
    p.hurtT = HURT_TIME;
    s.phase = 'play';
    s.combo = 0;
    // a Grumble King who wasn't beaten gets his strength back after a fall,
    // but not after he bites Pip, so a boss fight can be finished over a few lives
    if (s.lastLoss !== 'bite') for (const e of s.enemies) if (e.kind === 'boss' && e.alive) e.hp = e.maxHp;
    ev(s, 'respawn', { x: at.x, y: at.y });
  }

  function updateCrumbles(s) {
    for (const key in s.crumble) {
      const k = s.crumble[key];
      k.t -= DT;
      if (k.t > 0) continue;
      if (!k.gone) {
        k.gone = true;
        k.t = CRUMBLE.back;
        const parts = key.split(',');
        ev(s, 'crumble', { c: +parts[0], r: +parts[1] });
      } else {
        const parts = key.split(','), c = +parts[0], r = +parts[1], p = s.p;
        // don't bring a block back inside Pip
        if (overlap(p, { x: c, y: r, w: 1, h: 1 })) { k.t = 0.2; continue; }
        delete s.crumble[key];
      }
    }
  }

  function turnAtLedge(s, e) {
    const fx = e.dir > 0 ? e.x + e.w + 0.05 : e.x - 0.05;
    const row = Math.floor(e.y + e.h + 0.1);
    const c = Math.floor(fx);
    if (!isSolid(s, c, row) && tileAt(s, c, row) !== '-') e.dir = -e.dir;
  }

  function stompBounce(s, v) {
    const p = s.p;
    p.vy = s.input.jump ? -Math.max(v, PHYS.jumpV * 0.9) : -v;
    p.jumping = !!s.input.jump;
    p.ground = false;
    p.onMover = -1;
  }

  function updateBoss(s, e) {
    const p = s.p;
    e.hitT = Math.max(0, e.hitT - DT);
    e.hopT -= DT;
    e.vy = Math.min(PHYS.maxFall, e.vy + PHYS.gravity * DT);
    const speed = s.enemySpeed * 0.7 * (1 + 0.3 * (e.maxHp - e.hp));
    if (moveX(s, e, e.dir * speed * DT)) e.dir = -e.dir;
    const res = moveY(s, e, e.vy * DT, e.y + e.h, false);
    if (res.landed) {
      if (e.vy > 8) ev(s, 'bossLand', { x: e.x + e.w / 2, y: e.y + e.h });
      e.vy = 0;
      turnAtLedge(s, e);
      if (e.hopT <= 0) {
        e.vy = -BOSS.hopV;
        e.hopT = 1.4 + ((e.hp * 7 + Math.floor(s.t)) % 3) * 0.4;
        // hop toward Pip
        e.dir = p.x + p.w / 2 < e.x + e.w / 2 ? -1 : 1;
      }
    }
    if (s.phase !== 'play' || !overlap(p, e)) return;
    if (p.vy > 0 && p.y + p.h - e.y < 0.8) {
      if (e.hitT > 0) { stompBounce(s, 10); return; }
      e.hp -= 1;
      e.hitT = BOSS.hitTime;
      s.combo += 1;
      stompBounce(s, 14);
      if (e.hp <= 0) {
        e.alive = false;
        e.deadT = 1.2;
        s.score += SCORE.bossDown;
        ev(s, 'bossDown', { x: e.x + e.w / 2, y: e.y + e.h / 2, points: SCORE.bossDown });
      } else {
        s.score += SCORE.bossHit;
        ev(s, 'bossHit', { x: e.x + e.w / 2, y: e.y, hp: e.hp, points: SCORE.bossHit });
      }
    } else if (s.powerT > 0) {
      p.vx = (p.x + p.w / 2 < e.x + e.w / 2 ? -1 : 1) * 8;
      p.vy = -6;
    } else if (p.hurtT <= 0) {
      fall(s, 'bite'); // a bite from a bug ends the life, back to the checkpoint
    }
  }

  function updateEnemies(s) {
    const p = s.p;
    for (const e of s.enemies) {
      if (!e.alive) { e.deadT = Math.max(0, e.deadT - DT); continue; }
      if (e.kind === 'boss') { updateBoss(s, e); if (s.phase !== 'play' && s.phase !== 'respawn') return; continue; }
      if (e.kind === 'bug') {
        e.vy = Math.min(PHYS.maxFall, e.vy + PHYS.gravity * DT);
        if (moveX(s, e, e.dir * s.enemySpeed * DT)) e.dir = -e.dir;
        const prevBottom = e.y + e.h;
        const res = moveY(s, e, e.vy * DT, prevBottom, false);
        if (res.landed) {
          e.vy = 0;
          turnAtLedge(s, e); // turn around at a ledge instead of walking off it
        }
        if (e.y > ROWS + 1) { e.alive = false; continue; }
      } else {
        e.y = e.baseY + Math.sin(s.t * 2.4 + e.ph) * 1.2;
      }
      if (s.phase !== 'play' || !overlap(p, e)) continue;
      const stomp = p.vy > 0 && p.y + p.h - e.y < 0.55;
      if (stomp || s.powerT > 0) {
        e.alive = false;
        e.deadT = 0.5;
        s.stomps += 1;
        s.combo = Math.min(8, s.combo + 1);
        const points = SCORE.stomp * s.combo;
        s.score += points;
        if (stomp) stompBounce(s, PHYS.stompBounce);
        ev(s, 'stomp', { x: e.x + e.w / 2, y: e.y + e.h / 2, kind: e.kind, combo: s.combo, points });
      } else if (p.hurtT <= 0) {
        fall(s, 'bite'); // a bite from a bug ends the life, back to the checkpoint
        return;
      }
    }
  }

  function bossAlive(s) {
    for (const e of s.enemies) if (e.kind === 'boss' && e.alive) return true;
    return false;
  }

  /** One fixed physics step. */
  function tick(s) {
    const P = PHYS, p = s.p, lv = s.lv;
    s.t += DT;
    updateCrumbles(s);
    if (s.phase === 'respawn') {
      s.timer -= DT;
      updateEnemies(s);
      if (s.timer <= 0) respawn(s);
      return;
    }
    if (s.phase !== 'play') return;
    s.time += DT;

    const dir = (s.input.right ? 1 : 0) - (s.input.left ? 1 : 0);
    if (dir) p.facing = dir;
    const accel = p.ground ? (dir ? P.accelGround : P.friction) : P.accelAir;
    p.vx = approach(p.vx, dir * (s.powerT > 0 ? P.powerRun : P.run), accel * DT);
    if (s.powerT > 0) { s.powerT = Math.max(0, s.powerT - DT); if (s.powerT === 0) ev(s, 'powerEnd'); }

    const jump = !!s.input.jump;
    if (jump && !s.prevJump) p.buffer = P.buffer;
    else p.buffer = Math.max(0, p.buffer - DT);
    s.prevJump = jump;
    p.coyote = p.ground ? P.coyote : Math.max(0, p.coyote - DT);
    if (p.buffer > 0 && p.coyote > 0) {
      p.vy = -P.jumpV;
      p.ground = false;
      p.coyote = 0;
      p.buffer = 0;
      p.jumping = true;
      p.onMover = -1;
      ev(s, 'jump', { x: p.x + p.w / 2, y: p.y + p.h });
    }
    if (p.jumping && !jump && p.vy < 0) { p.vy *= P.cut; p.jumping = false; }
    if (p.vy >= 0) p.jumping = false;
    p.vy = Math.min(P.maxFall, p.vy + P.gravity * DT);
    // hold jump while falling to float down on Pip's leaf
    const glide = jump && !p.ground && p.vy > 0;
    if (glide) p.vy = Math.min(p.vy, P.glideFall);
    if (glide && !p.gliding) ev(s, 'glide');
    p.gliding = glide;

    // ride along with the platform Pip is standing on
    if (p.onMover >= 0) {
      const m = lv.movers[p.onMover];
      const a = moverPos(m, s.t - DT), b = moverPos(m, s.t);
      moveX(s, p, b.x - a.x);
      p.y += b.y - a.y;
    }
    if (moveX(s, p, p.vx * DT)) p.vx = 0;
    const wasGround = p.ground;
    const res = moveY(s, p, p.vy * DT, p.y + p.h, true);
    if (res.landed) {
      if (!wasGround && p.vy > 6) ev(s, 'land', { x: p.x + p.w / 2, y: p.y + p.h, hard: p.vy > 14 });
      p.vy = 0;
      p.ground = true;
      p.onMover = res.mover;
      p.gliding = false;
      s.combo = 0;
    } else {
      p.ground = false;
      p.onMover = -1;
    }
    if (res.bonk) { p.vy = 0; p.jumping = false; ev(s, 'bonk'); }

    // crumbly blocks start to shake when Pip stands on them
    if (p.ground && res.mover < 0) {
      const row = Math.floor(p.y + p.h + 0.01);
      const l = Math.floor(p.x + EPS), rgt = Math.floor(p.x + p.w - EPS);
      for (let c = l; c <= rgt; c++) {
        if (tileAt(s, c, row) === 'X' && !s.crumble[c + ',' + row]) {
          s.crumble[c + ',' + row] = { t: CRUMBLE.delay, gone: false };
          ev(s, 'crack', { c, r: row });
        }
      }
    }
    p.hurtT = Math.max(0, p.hurtT - DT);

    if (p.y > ROWS + 0.5) { fall(s, 'pit'); return; }

    // thorns hurt, water and lava send Pip back to the last checkpoint
    {
      const l = Math.floor(p.x), rgt = Math.floor(p.x + p.w - EPS);
      const top = Math.floor(p.y), bot = Math.floor(p.y + p.h - EPS);
      for (let r = top; r <= bot; r++) {
        for (let c = l; c <= rgt; c++) {
          const ch = tileAt(s, c, r);
          if (ch === 'W' && overlap(p, { x: c, y: r + 0.35, w: 1, h: 0.65 })) { fall(s, 'splash'); return; }
          if (ch === '^' && p.hurtT <= 0 && s.powerT <= 0 && overlap(p, { x: c + 0.15, y: r + 0.45, w: 0.7, h: 0.55 })) {
            hurt(s, c + 0.5);
            if (s.phase !== 'play') return;
          }
        }
      }
    }

    for (const sp of lv.springs) {
      if (p.vy >= 0 && overlap(p, { x: sp.x + 0.1, y: sp.y + 0.45, w: 0.8, h: 0.55 })) {
        p.vy = -P.springV;
        p.jumping = false;
        p.ground = false;
        p.onMover = -1;
        ev(s, 'spring', { x: sp.x + 0.5, y: sp.y + 0.5 });
      }
    }

    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    for (let i = 0; i < lv.seeds.length; i++) {
      if (s.seedsTaken[i]) continue;
      const sd = lv.seeds[i];
      if (Math.abs(sd.x - cx) < 0.65 && Math.abs(sd.y - cy) < 0.75) {
        s.seedsTaken[i] = true;
        s.seeds += 1;
        s.score += SCORE.seed;
        ev(s, 'seed', { x: sd.x, y: sd.y, i });
      }
    }
    for (let i = 0; i < lv.gems.length; i++) {
      if (s.gemsTaken[i]) continue;
      const gm = lv.gems[i];
      if (Math.abs(gm.x - cx) < 0.7 && Math.abs(gm.y - cy) < 0.8) {
        s.gemsTaken[i] = true;
        s.gems += 1;
        s.score += SCORE.gem;
        ev(s, 'gem', { x: gm.x, y: gm.y, i, points: SCORE.gem });
      }
    }
    for (let i = 0; i < lv.powers.length; i++) {
      if (s.powersTaken[i]) continue;
      const pw = lv.powers[i];
      if (Math.abs(pw.x - cx) < 0.7 && Math.abs(pw.y - cy) < 0.8) {
        s.powersTaken[i] = true;
        s.powerT = POWER_TIME;
        s.score += SCORE.power;
        ev(s, 'power', { x: pw.x, y: pw.y });
      }
    }
    for (let i = 0; i < lv.berries.length; i++) {
      if (s.berriesTaken[i]) continue;
      const b = lv.berries[i];
      if (Math.abs(b.x - cx) < 0.65 && Math.abs(b.y - cy) < 0.75) {
        s.berriesTaken[i] = true;
        s.hearts = Math.min(HEARTS, s.hearts + 1);
        s.score += SCORE.berry;
        ev(s, 'berry', { x: b.x, y: b.y });
      }
    }
    for (let i = s.checkpoint + 1; i < lv.checkpoints.length; i++) {
      if (cx >= lv.checkpoints[i].x) { s.checkpoint = i; ev(s, 'checkpoint', { i, x: lv.checkpoints[i].x, y: lv.checkpoints[i].y }); }
    }

    updateEnemies(s);
    if (s.phase !== 'play') return;

    const g = lv.goal;
    if (overlap(p, { x: g.x + 0.1, y: g.y - 2, w: 0.8, h: 3 })) {
      if (bossAlive(s)) {
        if (!s.lockedT || s.t - s.lockedT > 2) { s.lockedT = s.t; ev(s, 'locked', { x: g.x + 0.5, y: g.y - 1 }); }
      } else {
        s.phase = 'won';
        s.stars = starsForSeeds(s.seeds, lv.seeds.length);
        s.bonus = SCORE.finish + Math.max(0, Math.round(240 - s.time)) * 5 + s.hearts * SCORE.heart;
        s.score += s.bonus;
        ev(s, 'win', { stars: s.stars });
      }
    }
  }

  /** Advance by real time (seconds), in fixed steps. */
  function step(s, dt) {
    s.acc = Math.min(0.25, s.acc + dt);
    while (s.acc >= DT) { tick(s); s.acc -= DT; }
  }

  function drainEvents(s) {
    const out = s.events;
    s.events = [];
    return out;
  }

  root.LeafEngine = {
    ROWS, LEVEL_COUNT, DT, PHYS, HERO, HEARTS, HURT_TIME, RESPAWN_TIME, MOVER_W, MOVER_H, CRUMBLE, STAR_SEEDS,
    POWER_TIME, BOSS, SCORE, CHUNKS, LEVELS,
    buildLevel, createState, cloneState, tick, step, drainEvents, moverPos, isSolid, tileAt, starsForSeeds, bossAlive,
  };
})(typeof window !== 'undefined' ? window : globalThis);
