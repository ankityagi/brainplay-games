# BrainPlay Games

23 free browser games with no sign-up required, hosted at `games.ankityagi.online`.
Progress and play-time state are saved per-browser in `localStorage`, and the whole site works offline once visited online.

## Games

### Learn (always free)

| Game | Stages | What it tests |
| --- | --- | --- |
| 🔢 Math Blitz (`math`) | 10 stages | Arithmetic quiz, from single-digit addition to mixed operations with negatives |
| 🌍 Geo Explorer (`geography`) | 10 stages | World capitals quiz with flags and LRU country rotation |
| 🗺️ World Map (`map`) | 10 stages | Click the target country on an interactive SVG world map with distance warmth feedback |
| 🧩 Pattern Master (`logic`) | 10 stages | Number and shape sequence logic puzzles |
| 💻 Code Quest (`coding`) | 10 lessons + game maker | Connect picture blocks (events, movement, if/else, questions, loops) to build, save and play your own games |
| #️⃣ Sudoku (`sudoku`) | 10 stages | Mini 4×4 and 6×6 puzzles scaling up to classic 9×9 grids |

### Camera games (always free)

Played by moving in front of the camera, in their own area at the top of the home page.

| Game | Levels / Stages | Description |
| --- | --- | --- |
| 🌋 Fizzquake (`fizzquake`) | 3 speeds, endless rounds (embedded) | Get moving! The camera follows the child, who swats, jumps, ducks and claps to pop soda bubbles in time with the music, with a Big Fizz to burst at the end of each round and rests in between. One player, or two side by side with a score each. Bombs cost points and knives take a glove for a few seconds, so hands stay off those. Two players of different heights are asked to stand so they look the same size. The game stops until a child who comes too close has stepped back. The camera picture is handled on the device only, never saved or sent |
| 🐐 Run Hop Bop (`runhopbop`) | 10 stages (embedded) | A side-scrolling adventure played with the whole body: Bramble the goat kid walks when the child jogs slowly on the spot, runs when they run, stops when they stand still and jumps when they really jump. Gaps and things in the way have to be jumped, and Snaggles in the way have to be boxed. Ten sceneries, from Buttercup Hills to Ember Mountain, with rolling things, spouts to wait for, bridges that fall down behind the hero and two big fights. The game stops when the child, or anybody else, comes too close. The camera picture is handled on the device only, never saved or sent |
| 🥁 Thunder Drums (`thunderdrums`) | 5 songs, 2 or 4 drums, 1 or 2 players (embedded) | Drum in the air: the camera follows the player's hands, raindrops fall onto drums drawn around them, and each hit plays its drum in the song. Missed beats and wild hits are mistakes; the fewest mistakes on each song is kept, so players can take turns to beat it. Two players are a band: one drums with their hands, the other stomps a keyboard on the floor to make the melody, they share one score, and they can swap parts. The songs were written for this game. The camera picture is handled on the device only, never saved or sent |
| 🥊 Paws Up (`pawsup`) | 6 fights (embedded) | Boxing in front of the camera: the child punches the air, ducks and leans, and a fox, panda, puppy or bunny in the corner does the same. Six animals, each quicker and trickier: a sloth, a rooster, a kangaroo, a crab, a bear and a rhino. Two rounds win a fight. The small animal shows how it's going, from plasters to droopy ears to a fall, never blood. Everything is measured against the child's own body, so height makes no difference. The fight stops when the child, or anybody else, comes too close. The camera picture is handled on the device only, never saved or sent |
| 🎾 Hand Slam (`handslam`) | 5 matches + rally (embedded) | Tennis with an empty hand as the racquet. The camera follows the child's body and hand: the player on the court steps left, right, forward and back with them, and the ball is only hit by a swing that really meets it, and flies the way the hand goes. |

### Play (uses play time when coin gate is on)

| Game | Levels / Stages | Description |
| --- | --- | --- |
| ♟️ Chess Puzzles (`chess`) | 10 stages | Find checkmate in one move (every puzzle verified with `chess.js`) |
| 🐍 Snake (`snake`) | 10 stages | Grid-based arcade classic — faster speed, bigger board, more obstacles each stage |
| 🚀 Math Blaster (`blaster`) | 10 stages | Turret arcade shooter — shoot the drifting cloud matching the math problem |
| 🦖 Dinosaur Chaos (`dino`) | 10 stages | Eat smaller dinos and dodge bigger ones while solving math encounters |
| 🤖 RoboShooter (`roboshooter`) | 10 stages | First-person arcade shooter against approaching robots with math reloads |
| 🏎️ Zoom Valley (`racing`) | 4 levels (embedded) | 3D Three.js racer with 5 cars, 2 tracks (incl. Seashell Coast), computer rivals, and 2-player split screen |
| 🏏 Boundary Bash (`cricket`) | 3 levels (embedded) | 5-over cricket batting game with named bowlers and shot timing |
| 🦕 Dino Duel (`dinoduel`) | 10 levels (embedded) | Side-view 1P/2P dinosaur fighting game with 10 dinosaurs, Perfect Block parries, best-of-3 rounds, and an apex Level 10 boss |
| 🦖 Dino Truck Rumble (`dinotrucks`) | 6 levels (embedded) | 3D Three.js dino truck racing game with 5 trucks and per-truck attacks |
| 🍬 Jelly Jam (`jellyjam`) | 10 levels (embedded) | Falling jelly-shapes puzzle game with Fizz Pop bombs and endless mode |
| 🏀 Court Kings (`basketball`) | 6 levels + drills (embedded) | 3D Three.js 3v3 basketball with shot timing, catch-and-shoot passing, ankle-breaker crossovers, and 3 skill drills |
| 🛻 Dino Convoy (`dinoconvoy`) | 6 missions (embedded) | 3D Three.js chase: ride in the back of a pickup, turning to fight off realistic dinosaurs that climb aboard from behind and from the sides, in forest, canyon and lava fields, alone or with a second player driving; keyboard, touch or mouse. For grown-ups: opens only with the parent code |
| 🌱 Leaf Leap (`leafleap`) | 10 stages (embedded) | Side-scrolling platformer: Pip runs, jumps and glides through 4 worlds (meadow, caves, clouds, ember hills) that get harder, with 3 hidden glow gems per stage, stomp combos, a Sun Bloom power-up, springs, lifts, crumbly blocks, lava and a Grumble King boss on stages 5 and 10 |

## Coin gate and play time

Play games need play time; Learn games and camera games are always free. Kids earn coins from stars on their
learning sites (Viraj's Math Quest, Vihaan's Quest) and trade them there for a 6-character
code, which they type into BrainPlay (home page, or the screen a Play game shows when time runs
out). A good code adds its minutes to this device's play time, which counts down only while a
Play game is on screen. Each code works once, and only on the day it was made.

- `src/lib/playcode.ts`: offline Crockford base32 + HMAC-SHA256 code check, kept in sync with the
  learning sites' `js/playcode.js` (format documented at the top of the file).
- `src/lib/playgate.ts`: gate state in `localStorage` (`brainplay:gate`: on/off, play time left,
  parent unlock, PIN hash, codes used).
- **Parent page** at `#/parent` (link at the bottom of the home page): PIN set on first visit;
  turn the gate on or off, unlock everything for 30 minutes to 4 hours, add or clear play time,
  see codes used. The page also shows the **parent code** (`PARENT_CODE` in
  `src/lib/playgate.ts`), which works every time in any code box and opens every game for an hour.
- **Offline:** `public/sw.js` saves the whole site on first visit (file list in
  `precache.json`, written at build time by the plugin in `vite.config.ts`), so games, codes
  and the parent page all work with no internet, e.g. on a flight. Open the site once while
  online first.

## Stack

React 18 + TypeScript + Vite + Tailwind CSS + React Router (`HashRouter`), plus `d3-geo` / `topojson-client` / `world-atlas` for World Map and local vendored `three.min.js` for 3D embedded games. No backend, no authentication — everything runs client-side, React games are code-split and lazy-loaded, and CI deploys `dist/` to GitHub Pages on pushes to `main`.

## Development

```bash
npm install
npm run dev        # start dev server
npm run test       # run Vitest unit tests (registry, embedded games incl. a Leaf Leap beatability search, playgate, progress, scoring, rotation, chess, map, sudoku)
npm run lint       # eslint
npm run build      # production build (also generates dist/precache.json)
npm run preview    # preview the production build
```

## Architecture

- `src/lib/types.ts`, `src/lib/games.ts`, `src/lib/registry.tsx` — game metadata, shared types, and lazy React component registry
- `src/lib/progress.ts`, `src/lib/scoring.ts`, `src/lib/rotation.ts`, `src/lib/mathProblem.ts` — `localStorage` progress/stars, pass/star thresholds, persisted LRU rotation picker, shared arithmetic problem generator
- `src/lib/playcode.ts`, `src/lib/playgate.ts`, `src/lib/useGate.ts` — coin gate verification, timer state, and React subscription hook
- `src/home/` — the home page's scenery, cards and moving Learn pictures; `src/lib/motion.ts` — when things may move
- `src/components/` — shared UI (`HomePage`, `GameIntroPage`, `StagePlayPage`, `GameShell`, `QuizGame`, `EmbeddedGame`, `PlayGate`, `PlayTimeBar`, `CodeEntry`, `ParentPage`, `ResultModal`, `StageSelect`, `Stars`, `TimeLeft`)
- `src/games/<game>/` — React 10-stage games (quiz-based via `QuizGame` or custom interactive loops)
- `public/<game>/` — standalone embedded HTML/JS/Canvas/Three.js games mounted via `EmbeddedGame` iframe; all scripts are self-contained/vendored locally so they work offline

### Adding a new game

For either kind, the entry in `src/lib/games.ts` also sets its `shelf` and `tint`, and Play games need card pictures in `public/cards/` (see "Look and Home Page" in `AGENTS.md`).

- **React 10-stage game:** add `src/games/<id>/` exporting a component matching `GameComponentProps`, add its `GameId` to `src/lib/types.ts`, register its lazy import in `src/lib/registry.tsx`, and add its metadata to `src/lib/games.ts`.
- **Standalone embedded game:** place self-contained static assets (no external script CDNs) in `public/<slug>/index.html`, add its ID to `GameId` and `EmbeddedGameId` in `src/lib/types.ts`, add its metadata with `embedSrc` and `levelsLabel` in `src/lib/games.ts`, and add registry/smoke tests in `tests/games-registry.test.ts`.
