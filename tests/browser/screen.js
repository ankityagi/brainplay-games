// test only, in the TV's page, before the game: notes what the game shows and when each picture's points reached the screen
(() => {
  const E = FizzEngine, pup = window.__tv = { states: [], drawn: [], clapAt: [] };
  const make = E.createState; E.createState = (...a) => { const s = make(...a); if (!pup.states.length || pup.states[0].round !== s.round || pup.states.length > 1 && !a[5]) pup.states = []; pup.states.push(s); return s; };
  const mk = FizzMusic.create; FizzMusic.create = (...a) => (pup.music = mk(...a));
  const un = TvLink.unpack; let last = -1; TvLink.unpack = (b) => { const m = un(b); if (m && m.kids) last = m.seq; return m; };
  const fo = FizzStream.follow; let was = -1; FizzStream.follow = (...a) => { const m = fo(...a); if (last !== was) { was = last; pup.drawn.push([last, Date.now() & 0xfffff]); } return m; };
  const open = (id) => !document.getElementById(id).hidden;
  pup.scene = () => { const t = pup.music ? pup.music.time() : 0; const up = open('check') || (open('rest') && document.getElementById('restSay').textContent.startsWith('Both')); const play = !document.getElementById('pauseBtn').hidden && pup.states.length > 0;
    return { up, play, zero: Date.now() - t * 1000, kids: pup.states.map((s, i) => { if (s.meter >= 1 && !(pup.clapAt[i] > t - 1 && pup.clapAt[i] < t + 2)) pup.clapAt[i] = t + 0.6; return { beat: s.chart.beat, bossFrom: s.chart.bossFrom, clapAt: pup.clapAt[i], notes: s.notes.filter((n) => Math.abs(n.t - t) < 3).map((n) => ({ kind: n.kind, lane: n.lane, t: n.t })) }; }) }; };
  pup.score = () => pup.states.map((s) => ({ round: s.round, good: s.good, hits: s.hits, moves: s.moves, score: s.score, bombs: s.bombs, cuts: s.cuts }));
})();
