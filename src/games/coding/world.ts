/**
 * Runs a game made of blocks, 60 small steps a second. It knows nothing about the screen: the player
 * page tells it which buttons are down and draws what it finds here, and tests can play whole games.
 */
import { ART, artBox } from './art';
import { floorOf } from './places';
import { Actor, Block, Key, Level, Project, SPEEDS, STAGE_H, STAGE_W, STEP } from './model';

export const DT = 1 / 60;
const GRAVITY = 1500;
const MAX_LIVE = 90;

type Run = Generator<void, void, void>;
interface Thread {
  hat: Block;
  run: Run;
  key?: Key;
  /** Blocks being done right now, outermost first. */
  now: string[];
}

export interface Being {
  uid: number;
  def: Actor;
  art: string;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  size: number;
  dir: 1 | -1;
  angle: number;
  hidden: boolean;
  falls: boolean;
  solid: boolean;
  vy: number;
  onGround: boolean;
  standingOn: Being | null;
  speed: number;
  steer: '' | 'all' | 'sides';
  say: string;
  copy: boolean;
  gone: boolean;
  /** How far it moved this step, for the walking wiggle and for carrying riders. */
  dx: number;
  dy: number;
  /** Goes up while moving, so the drawing can bob. */
  walk: number;
  /** Counts down after being hurt, so it can blink. */
  blink: number;
  born: number;
  threads: Thread[];
}

export type Happening = { kind: 'sound'; name: string } | { kind: 'puff' | 'spark' | 'hurt'; x: number; y: number };

export class World {
  level = 0;
  beings: Being[] = [];
  score = 0;
  lives: number;
  time = 0;
  status: 'play' | 'win' | 'lose' = 'play';
  /** Sounds and sparks since they were last read. */
  out: Happening[] = [];
  /** Block ops that have run at least once, and how often "Or else" was taken. Lessons look at these. */
  ran = new Map<string, number>();
  held = new Set<Key>();
  private fresh = new Set<Key>();
  private taps: { x: number; y: number }[] = [];
  private bells: string[] = [];
  private touching = new Set<string>();
  private lastScore = 0;
  private nextId = 1;
  private goNext = false;
  private begun = false;
  private seed: number;

  constructor(public project: Project, level = 0, seed = Math.floor(Math.random() * 1e9)) {
    this.lives = project.lives;
    this.seed = seed;
    this.load(level);
  }

  random(): number {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  get here(): Level {
    return this.project.levels[this.level];
  }

  private load(level: number) {
    this.level = level;
    this.touching.clear();
    this.bells = [];
    this.goNext = false;
    this.begun = false;
    this.lastScore = this.score;
    this.beings = this.here.actors.map((a) => this.make(a, a.x, a.y, a.flip ? -1 : 1, false));
  }

  private make(def: Actor, x: number, y: number, dir: 1 | -1, copy: boolean): Being {
    return {
      uid: this.nextId++, def, art: def.art, x, y, homeX: def.x, homeY: def.y, size: def.size, dir, angle: 0, hidden: false,
      falls: !!def.falls, solid: !!def.solid, vy: 0, onGround: false, standingOn: null, speed: SPEEDS.normal, steer: '', say: '', copy,
      gone: false, dx: 0, dy: 0, walk: 0, blink: 0, born: this.time, threads: [],
    };
  }

  // ---------- what the player does
  press(k: Key) {
    this.held.add(k);
    this.fresh.add(k);
  }
  release(k: Key) {
    this.held.delete(k);
  }
  releaseAll() {
    this.held.clear();
  }
  tap(x: number, y: number) {
    this.taps.push({ x, y });
  }

  // ---------- shapes
  /** Edges of a character's body. */
  box(b: Being, x = b.x, y = b.y) {
    const [l, t, r, d] = artBox(b.art, b.size, b.dir);
    return { l: x + l, t: y + t, r: x + r, b: y + d };
  }
  private over(a: Being, b: Being, pad = 0): boolean {
    const p = this.box(a);
    const q = this.box(b);
    return p.l < q.r + pad && p.r > q.l - pad && p.t < q.b + pad && p.b > q.t - pad;
  }
  private seen = (b: Being) => !b.hidden && !b.gone;
  /** Is it touching anyone made from this character? 'any' is everyone. */
  touches(me: Being, who: string, pad = 3): Being | null {
    if (!this.seen(me)) return null;
    for (const o of this.beings) if (o !== me && this.seen(o) && (who === 'any' || o.def.id === who) && this.over(me, o, pad)) return o;
    return null;
  }
  atEdge(b: Being): boolean {
    const p = this.box(b);
    return p.l <= 1 || p.r >= STAGE_W - 1 || p.t <= 1 || (!b.falls && p.b >= STAGE_H - 1);
  }

  /** Moves a character, stopping at walls and at the edge of the stage. Returns how far it really went. */
  move(b: Being, dx: number, dy: number): { x: number; y: number } {
    const x0 = b.x;
    const y0 = b.y;
    const walls = b.hidden || b.solid ? [] : this.beings.filter((o) => o !== b && o.solid && this.seen(o));
    if (dx) {
      const was = this.box(b);
      b.x += dx;
      for (const w of walls) {
        const p = this.box(b);
        const q = this.box(w);
        if (p.b <= q.t + 4 || p.t >= q.b - 4) continue;
        if (dx > 0 && was.r <= q.l + 6 && p.r > q.l) b.x -= p.r - q.l;
        else if (dx < 0 && was.l >= q.r - 6 && p.l < q.r) b.x += q.r - p.l;
      }
      const p = this.box(b);
      if (p.l < 0) b.x -= p.l;
      else if (p.r > STAGE_W) b.x -= p.r - STAGE_W;
    }
    if (dy) {
      const was = this.box(b);
      b.y += dy;
      for (const w of walls) {
        const p = this.box(b);
        const q = this.box(w);
        if (p.r <= q.l + 4 || p.l >= q.r - 4) continue;
        if (dy > 0 && was.b <= q.t + 8 && p.b > q.t) {
          b.y -= p.b - q.t;
          b.vy = Math.min(b.vy, 0);
          b.onGround = true;
          b.standingOn = w;
        } else if (dy < 0 && was.t >= q.b - 8 && p.t < q.b) {
          b.y += q.b - p.t;
          b.vy = Math.max(b.vy, 0);
        }
      }
      const p = this.box(b);
      const floor = b.falls ? floorOf(this.here.place) : STAGE_H;
      if (p.b > floor && (dy > 0 || p.b > STAGE_H)) {
        b.y -= p.b - floor;
        if (b.falls) {
          b.vy = 0;
          b.onGround = true;
          b.standingOn = null;
        }
      } else if (p.t < 0 && !b.falls) b.y -= p.t;
    }
    return { x: b.x - x0, y: b.y - y0 };
  }

  // ---------- running blocks
  private start(b: Being, hat: Block, list: Block[], key?: Key) {
    const t: Thread = { hat, key, now: [hat.id], run: null as unknown as Run };
    t.run = this.list(b, list, t);
    b.threads.push(t);
  }
  private startAll(b: Being, op: Block['op'], fits: (hat: Block) => boolean = () => true, again: 'skip' | 'restart' | 'both' = 'skip') {
    for (const s of b.def.stacks) {
      const hat = s.blocks[0];
      if (hat?.op !== op || !fits(hat)) continue;
      const on = b.threads.find((t) => t.hat === hat);
      if (on && again === 'skip') continue;
      if (on && again === 'restart') b.threads = b.threads.filter((t) => t !== on);
      this.start(b, hat, s.blocks.slice(1), op === 'key' ? (hat.args!.key as Key) : undefined);
    }
  }

  private *list(b: Being, blocks: Block[], t: Thread): Run {
    for (const block of blocks) {
      t.now.push(block.id);
      this.ran.set(block.op, (this.ran.get(block.op) ?? 0) + 1);
      yield* this.one(b, block, t);
      t.now.pop();
      if (b.gone || this.status !== 'play') return;
    }
  }

  private *sleep(sec: number): Run {
    for (let i = Math.round(sec / DT); i > 0; i--) yield;
  }

  private *go(b: Being, dx: number, dy: number, steps: number): Run {
    let left = steps * STEP;
    if (dx) b.dir = dx > 0 ? 1 : -1;
    while (left > 0.01) {
      const d = Math.min(left, b.speed * DT);
      left -= d;
      this.move(b, dx * d, dy * d);
      yield;
    }
  }

  private *one(b: Being, k: Block, t: Thread): Run {
    const n = Number(k.args?.n ?? 0);
    switch (k.op) {
      case 'right': return yield* this.go(b, 1, 0, n);
      case 'left': return yield* this.go(b, -1, 0, n);
      case 'up': return yield* this.go(b, 0, -1, n);
      case 'down': return yield* this.go(b, 0, 1, n);
      case 'ahead': return yield* this.go(b, b.dir, 0, n);
      case 'turn':
        b.dir = b.dir === 1 ? -1 : 1;
        return;
      case 'jump': {
        if (b.falls) {
          while (!b.onGround) {
            yield;
            if (t.key && !this.held.has(t.key)) return;
          }
          this.hop(b, n);
          yield;
          while (!b.onGround) yield;
          return;
        }
        this.out.push({ kind: 'sound', name: 'hop' });
        const air = 0.32 + n * 0.1;
        const steps = Math.round(air / DT);
        let h = 0;
        for (let i = 1; i <= steps; i++) {
          const p = i / steps;
          const want = 4 * n * STEP * p * (1 - p);
          this.move(b, 0, h - want);
          h = want;
          yield;
        }
        return;
      }
      case 'toward': {
        let left = n * STEP;
        while (left > 0.01) {
          const o = this.nearest(b, String(k.args!.who));
          if (!o) {
            yield;
            return;
          }
          const dx = o.x - b.x;
          const dy = b.falls ? 0 : o.y - b.y;
          const far = Math.hypot(dx, dy);
          const d = Math.min(left, b.speed * DT);
          left -= d;
          if (far > d) {
            if (Math.abs(dx) > 4) b.dir = dx > 0 ? 1 : -1;
            this.move(b, (dx / far) * d, (dy / far) * d);
          }
          yield;
        }
        return;
      }
      case 'goto': return this.place(b, String(k.args!.spot));
      case 'steer':
        b.steer = k.args!.how as Being['steer'];
        return;
      case 'speed':
        b.speed = SPEEDS[String(k.args!.speed)] ?? SPEEDS.normal;
        return;
      case 'say': {
        const text = String(k.args!.text);
        b.say = text;
        yield* this.sleep(1.2 + text.length * 0.045);
        if (b.say === text) b.say = '';
        return;
      }
      case 'sound':
        this.out.push({ kind: 'sound', name: String(k.args!.sound) });
        return;
      case 'hide':
        b.hidden = true;
        return;
      case 'show':
        b.hidden = false;
        return;
      case 'grow':
      case 'shrink': {
        const feet = this.box(b).b;
        const to = Math.max(0.3, Math.min(4, b.size * (k.op === 'grow' ? 1.25 : 0.8)));
        const from = b.size;
        for (let i = 1; i <= 9; i++) {
          b.size = from + ((to - from) * i) / 9;
          if (b.falls) b.y -= this.box(b).b - feet;
          yield;
        }
        return;
      }
      case 'spin':
        for (let i = 1; i <= n * 30; i++) {
          b.angle = ((i % 30) / 30) * Math.PI * 2 * b.dir;
          yield;
        }
        b.angle = 0;
        return;
      case 'look':
        if (ART[String(k.args!.art)]) b.art = String(k.args!.art);
        return;
      case 'repeat':
        for (let i = 0; i < n; i++) {
          yield* this.list(b, k.body!, t);
          if (b.gone || this.status !== 'play') return;
          yield;
        }
        return;
      case 'forever':
        for (;;) {
          yield* this.list(b, k.body!, t);
          if (b.gone || this.status !== 'play') return;
          yield;
        }
      case 'until':
        while (!this.ask(b, k.test)) {
          yield* this.list(b, k.body!, t);
          if (b.gone || this.status !== 'play') return;
          yield;
        }
        return;
      case 'wait': return yield* this.sleep(n);
      case 'waituntil':
        while (!this.ask(b, k.test)) yield;
        return;
      case 'if':
        if (this.ask(b, k.test)) yield* this.list(b, k.body!, t);
        return;
      case 'ifelse': {
        const yes = this.ask(b, k.test);
        const what = yes ? 'ifelse:yes' : 'ifelse:no';
        this.ran.set(what, (this.ran.get(what) ?? 0) + 1);
        return yield* this.list(b, yes ? k.body! : k.other!, t);
      }
      case 'stop':
        b.threads = [];
        b.steer = '';
        b.say = '';
        // nothing after this runs: the thread is no longer in the list
        yield;
        return;
      case 'plus':
        this.score += n;
        this.out.push({ kind: 'spark', x: b.x, y: b.y });
        return;
      case 'minus':
        this.score = Math.max(0, this.score - n);
        return;
      case 'hurt':
        this.lives -= 1;
        b.blink = 1;
        this.out.push({ kind: 'hurt', x: b.x, y: b.y });
        if (this.lives <= 0) this.status = 'lose';
        return;
      case 'heal':
        this.lives = Math.min(99, this.lives + 1);
        return;
      case 'copy': {
        const who = String(k.args!.who);
        const def = who === 'me' ? b.def : this.here.actors.find((a) => a.id === who);
        if (!def || this.beings.length >= MAX_LIVE) {
          yield;
          return;
        }
        const c = this.make(def, b.x, b.y, b.dir, true);
        if (def === b.def) {
          c.size = b.size;
          c.art = b.art;
        }
        this.beings.push(c);
        this.startAll(c, 'copied');
        return;
      }
      case 'ring':
        this.bells.push(String(k.args!.bell));
        return;
      case 'remove':
        b.gone = true;
        if (!b.hidden) this.out.push({ kind: 'puff', x: b.x, y: b.y });
        return;
      case 'next':
        this.goNext = true;
        return;
      case 'win':
        this.status = 'win';
        return;
      case 'lose':
        this.status = 'lose';
        return;
    }
  }

  private hop(b: Being, n: number) {
    b.vy = -Math.sqrt(2 * GRAVITY * (n * STEP + 6));
    b.onGround = false;
    b.standingOn = null;
    this.out.push({ kind: 'sound', name: 'hop' });
  }

  private nearest(me: Being, who: string): Being | null {
    let best: Being | null = null;
    let far = Infinity;
    for (const o of this.beings) {
      if (o === me || !this.seen(o) || (who !== 'any' && o.def.id !== who)) continue;
      const d = Math.hypot(o.x - me.x, o.y - me.y);
      if (d < far) [best, far] = [o, d];
    }
    return best;
  }

  private place(b: Being, spot: string) {
    const [l, t, r, d] = artBox(b.art, b.size, b.dir);
    const low = b.falls ? floorOf(this.here.place) : STAGE_H;
    const rx = () => -l + this.random() * (STAGE_W - r + l);
    const ry = () => -t + this.random() * (low - d + t);
    if (spot.startsWith('@')) {
      const o = this.beings.find((x) => x.def.id === spot.slice(1) && !x.gone);
      if (o) [b.x, b.y] = [o.x, o.y];
    } else if (spot === 'random') [b.x, b.y] = [rx(), ry()];
    else if (spot === 'top') [b.x, b.y] = [rx(), -t];
    else if (spot === 'bottom') [b.x, b.y] = [rx(), floorOf(this.here.place) - d];
    else if (spot === 'leftside') [b.x, b.y] = [-l, ry()];
    else if (spot === 'rightside') [b.x, b.y] = [STAGE_W - r, ry()];
    else [b.x, b.y] = [b.homeX, b.homeY];
    b.vy = 0;
  }

  /** The answer to a question. An empty slot is a no. */
  ask(b: Being, q: Block | null | undefined): boolean {
    if (!q) return false;
    const n = Number(q.args?.n ?? 0);
    const cmp = (v: number) => (q.args!.cmp === 'exactly' ? v === n : q.args!.cmp === 'under' ? v < n : v >= n);
    switch (q.op) {
      case 'touching': return !!this.touches(b, String(q.args!.who));
      case 'edge': return this.atEdge(b);
      case 'held': return this.held.has(q.args!.key as Key);
      case 'score': return cmp(this.score);
      case 'lives': return cmp(this.lives);
      case 'clock': return cmp(Math.floor(this.time));
      case 'near': {
        const o = this.nearest(b, String(q.args!.who));
        return !!o && Math.hypot(o.x - b.x, o.y - b.y) <= n * STEP + 10;
      }
      case 'chance': return this.random() < 1 / Math.max(1, n);
      case 'not': return !this.ask(b, q.a);
      case 'and': return this.ask(b, q.a) && this.ask(b, q.b);
      case 'or': return this.ask(b, q.a) || this.ask(b, q.b);
      default: return false;
    }
  }

  // ---------- one small step of time
  step() {
    if (this.status !== 'play') return;
    if (!this.begun) {
      this.begun = true;
      for (const b of [...this.beings]) this.startAll(b, 'start');
    }
    const before = this.beings.map((b) => [b, b.x, b.y] as const);
    const down = new Set([...this.held, ...this.fresh]);
    this.fresh.clear();
    if (down.size) for (const b of this.beings) this.startAll(b, 'key', (h) => down.has(h.args!.key as Key));
    for (const p of this.taps.splice(0)) {
      const hit = [...this.beings].reverse().find((b) => {
        if (!this.seen(b)) return false;
        const q = this.box(b);
        return p.x > q.l - 12 && p.x < q.r + 12 && p.y > q.t - 12 && p.y < q.b + 12;
      });
      if (hit) this.startAll(hit, 'tap');
    }
    for (const bell of this.bells.splice(0)) for (const b of this.beings) this.startAll(b, 'hear', (h) => h.args!.bell === bell, 'restart');

    for (const b of [...this.beings]) {
      for (const t of [...b.threads]) {
        if (b.gone || this.status !== 'play') break;
        if (!b.threads.includes(t)) continue;
        if (t.run.next().done) b.threads = b.threads.filter((x) => x !== t);
      }
    }

    for (const b of this.beings) {
      if (b.steer && !b.gone) this.drive(b, down);
      if (b.falls && !b.gone) {
        b.onGround = false;
        b.standingOn = null;
        b.vy = Math.min(b.vy + GRAVITY * DT, 900);
        this.move(b, 0, b.vy * DT);
      }
    }
    // whoever stands on something that moves goes along with it
    const went = new Map(before.map(([b, x, y]) => [b, [b.x - x, b.y - y]]));
    for (const b of this.beings) {
      const m = b.standingOn && went.get(b.standingOn);
      if (m && (m[0] || m[1])) this.move(b, m[0], m[1] > 0 ? m[1] : 0);
    }
    for (const [b, x, y] of before) {
      b.dx = b.x - x;
      b.dy = b.y - y;
      if (Math.abs(b.dx) > 0.2 || (!b.falls && Math.abs(b.dy) > 0.2)) b.walk += Math.hypot(b.dx, b.falls ? 0 : b.dy);
      if (b.blink > 0) b.blink = Math.max(0, b.blink - DT);
    }

    // new touches start "When I touch" once; they can start again after moving apart
    const now = new Set<string>();
    for (const b of this.beings) {
      const hats = b.def.stacks.filter((s) => s.blocks[0]?.op === 'touch');
      if (!hats.length || !this.seen(b)) continue;
      for (const o of this.beings) {
        if (o === b || !this.seen(o)) continue;
        const id = `${b.uid}|${o.uid}`;
        if (!this.over(b, o, this.touching.has(id) ? 7 : 3)) continue;
        now.add(id);
        if (!this.touching.has(id)) this.startAll(b, 'touch', (h) => h.args!.who === 'any' || h.args!.who === o.def.id, 'both');
      }
    }
    this.touching = now;

    if (this.score > this.lastScore) {
      const was = this.lastScore;
      for (const b of this.beings) this.startAll(b, 'reach', (h) => Number(h.args!.n) > was && Number(h.args!.n) <= this.score);
    }
    this.lastScore = this.score;
    this.beings = this.beings.filter((b) => !b.gone);
    this.time += DT;
    if (this.goNext && this.status === 'play') {
      if (this.level + 1 < this.project.levels.length) this.load(this.level + 1);
      else this.status = 'win';
    }
  }

  private drive(b: Being, down: Set<Key>) {
    let dx = (down.has('right') ? 1 : 0) - (down.has('left') ? 1 : 0);
    let dy = 0;
    if (b.falls) {
      if ((down.has('up') || down.has('a')) && b.onGround) this.hop(b, 2.6);
    } else if (b.steer === 'all') dy = (down.has('down') ? 1 : 0) - (down.has('up') ? 1 : 0);
    if (!dx && !dy) return;
    if (dx) b.dir = dx > 0 ? 1 : -1;
    const f = (b.speed * DT) / Math.hypot(dx, dy);
    dx *= f;
    dy *= f;
    this.move(b, dx, dy);
  }

  /** Runs for a while. `each` can press buttons as it goes; returning true stops early. */
  play(seconds: number, each?: (w: World) => boolean | void) {
    for (let i = Math.round(seconds / DT); i > 0 && this.status === 'play'; i--) {
      if (each?.(this)) return this;
      this.step();
    }
    return this;
  }

  /** The blocks of one character that are running now, to light them up. */
  running(actorId: string): Set<string> {
    const s = new Set<string>();
    for (const b of this.beings) if (b.def.id === actorId) for (const t of b.threads) for (const id of t.now) s.add(id);
    return s;
  }
}
