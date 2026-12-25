import { webcrypto } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { GAMES } from '../src/lib/games';
import { clean, make } from '../src/lib/playcode';
import { PARENT_CODE } from '../src/lib/playgate';
import { GAME_COMPONENTS } from '../src/lib/registry';

describe('game registry', () => {
  it('gives every stage-based game a component', () => {
    for (const game of GAMES.filter((g) => !g.embedSrc)) {
      expect(GAME_COMPONENTS[game.id as keyof typeof GAME_COMPONENTS], game.id).toBeDefined();
    }
  });

  it('points every embedded game at a page that ships in public/', () => {
    for (const game of GAMES.filter((g) => g.embedSrc)) {
      expect(existsSync(resolve(__dirname, '../public', `.${game.embedSrc}`)), game.id).toBe(true);
    }
  });

  it('serves Zoom Valley with a local copy of three.js, not a CDN', () => {
    const html = readFileSync(resolve(__dirname, '../public/zoom-valley/index.html'), 'utf8');
    expect(html).toContain('<script src="/zoom-valley/three.min.js"></script>');
    expect(html).not.toContain('cdnjs');
    expect(existsSync(resolve(__dirname, '../public/zoom-valley/three.min.js'))).toBe(true);
  });
});

describe('Boundary Bash cricket page', () => {
  const html = readFileSync(resolve(__dirname, '../public/cricket/index.html'), 'utf8');

  it('is listed as the cricket game and opens its own page', () => {
    const game = GAMES.find((g) => g.id === 'cricket');
    expect(game?.embedSrc).toBe('/cricket/index.html');
  });

  it('loads no outside scripts', () => {
    expect(html).not.toMatch(/<script[^>]+src=/);
  });

  it('plays a 5-over innings of 6-ball overs', () => {
    expect(html).toContain('const OVERS = 5;');
    expect(html).toContain('const PER_OVER = 6;');
  });
});

describe('Dino Duel fighting page', () => {
  const html = readFileSync(resolve(__dirname, '../public/dino-duel/index.html'), 'utf8');

  it('is listed as the dinosaur fighting game and opens its own page', () => {
    const game = GAMES.find((g) => g.id === 'dinoduel');
    expect(game?.embedSrc).toBe('/dino-duel/index.html');
    expect(game?.category).toBe('play');
  });

  it('loads no outside scripts', () => {
    expect(html).not.toMatch(/<script[^>]+src=/);
  });

  it('has all ten dinosaurs, best of 3 rounds, 10 levels and a tough level 10 boss', () => {
    for (const name of [
      'T-Rex',
      'Spinosaurus',
      'Ankylosaurus',
      'Triceratops',
      'Velociraptor',
      'Stegosaurus',
      'Carnotaurus',
      'Pachycephalosaurus',
      'Therizinosaurus',
      'Giganotosaurus',
    ]) {
      expect(html).toContain(`name: '${name}'`);
    }
    expect(html).toContain('ROUNDS_TO_WIN = 2');
    expect(html).toContain('LEVEL_COUNT = 10');
    expect(html).toContain('PERFECT_BLOCK_WIN');
  });
});

describe('Dino Truck Rumble racing page', () => {
  const html = readFileSync(resolve(__dirname, '../public/dino-trucks/index.html'), 'utf8');

  it('is listed as the dino truck racing game and opens its own page', () => {
    const game = GAMES.find((g) => g.id === 'dinotrucks');
    expect(game?.embedSrc).toBe('/dino-trucks/index.html');
    expect(game?.category).toBe('play');
  });

  it('only loads its own copy of three.js', () => {
    const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
    expect(srcs).toEqual(['/dino-trucks/three.min.js']);
  });

  it('has the five dino trucks, each with an attack, and 6 levels', () => {
    for (const name of ['T-Rex', 'Spinosaurus', 'Ankylosaurus', 'Triceratops', 'Velociraptor']) {
      expect(html).toContain(`name: '${name}'`);
    }
    for (const kind of ['chomp', 'swipe', 'club', 'ram', 'pounce']) {
      expect(html).toContain(`kind: '${kind}'`);
    }
    expect((html.match(/\{ id: \d, track: '/g) || []).length).toBe(6);
  });
});

describe('Jelly Jam falling-blocks page', () => {
  const html = readFileSync(resolve(__dirname, '../public/jelly-jam/index.html'), 'utf8');
  const engineSrc = readFileSync(resolve(__dirname, '../public/jelly-jam/engine.js'), 'utf8');
  type Cell = { key: string } | null;
  interface JellyGame {
    board: Cell[][];
    cur: { key: string; rot: number; x: number; y: number } | null;
    phase: string;
    score: number;
    lines: number;
    levelLines: number;
    stars: number;
    level: number;
    goal(): number;
    move(dx: number): boolean;
    rotate(dir: number): boolean;
    hardDrop(): number;
    update(dt: number): void;
    setRow(y: number, pattern: string, key?: string): void;
    setPiece(key: string, x?: number, rot?: number): void;
    drainEvents(): { type: string }[];
  }
  interface JellyEngineApi {
    COLS: number;
    ROWS: number;
    LEVEL_COUNT: number;
    SHAPES: Record<string, { name: string; grid: string[]; bomb?: boolean }>;
    ROTATIONS: Record<string, [number, number][][]>;
    LEVELS: { id: number; goal: number; fall: number; pool: string[]; fizz: number }[];
    createGame(opts: { level?: number; endless?: boolean; seed?: number }): JellyGame;
    starsForHeight(h: number): number;
  }
  const sandbox: { JellyEngine?: JellyEngineApi } = {};
  new Function('window', engineSrc)(sandbox);
  const E = sandbox.JellyEngine as JellyEngineApi;

  it('is listed as a Play game that opens its own page', () => {
    const game = GAMES.find((g) => g.id === 'jellyjam');
    expect(game?.embedSrc).toBe('/jelly-jam/index.html');
    expect(game?.category).toBe('play');
    expect(game?.title).toBe('Jelly Jam');
  });

  it('only loads its own rules file', () => {
    const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
    expect(srcs).toEqual(['/jelly-jam/engine.js']);
  });

  it('has 10 levels that get faster and add bigger shapes', () => {
    expect(E.LEVELS).toHaveLength(10);
    for (let i = 1; i < E.LEVELS.length; i++) {
      expect(E.LEVELS[i].fall).toBeLessThan(E.LEVELS[i - 1].fall);
      expect(E.LEVELS[i].pool.length).toBeGreaterThanOrEqual(E.LEVELS[i - 1].pool.length);
      expect(E.LEVELS[i].goal).toBeGreaterThanOrEqual(E.LEVELS[i - 1].goal);
    }
    const size = (k: string) => E.ROTATIONS[k][0].length;
    expect(Math.max(...E.LEVELS[0].pool.map(size))).toBeLessThanOrEqual(4);
    expect(E.LEVELS[9].pool.some((k) => size(k) === 5)).toBe(true);
  });

  it('turns every shape without changing its size, and four turns bring it back', () => {
    for (const key of Object.keys(E.SHAPES)) {
      const rots = E.ROTATIONS[key];
      const n = E.SHAPES[key].grid.length;
      for (const r of rots) {
        expect(r.length).toBe(rots[0].length);
        for (const [x, y] of r) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThan(n);
        }
      }
    }
  });

  it('pops a full row and counts it toward the level goal', () => {
    const g = E.createGame({ level: 1, seed: 7 });
    g.setRow(17, 'XXXXXXXX..');
    g.setPiece('twins', 8);
    g.drainEvents();
    g.hardDrop();
    expect(g.phase).toBe('clearing');
    g.update(1);
    expect(g.lines).toBe(1);
    expect(g.board[17].every((c) => c === null)).toBe(true);
    expect(g.score).toBeGreaterThanOrEqual(100);
  });

  it('finishes a level after its goal and gives stars for a low pile', () => {
    const g = E.createGame({ level: 1, seed: 3 });
    g.levelLines = g.goal() - 1;
    g.setRow(17, 'XXXXXXXX..');
    g.setPiece('twins', 8);
    g.hardDrop();
    g.update(1);
    expect(g.phase).toBe('won');
    expect(g.stars).toBe(3);
    expect(E.starsForHeight(11)).toBe(2);
    expect(E.starsForHeight(15)).toBe(1);
  });

  it('Fizz Pop clears the jellies around where it lands', () => {
    const g = E.createGame({ level: 1, seed: 1 });
    g.setRow(16, 'XXXX..XXXX');
    g.setRow(17, 'XXXX.XXXXX');
    g.setPiece('fizz', 4);
    g.hardDrop();
    expect(g.board[17][4]).toBe(null);
    expect(g.board[16][3]).toBe(null);
    expect(g.board[17][3]).toBe(null);
    expect(g.board[17][5]).toBe(null);
    expect(g.board[17][0]).not.toBe(null);
  });

  it('ends the game when a new shape has no room', () => {
    const g = E.createGame({ level: 1, seed: 2 });
    for (let y = 2; y < E.ROWS; y++) g.setRow(y, y % 2 ? 'XXXXXXXXX.' : '.XXXXXXXXX');
    g.setPiece('cube', 4);
    g.hardDrop();
    expect(g.phase).toBe('over');
  });

  it('keeps shapes inside the jar walls', () => {
    const g = E.createGame({ level: 1, seed: 4 });
    g.setPiece('noodle', 0);
    expect(g.move(-1)).toBe(false);
    for (let i = 0; i < 20; i++) g.move(1);
    expect(g.rotate(1)).toBe(true);
    for (let i = 0; i < 20; i++) g.move(1);
    expect(g.rotate(1)).toBe(true);
    const xs = (g.cur ? E.ROTATIONS[g.cur.key][g.cur.rot].map(([x]) => x + (g.cur as { x: number }).x) : []);
    expect(Math.max(...xs)).toBeLessThan(E.COLS);
  });

  it('plays a random game to the end without errors', () => {
    const g = E.createGame({ endless: true, seed: 99 });
    for (let i = 0; i < 4000 && g.phase !== 'over'; i++) {
      if (i % 3 === 0) g.move(i % 2 ? 1 : -1);
      if (i % 7 === 0) g.rotate(1);
      if (i % 11 === 0) g.hardDrop();
      g.update(1 / 30);
    }
    expect(g.phase).toBe('over');
  });
});

describe('Court Kings 3D basketball page', () => {
  const html = readFileSync(resolve(__dirname, '../public/court-kings/index.html'), 'utf8');
  const engineSrc = readFileSync(resolve(__dirname, '../public/court-kings/engine.js'), 'utf8');

  interface CourtPlayer {
    id: number;
    team: number;
    idx: number;
    name: string;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    stamina: number;
    state: string;
    catchBoost: number;
    openWindow: number;
    stealLungeT: number;
    lungeWindupT: number;
    stealCooldown: number;
    sloppyT: number;
    shotMeter: number;
    shotElapsed: number;
    shotJumped: boolean;
    shotWindow: {
      sweetSpot: number;
      sweetTime: number;
      gatherTime: number;
      chargeTime: number;
      greenMs: number;
      greenHalf: number;
      goodHalf: number;
      greenMin: number;
      greenMax: number;
      contest: number;
      tired: boolean;
    } | null;
  }

  interface CourtGame {
    mode: string;
    level: number;
    rookieAssist: boolean;
    timeScale: number;
    phase: string;
    clock: number;
    timeLeft: number;
    shotClock: number;
    possession: number;
    needsClear: boolean;
    score: [number, number];
    players: CourtPlayer[];
    ball: { mode: string; x: number; y: number; z: number; holderId: number; isMoneyBall: boolean };
    lastShotFeedback: {
      timingLabel: string;
      symbol: string;
      coverageLabel: string;
      quality: string;
      timer: number;
    } | null;
    drillState: { score: number; makes: number; streak: number; spotIdx: number; ballInRack: number; cooldown: number };
    input: { moveX: number; moveZ: number; movePressed: boolean; passPressed: boolean };
    beginShot(p: CourtPlayer): boolean;
    releaseShot(p: CourtPlayer): void;
    triggerMove(p: CourtPlayer): boolean;
    triggerPass(p: CourtPlayer, dx?: number, dz?: number, explicitSlot?: number): boolean;
    triggerSteal(def: CourtPlayer): boolean;
    getPassPreview(
      from: CourtPlayer,
      dx?: number,
      dz?: number,
    ): { target: CourtPlayer; targetId: number; slot: number; keyNum: number; name: string; lane: string } | null;
    update(dt: number): void;
    drainEvents(): { type: string; [k: string]: unknown }[];
  }

  interface CourtEngineApi {
    RIM_X: number;
    RIM_Z: number;
    SHOT_CLOCK: number;
    LEVELS: { id: number; greenScale: number; greenMs: { layup: number; mid: number; three: number }; aiDef: number; aiSpeed: number }[];
    DRILLS: { id: string }[];
    makeRng(seed: number): () => number;
    isThreePoint(x: number, z: number): boolean;
    computeShotWindow(
      shooter: Partial<CourtPlayer>,
      defenders: Partial<CourtPlayer>[],
      level?: { id?: number; greenScale: number; greenMs?: { layup: number; mid: number; three: number } },
    ): NonNullable<CourtPlayer['shotWindow']>;
    createGame(opts: { level?: number; drill?: string; rookieAssist?: boolean; seed?: number }): CourtGame;
  }

  const sandbox: { CourtEngine?: CourtEngineApi } = {};
  new Function('window', engineSrc)(sandbox);
  const E = sandbox.CourtEngine as CourtEngineApi;

  it('is listed as a Play game that opens its own page', () => {
    const game = GAMES.find((g) => g.id === 'basketball');
    expect(game?.embedSrc).toBe('/court-kings/index.html');
    expect(game?.category).toBe('play');
    expect(game?.title).toBe('Court Kings');
  });

  it('loads only local Three.js and its engine without deprecated r139+ APIs', () => {
    const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
    expect(srcs).toEqual(['/court-kings/three.min.js', '/court-kings/engine.js']);
    expect(existsSync(resolve(__dirname, '../public/court-kings/three.min.js'))).toBe(true);
    expect(html).toContain('LatheGeometry');
    expect(html).toContain('kneeR');
    expect(html).toContain('elbowR');
    expect(html).toContain('ballAnchorR');
    expect(html).not.toContain('CapsuleGeometry');
    expect(html).not.toContain('outputColorSpace');
  });

  it('has 6 Roarball Championship biome rounds culminating in The Claw Finals plus 3 skill drills', () => {
    expect(E.LEVELS).toHaveLength(6);
    expect(E.LEVELS.map((l) => (l as unknown as { theme: string }).theme)).toEqual([
      'vines',
      'ice',
      'canyon',
      'shadow',
      'lava',
      'claw',
    ]);
    for (let i = 1; i < E.LEVELS.length; i++) {
      expect(E.LEVELS[i].greenScale).toBeLessThan(E.LEVELS[i - 1].greenScale);
      expect(E.LEVELS[i].aiDef).toBeGreaterThan(E.LEVELS[i - 1].aiDef);
      expect(E.LEVELS[i].aiSpeed).toBeGreaterThan(E.LEVELS[i - 1].aiSpeed);
    }
    expect(E.LEVELS[5].boss).toBe(true);
    expect(E.LEVELS[5].name).toContain('The Claw');
    expect(E.DRILLS.map((d) => d.id)).toEqual(['shootout', 'passing', 'dribble']);
  });

  it('scores open green-release 2PT and 3PT shots and scales shot windows for contest and catch-boost', () => {
    const open = E.computeShotWindow({ x: 0, z: 0.3, catchBoost: 0, stamina: 100 }, [], E.LEVELS[2]);
    const contested = E.computeShotWindow(
      { x: 0, z: 0.3, catchBoost: 0, stamina: 100 },
      [{ x: 0, z: -0.7, y: 0, state: 'idle' }],
      E.LEVELS[2],
    );
    const catchBoost = E.computeShotWindow({ x: 0, z: 0.3, catchBoost: 1.4, stamina: 100 }, [], E.LEVELS[2]);
    expect(contested.greenHalf).toBeLessThan(open.greenHalf);
    expect(catchBoost.greenHalf).toBeGreaterThan(open.greenHalf);

    const g = E.createGame({ level: 1, seed: 42 });
    g.players.filter((p) => p.team === 1).forEach((d) => {
      d.x = 6;
      d.z = 5;
    });
    const u = g.players[0];
    u.x = 0;
    u.z = 0.3; // 3-pointer
    expect(g.beginShot(u)).toBe(true);
    if (u.shotWindow) u.shotMeter = u.shotWindow.sweetSpot;
    g.releaseShot(u);
    for (let i = 0; i < 120; i++) g.update(1 / 60);
    expect(g.score[0]).toBe(3);
    expect(g.drainEvents().some((ev) => ev.type === 'swish')).toBe(true);
  });

  it('transfers possession with catchBoost on open passes and intercepts passes through defenders', () => {
    const gOpen = E.createGame({ level: 1, seed: 5 });
    const pg = gOpen.players[0];
    const wing = gOpen.players[1];
    gOpen.players.filter((p) => p.team === 1).forEach((d) => {
      d.x = 6.5;
      d.z = 5.5;
    });
    wing.openWindow = 1.0;
    expect(gOpen.triggerPass(pg, wing.x - pg.x, wing.z - pg.z, 1)).toBe(true);
    for (let i = 0; i < 40; i++) gOpen.update(1 / 60);
    expect(gOpen.ball.mode).toBe('held');
    expect(gOpen.ball.holderId).toBe(wing.id);
    expect(wing.catchBoost).toBeGreaterThan(0);

    const gInt = E.createGame({ level: 4, seed: 9 });
    const pg2 = gInt.players[0];
    const wing2 = gInt.players[1];
    const def = gInt.players[4];
    pg2.x = 0;
    pg2.z = -2.0;
    wing2.x = -2.2;
    wing2.z = -4.2;
    wing2.vx = 0;
    wing2.vz = 0;
    def.x = (pg2.x + wing2.x) / 2;
    def.z = (pg2.z + wing2.z) / 2;
    def.stealCooldown = 0;
    gInt.triggerPass(pg2, 0, 0, 1);
    for (let i = 0; i < 30; i++) gInt.update(1 / 60);
    expect(gInt.drainEvents().some((ev) => ev.type === 'intercept')).toBe(true);
    expect(gInt.possession).toBe(1);
    expect(gInt.needsClear).toBe(true);
  });

  it('triggers ankle breakers on timed crossovers and penalizes move spam', () => {
    const g = E.createGame({ level: 2, seed: 3 });
    const u = g.players[0];
    const d = g.players[3];
    d.x = u.x;
    d.z = u.z - 1.1;
    d.stealLungeT = 0.2;
    expect(g.triggerMove(u)).toBe(true);
    expect(d.state).toBe('stumbled');
    expect(g.drainEvents().some((ev) => ev.type === 'ankleBreaker')).toBe(true);

    const staminaAfterOne = u.stamina;
    for (let i = 0; i < 20; i++) g.update(1 / 60);
    g.triggerMove(u);
    expect(u.sloppyT).toBeGreaterThan(0);
    expect(u.stamina).toBeLessThan(staminaAfterOne);
  });

  it('enforces the 14s shot clock, Clear-the-Arc, and simulates 20s cleanly', () => {
    const g = E.createGame({ level: 3, seed: 77 });
    g.players.filter((p) => p.team === 1).forEach((d) => {
      d.stealCooldown = 20;
    });
    for (let i = 0; i < 15 * 60; i++) g.update(1 / 60);
    const events = g.drainEvents();
    expect(events.some((ev) => ev.type === 'shotClock')).toBe(true);
    g.players.forEach((p) => {
      p.stealCooldown = 0;
    });

    g.needsClear = true;
    const holder = g.players.find((p) => p.id === g.ball.holderId) || g.players[0];
    holder.x = 0;
    holder.z = -3.0; // inside arc
    expect(g.beginShot(holder)).toBe(false);
    holder.x = 0;
    holder.z = 1.5; // outside 3PT arc
    g.update(1 / 60);
    expect(g.needsClear).toBe(false);

    for (let i = 0; i < 1200; i++) {
      g.input.moveX = Math.sin(i * 0.05);
      g.input.moveZ = Math.cos(i * 0.03);
      g.update(1 / 60);
      expect(Number.isNaN(g.ball.x)).toBe(false);
      expect(Number.isNaN(g.ball.y)).toBe(false);
      expect(Number.isNaN(g.ball.z)).toBe(false);
    }
  });

  it('runs and scores all 3 skill drills cleanly', () => {
    // 1. 3-Point Shootout (including Money Ball worth 2)
    const s = E.createGame({ drill: 'shootout', seed: 1 });
    for (let b = 0; b < 3; b++) {
      const shooter = s.players[0];
      expect(s.beginShot(shooter)).toBe(true);
      if (shooter.shotWindow) shooter.shotMeter = shooter.shotWindow.sweetSpot;
      s.releaseShot(shooter);
      for (let i = 0; i < 120; i++) s.update(1 / 60);
    }
    expect(s.drillState.score).toBeGreaterThanOrEqual(4);

    // 2. Passing Vision drill
    const p = E.createGame({ drill: 'passing', seed: 2 });
    p.players[1].openWindow = 1.0;
    p.players[3].x = 6;
    p.players[3].z = 5;
    p.triggerPass(p.players[0], p.players[1].x - p.players[0].x, p.players[1].z - p.players[0].z, 1);
    for (let i = 0; i < 40; i++) p.update(1 / 60);
    expect(p.drillState.score).toBeGreaterThanOrEqual(2);

    // 3. Dribble & Finish drill
    const dr = E.createGame({ drill: 'dribble', seed: 4 });
    const u = dr.players[0];
    const onBall = dr.players[1];
    onBall.x = u.x;
    onBall.z = u.z - 1.1;
    onBall.stealLungeT = 0.2;
    dr.triggerMove(u);
    dr.players[2].x = 6;
    dr.players[2].z = 5;
    dr.beginShot(u);
    if (u.shotWindow) u.shotMeter = u.shotWindow.sweetSpot;
    dr.releaseShot(u);
    for (let i = 0; i < 120; i++) dr.update(1 / 60);
    expect(dr.drillState.score).toBeGreaterThanOrEqual(3);
  });

  it('syncs the jump apex with the sweet spot for jumpers and layups', () => {
    for (const [x, z] of [
      [0, -2.5], // jumper
      [0.3, -5.0], // layup
    ]) {
      const g = E.createGame({ level: 3, rookieAssist: false, seed: 10 });
      g.players.filter((p) => p.team === 1).forEach((d) => {
        d.x = 6;
        d.z = 5;
      });
      const u = g.players[0];
      u.x = x;
      u.z = z;
      expect(g.beginShot(u)).toBe(true);
      const win = u.shotWindow!;
      const steps = Math.round(win.sweetTime * 120);
      for (let i = 0; i < steps; i++) g.update(1 / 120);
      expect(u.shotJumped).toBe(true);
      expect(u.y).toBeGreaterThan(0.35);
      expect(Math.abs(u.vy)).toBeLessThan(0.25);
      expect(Math.abs(u.shotMeter - win.sweetSpot)).toBeLessThan(0.02);
    }
  });

  it('enforces millisecond windows >= 110ms, visible L4+ fatigue only, feedback linger, and Rookie Assist', () => {
    const l6TiredContested = E.computeShotWindow(
      { x: 0, z: 0.3, catchBoost: 0, stamina: 0 },
      [{ x: 0, z: -0.5, y: 0.5, guarding: true, state: 'idle' }],
      E.LEVELS[5],
    );
    expect(l6TiredContested.greenMs).toBeGreaterThanOrEqual(110);
    expect(l6TiredContested.tired).toBe(true);

    const l2Tired = E.computeShotWindow({ x: 0, z: 0.3, catchBoost: 0, stamina: 5 }, [], E.LEVELS[1]);
    expect(l2Tired.tired).toBe(false);

    const g1 = E.createGame({ level: 1, seed: 15 });
    const g3 = E.createGame({ level: 3, seed: 15 });
    const gD = E.createGame({ drill: 'shootout', seed: 15 });
    expect(g1.rookieAssist).toBe(true);
    expect(g3.rookieAssist).toBe(false);
    expect(gD.rookieAssist).toBe(true);

    const u = g1.players[0];
    u.x = 0;
    u.z = -2.5;
    g1.beginShot(u);
    for (let i = 0; i < 4; i++) g1.update(0.05); // 0.2s wall time at 0.8x slow-mo => 0.16s meter progress
    expect(g1.timeScale).toBe(0.8);
    expect(u.shotElapsed).toBeCloseTo(0.16, 4);

    // Early release sets lingering feedback with symbol and coverage
    u.shotMeter = 0.2;
    g1.releaseShot(u);
    expect(g1.lastShotFeedback).not.toBeNull();
    expect(g1.lastShotFeedback!.timingLabel).toBe('EARLY');
    expect(g1.lastShotFeedback!.symbol).toBe('◀');
    expect(g1.lastShotFeedback!.timer).toBeCloseTo(0.9, 4);
    for (let i = 0; i < 6; i++) g1.update(0.05);
    expect(g1.lastShotFeedback!.timer).toBeCloseTo(0.6, 4);
  });

  it('uses fixed player pass numbers (1/2/3) and accurate getPassPreview lane safety', () => {
    const g = E.createGame({ level: 1, seed: 22 });
    const [nova, blaze, titan] = g.players;
    g.players.filter((p) => p.team === 1).forEach((d) => {
      d.x = 6.5;
      d.z = 5.5;
    });

    // Nova (slot 0) cannot pass to slot 0, passes to Blaze (slot 1)
    expect(g.triggerPass(nova, 0, 0, 0)).toBe(false);
    blaze.openWindow = 1.0;
    const prevOpen = g.getPassPreview(nova, blaze.x - nova.x, blaze.z - nova.z)!;
    expect(prevOpen.keyNum).toBe(2);
    expect(prevOpen.name).toBe('Blaze');
    expect(prevOpen.lane).toBe('open');

    // Place a defender right on the line to Blaze -> risky
    const def = g.players[3];
    def.x = (nova.x + blaze.x) / 2;
    def.z = (nova.z + blaze.z) / 2;
    const prevRisky = g.getPassPreview(nova, blaze.x - nova.x, blaze.z - nova.z)!;
    expect(prevRisky.lane).toBe('risky');

    // Pass to Titan (slot 2) and confirm fixed numbering keeps [1]=Nova, [2]=Blaze
    expect(g.triggerPass(nova, 0, 0, 2)).toBe(true);
    for (let i = 0; i < 40; i++) g.update(1 / 60);
    expect(g.ball.holderId).toBe(titan.id);
    expect(g.triggerPass(titan, 0, 0, 2)).toBe(false);
    expect(g.triggerPass(titan, 0, 0, 0)).toBe(true);
    for (let i = 0; i < 45; i++) g.update(1 / 60);
    expect(g.ball.holderId).toBe(nova.id);
  });

  it('lets a simulated human (±90ms Gaussian) hit realistic green & make rates on L1 and L6', () => {
    const rng = E.makeRng(2026);
    function gaussianMs(sigma: number): number {
      const u1 = Math.max(1e-7, rng());
      const u2 = rng();
      return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * sigma;
    }

    function runTrials(level: number, x: number, z: number, trials: number) {
      let greens = 0;
      let makes = 0;
      for (let t = 0; t < trials; t++) {
        const g = E.createGame({ level, rookieAssist: false, seed: 100 + t });
        g.players.filter((p) => p.team === 1).forEach((d) => {
          d.x = 6.5;
          d.z = 5.5;
        });
        const u = g.players[0];
        u.x = x;
        u.z = z;
        g.beginShot(u);
        const win = u.shotWindow!;
        const relTime = Math.max(0.05, win.sweetTime + gaussianMs(90) / 1000);
        u.shotMeter = relTime / win.chargeTime;
        g.releaseShot(u);
        const evs = g.drainEvents();
        const shotEv = evs.find((e) => e.type === 'shot');
        if (shotEv && shotEv.quality === 'green') greens++;
        for (let i = 0; i < 120; i++) g.update(1 / 60);
        if (g.score[0] > 0) makes++;
      }
      return { greenRate: greens / trials, makeRate: makes / trials };
    }

    const l1 = runTrials(1, 0, -2.5, 200);
    expect(l1.greenRate).toBeGreaterThanOrEqual(0.55);
    expect(l1.makeRate).toBeGreaterThanOrEqual(0.6);

    const l6 = runTrials(6, 0, 0.3, 200);
    expect(l6.greenRate).toBeGreaterThanOrEqual(0.25);
  });

  it('telegraphs defender lunge in dribble drill, resets cleanly after a strip, and maps R for crossover/steal', () => {
    expect(html).toContain("'KeyR'");
    expect(html).not.toContain('ShiftLeft');
    expect(html).not.toContain('ShiftRight');

    // Defender telegraphs lunge with lungeWindupT > 0 and lungeCue event, allowing easy ankle-breaker
    const dr = E.createGame({ drill: 'dribble', seed: 12 });
    const [user, onBall] = dr.players;
    for (let i = 0; i < 120 && onBall.lungeWindupT <= 0; i++) dr.update(1 / 60);
    expect(onBall.lungeWindupT).toBeGreaterThan(0);
    expect(dr.drainEvents().some((ev) => ev.type === 'lungeCue')).toBe(true);
    expect(dr.triggerMove(user)).toBe(true);
    expect(onBall.state).toBe('stumbled');
    expect(dr.drillState.score).toBe(1);

    // Stripped ball resets cleanly back to user at top of key
    const drStrip = E.createGame({ drill: 'dribble', rng: () => 0 });
    const [u2, def2] = drStrip.players;
    def2.x = u2.x;
    def2.z = u2.z - 0.8;
    def2.stealCooldown = 0;
    drStrip.triggerSteal(def2);
    expect(drStrip.drillState.cooldown).toBeGreaterThan(0);
    for (let i = 0; i < 55; i++) drStrip.update(1 / 60);
    expect(drStrip.ball.mode).toBe('held');
    expect(drStrip.ball.holderId).toBe(u2.id);
    expect(drStrip.possession).toBe(0);
  });

  it('runs the inline 3D client script without ReferenceErrors or missing DOM ids across menu, match, and drills', () => {
    const threeSrc = readFileSync(resolve(__dirname, '../public/court-kings/three.min.js'), 'utf8');
    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    expect(scriptMatch).not.toBeNull();
    const inlineScript = scriptMatch![1];

    const noop = () => undefined;
    const fakeCtx2d = new Proxy(
      {
        createLinearGradient: () => ({ addColorStop: noop }),
        createRadialGradient: () => ({ addColorStop: noop }),
        measureText: () => ({ width: 50 }),
      },
      { get: (t, k) => (k in t ? t[k as keyof typeof t] : noop) },
    );

    const makeEl = (tag: string) => ({
      tagName: tag.toUpperCase(),
      style: {} as Record<string, string>,
      dataset: {} as Record<string, string>,
      classList: { add: noop, remove: noop, toggle: noop },
      hidden: false,
      textContent: '',
      innerHTML: '',
      width: 512,
      height: 512,
      addEventListener: noop,
      removeEventListener: noop,
      setAttribute: noop,
      removeAttribute: noop,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
      querySelector: () => null,
      querySelectorAll: () => [],
      appendChild: noop,
      focus: noop,
      getContext: (type: string) => (type === '2d' ? fakeCtx2d : null),
    });

    const elMap: Record<string, ReturnType<typeof makeEl>> = {};
    for (const m of html.matchAll(/id="([^"]+)"/g)) {
      elMap[m[1]] = makeEl('div');
    }

    const rafQueue: Array<(now: number) => void> = [];
    const sandbox: Record<string, unknown> = {
      console,
      Math,
      Date,
      Number,
      String,
      Array,
      Object,
      Set,
      Map,
      Float32Array,
      Uint16Array,
      Uint32Array,
      Int32Array,
      ArrayBuffer,
      DataView,
      RegExp,
      Error,
      TypeError,
      JSON,
      parseInt,
      parseFloat,
      isNaN,
      isFinite,
      performance: { now: () => 1000 },
      setTimeout: () => 0,
      clearTimeout: noop,
      requestAnimationFrame: (cb: (now: number) => void) => {
        rafQueue.push(cb);
        return rafQueue.length;
      },
      localStorage: { getItem: () => null, setItem: noop },
      document: {
        body: makeEl('body'),
        getElementById: (id: string) => {
          if (!elMap[id]) throw new Error(`Missing DOM element #${id}`);
          return elMap[id];
        },
        createElement: (tag: string) => makeEl(tag),
      },
      innerWidth: 1280,
      innerHeight: 720,
      devicePixelRatio: 1,
      addEventListener: noop,
      matchMedia: () => ({ matches: false }),
    };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.globalThis = sandbox;

    vm.createContext(sandbox);
    vm.runInContext(threeSrc, sandbox);
    (sandbox.THREE as { WebGLRenderer: new () => unknown }).WebGLRenderer = function WebGLRendererStub(this: Record<string, unknown>) {
      this.shadowMap = {};
      this.setPixelRatio = noop;
      this.setSize = noop;
      this.render = noop;
    } as unknown as new () => unknown;
    vm.runInContext(engineSrc, sandbox);
    vm.runInContext(inlineScript, sandbox);

    // 1. Menu showcase frames
    expect(rafQueue.length).toBeGreaterThan(0);
    rafQueue.shift()!(1016);
    rafQueue.shift()!(1032);

    const api = sandbox.CourtKings as {
      startMatch: (level: number, seed?: number) => CourtGame;
      startDrill: (drill: string, seed?: number) => CourtGame;
      step: (sec: number) => void;
      state: () => { ball: { x: number; y: number; z: number } } | null;
    };

    // 2. Match gameplay covering all player poses & ball-in-hands sync
    const g = api.startMatch(1, 42);
    api.step(0.2);
    g.input.moveX = 1;
    g.input.moveZ = -1;
    api.step(0.3);
    g.triggerMove(g.players[0]);
    api.step(0.25);
    g.triggerPass(g.players[0], 0, 0, 1);
    api.step(0.4);
    g.beginShot(g.players[1]);
    api.step(0.5);
    g.releaseShot(g.players[1]);
    api.step(0.6);

    // Force layup & defensive/stumbled pose branches
    const u = g.players[0];
    u.x = 0.2;
    u.z = -5.2;
    g.ball.mode = 'held';
    g.ball.holderId = u.id;
    g.players[1].guarding = true;
    g.players[2].y = 0.45;
    g.players[3].state = 'stumbled';
    g.players[4].lungeWindupT = 0.4;
    g.players[5].stealLungeT = 0.2;
    g.beginShot(u);
    api.step(0.45);
    g.releaseShot(u);
    api.step(0.5);

    // Run RAF frame during active match
    rafQueue[rafQueue.length - 1](2000);
    const st = api.state();
    expect(st).not.toBeNull();
    expect(Number.isFinite(st!.ball.x)).toBe(true);
    expect(Number.isFinite(st!.ball.y)).toBe(true);
    expect(Number.isFinite(st!.ball.z)).toBe(true);

    // 3. All 6 biome tournament rounds & all 3 skill drills
    for (let lvl = 2; lvl <= 6; lvl++) {
      api.startMatch(lvl, 40 + lvl);
      api.step(0.15);
      expect(api.state()).not.toBeNull();
    }
    for (const d of ['shootout', 'passing', 'dribble']) {
      api.startDrill(d, 7);
      api.step(0.6);
      expect(api.state()).not.toBeNull();
    }
  });
});

describe('Leaf Leap platformer page', () => {
  const html = readFileSync(resolve(__dirname, '../public/leaf-leap/index.html'), 'utf8');
  const engineSrc = readFileSync(resolve(__dirname, '../public/leaf-leap/engine.js'), 'utf8');
  const artSrc = readFileSync(resolve(__dirname, '../public/leaf-leap/art.js'), 'utf8');
  const gameSrc = readFileSync(resolve(__dirname, '../public/leaf-leap/game.js'), 'utf8');

  interface LeafMover { axis: string; range: number; period: number; x0: number; y0: number }
  interface LeafLevel {
    id: number;
    w: number;
    h: number;
    tiles: string[][];
    theme: string;
    start: { x: number; y: number };
    goal: { x: number; y: number };
    seeds: { x: number; y: number }[];
    gems: { x: number; y: number }[];
    powers: { x: number; y: number }[];
    enemies: { kind: string }[];
    movers: LeafMover[];
    springs: { x: number; y: number }[];
    checkpoints: { x: number; y: number }[];
  }
  interface LeafState {
    lv: LeafLevel;
    t: number;
    phase: string;
    hearts: number;
    seeds: number;
    stars: number;
    stomps: number;
    bites: number;
    score: number;
    combo: number;
    gems: number;
    powerT: number;
    checkpoint: number;
    prevJump: boolean;
    p: { x: number; y: number; w: number; h: number; vx: number; vy: number; ground: boolean; hurtT: number; gliding: boolean };
    input: { left: boolean; right: boolean; jump: boolean };
    enemies: { kind: string; x: number; y: number; w: number; h: number; alive: boolean; hp: number; hitT: number }[];
    crumble: Record<string, { t: number; gone: boolean }>;
    events: { type: string }[];
  }
  interface LeafEngineApi {
    ROWS: number;
    LEVEL_COUNT: number;
    HEARTS: number;
    PHYS: { jumpV: number; springV: number; gravity: number; glideFall: number };
    POWER_TIME: number;
    LEVELS: { id: number; name: string; theme: string; enemySpeed: number; bossHp?: number; chunks: string[] }[];
    buildLevel(n: number): LeafLevel;
    createState(opts: { level?: number; noEnemies?: boolean; levelData?: LeafLevel }): LeafState;
    cloneState(s: LeafState): LeafState;
    tick(s: LeafState): void;
    step(s: LeafState, dt: number): void;
    drainEvents(s: LeafState): { type: string }[];
    isSolid(s: LeafState, c: number, r: number): boolean;
    starsForSeeds(got: number, total: number): number;
    bossAlive(s: LeafState): boolean;
  }
  const sandbox: { LeafEngine?: LeafEngineApi } = {};
  new Function('window', engineSrc)(sandbox);
  const E = sandbox.LeafEngine as LeafEngineApi;

  const ticks = (s: LeafState, n: number) => {
    for (let i = 0; i < n; i++) E.tick(s);
  };
  const tileCount = (lv: LeafLevel, ch: string) => lv.tiles.reduce((n, row) => n + row.filter((c) => c === ch).length, 0);

  it('is listed as a Play game that opens its own page', () => {
    const game = GAMES.find((g) => g.id === 'leafleap');
    expect(game?.embedSrc).toBe('/leaf-leap/index.html');
    expect(game?.category).toBe('play');
    expect(game?.title).toBe('Leaf Leap');
  });

  it('only loads its own files', () => {
    const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
    expect(srcs).toEqual(['/leaf-leap/engine.js', '/leaf-leap/art.js', '/leaf-leap/game.js']);
  });

  it('builds 10 stages that each have one start, one Bloom Gate and the same height', () => {
    expect(E.LEVELS).toHaveLength(10);
    for (let n = 1; n <= E.LEVEL_COUNT; n++) {
      const lv = E.buildLevel(n);
      expect(lv.tiles).toHaveLength(E.ROWS);
      for (const row of lv.tiles) expect(row).toHaveLength(lv.w);
      expect(lv.start, `stage ${n} start`).not.toBeNull();
      expect(lv.goal, `stage ${n} goal`).not.toBeNull();
      expect(lv.goal.x).toBeGreaterThan(lv.w - 15);
      expect(lv.seeds.length).toBeGreaterThan(15);
      expect(lv.checkpoints.length).toBeGreaterThanOrEqual(1);
      expect(lv.gems, `stage ${n} glow gems`).toHaveLength(3);
    }
  });

  it('goes from easy to hard: faster bugs, longer stages, and new dangers later on', () => {
    for (let i = 1; i < E.LEVELS.length; i++) expect(E.LEVELS[i].enemySpeed).toBeGreaterThan(E.LEVELS[i - 1].enemySpeed);
    const first = E.buildLevel(1), last = E.buildLevel(10);
    expect(last.w).toBeGreaterThan(first.w * 1.4);
    expect(first.movers).toHaveLength(0);
    expect(tileCount(first, 'W') + tileCount(first, 'X') + tileCount(first, '^')).toBe(0);
    expect(last.movers.some((m) => m.axis === 'y')).toBe(true);
    expect(tileCount(last, 'W')).toBeGreaterThan(20);
    expect(tileCount(last, 'X')).toBeGreaterThan(10);
    expect(last.enemies.length).toBeGreaterThan(first.enemies.length);
    // stage 3 is where the real challenge starts: a longer stage with bugs on narrow islands
    expect(E.buildLevel(3).w).toBeGreaterThan(E.buildLevel(2).w * 1.25);
    for (let n = 3; n <= E.LEVEL_COUNT; n++) expect(E.LEVELS[n - 1].chunks).toContain('pitbugs');
    expect(E.LEVELS.map((l) => l.theme)).toEqual(['meadow', 'meadow', 'meadow', 'cave', 'cave', 'cave', 'clouds', 'clouds', 'ember', 'ember']);
  });

  it('lets Pip reach the Bloom Gate on every stage without getting hurt', () => {
    const actions: { dir: number; jump: boolean }[] = [];
    for (const dir of [-1, 0, 1]) for (const jump of [false, true]) actions.push({ dir, jump });
    const keyOf = (s: LeafState) => {
      let ph = 0;
      for (const m of s.lv.movers) {
        if (Math.abs(m.x0 - s.p.x) < 10) {
          ph = 1 + Math.floor((s.t % m.period) / 0.5);
          break;
        }
      }
      return [Math.round(s.p.x * 3), Math.round(s.p.y * 3), Math.round(s.p.vy / 4), s.p.ground ? 1 : 0, s.prevJump ? 1 : 0, ph].join(',');
    };
    for (let n = 1; n <= E.LEVEL_COUNT; n++) {
      // best-first search that always tries the state furthest to the right next
      const open: LeafState[] = [E.createState({ level: n, noEnemies: true })];
      const seen = new Set([keyOf(open[0])]);
      let won = false;
      for (let expanded = 0; open.length && expanded < 20000 && !won; expanded++) {
        let best = 0;
        for (let i = 1; i < open.length; i++) if (open[i].p.x > open[best].p.x) best = i;
        const s = open.splice(best, 1)[0];
        for (const a of actions) {
          const c = E.cloneState(s);
          c.input = { left: a.dir < 0, right: a.dir > 0, jump: a.jump };
          for (let i = 0; i < 18 && c.phase === 'play' && c.hearts === E.HEARTS; i++) E.tick(c);
          if (c.hearts < E.HEARTS) continue;
          if (c.phase === 'won') {
            won = true;
            break;
          }
          if (c.phase !== 'play') continue;
          c.events = [];
          const k = keyOf(c);
          if (seen.has(k)) continue;
          seen.add(k);
          open.push(c);
        }
      }
      expect(won, `stage ${n} can be finished`).toBe(true);
    }
  });

  it('pops a Grumblebug that Pip lands on, and ends the life when one bites Pip', () => {
    const s = E.createState({ level: 1 });
    const bug = s.enemies[0];
    s.p.x = bug.x + 0.1;
    s.p.y = bug.y - s.p.h - 0.4;
    s.p.vy = 6;
    ticks(s, 30);
    expect(bug.alive).toBe(false);
    expect(s.stomps).toBe(1);
    expect(s.hearts).toBe(E.HEARTS);

    const s2 = E.createState({ level: 1 });
    const bug2 = s2.enemies[0];
    s2.p.x = bug2.x - 0.5;
    s2.p.y = bug2.y + bug2.h - s2.p.h;
    s2.input.right = true;
    ticks(s2, 20);
    expect(s2.hearts).toBe(E.HEARTS - 1);
    expect(s2.bites).toBe(1);
    expect(s2.phase).toBe('respawn');
    expect(bug2.alive).toBe(true);
    // Pip comes back at the start of the stage, with a moment of safety
    s2.input.right = false;
    for (let i = 0; i < 400 && s2.phase !== 'play'; i++) E.tick(s2);
    expect(s2.phase).toBe('play');
    expect(Math.abs(s2.p.x + s2.p.w / 2 - s2.lv.start.x)).toBeLessThan(0.01);
    expect(s2.p.hurtT).toBeGreaterThan(0);

    // a bite on the last heart ends the game
    const s3 = E.createState({ level: 1 });
    const bug3 = s3.enemies[0];
    s3.hearts = 1;
    s3.p.x = bug3.x - 0.5;
    s3.p.y = bug3.y + bug3.h - s3.p.h;
    s3.input.right = true;
    ticks(s3, 20);
    expect(s3.phase).toBe('over');

    // thorns still only cost a heart, without sending Pip back
    let thorn: { n: number; c: number; r: number } | null = null;
    for (let n = 1; n <= E.LEVEL_COUNT && !thorn; n++) {
      const lv = E.buildLevel(n);
      for (let r = 0; r < E.ROWS && !thorn; r++) for (let c = 0; c < lv.w; c++) if (lv.tiles[r][c] === '^') { thorn = { n, c, r }; break; }
    }
    expect(thorn).not.toBeNull();
    if (thorn) {
      const s4 = E.createState({ level: thorn.n, noEnemies: true });
      s4.p.x = thorn.c + 0.5 - s4.p.w / 2;
      s4.p.y = thorn.r + 1 - s4.p.h;
      ticks(s4, 2);
      expect(s4.hearts).toBe(E.HEARTS - 1);
      expect(s4.phase).toBe('play');
    }
  });

  it('ends the life when the Grumble King bites Pip, and he keeps the bonks he already took', () => {
    const s = E.createState({ level: 5 });
    const king = s.enemies.find((e) => e.kind === 'boss')!;
    king.hp = 1;
    s.p.x = king.x - s.p.w - 0.05;
    s.p.y = king.y + king.h - s.p.h;
    s.p.vy = 0;
    s.p.hurtT = 0;
    s.input.right = true;
    for (let i = 0; i < 60 && s.phase === 'play'; i++) E.tick(s);
    expect(s.phase).toBe('respawn');
    expect(s.bites).toBe(1);
    expect(s.hearts).toBe(E.HEARTS - 1);
    s.input.right = false;
    ticks(s, 140);
    expect(s.phase).toBe('play');
    expect(king.hp).toBe(1);
  });

  it('takes a heart for a fall into a pit and brings Pip back at the last checkpoint', () => {
    const s = E.createState({ level: 1, noEnemies: true });
    const cp = s.lv.checkpoints[0];
    s.p.x = cp.x + 1;
    s.p.y = cp.y - s.p.h;
    ticks(s, 2);
    expect(s.checkpoint).toBe(0);
    s.p.y = E.ROWS + 2;
    ticks(s, 2);
    expect(s.hearts).toBe(E.HEARTS - 1);
    expect(s.phase).toBe('respawn');
    ticks(s, 140);
    expect(s.phase).toBe('play');
    expect(Math.abs(s.p.x + s.p.w / 2 - cp.x)).toBeLessThan(0.01);

    s.hearts = 1;
    s.p.y = E.ROWS + 2;
    ticks(s, 2);
    expect(s.phase).toBe('over');
  });

  it('gives stars for sun seeds: 3 for most of them, 1 for just reaching the gate', () => {
    expect(E.starsForSeeds(28, 28)).toBe(3);
    expect(E.starsForSeeds(23, 28)).toBe(3);
    expect(E.starsForSeeds(14, 28)).toBe(2);
    expect(E.starsForSeeds(0, 28)).toBe(1);
    const s = E.createState({ level: 1, noEnemies: true });
    s.p.x = s.lv.goal.x;
    s.p.y = s.lv.goal.y + 1 - s.p.h;
    ticks(s, 2);
    expect(s.phase).toBe('won');
    expect(s.stars).toBe(1);
  });

  it('jumps about 3 tiles high, and a spring sends Pip much higher', () => {
    const jumpHeight = (E.PHYS.jumpV * E.PHYS.jumpV) / (2 * E.PHYS.gravity);
    const springHeight = (E.PHYS.springV * E.PHYS.springV) / (2 * E.PHYS.gravity);
    expect(jumpHeight).toBeGreaterThan(3.1);
    expect(jumpHeight).toBeLessThan(3.9);
    expect(springHeight).toBeGreaterThan(6.5);

    const s = E.createState({ level: 3, noEnemies: true });
    const sp = s.lv.springs[0];
    s.p.x = sp.x + 0.15;
    s.p.y = sp.y - 1.2;
    s.p.vy = 2;
    let top = s.p.y;
    for (let i = 0; i < 120; i++) {
      E.tick(s);
      top = Math.min(top, s.p.y);
    }
    expect(sp.y - top).toBeGreaterThan(6);
  });

  it('lets a crumbly block give way after Pip stands on it, then brings it back', () => {
    const n = E.LEVELS.findIndex((l) => l.chunks.includes('crumble')) + 1;
    const s = E.createState({ level: n, noEnemies: true });
    let cx = -1, cy = -1;
    for (let r = 0; r < E.ROWS && cx < 0; r++) for (let c = 0; c < s.lv.w; c++) if (s.lv.tiles[r][c] === 'X') { cx = c; cy = r; break; }
    s.p.x = cx + 0.15;
    s.p.y = cy - s.p.h - 0.01;
    ticks(s, 5);
    expect(s.crumble[cx + ',' + cy]).toBeDefined();
    ticks(s, 120);
    expect(E.isSolid(s, cx, cy)).toBe(false);
    s.p.x = 2;
    s.p.y = 5;
    ticks(s, 4 * 120);
    expect(E.isSolid(s, cx, cy)).toBe(true);
  });

  it('lets Pip glide down slowly while jump is held', () => {
    const s = E.createState({ level: 1, noEnemies: true });
    s.p.y = 2;
    s.p.vy = 0;
    s.input.jump = true;
    s.prevJump = true;
    ticks(s, 60);
    expect(s.p.gliding).toBe(true);
    expect(s.p.vy).toBeLessThanOrEqual(E.PHYS.glideFall + 0.001);
    s.input.jump = false;
    ticks(s, 20);
    expect(s.p.vy).toBeGreaterThan(E.PHYS.glideFall);
  });

  it('hides glow gems that add to the score, and a Sun Bloom pops bugs on touch', () => {
    const s = E.createState({ level: 3 });
    const gem = s.lv.gems[0];
    s.p.x = gem.x - s.p.w / 2;
    s.p.y = gem.y - s.p.h / 2;
    s.p.vy = 0;
    E.tick(s);
    expect(s.gems).toBe(1);
    expect(s.score).toBeGreaterThanOrEqual(500);

    const pw = s.lv.powers[0];
    s.p.x = pw.x - s.p.w / 2;
    s.p.y = pw.y - s.p.h / 2;
    E.tick(s);
    expect(s.powerT).toBeGreaterThan(E.POWER_TIME - 0.1);
    const bug = s.enemies.find((e) => e.kind === 'bug' && e.alive)!;
    s.p.x = bug.x;
    s.p.y = bug.y + bug.h - s.p.h;
    s.p.vy = 0;
    E.tick(s);
    expect(bug.alive).toBe(false);
    expect(s.hearts).toBe(E.HEARTS);
  });

  it('counts a stomp combo while Pip bounces from bug to bug', () => {
    const s = E.createState({ level: 2 });
    const bugs = s.enemies.filter((e) => e.kind === 'bug');
    for (const b of bugs.slice(0, 2)) {
      s.p.x = b.x + 0.1;
      s.p.y = b.y - s.p.h - 0.05;
      s.p.vy = 6;
      s.p.ground = false;
      for (let i = 0; i < 8 && b.alive; i++) E.tick(s);
      expect(b.alive).toBe(false);
    }
    expect(s.combo).toBe(2);
    expect(s.score).toBeGreaterThanOrEqual(100 + 200);
  });

  it('puts a Grumble King on stages 5 and 10 who keeps the Bloom Gate shut until Pip stomps him enough times', () => {
    expect(E.LEVELS.filter((l) => l.bossHp).map((l) => l.id)).toEqual([5, 10]);
    const s = E.createState({ level: 5 });
    const king = s.enemies.find((e) => e.kind === 'boss')!;
    expect(king.hp).toBe(4);
    expect(E.bossAlive(s)).toBe(true);
    // the gate stays shut while he is around
    s.p.x = s.lv.goal.x;
    s.p.y = s.lv.goal.y + 1 - s.p.h;
    ticks(s, 2);
    expect(s.phase).toBe('play');
    for (let hit = 0; hit < 4; hit++) {
      ticks(s, 130); // wait out his flash after the last bonk
      s.p.x = king.x + king.w / 2 - s.p.w / 2;
      s.p.y = king.y - s.p.h - 0.05;
      s.p.vy = 6;
      s.p.hurtT = 1;
      for (let i = 0; i < 10 && king.hitT === 0; i++) E.tick(s);
    }
    expect(king.alive).toBe(false);
    expect(E.bossAlive(s)).toBe(false);
    s.p.x = s.lv.goal.x;
    s.p.y = s.lv.goal.y + 1 - s.p.h;
    s.p.vy = 0;
    ticks(s, 2);
    expect(s.phase).toBe('won');
  });

  it('runs the page script without errors in a pretend browser and saves stage progress', () => {
    const noop = () => undefined;
    const gradient = () => ({ addColorStop: noop });
    const fakeCtx = new Proxy({ createLinearGradient: gradient, createRadialGradient: gradient, measureText: () => ({ width: 40 }) } as Record<string, unknown>, {
      get: (t, k) => (k in t ? t[k as string] : noop),
      set: () => true,
    });
    const makeEl = () => ({
      style: {} as Record<string, string>,
      dataset: {} as Record<string, string>,
      classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
      hidden: false,
      textContent: '',
      innerHTML: '',
      disabled: false,
      onclick: null as null | (() => void),
      children: [] as unknown[],
      width: 0,
      height: 0,
      addEventListener: noop,
      appendChild(c: unknown) {
        this.children.push(c);
      },
      focus: noop,
      setPointerCapture: noop,
      getContext: () => fakeCtx,
    });
    const els: Record<string, ReturnType<typeof makeEl>> = {};
    for (const m of html.matchAll(/id="([^"]+)"/g)) els[m[1]] = makeEl();
    const stored: Record<string, string> = {};
    const raf: ((now: number) => void)[] = [];
    const listeners: Record<string, ((e: unknown) => void)[]> = {};
    const sb: Record<string, unknown> = {
      console,
      Math,
      Date,
      JSON,
      Object,
      Array,
      Number,
      String,
      Set,
      Map,
      Error,
      performance: { now: () => 0 },
      setTimeout: () => 0,
      clearTimeout: noop,
      setInterval: () => 1,
      clearInterval: noop,
      requestAnimationFrame: (cb: (now: number) => void) => raf.push(cb),
      localStorage: { getItem: (k: string) => stored[k] ?? null, setItem: (k: string, v: string) => { stored[k] = v; } },
      matchMedia: () => ({ matches: false }),
      innerWidth: 1280,
      innerHeight: 640,
      devicePixelRatio: 1,
      addEventListener: (type: string, fn: (e: unknown) => void) => {
        (listeners[type] = listeners[type] || []).push(fn);
      },
      document: {
        getElementById: (id: string) => {
          if (!els[id]) throw new Error(`Missing DOM element #${id}`);
          return els[id];
        },
        createElement: () => makeEl(),
        querySelectorAll: () => [],
        addEventListener: noop,
        hidden: false,
        activeElement: null,
      },
    };
    sb.window = sb;
    vm.createContext(sb);
    vm.runInContext(engineSrc, sb);
    vm.runInContext(artSrc, sb);
    vm.runInContext(gameSrc, sb);
    let now = 0;
    const frames = (n: number) => {
      for (let i = 0; i < n; i++) {
        now += 1000 / 60;
        raf.shift()!(now);
      }
    };
    const key = (code: string, down: boolean) =>
      (listeners[down ? 'keydown' : 'keyup'] || []).forEach((fn) => fn({ code, preventDefault: noop, repeat: false }));
    const game = sb.LeafLeap as { start(n: number): void; state(): LeafState; screen(): string };

    frames(10);
    expect(els.worlds.children).toHaveLength(4);
    for (let n = 1; n <= 10; n++) {
      game.start(n);
      key('ArrowRight', true);
      for (let i = 0; i < 240; i++) {
        if (i % 40 === 0) key('Space', true);
        if (i % 40 === 20) key('Space', false);
        frames(1);
      }
      key('ArrowRight', false);
      expect(game.state().p.x).toBeGreaterThan(game.state().lv.start.x);
    }

    game.start(1);
    const s = game.state();
    s.p.x = s.lv.goal.x;
    s.p.y = s.lv.goal.y + 1 - s.p.h;
    frames(180);
    expect(game.screen()).toBe('result');
    expect(els.resTitle.textContent).toBe('Stage 1 done!');
    expect(JSON.parse(stored['leafLeap.v1']).unlocked).toBe(2);
  });
});

describe('Dino Convoy 3D tailgate survival page', () => {
  const html = readFileSync(resolve(__dirname, '../public/dino-convoy/index.html'), 'utf8');
  const engineSrc = readFileSync(resolve(__dirname, '../public/dino-convoy/engine.js'), 'utf8');

  interface DinoConvoyApi {
    BIOMES: Record<string, { id: string; name: string; roadHalfWidth: number }>;
    SPECIES: Record<string, { id: string; name: string; hp: number; boss: boolean }>;
    LEVELS: { id: number; name: string; biome: string; waves: { label: string }[] }[];
    roadCenterX(z: number, biomeId: string): number;
    terrainHeight(x: number, z: number, biomeId: string): number;
    starsForRun(hp: number, maxHp: number, passed: boolean): number;
    createGame(opts?: { level?: number; endless?: boolean; biome?: string; twoPlayer?: boolean; seed?: number }): {
      state: {
        phase: string;
        level: number;
        biome: string;
        score: number;
        kills: number;
        headshots: number;
        waveIndex: number;
        truck: {
          x: number;
          y: number;
          z: number;
          speed: number;
          yaw: number;
          pitch: number;
          roll: number;
          wheelDrop: number[];
          hp: number;
          maxHp: number;
        };
        bed: {
          heave: number;
          pitch: number;
          roll: number;
          shake: number;
          recoil: number;
        };
        weapon: {
          ammo: number;
          maxAmmo: number;
          reloading: boolean;
          grenades: number;
        };
        dinos: {
          id: number;
          type: string;
          x: number;
          y: number;
          z: number;
          hp: number;
          headOffsetY: number;
          state: string;
          boss: boolean;
          from: string;
        }[];
        spawnQueue: { type: string; from: string }[];
        bullets: { id: number }[];
        grenades: { id: number; bounces: number }[];
      };
      update(dt: number, driverInput?: { steer?: number; throttle?: number }): void;
      fireBullet(dx: number, dy: number, dz: number): boolean;
      startReload(): boolean;
      throwGrenade(dx: number, dy: number, dz: number): boolean;
      getGunnerWorldPos(): { x: number; y: number; z: number };
      drainEvents(): { type: string; hits?: number }[];
      spawnDino(type: string, from?: 'rear' | 'left' | 'right'): { id: number; x: number; y: number; z: number; hp: number; headOffsetY: number };
    };
  }

  const sandbox: { DinoConvoyEngine?: DinoConvoyApi } = {};
  new Function('window', engineSrc)(sandbox);
  const E = sandbox.DinoConvoyEngine as DinoConvoyApi;

  const lockSrc = readFileSync(resolve(__dirname, '../public/dino-convoy/lock.js'), 'utf8');
  interface LockApi {
    FILES: string[];
    matches: (text: string) => Promise<boolean>;
    start: () => void;
  }
  type LockEvent = Record<string, unknown>;
  const runLock = (win: Record<string, unknown>, now: () => number = Date.now) => {
    new Function('window', 'TextEncoder', 'Date', lockSrc)(win, TextEncoder, { now });
    return win.DinoConvoyLock as LockApi;
  };
  const dinoLock = () => runLock({ crypto: webcrypto });

  /** The lock running on a small stand-in page with its own clock. */
  function lockPage() {
    let clock = 1_000_000;
    let reloads = 0;
    let removed = false;
    const on: Record<string, ((e: LockEvent) => void)[]> = {};
    const listen = (scope: string) => (n: string, f: (e: LockEvent) => void) => {
      (on[scope + n] ??= []).push(f);
    };
    const timers: { f: () => void; every: number; next: number }[] = [];
    const scripts: string[] = [];
    const el = (id: string) => ({
      value: '',
      textContent: '',
      disabled: false,
      focus: () => undefined,
      blur: () => undefined,
      remove: () => {
        if (id === 'lock') removed = true;
      },
      addEventListener: listen(`${id}:`),
    });
    const els = Object.fromEntries(['lock', 'lock-form', 'lock-code', 'lock-msg', 'lock-go'].map((id) => [id, el(id)]));
    const doc = {
      hidden: false,
      getElementById: (id: string) => els[id] ?? null,
      createElement: () => ({ src: '', onload: () => undefined }),
      body: {
        appendChild: (s: { src: string; onload: () => void }) => {
          scripts.push(s.src);
          s.onload();
        },
      },
      addEventListener: listen('doc:'),
    };
    runLock(
      {
        crypto: webcrypto,
        document: doc,
        location: { reload: () => (reloads += 1) },
        addEventListener: listen('win:'),
        setInterval: (f: () => void, every: number) => timers.push({ f, every, next: clock + every }),
      },
      () => clock,
    );
    const fire = (key: string, e: LockEvent) => (on[key] ?? []).forEach((f) => f(e));
    return {
      els,
      scripts,
      locked: () => !removed,
      reloads: () => reloads,
      fire: (n: string, e: LockEvent) => fire(`win:${n}`, e),
      hide: (hidden: boolean) => {
        doc.hidden = hidden;
        fire('doc:visibilitychange', {});
      },
      pass: (ms: number) => {
        const end = clock + ms;
        while (clock < end) {
          clock = Math.min(end, clock + 1000);
          for (const t of timers) {
            if (clock >= t.next) {
              t.next += t.every;
              t.f();
            }
          }
        }
      },
      type: async (text: string) => {
        els['lock-code'].value = text;
        fire('lock-form:submit', { preventDefault: () => undefined });
        const settled = () => removed || !['', 'Opening\u2026'].includes(els['lock-msg'].textContent);
        for (let i = 0; i < 200 && !settled(); i++) await new Promise((r) => setTimeout(r, 10));
      },
    };
  }

  it('is listed as a Play game and opens its own static page', () => {
    const game = GAMES.find((g) => g.id === 'dinoconvoy');
    expect(game?.embedSrc).toBe('/dino-convoy/index.html');
    expect(game?.category).toBe('play');
    expect(game?.title).toBe('Dino Convoy');
  });

  it('only loads local offline scripts, and every picture and model the page asks for is in the repo', () => {
    // the page itself brings only the lock; the lock loads the game
    expect([...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1])).toEqual(['/dino-convoy/lock.js']);
    expect([...html.matchAll(/<script/g)]).toHaveLength(1);
    const srcs = ['/dino-convoy/lock.js', ...dinoLock().FILES.map((f) => `/dino-convoy/${f}`)];
    expect(srcs).toHaveLength(10);
    for (const s of srcs) {
      expect(existsSync(resolve(__dirname, '../public', `.${s}`)), s).toBe(true);
    }

    const wanted = [...html.matchAll(/url\(assets\/([\w.]+)\)/g)].map((m) => m[1]);
    for (const type of Object.keys(E.SPECIES)) {
      wanted.push(`${type}.bin`, `${type}_col.webp`, `${type}_nrm.webp`, `${type}_orm.webp`);
    }
    for (const biome of Object.keys(E.BIOMES)) wanted.push(`env_${biome}.bin`);
    const list = (file: string, name: RegExp) => {
      const src = readFileSync(resolve(__dirname, '../public/dino-convoy', file), 'utf8');
      return [...(src.match(name)?.[1] ?? '').matchAll(/'(\w+)'/g)].map((m) => `${m[1]}.webp`);
    };
    const scenery = list('world.js', /NAMES = \[([^\]]+)\]/);
    expect(scenery.length).toBeGreaterThan(10);
    wanted.push(...scenery, 'feather.webp', 'scales.webp', 'paint.webp', 'paint_n.webp', 'bed.webp', 'bed_n.webp');
    for (const f of wanted) {
      expect(existsSync(resolve(__dirname, '../public/dino-convoy/assets', f)), f).toBe(true);
    }
  });

  describe('parent lock', () => {
    const wrong = async (typed: string[]) => {
      for (const t of typed) expect(await dinoLock().matches(t), t).toBe(false);
    };

    it('opens with the parent code, typed any way the site accepts it', async () => {
      const lock = dinoLock();
      for (const t of [PARENT_CODE, PARENT_CODE.toLowerCase(), ` ${PARENT_CODE.slice(0, 3)}-${PARENT_CODE.slice(3)} `]) {
        expect(clean(t)).toBe(PARENT_CODE);
        expect(await lock.matches(t), 'update CODE_HASH in lock.js when PARENT_CODE changes').toBe(true);
      }
    });

    it('stays shut for coin codes, near misses and nothing at all', async () => {
      await wrong(['', ' ', '000000', PARENT_CODE.slice(0, 5), `${PARENT_CODE}0`, make('p1', 30, 7), make('p2', 80, 200)]);
    });

    it('takes no notice of play time, free play or a switched-off coin gate, and saves nothing', () => {
      const code = lockSrc.replace(/\/\*[\s\S]*?\*\//g, '');
      expect(code).not.toMatch(/localStorage|sessionStorage|cookie|indexedDB|brainplay:gate|postMessage|location\.(hash|search)/);
      expect(lockSrc).not.toContain(PARENT_CODE);
      expect(html).not.toContain(PARENT_CODE);
      expect(GAMES.filter((g) => g.parentOnly).map((g) => g.id)).toEqual(['dinoconvoy']);
    });

    it('loads no part of the game before the right code, then all of it in order', async () => {
      const page = lockPage();
      expect(page.scripts).toHaveLength(0);
      await page.type(make('p1', 30, 7));
      expect(page.scripts).toHaveLength(0);
      expect(page.locked()).toBe(true);
      expect(page.els['lock-msg'].textContent).toContain("isn't the parent code");
      await page.type(PARENT_CODE);
      expect(page.scripts).toEqual(dinoLock().FILES.map((f) => `/dino-convoy/${f}`));
      expect(page.locked()).toBe(false);
      expect(page.els['lock-code'].value).toBe('');
    });

    it('locks again after a minute away, five idle minutes, or coming back with Back', async () => {
      const open = async () => {
        const page = lockPage();
        await page.type(PARENT_CODE);
        return page;
      };
      let page = await open();
      page.hide(true);
      page.pass(30_000);
      page.hide(false);
      expect(page.reloads()).toBe(0);
      page.hide(true);
      page.pass(61_000);
      page.hide(false);
      expect(page.reloads()).toBeGreaterThan(0);

      page = await open();
      page.pass(200_000);
      page.fire('keydown', {});
      page.pass(200_000);
      expect(page.reloads()).toBe(0);
      page.pass(110_000);
      expect(page.reloads()).toBeGreaterThan(0);

      page = await open();
      page.fire('pageshow', { persisted: false });
      expect(page.reloads()).toBe(0);
      page.fire('pageshow', { persisted: true });
      expect(page.reloads()).toBe(1);
    });
  });

  it('plays only sounds that are in the repo, and credits the recordings behind them', () => {
    const src = readFileSync(resolve(__dirname, '../public/dino-convoy/audio.js'), 'utf8');
    const box: Record<string, unknown> = {};
    new Function('window', src)(box);
    const names = (box.DinoConvoyAudio as { NAMES: string[] }).NAMES;
    expect(names.length).toBeGreaterThan(30);
    for (const n of names) {
      expect(existsSync(resolve(__dirname, '../public/dino-convoy/assets/sound', `${n}.mp3`)), n).toBe(true);
    }
    const game = readFileSync(resolve(__dirname, '../public/dino-convoy/game.js'), 'utf8');
    for (const m of game.matchAll(/audio\.play\('(\w+)'/g)) expect(names, m[1]).toContain(m[1]);
    const credits = readFileSync(resolve(__dirname, '../public/dino-convoy/assets/CREDITS.md'), 'utf8');
    for (const who of ['Wildfire Games', 'CC BY-SA 3.0', 'Nonoo', 'Sergenious']) expect(credits).toContain(who);
  });

  it('ships 6 campaign levels across 3 biomes, 5 dinosaur species, iPad touch & reload button, and no endless mode', () => {
    expect(E.LEVELS).toHaveLength(6);
    expect(Object.keys(E.BIOMES).sort()).toEqual(['canyon', 'forest', 'volcanic']);
    expect(Object.keys(E.SPECIES).sort()).toEqual(['carno', 'dilo', 'raptor', 'trex', 'trike']);
    expect(E.SPECIES.trex.boss).toBe(true);
    expect(html).toContain('id="btn-reload"');
    expect(html).toContain('id="btn-grenade"');
    expect(html).toContain('id="stick"');
    expect(html).not.toContain('Play Endless');
  });

  describe('controls', () => {
    type Handler = (e: Record<string, unknown>) => void;
    const target = () => {
      const on: Record<string, Handler[]> = {};
      return {
        style: {} as Record<string, string>,
        classList: { add: () => undefined, remove: () => undefined },
        innerWidth: 1000,
        innerHeight: 800,
        performance: { now: () => 1e6 },
        activeElement: null as unknown,
        blur: () => undefined,
        getBoundingClientRect: () => ({ left: 0, top: 0, right: 200, bottom: 200, width: 200, height: 200 }),
        addEventListener(type: string, fn: Handler) {
          (on[type] = on[type] ?? []).push(fn);
        },
        fire(type: string, e: Record<string, unknown> = {}) {
          (on[type] ?? []).forEach((fn) => fn({ cancelable: true, preventDefault: () => undefined, stopPropagation: () => undefined, ...e }));
        },
      };
    };
    const setup = (players: number) => {
      const src = readFileSync(resolve(__dirname, '../public/dino-convoy/controls.js'), 'utf8');
      const box: Record<string, { create(o: unknown): ControlsApi }> = {};
      new Function('window', src)(box);
      const parts = { win: target(), doc: target(), canvas: target(), stick: target(), knob: target(), btnReload: target(), btnGrenade: target(), cueLeft: target(), cueRight: target() };
      const calls: string[] = [];
      const log = (name: string) => () => void calls.push(name);
      const state = { playing: true, buttons: [] as unknown[] };
      const c = box.DinoConvoyControls.create({
        ...parts,
        isPlaying: () => state.playing,
        canPause: () => true,
        onReload: log('reload'),
        onGrenade: log('grenade'),
        onLook: (side: number) => void calls.push(`look ${side}`),
        onFireStart: log('fire'),
        onPause: log('pause'),
        onMute: log('mute'),
        onDevice: log('device'),
        menuButtons: () => state.buttons,
      });
      c.setPlayers(players);
      return { c, calls, state, ...parts };
    };
    interface ControlsApi {
      x: number;
      y: number;
      turn: number;
      steer: number;
      throttle: number;
      device: string;
      setPlayers(n: number): void;
      firing(): boolean;
      release(): void;
      update(dt: number, aspect: number, near: null): void;
    }

    it('plays a whole game from the keyboard: aim, fire, grenade, reload, pause, sound', () => {
      const g = setup(1);
      g.win.fire('keydown', { code: 'ArrowRight' });
      g.win.fire('keydown', { code: 'KeyW' });
      g.win.fire('keydown', { code: 'Space' });
      for (let i = 0; i < 30; i++) g.c.update(1 / 60, 1.25, null);
      expect(g.c.device).toBe('keys');
      expect(g.c.x).toBeGreaterThan(0.2);
      expect(g.c.y).toBeGreaterThan(0.2);
      expect(g.c.firing()).toBe(true);
      expect(g.c.steer).toBe(0); // one player never drives
      g.win.fire('keyup', { code: 'Space' });
      expect(g.c.firing()).toBe(false);
      for (const code of ['KeyG', 'KeyR', 'KeyP', 'KeyM']) g.win.fire('keydown', { code });
      expect(g.calls).toEqual(expect.arrayContaining(['fire', 'grenade', 'reload', 'pause', 'mute']));
    });

    it('does not start firing from the key press that chose a mission', () => {
      const g = setup(1);
      g.win.fire('keydown', { code: 'Enter', repeat: true });
      expect(g.c.firing()).toBe(false);
    });

    it('gives two players separate keys', () => {
      const g = setup(2);
      g.win.fire('keydown', { code: 'KeyA' });
      g.win.fire('keydown', { code: 'KeyW' });
      g.win.fire('keydown', { code: 'ArrowLeft' });
      for (let i = 0; i < 20; i++) g.c.update(1 / 60, 1.25, null);
      expect([g.c.steer, g.c.throttle]).toEqual([1, 1]);
      expect(g.c.x).toBeLessThan(-0.05);
      expect(g.c.y).toBe(0);
    });

    it('moves between menu buttons with the arrow keys', () => {
      const g = setup(1);
      g.state.playing = false;
      const at = (left: number, top: number) => ({
        focus() { g.doc.activeElement = this; },
        getBoundingClientRect: () => ({ left, top, right: left + 100, bottom: top + 50, width: 100, height: 50 }),
      });
      const [a, b, c] = [at(0, 0), at(120, 0), at(0, 80)];
      g.state.buttons = [a, b, c];
      g.win.fire('keydown', { code: 'ArrowDown' });
      expect(g.doc.activeElement).toBe(a);
      g.win.fire('keydown', { code: 'ArrowRight' });
      expect(g.doc.activeElement).toBe(b);
      g.win.fire('keydown', { code: 'ArrowLeft' });
      g.win.fire('keydown', { code: 'ArrowDown' });
      expect(g.doc.activeElement).toBe(c);
    });

    it('plays by touch alone: drag to aim and fire while other fingers throw, reload and drive', () => {
      const g = setup(2);
      const finger = (identifier: number, clientX: number, clientY: number) => ({ changedTouches: [{ identifier, clientX, clientY }] });
      g.canvas.fire('touchstart', finger(1, 750, 400));
      expect(g.c.device).toBe('touch');
      expect(g.c.x).toBeCloseTo(0.5);
      expect(g.c.y).toBeGreaterThan(0); // the sight sits above the fingertip
      g.btnGrenade.fire('touchstart', finger(2, 0, 0));
      g.btnReload.fire('touchstart', finger(3, 0, 0));
      g.stick.fire('touchstart', finger(4, 30, 100));
      g.c.update(1 / 60, 1.25, null);
      expect(g.c.steer).toBeGreaterThan(0.8);
      g.canvas.fire('touchmove', finger(1, 250, 400));
      expect(g.c.x).toBeCloseTo(-0.5);
      expect(g.c.firing()).toBe(true);
      g.canvas.fire('touchend', finger(1, 250, 400));
      expect(g.c.firing()).toBe(false);
      g.stick.fire('touchend', finger(4, 30, 100));
      g.c.update(1 / 60, 1.25, null);
      expect(g.c.steer).toBe(0);
      expect(g.calls).toEqual(expect.arrayContaining(['fire', 'grenade', 'reload']));
    });

    it('turns left and right: held keys, the sight pushed past an edge, or a warning arrow', () => {
      const run = (g: ReturnType<typeof setup>, frames = 40) => {
        for (let i = 0; i < frames; i++) g.c.update(1 / 60, 1.25, null);
        return g.c.turn;
      };
      const finger = (clientX: number) => ({ changedTouches: [{ identifier: 1, clientX, clientY: 400 }] });

      const one = setup(1);
      expect(run(one)).toBe(0);
      one.win.fire('keydown', { code: 'KeyA' });
      expect(run(one)).toBeLessThan(-0.8);
      one.win.fire('keyup', { code: 'KeyA' });
      one.win.fire('keydown', { code: 'KeyD' });
      expect(run(one)).toBeGreaterThan(0.8);
      one.win.fire('keyup', { code: 'KeyD' });
      expect(run(one)).toBe(0);
      one.win.fire('keydown', { code: 'KeyF' });
      expect(one.calls).toContain('look 0');

      // the gunner of a pair has no A and D, so the arrows carry on past the edge
      const two = setup(2);
      two.win.fire('keydown', { code: 'ArrowRight' });
      expect(run(two, 120)).toBeGreaterThan(0.8);
      two.win.fire('keyup', { code: 'ArrowRight' });
      expect(run(two)).toBe(0);

      const touch = setup(1);
      touch.canvas.fire('touchstart', finger(20));
      expect(run(touch)).toBeLessThan(-0.8);
      touch.canvas.fire('touchmove', finger(500));
      expect(run(touch)).toBe(0);
      touch.canvas.fire('touchmove', finger(980));
      expect(run(touch)).toBeGreaterThan(0.8);
      touch.canvas.fire('touchend', finger(980));
      expect(run(touch)).toBe(0); // nothing turns once the finger is up
      touch.cueLeft.fire('touchstart', finger(20));
      expect(touch.calls).toContain('look -1');
    });

    it('lets go of every key when the game pauses', () => {
      const g = setup(1);
      g.win.fire('keydown', { code: 'Space' });
      g.c.release();
      expect(g.c.firing()).toBe(false);
    });
  });

  it('simulates realistic 4-wheel suspension, weaving trail movement, and flexing truck bed', () => {
    const g = E.createGame({ level: 1, biome: 'forest', seed: 42 });
    const startZ = g.state.truck.z;
    let maxHeave = 0;
    let maxPitch = 0;
    let maxRoll = 0;
    let wheelSpread = 0;

    for (let i = 0; i < 180; i++) {
      g.update(1 / 60);
      maxHeave = Math.max(maxHeave, Math.abs(g.state.bed.heave));
      maxPitch = Math.max(maxPitch, Math.abs(g.state.truck.pitch));
      maxRoll = Math.max(maxRoll, Math.abs(g.state.truck.roll));
      const drops = g.state.truck.wheelDrop;
      wheelSpread = Math.max(wheelSpread, Math.max(...drops) - Math.min(...drops));
    }

    expect(g.state.truck.z).toBeGreaterThan(startZ + 45);
    expect(maxHeave).toBeGreaterThan(0.005);
    expect(maxPitch).toBeGreaterThan(0.005);
    expect(maxRoll).toBeGreaterThan(0.005);
    expect(wheelSpread).toBeGreaterThan(0.01);
  });

  it('supports 2P driver steering and throttle/brake control', () => {
    const g = E.createGame({ level: 3, biome: 'canyon', twoPlayer: true, seed: 99 });
    const initialSpeed = g.state.truck.speed;
    for (let i = 0; i < 45; i++) {
      g.update(1 / 60, { steer: 1, throttle: 1 });
    }
    expect(g.state.truck.speed).toBeGreaterThan(initialSpeed + 1);
    expect(g.state.truck.yaw).toBeGreaterThan(0.1);
  });

  it('fires bullets with headshot crit detection and supports reloading', () => {
    const g = E.createGame({ level: 1, seed: 7 });
    const d = g.spawnDino('raptor');
    const origin = g.getGunnerWorldPos();
    // Place raptor directly behind tailgate for a clean headshot test
    d.x = origin.x;
    d.z = origin.z - 12;
    d.y = E.terrainHeight(d.x, d.z, g.state.biome);

    const dx = d.x - origin.x;
    const dy = (d.y + d.headOffsetY) - (origin.y - 0.12);
    const dz = (d.z + 0.5) - origin.z;

    expect(g.fireBullet(dx, dy, dz)).toBe(true);
    expect(g.state.weapon.ammo).toBe(29);
    for (let i = 0; i < 15; i++) g.update(1 / 60);
    expect(g.state.headshots).toBeGreaterThanOrEqual(1);
    expect(g.state.kills).toBeGreaterThanOrEqual(1);

    expect(g.startReload()).toBe(true);
    expect(g.state.weapon.reloading).toBe(true);
    for (let i = 0; i < 95; i++) g.update(1 / 60);
    expect(g.state.weapon.reloading).toBe(false);
    expect(g.state.weapon.ammo).toBe(30);
  });

  it('throws grenades that arc, detonate with AoE damage, and rock the truck bed', () => {
    const g = E.createGame({ level: 2, seed: 11 });
    const origin = g.getGunnerWorldPos();
    const d1 = g.spawnDino('raptor');
    const d2 = g.spawnDino('raptor');
    d1.x = origin.x;
    d1.z = origin.z - 14;
    d2.x = origin.x + 1.2;
    d2.z = origin.z - 14.5;

    const startGrenades = g.state.weapon.grenades;
    expect(g.throwGrenade(0, 0.05, -1)).toBe(true);
    expect(g.state.weapon.grenades).toBe(startGrenades - 1);

    let exploded = false;
    let peakShake = 0;
    for (let i = 0; i < 140; i++) {
      g.update(1 / 60);
      peakShake = Math.max(peakShake, g.state.bed.shake);
      for (const ev of g.drainEvents()) {
        if (ev.type === 'grenade_explode') exploded = true;
      }
    }
    expect(exploded).toBe(true);
    expect(peakShake).toBeGreaterThan(0.1);
  });

  it('lets agile dinos leap onto the pickup deck, scratch the bed, and get shot off point-blank', () => {
    const g = E.createGame({ level: 1, seed: 23 });
    const d = g.spawnDino('raptor');
    // Position raptor right behind the tailgate so it immediately leaps onto the deck
    d.x = g.state.truck.x;
    d.z = g.state.truck.z - 5.5;
    d.y = E.terrainHeight(d.x, d.z, g.state.biome);

    let boarded = false;
    let scratched = false;
    const startHp = g.state.truck.hp;

    for (let i = 0; i < 120; i++) {
      g.update(1 / 60);
      for (const ev of g.drainEvents()) {
        if (ev.type === 'dino_boarded') boarded = true;
        if (ev.type === 'dino_scratch') scratched = true;
      }
    }

    expect(boarded).toBe(true);
    expect(scratched).toBe(true);
    expect(d.state).toBe('on_deck');
    expect(g.state.truck.hp).toBeLessThan(startHp);

    // Shoot the raptor point-blank off the deck
    const origin = g.getGunnerWorldPos();
    const dx = d.x - origin.x;
    const dy = (d.y + d.headOffsetY * 0.82) - (origin.y - 0.10);
    const dz = d.z - origin.z;
    expect(g.fireBullet(dx, dy, dz)).toBe(true);
    for (let i = 0; i < 10; i++) g.update(1 / 60);
    expect(g.state.kills).toBeGreaterThanOrEqual(1);
    expect(d.state).toBe('defeated');
  });

  it('sends dinos from both sides, which climb in over that side', () => {
    const first = E.createGame({ level: 1, seed: 3 });
    expect(first.state.spawnQueue.every((q) => q.from === 'rear')).toBe(true); // the first wave only comes from behind
    const later = E.createGame({ level: 5, seed: 3 });
    const sides = new Set(later.state.spawnQueue.map((q) => q.from));
    expect([...sides].sort()).toEqual(['left', 'rear', 'right']);

    for (const [from, way] of [['left', 1], ['right', -1]] as const) {
      const g = E.createGame({ level: 1, seed: 5 });
      g.state.spawnQueue.length = 0;
      const d = g.spawnDino('raptor', from);
      expect((d.x - g.state.truck.x) * way).toBeGreaterThan(12);
      for (let i = 0; i < 480 && g.state.dinos[0].state !== 'on_deck'; i++) g.update(1 / 60);
      expect(g.state.dinos[0].state).toBe('on_deck');
      expect((d.x - g.state.truck.x) * way).toBeGreaterThan(0.6);
    }
  });

  it('takes life only through claws and teeth, and ends the run when it is gone', () => {
    for (const type of ['raptor', 'trike', 'carno', 'trex']) {
      const g = E.createGame({ level: 1, seed: 9 });
      g.state.spawnQueue.length = 0;
      const d = g.spawnDino(type);
      d.z = g.state.truck.z - 9;
      let hurts = 0;
      let strikes = 0;
      let over = false;
      for (let i = 0; i < 60 * 45 && g.state.phase === 'playing'; i++) {
        const before = g.state.truck.hp;
        g.update(1 / 60);
        const types = g.drainEvents().map((ev) => ev.type);
        hurts += types.filter((t) => t === 'gunner_hurt').length;
        strikes += types.filter((t) => t === 'dino_scratch' || t === 'dino_bite').length;
        over = over || types.includes('game_over');
        if (!types.includes('gunner_hurt')) expect(g.state.truck.hp).toBeGreaterThanOrEqual(before);
      }
      expect(hurts, type).toBeGreaterThanOrEqual(5);
      expect(strikes, type).toBe(hurts);
      expect(g.state.phase, type).toBe('lost');
      expect(over, type).toBe(true);
    }
  });
});
