# BrainPlay Games — Repository Context

## Overview

BrainPlay Games is a client-side collection of **23 free browser games** for kids (6 **Learn**, 17 **Play**), deployed to GitHub Pages at `https://games.ankityagi.online` (`public/CNAME`). There is no backend and no authentication; all progress, question rotation, and coin-gate state live in `localStorage`. The site is designed to work **fully offline** (e.g. on flights) after a single online visit.

## Tech Stack & Tooling

- **App:** React 18, TypeScript (`strict: true`), Vite 5, Tailwind CSS 3, React Router 6 (`HashRouter` in `src/main.tsx`)
- **Libraries:** `d3-geo`, `topojson-client`, `world-atlas` (World Map); `chess.js` (devDependency used to verify chess puzzles in tests); local vendored `three.min.js` for 3D embedded games
- **Testing & Lint:** Vitest (`jsdom` environment), ESLint (`@typescript-eslint`, `react`, `react-hooks`)
- **CI/CD:** `.github/workflows/deploy.yml` runs `npm ci`, `npm run lint`, `npm run test`, `npm run build` on Node 20 and deploys `dist/` to GitHub Pages on push to `main`.

### Commands

```bash
npm install
npm run lint      # eslint . --ext .ts,.tsx
npm run test      # vitest run
npm run build     # vite build (also emits dist/precache.json)
npm run dev       # local dev server (SW does not register in dev)
```

## Routing & Core Shell

Routes (`src/App.tsx`, using `HashRouter`):
- `#/` → `HomePage` (scene on top, then the shelves going down: Camera games, the play-time bar with Big games, Learn, Classics, and the locked Dino Convoy sign with the Parent link at the bottom)
- `#/parent` → `ParentPage` (PIN-gated settings for coin gate, timed free unlock, play-time bank, parent code display, used-code log)
- `#/:gameId` → `GameIntroPage` (stage select for React games; directly renders `PlayGate` → `EmbeddedGame` iframe for embedded games)
- `#/:gameId/stage/:stage` → `StagePlayPage` (lazy-loads React game component inside `GameShell`; wraps in `PlayGate` when `usesPlayTime(game)`)

## Look and Home Page

- **The idea:** the home page is a trip down. `src/home/Scene.tsx` is a dino valley (Zippy the dinosaur, `src/home/Rex.tsx`, driving a kart), a lawn (**Camera games**), then soil (**Big games**), a crystal cave (**Learn**), a fossil dig (**Classics**) and rock. `src/home/Layers.tsx` holds the art between shelves, `src/home/home.css` all home-page styles and movement, `src/index.css` the shared pieces (`bp-panel`, `bp-btn`, `bp-field`, `bp-chip`), the egg trail on stage pages, quiz answers and results.
- **Order:** the order of `GAMES` in `src/lib/games.ts` is the order on the page. `shelf` picks the part of the page (`camera`, `big`, `learn`, `classic`, `grownups`); the first big game gets the large card and the last ones are wide where that fills the row (`cardSize` in `HomePage.tsx`). `tint` is the game's own color (keep it light: the text on it is dark). `tests/home.test.tsx` pins the order.
- **Camera games:** games played by moving in front of the camera live on the `camera` shelf, on the lawn at the top. To add one: put it in `public/<slug>/`, add its id to `GameId` and `EmbeddedGameId`, and add an entry to `GAMES` beside Fizzquake with `category: 'play'`, `shelf: 'camera'`, `embedSrc` and `pictures`. The shelf alone makes it free (`usesPlayTime`), the grid lays out one to eight cards by itself, and `src/home/CameraNeeds.tsx` already says what every camera game needs (a camera, room, and that the picture stays on the device), so all of that must be true of the new game too. To make camera games use coins later, change `usesPlayTime` and the words that call them free
- **Pictures:** real play in `public/cards/<id>.webp` (800×500) and `<id>-live.webp` (a short animated clip, 480×300 at 12 frames a second, under 500 KB). `pictures: 'live'` plays the clip while a mouse points at the card or it has focus, and on touch screens while it's mid-screen (`useClip` in `src/lib/motion.ts`). Learn games have drawn pictures in `src/home/LearnArt.tsx`. Dino Convoy has none on purpose.
- **Colors:** Tailwind's `slate` is remapped to a night-jungle teal and `brand` to orange in `tailwind.config.js`, so stage games match the shell without edits.
- **Movement:** animate only `transform` and `opacity`, and make sure everything still reads with `prefers-reduced-motion` (nothing loops, clips don't play, no confetti). Scene animations pause off screen.
- **Offline:** both fonts are in `src/assets/fonts` (SIL Open Font License). Don't load fonts, scripts or pictures from other sites.

## Two Game Architectures

All 23 games are declared in `src/lib/games.ts` (`GAMES`) and typed in `src/lib/types.ts` (`GameId`).

### 1. React 10-Stage Games (11 games)
Live under `src/games/<id>/` and registered via `React.lazy` in `src/lib/registry.tsx` (`GAME_COMPONENTS`). Each default-exported component implements `GameComponentProps` (`{ stage: number; onFinish: ({ passed, stars, score }) => void }`).

- **Learn (6):**
  - `math` (`MathGame.tsx`) — `QuizGame` + `src/lib/mathProblem.ts`
  - `geography` (`GeographyGame.tsx`) — `QuizGame` + `createRotationPicker` (`geography-capitals`)
  - `map` (`MapGame.tsx`) — Interactive SVG map (`d3-geo`/`world-atlas`) + distance warmth feedback + `createRotationPicker` (`map-countries`)
  - `logic` (`LogicGame.tsx`) — `QuizGame` + sequence generators
  - `coding` (`CodingGame.tsx`) — ten block-coding lessons, plus a game maker on its own pages (see **Code Quest** below)
  - `sudoku` (`SudokuGame.tsx`) — Custom responsive 4×4 / 6×6 / 9×9 board, mistake-based stars
- **Play (5):**
  - `chess` (`ChessGame.tsx`) — `QuizGame` + `MiniBoard` mate-in-1 puzzles (validated with `chess.js` in `tests/chess-puzzles.test.ts`)
  - `snake` (`SnakeGame.tsx`) — Custom grid arcade loop
  - `blaster` (`BlasterGame.tsx`) — Custom turret/cloud math shooter
  - `dino` (`DinoChaosGame.tsx`) — Custom arena game with math encounters
  - `roboshooter` (`RoboShooterGame.tsx`) — Custom perspective shooter with math reloads

Shared utilities in `src/lib/`:
- `progress.ts` — `localStorage` under `brainplay:progress:<gameId>` (unlocks next stage up to `TOTAL_STAGES = 10`, keeps max stars & best score)
- `scoring.ts` — `PASS_THRESHOLD = 0.6`, `starsForFraction` (60%=1★, 80%=2★, 100%=3★), `difficulty`, `lerp`
- `rotation.ts` — `createRotationPicker` persisted under `brainplay:rotation:<key>` so pools avoid repeats across stages/reloads
- `mathProblem.ts` — shared arithmetic problem & distractor generator

#### Code Quest (`src/games/coding/`)
Children build games by connecting blocks. Three kinds of page: `#/coding` (`GameIntroPage` with `CodeHome.tsx` around the egg trail), `#/coding/stage/N` (a lesson), and `#/coding/make/:id` and `#/coding/play/:id` (`StudioPage.tsx`, routes in `App.tsx`).
- `model.ts` is the list of every block (`OPS`): words with `{values}` and `{slots}`, help read aloud, whether it's shown before "All blocks". To add a block: add it here, give it an icon in `icons.tsx`, and teach `world.ts` (`one()` for steps, `ask()` for questions). A test runs every block.
- `world.ts` runs a game in fixed 1/60 s steps with no DOM, so `tests/coding.test.ts` plays every lesson and ready-made game to a win. Each running stack is a generator. One step is 50 px on an 800×500 stage.
- `program.ts` takes blocks apart and joins them, always returning new stacks (undo depends on it). `Studio.tsx` does the dragging: the root element takes pointer capture (the dragged block leaves the DOM), `touchmove` is cancelled while a block is held, and taps are answered on `click`, never on `pointerup` (a window opened earlier would catch that click).
- `lessons.ts`: each lesson is a small game with a part missing, a `solution` for the hints and the tests, and `nudge` for wins that skip the new idea. Stars: 3 with up to two hints, 2 with up to six, else 1. `starters.ts`: the ready-made games. Both are written with the helpers in `kit.ts`.
- Saved games: `localStorage` `brainplay:coding:game:<id>`, one entry each, checked by `clean()` in `store.ts` when read. Keep old block names and character ids working, or children's games lose parts.
- `art.ts` / `places.ts`: characters and backgrounds as SVG text (valid XML: no repeated attributes). Everything is our own drawing. Don't copy other block-coding products' characters, block shapes, icons or names, and don't name them on the site.

### 2. Standalone Embedded Static Games (13 games, all `play`)
Self-contained HTML/JS pages under `public/<slug>/` rendered inside `EmbeddedGame.tsx` (full-height `<iframe>`, auto-focused on load for keyboard controls). They manage their own levels/menus/canvas/WebGL instead of the 10-stage React shell, declare `embedSrc` and `levelsLabel` in `src/lib/games.ts`, and are listed in `EmbeddedGameId` in `src/lib/types.ts` (excluded from `GAME_COMPONENTS`).

- `racing` — **Zoom Valley** (`/zoom-valley/index.html`, 4 levels, local `three.min.js`, 2 tracks, 5 cars, 2P split screen)
- `cricket` — **Boundary Bash** (`/cricket/index.html`, 3 levels, 5-over cricket batting)
- `dinoduel` — **Dino Duel** (`/dino-duel/index.html`, 10 levels, 1P/2P dino fighter, 10 dinos, Perfect Block parries, best of 3, Level 10 Giganotosaurus boss)
- `dinotrucks` — **Dino Truck Rumble** (`/dino-trucks/index.html`, 6 levels, local `three.min.js`, 5 trucks with unique attacks)
- `jellyjam` — **Jelly Jam** (`/jelly-jam/index.html` + `/jelly-jam/engine.js`, 10 levels + endless, testable pure JS engine)
- `basketball` — **Court Kings** (`/court-kings/index.html` + `/court-kings/engine.js`, local `three.min.js`, 6 3v3 levels + 3 skill drills, testable pure JS engine)
- `dinoconvoy` — **Dino Convoy** (`/dino-convoy/index.html`, 6 missions, 1P or gunner + driver, local `three.min.js`). `engine.js` holds the rules, `controls.js` keyboard/touch/mouse, `game.js` menus, HUD and loop, `dinos.js` / `world.js` / `truck.js` / `fx.js` only draw. Models and textures in `/dino-convoy/assets/` and the sounds are built by the Python scripts in `tools/dino-convoy/` (see its README); sources and licences are in `assets/CREDITS.md`, which must be kept up to date
- `leafleap` — **Leaf Leap** (`/leaf-leap/index.html` + `/leaf-leap/engine.js` rules + `/leaf-leap/art.js` canvas drawing + `/leaf-leap/game.js` menus/controls/loop, 10 side-scrolling platformer stages in 4 worlds built from ASCII stage pieces in `engine.js`; plain-object state with `cloneState` so `tests/games-registry.test.ts` can search every stage and prove the Bloom Gate is reachable without damage — rerun that test after changing any stage piece or physics constant)
- `fizzquake` — **Fizzquake** (`/fizzquake/index.html`, 3 speeds, endless rounds with rests, 1 or 2 players): the camera follows the child, who swats, jumps, ducks and claps to pop bubbles in time with the music. `tracker.js` runs MoveNet on the device (`vendor/`, see `vendor/CREDITS.md`), `moves.js` turns body points into moves (all sizes in torsos), `engine.js` makes the rounds and keeps score, `dancer.js` is a make-believe body for the start screen and the tests, `music.js` all sound, `art.js` and `stream.js` only draw, `game.js` screens, camera and loop. Two players: each child has an `eye()` that only sees their half of the picture, so the two can't be mixed up, and both get the same round so their arms never swing toward each other. Fair for any height: `level()` asks the child who looks bigger to step back (or the smaller to come closer) before a round, `heights()` in `stream.js` hangs the jump raft and the Big Fizz equally far over both heads, and a jump is measured against the child's own body. `padAt` keeps targets inside a child's own half (`fence`). Traps (`bomb`, `knife`; `setTraps` in `engine.js`) are placed only where a child who swats just the bubbles never meets them, and go off only for a hand that swings into them; keep that test green. Distance: `NEAR` in `moves.js` (torso size as a share of the picture) nudges, then stops the music until the child has walked back; `follow` in `stream.js` zooms so coming closer never makes things bigger. **The camera picture must never be saved, uploaded or drawn into anything that is**; a test checks that no file here can send data. `getUserMedia` needs HTTPS (or localhost) and `camera` in the `allow` list of `EmbeddedGame.tsx`
- `runhopbop` — **Run Hop Bop** (`/run-hop-bop/index.html`, 10 stages, one child, camera): a side-scroller moved only by the child's body. `moves.js` turns body points into steps, jumps and punches; `engine.js` holds the rules and the stages (`STAGES[].map`, a row of pieces explained above it); `art.js` the hero, the Snaggles and things; `world.js` the ten sceneries (`PLACES`, three far layers painted once, ground, pits); `scene.js` view, signs and score; `sound.js`; `game.js` screens, camera and loop. The body tracker and the fonts are **Fizzquake's** (`/fizzquake/`): changing those changes both games. Steps are read from the *difference* in height between the two legs, so bobbing, bending, jumping and a shaky camera are never steps; a jump needs the body *and both feet* to go up; an arm that swings while the legs run is no punch unless it points at the camera. Keep the tests for those mix-ups green. The camera is always a little late, so the rules forgive just that much: the hero runs on air for `PHYS.hang` + `lag` past an edge, a run-up counts for `runUp` seconds while a child gathers for a jump, legs that stop also stop the hero at an edge, and a hit waits for a jump that is still on its way (`pending`). After changing `STAGES` or `PHYS`, rerun `tests/runhopbop.test.ts`: a made-up child plays every stage to the end by jogging, jumping and punching only, and can't get far without jumping or without punching
- `thunderdrums` — **Thunder Drums** (`/thunder-drums/index.html`, 5 songs, 2 or 4 drums, 1 player or a band of 2): the camera follows the player's hands, raindrops fall from a cloud onto drums drawn around their body, and hitting a drum in the air plays it. It loads Fizzquake's `tracker.js`, `moves.js`, `vendor/` and fonts from `/fizzquake/`, so **changing those files changes both games** (run both tests). `strokes.js` finds the strokes, `songs.js` holds the songs (written for this game; keep it that way: no known tunes), `engine.js` the rules, `music.js` the band and the drums, `art.js` and `stage.js` only draw, `game.js` screens, camera and loop. **Delay is what this game lives by:** a stroke is called while the hand is still falling, because the picture is already old; a hand that is a touch early sounds on the beat (`soundAt`); and `lag` in the state learns how late this device and player are together (the warm-up measures it first), so nobody gets mistakes for a slow screen. A stroke with no lift before it (`soft`) counts only when a beat is due. The band never plays the player's drums: a missed beat is silent. **Two players are a band, not rivals** (Ankit's ask): one drums, the other stomps a keyboard drawn on the floor (`updateFeet`, `keyAt`, `makeKeys`), and the tune sounds only where a key is stomped, so together they make the song. One score for both, more for beats that both hit (`together`); a step between keys is never a mistake. `keysOn` says who has the keyboard, and they swap without walking The rule about the camera picture is the same as in Fizzquake
- `pawsup` — **Paws Up** (`/paws-up/index.html`, 6 boxing fights against animals, one child against the screen, camera): `moves.js` turns body points into punches, ducks and leans, `engine.js` holds the rules (`FOES` = the six stages, `MOVES` = the kinds of punch and what dodges them), `ink.js` drawing tools, `boxers.js` all ten animals and how hurt they look (`marks`, `eyes`; 0 to 5, **no blood**), `ring.js` the six rings, `scene.js` poses, view and score, `sound.js`, `game.js` screens, camera and loop. The body tracker is **Fizzquake's** (`/fizzquake/tracker.js` and `/fizzquake/vendor/`): changing those changes both games. A fist coming straight at a camera hardly moves in the picture, so a punch is read from the elbow leaving the ribs and the forearm looking shorter, always against how *this* child holds their arms (`rest` in `moveArm`); how hard it was can't be seen, so no rule may depend on it. Ducks and leans are measured from where the head usually is (`STAND`), in torsos, so height and distance make no difference and staying down stops counting. A dodge is judged by when the picture was taken, and `fight.wait` gives a slow camera time. Safety: `tooNear` stops the fight when the child nears the screen, and `beside`/`someone` look for a second person within reach about once a second; keep both. After changing `FOES`, rerun `tests/pawsup.test.ts`, which boxes whole fights with good, learning and arm-waving children
- `handslam` — **Hand Slam** (`/hand-slam/index.html`, 5 opponents and an endless rally): camera tennis with an empty hand. `tracker.js` runs the same MoveNet as Fizzquake; `moves.js` turns the body points into where the child stands (`place`), where the racquet hand is and the timed path of each swing; `engine.js` has the court in metres and decides a hit only when the racquet on that path meets the ball where it was at that moment (`meets`), and aims it by the hand's direction and timing; `scene.js` draws the player from the child's own joints. Never let the game move the player or swing for the child. The camera picture is never saved or sent.

### TV and phone (test: Fizzquake only)
`/tv` (`public/tv.html`) is Fizzquake for a TV's own browser, with an iPhone as the camera: the TV shows a QR code, the phone opens `/cam` (`public/cam.html`), finds the children in the picture and sends **only body points** to the TV. No page of the site links to either, and nothing about the ordinary Fizzquake changes.
- **The game's files are used as they are.** `public/tv-link/tv.js` loads after Fizzquake's parts and before its `game.js`, and stands in for what a TV lacks: `navigator.mediaDevices` and the `#cam` element (pictures' timing), `FizzTracker.create` (points from the phone), `M.update` (moves timed by the phone's clock, turned into the TV's), `S.follow` (draws the child on `#stage`, since there is no camera picture). So a change to `game.js` must keep using those names, and `tv.html` must have every element id that `game.js` asks for (a test checks it). The other camera games are built the same way and can join by the same stand-ins.
- `link.js` joins the two. They find each other at a public meeting point (PeerJS's free `0.peerjs.com`, spoken to directly, no library); it passes on only genuine PeerJS offers and answers and hangs up (code 1008) on anything else, so never put anything of our own in them. The secret from the QR code is in the address after `#` and never reaches a server; both sides prove over the new line that they know it (`proof`, tied to both certificates) before anything else is heard. `/tv-link/check.html` plays both sides on one device through the real meeting point: open it after any change to `link.js`, because the tests use a make-believe one. Then it is one direct WebRTC line on the home network: no STUN or TURN server, so both must be on the same Wi-Fi. `quick` messages may be lost but never queue up; `words` always arrive.
- The phone connects only **after** its camera is on: until then browsers hide its network address.
- `qr.js` makes the code on the TV itself. `phone.js` is also a remote: it shows the TV's visible buttons.
- **TV browsers are old** (Samsung: Chrome 69 on 2020 sets, 85 on 2022, 108 on 2024): in `tv-link/link.js`, `qr.js`, `tv.js` and Fizzquake's files use nothing newer than ES2019 (no `?.` or `??`), and no newer canvas or CSS without a fallback.
- These pages are left out of the offline copy (`vite.config.ts`), so a TV and a phone always load the newest ones.
- "Speed numbers on TV" on the phone (or `n` on a keyboard) shows how late and how fast everything is on the real devices.
- **The camera picture must never leave the phone**; a test checks that nothing there can turn it into data.

## Coin Gate, Play Codes & Offline Support

- **Rule:** `category === 'learn'` games are always free. `category === 'play'` games are wrapped in `PlayGate` unless they are on the `camera` shelf or `parentOnly`; `usesPlayTime()` in `games.ts` decides. The gate shows `GateScreen` (with `CodeEntry` and links to Viraj's Math Quest and Vihaan's Quest `#coins` pages) when locked, or ticks `spendSeconds(1)` every second while `document.visibilityState === 'visible'`.
- **Play codes (`src/lib/playcode.ts`):** Pure-JS SHA-256 + HMAC-SHA256 (works without WebCrypto / secure context). Validates 6-char Crockford base32 codes (`K7Q-2MX`) signed with local calendar date `YYYY-MM-DD`. **Keep in sync with the learning sites' `js/playcode.js` — do not change the key or bit format unilaterally.**
- **Gate state (`src/lib/playgate.ts` + `src/lib/useGate.ts`):** Persisted in `localStorage` under `brainplay:gate`, broadcasts `brainplay:gate` custom event + listens to `storage` event for multi-tab sync. `PARENT_CODE` (`2451Q1`) grants `PARENT_FREE_MINUTES` (60 min) of free play offline in any code box.
- **Grown-ups' game (`parentOnly` in `src/lib/games.ts`):** Dino Convoy is locked for kids. `public/dino-convoy/lock.js` is the only script in its page and loads the game after the parent code, so the direct address is locked too. It ignores the coin gate (play time, free play, gate off), stores nothing, and locks again after a minute in the background or five idle minutes. It holds a hash of `PARENT_CODE`; if that changes, a test fails until the hash is updated. No page may show the code (anyone can set the PIN on a new device). Never load the game's scripts from `index.html` directly.
- **Offline caching (`public/sw.js` + `vite.config.ts`):** `precacheList()` Vite build plugin walks `dist/` (excluding `sw.js`, `precache.json`, `CNAME`) and writes `dist/precache.json` with a SHA-256 build hash. `public/sw.js` precaches every file in `precache.json` and caches Google Fonts on first load. SW registers only in `import.meta.env.PROD`.

## Invariants & Gotchas

1. **No external script CDNs in `public/` games:** All embedded games must work offline and pass `tests/games-registry.test.ts` (no CDN `<script src=...>`; vendor libraries like `three.min.js` locally in the game's `public/<slug>/` folder).
2. **Testable embedded logic:** Follow Jelly Jam's pattern (`engine.js` separated from `index.html`) when adding complex standalone games so core rules can be unit-tested in Vitest.
3. **Route reuse in `StagePlayPage`:** React Router reuses `StagePlayPage` across `:gameId`/`:stage` changes; the game component uses `key={`${gameId}-${stage}-${playKey}`}` and `result` resets in `useEffect([gameId, stage])`. (Note: `GameIntroPage` currently initializes `progress` with `useState(() => ...)` — keep that in mind if adding an embedded `learn` game or direct cross-game links.)
4. **Tests to maintain (`tests/`):**
   - `tvlink.test.ts` — the TV and phone link: messages, clocks, proof of the secret, the QR code, and that no picture can leave the phone
   - `coding.test.ts`, `coding-ui.test.tsx` — Code Quest: joining blocks, running every block, winning every lesson and ready-made game, its pages and saving
   - `home.test.tsx` — order of the shelves, a picture for every card and its size, Dino Convoy only as a locked sign, stage eggs
   - `games-registry.test.ts` — verifies every React game has a component, every `embedSrc` exists in `public/`, no external scripts, plus smoke/engine tests for embedded games
   - `playgate.test.ts`, `playgate-ui.test.tsx` — code verification, parent code, timer/gate UI
   - `chess-puzzles.test.ts`, `dino-stages.test.ts`, `dino-ui.test.tsx`, `map-countries.test.ts`, `map-feedback.test.ts`, `sudoku.test.ts`, `progress.test.ts`, `scoring.test.ts`, `rotation.test.ts`
