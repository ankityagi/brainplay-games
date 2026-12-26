/* Fizzquake: the rules. Makes each round's stream of bubbles in time with the music, decides what a
   swat, jump, duck or clap pops, and keeps the score. Times are seconds into the round's tune.
   No drawing or sound here, so tests can play whole rounds. */
(function (root) {
  'use strict';
  const M = root.FizzMoves;

  const SPEEDS = {
    slow: { id: 'slow', name: 'Small Fizz', bpm: 84, gap: 2, reach: 0.56, early: 0.42, late: 0.46, boss: 16, beats: 48 },
    mid: { id: 'mid', name: 'Big Fizz', bpm: 100, gap: 1.5, reach: 0.48, early: 0.36, late: 0.4, boss: 26, beats: 56 },
    fast: { id: 'fast', name: 'Mega Fizz', bpm: 116, gap: 1, reach: 0.44, early: 0.3, late: 0.34, boss: 38, beats: 64 },
  };
  const COUNT_IN = 4;
  const BOSS_BEATS = 16;
  const REST = 25;
  const LONG_REST = 45;
  const FLIGHT = 4;
  /** Things to keep away from: a bomb costs points, a knife takes that hand's glove for a while. */
  const BOMB_COST = 300;
  const HAND_OUT = 5;
  const isTrap = (n) => n.kind === 'bomb' || n.kind === 'knife';

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Which moves a round uses: new ones arrive one at a time. */
  function movesFor(round) {
    return { high: true, side: true, jump: true, low: round >= 2, duck: round >= 3, pairs: round >= 4, bomb: true, knife: round >= 2 };
  }

  /**
   * One round's bubbles and traps: [{ id, t, beat, kind: 'hand' | 'jump' | 'duck' | 'bomb' | 'knife', lane, step }].
   * `ease` (-2 to 2) comes from how the last round went: below 0 leaves longer gaps.
   * For two players both get the same round, so their arms always swing the same way and never meet
   * in the middle; `two` also leaves out the bubbles that need both arms wide.
   */
  function makeRound(speedId, round, seed, ease, two) {
    const sp = SPEEDS[speedId];
    const rand = rng((seed || 1) * 7919 + round * 104729);
    const bpm = Math.min(sp.bpm + 24, sp.bpm + (round - 1) * 4);
    const beat = 60 / bpm;
    const can = movesFor(round);
    if (two) can.pairs = false;
    const notes = [];
    const end = COUNT_IN + sp.beats;
    const hands = ['HL', 'HR', 'ML', 'MR'].concat(can.low ? ['LL', 'LR'] : []);
    let at = COUNT_IN;
    let last = '';
    let same = 0;
    let sinceBig = 0;
    let lastBig = '';
    let step = 0;
    let id = 0;
    const add = (n) => notes.push(Object.assign({ id: id++, t: at * beat, beat: at, step }, n));
    while (at < end) {
      const into = (at - COUNT_IN) / sp.beats;
      const onBar = at % 4 === 0;
      let gap = sp.gap;
      // starts gently, fills up toward the end; a hard last round thins it out
      if (into < 0.2) gap = Math.max(gap, 2);
      else if (into > 0.6 && round >= 2 && rand() < 0.35 + 0.1 * (ease || 0)) gap = Math.max(1, gap - 1);
      if ((ease || 0) < 0 && rand() < -0.3 * ease) gap += 1;
      const bigOk = onBar && into > 0.12 && sinceBig >= 3;
      const roll = rand();
      if (bigOk && (roll < 0.62 || sinceBig >= 6)) {
        const duck = can.duck && lastBig === 'jump' && rand() < 0.6;
        add({ kind: duck ? 'duck' : 'jump', lane: duck ? 'DOWN' : 'UP' });
        lastBig = duck ? 'duck' : 'jump';
        sinceBig = 0;
        gap = Math.max(gap, 2);
        last = '';
      } else if (can.pairs && onBar && roll > 0.72) {
        const row = hands[Math.floor(rand() * hands.length)][0];
        add({ kind: 'hand', lane: row + 'L', pair: true });
        add({ kind: 'hand', lane: row + 'R', pair: true });
        sinceBig++;
        last = '';
      } else {
        // swap sides most of the time, never three on the same spot
        let lane;
        do {
          lane = hands[Math.floor(rand() * hands.length)];
        } while ((lane === last && same >= 1) || (last && lane[1] === last[1] && rand() < 0.6));
        same = lane === last ? same + 1 : 0;
        last = lane;
        add({ kind: 'hand', lane });
        sinceBig++;
      }
      step++;
      // half beats only on whole pairs, so the stream always lands back on the beat
      if (gap === 1.5) gap = step % 2 ? 1 : 2;
      at += gap;
    }
    const bossFrom = (end + 2) * beat;
    setTraps(notes, { rand, can, round, ease: ease || 0, bossFrom, from: (COUNT_IN + sp.beats * (round === 1 ? 0.35 : 0.12)) * beat });
    return { speed: sp, round, bpm, beat, notes, bossFrom, bossTo: bossFrom + BOSS_BEATS * beat, length: bossFrom + (BOSS_BEATS + 2) * beat };
  }

  /**
   * Puts bombs and knives into a finished round. They come in high or at shoulder height, never where a
   * resting hand hangs, on the side that has nothing to pop just then, and away from jumps and ducks,
   * so a child who only swats the bubbles never meets one by accident.
   */
  function setTraps(notes, o) {
    const near = (t, s, f) => notes.some((m) => Math.abs(m.t - t) < s && f(m));
    const big = (m) => m.kind === 'jump' || m.kind === 'duck';
    /** Places for a trap: next to a bubble on the other side, or (`instead`) in a lone bubble's place,
        or (`clear`) there with the nearest bubbles taken out, where the stream is thick. */
    const clash = (n, side, lane) => notes.filter((m) => m !== n && m.kind === 'hand' && ((m.lane[1] === side && Math.abs(m.t - n.t) < 0.95) || (m.lane === lane && Math.abs(m.t - n.t) < 1.6)));
    const places = (instead, clear) => {
      const free = [];
      for (const n of notes) {
        if (n.kind !== 'hand' || n.pair || n.t < o.from || near(n.t, 1.2, big)) continue;
        const side = (n.lane[1] === 'L') !== instead ? 'R' : 'L';
        for (const row of ['H', 'M']) if (clear ? clash(n, side, row + side).every((m) => !m.pair) : !clash(n, side, row + side).length) free.push({ n, t: n.t, beat: n.beat, step: n.step, lane: row + side });
      }
      return free;
    };
    const pick = (kind, count, apart) => {
      for (let i = 0; i < count; i++) {
        const open = (...how) => places(...how).filter((f) => !notes.some((m) => isTrap(m) && Math.abs(m.t - f.t) < (m.kind === kind ? apart : 2.5)) && (kind !== 'knife' || o.bossFrom - f.t > HAND_OUT));
        let all = open(false);
        const instead = !all.length;
        if (instead) all = open(true);
        if (!all.length) all = open(true, true);
        if (!all.length) return;
        const { n, ...place } = all[Math.floor(o.rand() * all.length)];
        if (instead) for (const m of [n, ...clash(n, place.lane[1], place.lane)]) notes.splice(notes.indexOf(m), 1);
        notes.push(Object.assign({ id: 1000 + notes.length, kind }, place));
      }
    };
    const less = o.ease < -1 ? 1 : 0;
    if (o.can.knife) pick('knife', (o.round >= 4 ? 2 : 1), HAND_OUT + 3);
    if (o.can.bomb) pick('bomb', Math.min(4, 1 + o.round) - less, 3.5);
    notes.sort((a, b) => a.t - b.t || a.id - b.id);
    notes.forEach((n, i) => { n.id = i; });
  }

  function createState(speedId, round, seed, ease, carry, two) {
    const chart = makeRound(speedId, round, seed, ease, two);
    const bossHp = chart.speed.boss + Math.min(8, round * 2);
    return {
      chart, round, two: !!two, t: 0, prevT: 0,
      good: chart.notes.filter((n) => !isTrap(n)).length, bombs: 0, cuts: 0, out: { L: -9, R: -9 },
      notes: chart.notes.map((n) => Object.assign({ state: 'wait', soft: false }, n)),
      score: carry ? carry.score : 0,
      startScore: carry ? carry.score : 0,
      combo: 0, bestCombo: 0, meter: carry ? carry.meter : 0,
      hits: 0, misses: 0, supers: 0,
      moves: { swats: 0, jumps: 0, ducks: 0, claps: 0 },
      boss: { hp: bossHp, max: bossHp, state: 'wait', lastHit: { L: -9, R: -9 }, at: { L: null, R: null } },
      inPad: {}, events: [], sensedT: -9, gap: 0.05, slack: 0, endAt: 0, over: false,
    };
  }
  const multiplier = (combo) => (combo >= 32 ? 4 : combo >= 16 ? 3 : combo >= 6 ? 2 : 1);
  const emit = (s, type, data) => s.events.push(Object.assign({ type }, data));

  function pop(s, n, off, how) {
    n.state = 'popped';
    const early = Math.abs(off);
    const rating = how === 'soft' ? 'soft' : how === 'clap' ? 'clap' : early < 0.14 ? 'super' : early < 0.26 ? 'great' : 'pop';
    if (how !== 'soft') s.combo++;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    s.hits++;
    if (rating === 'super') s.supers++;
    const base = { super: 150, great: 120, pop: 100, clap: 100, soft: 50 }[rating];
    const points = base * (n.kind === 'hand' ? 1 : 2) * multiplier(s.combo);
    s.score += points;
    if (how !== 'clap' && how !== 'soft') {
      const was = s.meter;
      s.meter = Math.min(1, s.meter + (n.kind === 'hand' ? 0.06 : 0.12));
      if (was < 1 && s.meter >= 1) emit(s, 'meterFull', {});
    }
    emit(s, 'pop', { note: n, rating, points, combo: s.combo });
  }

  /**
   * What the body did, seen at time t. body: a FizzMoves body; moves: its events since last time.
   * Call it once per camera picture.
   */
  function sense(s, body, moves, t) {
    if (s.over) return;
    // a device that manages few pictures also shows them late, so it gets more time for each bubble
    const wait = t - s.sensedT;
    if (wait > 0 && wait < 2) s.gap += (wait - s.gap) * 0.15;
    s.slack = Math.max(0, Math.min(0.3, s.gap - 0.07));
    s.sensedT = t;
    const { early, reach } = s.chart.speed;
    const late = s.chart.speed.late + s.slack;
    for (const e of moves) {
      if (e.type === 'jump') s.moves.jumps++;
      if (e.type === 'duck') s.moves.ducks++;
      if (e.type === 'clap' && s.meter >= 1) bigClap(s, t);
    }
    const jumped = moves.some((e) => e.type === 'jump');

    // two players both need a real jump, measured against their own body, so being tall is no help
    const up = body.inAir || (body.seen && body.hop && (!s.two || body.rise > 0.15));

    const isOut = (k) => s.out[k] > t;
    const hands = body.seen ? ['L', 'R'].map((k) => [k, body.hands[k]]).filter((h) => h[1] && !isOut(h[0])) : [];
    // when did each hand come into each spot? A hand parked on a spot doesn't count as a swat.
    for (const lane of Object.keys(M.PADS)) {
      for (const [k, h] of hands) {
        const key = k + lane;
        const near = M.sweep(h, M.padAt(body, lane)) < reach * body.unit;
        if (!near) s.inPad[key] = null;
        else if (s.inPad[key] === null || s.inPad[key] === undefined) s.inPad[key] = t;
      }
    }

    for (const n of s.notes) {
      if (n.state !== 'wait') continue;
      if (n.t - t > early) break;
      const off = t - n.t;
      if (isTrap(n)) {
        // only a hand that swings right into it sets it off, never one that happens to be there
        if (Math.abs(off - s.slack / 2) > 0.3 + s.slack / 2) continue;
        const hit = hands.find(([k, h]) => !isOut(k) && h.fresh && h.speed > 1.1 && M.sweep(h, M.padAt(body, n.lane)) < 0.62 * reach * body.unit);
        if (hit) spring(s, n, hit[0], t);
        continue;
      }
      if (off > late) continue;
      if (n.kind === 'jump') {
        if (jumped || up) pop(s, n, off);
      } else if (n.kind === 'duck') {
        if (body.seen && (body.ducking || body.drop > 0.27)) pop(s, n, off);
      } else {
        for (const [k, h] of hands) {
          const since = s.inPad[k + n.lane];
          if (since === null || since === undefined) continue;
          if (t - since < 0.4 || h.speed > 1.3) {
            s.moves.swats++;
            s.inPad[k + n.lane] = t - 1; // the same swing can't pop the next one in this spot
            pop(s, n, off);
            break;
          }
          if (off > 0.12) { pop(s, n, off, 'soft'); break; }
        }
      }
    }

    // the Big Fizz: every quick swing counts, and a jump counts three times
    if (s.boss.state === 'on') {
      let dmg = jumped ? 3 : 0;
      for (const [k, h] of hands) {
        // a swing has to go somewhere: trembling on the spot doesn't count
        const at = s.boss.at[k];
        if (!at) { s.boss.at[k] = { x: h.x, y: h.y }; continue; }
        if (h.fresh && h.speed > 1.8 && t - s.boss.lastHit[k] > 0.16 && Math.hypot(h.x - at.x, h.y - at.y) > 0.6 * body.unit) {
          s.boss.lastHit[k] = t;
          s.boss.at[k] = { x: h.x, y: h.y };
          s.moves.swats++;
          dmg++;
        }
      }
      if (dmg) {
        s.boss.hp = Math.max(0, s.boss.hp - dmg);
        s.score += 40 * dmg;
        emit(s, 'bossHit', { dmg, hp: s.boss.hp });
        if (!s.boss.hp) {
          s.boss.state = 'popped';
          s.endAt = t + 3;
          s.score += 1500;
          emit(s, 'bossPop', { points: 1500 });
        }
      }
    }
  }

  /** A hand swung into a bomb or a knife. */
  function spring(s, n, k, t) {
    n.state = 'sprung';
    s.combo = 0;
    if (n.kind === 'bomb') {
      s.bombs++;
      const points = Math.min(s.score, BOMB_COST);
      s.score -= points;
      emit(s, 'bomb', { note: n, points });
    } else if (s.out.L <= t && s.out.R <= t) {
      s.cuts++;
      s.out[k] = Math.min(t + HAND_OUT, s.chart.bossFrom);
      emit(s, 'cut', { note: n, hand: k });
    }
  }

  /** Clears every bubble on the screen. Bombs and knives fizzle out with no harm done, and lost gloves come back. */
  function bigClap(s, t) {
    s.meter = 0;
    s.moves.claps++;
    const seen = s.notes.filter((n) => n.state === 'wait' && n.t - t < FLIGHT * s.chart.beat && n.t - t > -s.chart.speed.late);
    emit(s, 'bigClap', { count: seen.filter((n) => !isTrap(n)).length });
    for (const k of ['L', 'R']) if (s.out[k] > t) { s.out[k] = -9; emit(s, 'handBack', { hand: k }); }
    for (const n of seen) {
      if (isTrap(n)) { n.state = 'cleared'; emit(s, 'cleared', { note: n }); } else pop(s, n, 0, 'clap');
    }
    if (s.boss.state === 'on') {
      s.boss.hp = Math.max(1, s.boss.hp - 8);
      emit(s, 'bossHit', { dmg: 8, hp: s.boss.hp });
    }
  }

  /** Moves the clock: bubbles nobody popped fizzle out, the Big Fizz comes and goes, the round ends. */
  function tick(s, t) {
    if (s.over) return;
    for (const k of ['L', 'R']) if (s.out[k] > s.t && s.out[k] <= t) emit(s, 'handBack', { hand: k });
    s.prevT = s.t;
    s.t = t;
    // a camera picture is always a little late: a bubble is only missed once a picture from after its
    // time has been looked at (or none has come for a while)
    const lookedAt = Math.max(Math.min(t, s.sensedT), t - 1.6);
    const grace = s.chart.speed.late + s.slack;
    for (const n of s.notes) {
      if (n.state !== 'wait') continue;
      if (lookedAt - n.t <= grace) break;
      if (isTrap(n)) { n.state = 'passed'; continue; }
      n.state = 'missed';
      s.misses++;
      if (s.combo >= 6) emit(s, 'comboLost', { combo: s.combo });
      s.combo = 0;
      emit(s, 'miss', { note: n });
    }
    if (s.boss.state === 'wait' && t >= s.chart.bossFrom) { s.boss.state = 'on'; emit(s, 'bossIn', {}); }
    if (s.boss.state === 'on' && t >= s.chart.bossTo) { s.boss.state = 'gone'; s.endAt = s.chart.length; emit(s, 'bossOut', {}); }
    if (s.endAt && t >= s.endAt) {
      s.over = true;
      emit(s, 'over', {});
    }
  }

  function drain(s) {
    const e = s.events;
    s.events = [];
    return e;
  }

  const share = (s) => (s.good ? s.hits / s.good : 0);
  const stars = (s) => { const f = share(s); return f >= 0.85 ? 3 : f >= 0.6 ? 2 : f >= 0.3 ? 1 : 0; };
  /** Easier or busier next time, from how much was popped. */
  const nextEase = (s, ease) => { const f = share(s); return Math.max(-2, Math.min(2, (ease || 0) + (f < 0.5 ? -1 : f > 0.9 ? 1 : 0))); };
  const restAfter = (round) => (round % 3 === 0 ? LONG_REST : REST);

  root.FizzEngine = { SPEEDS, BOMB_COST, HAND_OUT, isTrap, COUNT_IN, BOSS_BEATS, FLIGHT, REST, LONG_REST, rng, makeRound, movesFor, createState, sense, tick, drain, bigClap, multiplier, share, stars, nextEase, restAfter };
})(typeof window !== 'undefined' ? window : globalThis);
