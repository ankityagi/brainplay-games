/** Short ways to write a game down in code, for the lessons and the ready-made games. */
import { ART } from './art';
import { Actor, ArgValue, Block, Level, Op, Project, SlotKey, TrayKey, makeBlock, uid } from './model';
import { floorOf } from './places';
import { tidy } from './program';

type Inside = Partial<Record<SlotKey, Block> & Record<TrayKey, Block[]>>;
/** One block: its name, its values, and what is inside it. */
export const B = (op: Op, args: Record<string, ArgValue> = {}, inside: Inside = {}): Block => ({ ...makeBlock(op, args), ...inside });

type Looks = Partial<Pick<Actor, 'name' | 'color' | 'size' | 'flip' | 'falls' | 'solid'>>;
export function who(id: string, art: string, x: number, y: number, looks: Looks = {}, ...stacks: Block[][]): Actor {
  return {
    id, art, x, y, name: ART[art].name, size: 1, solid: ART[art].solid, ...looks,
    stacks: tidy(stacks.map((blocks) => ({ id: uid(), x: 0, y: 0, blocks }))),
  };
}
/** The height at which a character stands on the ground of a place. */
export const ground = (place: string, art: string, size = 1) => floorOf(place) - ((ART[art].box[3] - 50) * ART[art].w * size) / 100;

export const level = (place: string, ...actors: Actor[]): Level => ({ id: uid(), place, actors });
export const game = (id: string, name: string, levels: Level[], lives = 3): Project => ({ id, v: 1, name, lives, levels, updated: 0 });
