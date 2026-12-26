/* Thunder Drums: the songs. All five were written for this game: nothing here is a known tune.
   A song is made of sections (four bars each). The melody is written as note:beats, one string a bar.
   Drums are written as eight half-beats a bar: b boom, c crack, s splash, h crash, B both drums,
   H both cymbals, x boom and crash together, . nothing. */
(function (root) {
  'use strict';

  const SONGS = [
    {
      id: 'puddle', name: 'Puddle Parade', feel: 'Slow and steady', bpm: 92, voice: 'marimba', groove: 'march',
      form: ['A', 'A2', 'B', 'A2', 'A', 'A3'],
      parts: {
        A: { chords: ['C', 'F', 'C', 'G'], tune: ['E5:1 G5:1 E5:1 C5:1', 'F5:1 A5:1 F5:2', 'E5:1 G5:1 C6:1 G5:1', 'D5:1 E5:1 D5:2'] },
        A2: { chords: ['C', 'F', 'G', 'C'], tune: ['E5:1 G5:1 E5:1 C5:1', 'F5:1 A5:1 C6:2', 'B5:1 A5:1 G5:1 D5:1', 'C5:3 R:1'] },
        B: { chords: ['Am', 'Em', 'F', 'G'], tune: ['A5:1 A5:.5 B5:.5 C6:1 A5:1', 'G5:1 G5:.5 A5:.5 B5:2', 'A5:1 C6:1 A5:1 F5:1', 'G5:1 A5:1 B5:1 R:1'] },
        A3: { chords: ['C', 'F', 'G', 'C'], tune: ['E5:1 G5:1 E5:1 C5:1', 'F5:1 A5:1 C6:2', 'B5:1 A5:1 G5:1 B5:1', 'C6:4'] },
      },
      drums: {
        2: { A: 'b...c... b...c... b...c... b...B...', A2: 'b...c... b...c... b.c.b.c. B.......', B: 'b.c.b.c. b.c.b.c. b.c.b.c. b.c.B...', A3: 'b.c.b.c. b.c.b.c. b.c.b.c. B.......' },
        4: { A: 'b.c.b.c. b.c.b.c. b.c.b.c. b.c.H...', A2: 'h.c.b.c. b.c.b.c. b.c.b.c. x.......', B: 's.c.b.c. s.c.b.c. s.c.b.c. b.c.H...', A3: 'h.c.b.c. b.cbc.b. b.c.b.c. H.......' },
      },
    },
    {
      id: 'boots', name: 'Big Boots', feel: 'Stompy', bpm: 100, voice: 'horn', groove: 'stomp',
      form: ['A', 'A2', 'B', 'A2', 'B', 'A2', 'A3'],
      parts: {
        A: { chords: ['G', 'C', 'G', 'F'], tune: ['G4:.5 G4:.5 B4:1 D5:1 F5:1', 'E5:1 C5:1 D5:2', 'G4:.5 G4:.5 B4:1 D5:1 F5:1', 'F5:1 E5:.5 D5:.5 C5:1 D5:1'] },
        A2: { chords: ['G', 'C', 'D', 'G'], tune: ['G4:.5 G4:.5 B4:1 D5:1 F5:1', 'E5:1 C5:1 E5:1 G5:1', 'F#5:1 D5:1 A4:1 B4:1', 'G4:3 R:1'] },
        B: { chords: ['C', 'G', 'C', 'D'], tune: ['E5:1 G5:1 E5:.5 C5:.5 D5:1', 'B4:1 D5:1 G5:2', 'E5:1 G5:1 A5:1 G5:1', 'F#5:1 A5:1 F#5:1 D5:1'] },
        A3: { chords: ['G', 'C', 'D', 'G'], tune: ['G4:.5 G4:.5 B4:1 D5:1 F5:1', 'E5:1 C5:1 E5:1 G5:1', 'A5:1 G5:1 F#5:1 A5:1', 'G5:4'] },
      },
      drums: {
        2: { A: 'b.c.b.c. b.c.b.c. b.c.b.c. b.c.B...', A2: 'b.c.b.c. b.c.b.c. b.c.b.c. B...B...', B: 'B...c... B...c... B...c... b.c.b.c.', A3: 'b.c.b.c. b.c.b.c. b.c.b.c. B.......' },
        4: { A: 'b.c.b.c. b.c.b.cb c.b.b.c. b.c.H...', A2: 'h.c.b.c. b.c.b.c. b.c.b.c. B...H...', B: 'x...c... x...c... x...c... s.h.s.h.', A3: 'h.c.b.c. b.c.b.c. bcb.c.b. H.......' },
      },
    },
    {
      id: 'roof', name: 'Rain on the Roof', feel: 'Smooth and cool', bpm: 104, voice: 'vibes', groove: 'sway',
      form: ['A', 'A2', 'B', 'A2', 'A', 'A2', 'B', 'A3'],
      parts: {
        A: { chords: ['Am', 'F', 'G', 'Am'], tune: ['A4:1.5 C5:.5 D5:1 E5:1', 'C5:1.5 A4:.5 C5:2', 'B4:1.5 D5:.5 E5:1 G5:1', 'E5:3 R:1'] },
        A2: { chords: ['Am', 'F', 'G', 'Am'], tune: ['A4:1.5 C5:.5 D5:1 E5:1', 'C5:1.5 A4:.5 C5:2', 'D5:1 B4:1 G4:1 B4:1', 'A4:3 R:1'] },
        B: { chords: ['F', 'C', 'Dm', 'E'], tune: ['A5:1 G5:.5 A5:.5 C6:1 A5:1', 'G5:1 E5:1 G5:2', 'F5:1 E5:.5 F5:.5 A5:1 F5:1', 'G#5:1 B5:1 G#5:1 E5:1'] },
        A3: { chords: ['Am', 'F', 'G', 'Am'], tune: ['A4:1.5 C5:.5 D5:1 E5:1', 'C5:1.5 A4:.5 C5:2', 'D5:1 E5:1 G5:1 B5:1', 'A5:4'] },
      },
      drums: {
        2: { A: 'b.c.b.c. b.c.b.c. b.c.b.c. b.c.B...', A2: 'b.c.b.c. b.cbc.b. b.c.b.c. B...c...', B: 'b.c.b.c. b.c.B... b.c.b.c. B.B.B...', A3: 'b.c.b.c. b.c.b.c. b.c.b.c. B.......' },
        4: { A: 'b.h.b.h. b.h.b.c. b.h.b.h. b.c.H...', A2: 's.c.b.c. s.c.b.c. s.c.b.c. x...c...', B: 'h.b.c.b. h.b.H... h.b.c.b. H.B.H...', A3: 's.c.b.c. s.c.b.c. b.cbc.b. H.......' },
      },
    },
    {
      id: 'firefly', name: 'Firefly Disco', feel: 'Quick and bright', bpm: 116, voice: 'pluck', groove: 'disco',
      form: ['A', 'A2', 'B', 'A2', 'B', 'A', 'A2', 'B', 'A3'],
      parts: {
        A: { chords: ['D', 'Bm', 'G', 'A'], tune: ['F#5:.5 F#5:.5 A5:1 F#5:1 D5:1', 'F#5:.5 E5:.5 D5:1 B4:2', 'B4:.5 D5:.5 G5:1 F#5:1 E5:1', 'E5:1 F#5:1 E5:2'] },
        A2: { chords: ['D', 'Bm', 'A', 'D'], tune: ['F#5:.5 F#5:.5 A5:1 F#5:1 D5:1', 'F#5:.5 E5:.5 D5:1 B4:2', 'C#5:1 E5:1 A5:1 C#5:1', 'D5:3 R:1'] },
        B: { chords: ['G', 'A', 'Bm', 'A'], tune: ['B5:1 A5:1 G5:1 F#5:1', 'A5:1 G5:1 F#5:1 E5:1', 'F#5:1 B5:1 D6:1 B5:1', 'A5:3 R:1'] },
        A3: { chords: ['D', 'Bm', 'A', 'D'], tune: ['F#5:.5 F#5:.5 A5:1 F#5:1 D5:1', 'F#5:.5 E5:.5 D5:1 B4:2', 'C#5:1 E5:1 A5:1 C#6:1', 'D6:4'] },
      },
      drums: {
        2: { A: 'b.c.b.c. b.c.b.c. b.c.b.c. b.c.B...', A2: 'b.c.b.c. b.c.b.c. b.cbc.b. B.......', B: 'b.c.b.c. b.cbc.b. b.c.b.c. B.B.B...', A3: 'b.c.b.c. b.c.b.c. b.cbc.b. B.......' },
        4: { A: 'b.h.b.h. b.h.b.h. b.h.b.h. b.c.H...', A2: 's.c.b.c. s.c.b.c. b.cbc.b. x.......', B: 'h.b.c.b. h.b.c.b. h.b.c.b. H.B.H...', A3: 's.c.b.c. s.c.b.c. bcb.cbc. H.......' },
      },
    },
    {
      id: 'storm', name: 'The Big Storm', feel: 'Fast and loud', bpm: 128, voice: 'guitar', groove: 'rock',
      form: ['A', 'A2', 'B', 'A2', 'A', 'B', 'A2', 'B', 'A', 'A3'],
      parts: {
        A: { chords: ['Em', 'C', 'D', 'Em'], tune: ['E5:1 E5:.5 G5:.5 B5:1 E5:1', 'C5:1 C5:.5 E5:.5 G5:2', 'D5:1 D5:.5 F#5:.5 A5:1 D5:1', 'B5:1 A5:1 G5:1 F#5:1'] },
        A2: { chords: ['Em', 'C', 'D', 'Em'], tune: ['E5:1 E5:.5 G5:.5 B5:1 E5:1', 'C5:1 C5:.5 E5:.5 G5:2', 'D5:1 F#5:1 A5:1 F#5:1', 'E5:3 R:1'] },
        B: { chords: ['Am', 'Em', 'Am', 'B'], tune: ['C6:1 B5:.5 A5:.5 E5:1 A5:1', 'B5:1 G5:1 E5:2', 'A5:1 C6:1 E6:1 C6:1', 'B5:1 D#5:1 F#5:1 B5:1'] },
        A3: { chords: ['Em', 'C', 'D', 'Em'], tune: ['E5:1 E5:.5 G5:.5 B5:1 E5:1', 'C5:1 C5:.5 E5:.5 G5:2', 'D5:1 F#5:1 A5:1 D6:1', 'E6:4'] },
      },
      drums: {
        2: { A: 'b.c.b.c. b.c.b.c. b.c.b.c. b.cbc.B.', A2: 'b.c.b.c. b.cbc.b. c.bcb.c. B.......', B: 'B.c.b.c. B.c.b.c. B.c.b.c. B.B.B.B.', A3: 'b.c.b.c. b.c.b.c. b.cbc.b. B.......' },
        4: { A: 'h.b.c.b. c.b.c.b. h.b.c.b. s.h.H...', A2: 's.c.b.c. s.c.b.c. bcb.cbc. x.......', B: 'x.c.b.c. x.c.b.c. x.c.b.c. H.B.H.B.', A3: 's.c.b.c. s.c.b.c. bcb.cbc. H.......' },
      },
    },
  ];

  const STEP = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  /** 'F#5' to its number (middle C, C4, is 60). */
  const pitch = (s) => STEP[s.slice(0, -1)] + 12 * (Number(s.slice(-1)) + 1);
  const chordOf = (s) => ({ root: STEP[s.replace('m', '')], minor: s.endsWith('m') });
  const HITS = { b: ['boom'], c: ['crack'], s: ['splash'], h: ['crash'], B: ['boom', 'crack'], H: ['splash', 'crash'], x: ['boom', 'crash'] };
  const BAR = 4;

  /**
   * Writes a song out in full, in beats from the start of its first bar:
   * { tune: [{ at, len, note }], chords: [{ at, root, minor }], drums: [{ at, lane }], beats }.
   */
  function write(song, kit) {
    const out = { tune: [], chords: [], drums: [], beats: song.form.length * 4 * BAR };
    song.form.forEach((name, i) => {
      const part = song.parts[name], from = i * 4 * BAR;
      part.chords.forEach((c, b) => out.chords.push(Object.assign({ at: from + b * BAR }, chordOf(c))));
      part.tune.forEach((bar, b) => {
        let at = from + b * BAR;
        for (const n of bar.split(' ')) {
          const [p, len] = n.split(':');
          if (p !== 'R') out.tune.push({ at, len: Number(len), note: pitch(p) });
          at += Number(len);
        }
      });
      song.drums[kit][name].split(' ').forEach((bar, b) => {
        [...bar].forEach((c, k) => { for (const lane of HITS[c] || []) out.drums.push({ at: from + b * BAR + k / 2, lane }); });
      });
    });
    return out;
  }

  root.DrumSongs = { SONGS, write, pitch, BAR };
})(typeof window !== 'undefined' ? window : globalThis);
