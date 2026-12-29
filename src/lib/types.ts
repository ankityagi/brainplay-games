export type GameId =
  | 'math'
  | 'geography'
  | 'map'
  | 'logic'
  | 'coding'
  | 'chess'
  | 'snake'
  | 'blaster'
  | 'dino'
  | 'roboshooter'
  | 'sudoku'
  | 'racing'
  | 'cricket'
  | 'dinoduel'
  | 'dinotrucks'
  | 'jellyjam'
  | 'basketball'
  | 'leafleap'
  | 'fizzquake'
  | 'runhopbop'
  | 'thunderdrums'
  | 'pawsup'
  | 'handslam'
  | 'dinoconvoy';

/** Games that ship as their own static page (GameMeta.embedSrc) instead of a stage component. */
export type EmbeddedGameId =
  | 'racing'
  | 'cricket'
  | 'dinoduel'
  | 'dinotrucks'
  | 'jellyjam'
  | 'basketball'
  | 'leafleap'
  | 'fizzquake'
  | 'runhopbop'
  | 'thunderdrums'
  | 'pawsup'
  | 'handslam'
  | 'dinoconvoy';

export type GameCategory = 'learn' | 'play';

/** Where a game sits on the home page, from the top down. Games on the `camera` shelf are always free. */
export type Shelf = 'camera' | 'big' | 'learn' | 'classic' | 'grownups';

export interface GameMeta {
  id: GameId;
  title: string;
  tagline: string;
  emoji: string;
  category: GameCategory;
  shelf: Shelf;
  /** The game's own color (light enough for dark text), used on its card and its stage pages. */
  tint: string;
  /**
   * Real pictures of the game for its card: public/cards/<id>.webp, and <id>-live.webp for a short
   * moving clip. Learn games have a drawn picture instead (src/home/LearnArt.tsx).
   */
  pictures?: 'still' | 'live';
  /** A sticker on the card, e.g. "New". Keep it to one game. */
  sticker?: string;
  /**
   * Standalone games that run their own levels (not the 10-stage engine) set this to
   * the path of a static page under `public/`; the game page then embeds it.
   */
  embedSrc?: string;
  /** Card label when the game doesn't use the shared 10 stages, e.g. "2 levels". */
  levelsLabel?: string;
  /**
   * For grown-ups: the game's own page asks for the parent code every time it opens
   * (see public/dino-convoy/lock.js). Play time and free play don't open it, so it isn't
   * wrapped in PlayGate and doesn't use play time up.
   */
  parentOnly?: boolean;
}

export const TOTAL_STAGES = 10;

export interface StageRecord {
  passed: boolean;
  stars: 0 | 1 | 2 | 3;
  bestScore: number;
}

export interface GameProgress {
  unlockedStage: number;
  stages: Record<number, StageRecord>;
}

export interface StageCompletion {
  stage: number;
  passed: boolean;
  stars: 0 | 1 | 2 | 3;
  score: number;
}

export interface StageResult {
  passed: boolean;
  stars: 0 | 1 | 2 | 3;
  score: number;
  /** Shown in place of the score, e.g. what the stage taught. */
  note?: string;
  /** One more thing to do from the result window. */
  extra?: { label: string; onClick: () => void };
}

export interface GameComponentProps {
  stage: number;
  onFinish: (result: StageResult) => void;
}
