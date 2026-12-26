/** Ready-made games to play, look inside and change. tests/coding.test.ts plays each of them through. */
import { B, game, ground, level, who } from './kit';
import { Project } from './model';

export interface Starter {
  project: Project;
  about: string;
}

const starShower = game('star-shower', 'Star Shower', [
  level(
    'candy',
    who('basket', 'basket', 400, ground('candy', 'basket'), {}, [B('start'), B('speed', { speed: 'fast' }), B('steer', { how: 'sides' })], [B('reach', { n: 10 }), B('sound', { sound: 'yay' }), B('win')]),
    who('star', 'star', 400, 40, {}, [B('start'), B('hide'), B('forever', {}, { body: [B('copy', { who: 'me' }), B('wait', { n: 1.5 })] })],
      [B('copied'), B('goto', { spot: 'top' }), B('down', { n: 1 }), B('until', {}, { test: B('edge'), body: [B('down', { n: 1 })] }), B('remove')],
      [B('touch', { who: 'basket' }), B('plus', { n: 1 }), B('sound', { sound: 'coin' }), B('remove')]),
    who('bomb', 'bomb', 200, 40, {}, [B('start'), B('hide'), B('forever', {}, { body: [B('wait', { n: 3 }), B('copy', { who: 'me' })] })],
      [B('copied'), B('goto', { spot: 'top' }), B('down', { n: 1 }), B('until', {}, { test: B('edge'), body: [B('down', { n: 1 })] }), B('remove')],
      [B('touch', { who: 'basket' }), B('hurt'), B('sound', { sound: 'boom' }), B('remove')]),
  ),
]);

const guard = (id: string, x: number, y: number, hero: string) =>
  who(id, 'wisp', x, y, { size: 0.8 }, [B('start'), B('forever', {}, { body: [B('ahead', { n: 1 }), B('if', {}, { test: B('edge'), body: [B('turn')] })] })], [B('touch', { who: hero }), B('sound', { sound: 'uhoh' })]);
const door = (x: number, y: number, need: number) =>
  who('door', 'door', x, y, {}, [B('touch', { who: 'nova' }), B('ifelse', {}, { test: B('score', { cmp: 'atleast', n: need }), body: [B('sound', { sound: 'magic' }), B('next')], other: [B('say', { text: 'Find the key first!' })] })]);
const theKey = (x: number, y: number) => who('key', 'key', x, y, {}, [B('touch', { who: 'nova' }), B('plus', { n: 1 }), B('sound', { sound: 'coin' }), B('remove')]);
const explorer = (x: number, y: number) =>
  who('nova', 'nova', x, y, { size: 0.75 }, [B('start'), B('steer', { how: 'all' })], [B('touch', { who: 'ghost' }), B('hurt'), B('goto', { spot: 'home' })]);
const keyQuest = game('key-quest', 'Key Quest', [
  level('cave', explorer(75, 420), door(720, 420, 1), theKey(75, 95), guard('ghost', 300, 250, 'nova'), who('wall', 'crate', 200, 350), who('wall2', 'crate', 550, 350), who('wall3', 'crate', 550, 150)),
  level('castle', explorer(75, 250), door(720, 90, 2), theKey(700, 440), guard('ghost', 400, 152, 'nova'), guard('ghost2', 300, 370, 'nova'), who('wall', 'crate', 250, 250), who('wall2', 'crate', 450, 250), who('wall3', 'crate', 650, 250)),
]);
// the second ghost hurts too
keyQuest.levels[1].actors[0].stacks.push(...who('x', 'egg', 0, 0, {}, [B('touch', { who: 'ghost2' }), B('hurt'), B('goto', { spot: 'home' })]).stacks.map((s) => ({ ...s, x: 290 })));

const fire = () => who('fire', 'spark', 400, 30, {}, [B('start'), B('hide')], [B('copied'), B('speed', { speed: 'turbo' }), B('until', {}, { test: B('edge'), body: [B('ahead', { n: 1 })] }), B('remove')], [B('touch', { who: 'any' }), B('if', {}, { test: B('not', {}, { a: B('touching', { who: 'ship' }) }), body: [B('remove')] })]);
const ship = (enemy: string) =>
  who('ship', 'saucer', 110, 250, {}, [B('start'), B('speed', { speed: 'fast' }), B('steer', { how: 'all' })], [B('key', { key: 'a' }), B('copy', { who: 'fire' }), B('sound', { sound: 'zap' }), B('wait', { n: 0.5 })], [B('touch', { who: enemy }), B('hurt'), B('sound', { sound: 'uhoh' })]);
const spaceZap = game('space-zap', 'Space Zap', [
  level('space', ship('bat'), fire(),
    who('bat', 'flap', 700, 100, { flip: true }, [B('start'), B('hide'), B('forever', {}, { body: [B('copy', { who: 'me' }), B('wait', { n: 1.5 })] })],
      [B('copied'), B('goto', { spot: 'rightside' }), B('left', { n: 1 }), B('until', {}, { test: B('edge'), body: [B('left', { n: 1 })] }), B('remove')],
      [B('touch', { who: 'fire' }), B('plus', { n: 1 }), B('sound', { sound: 'pop' }), B('remove')],
      [B('reach', { n: 8 }), B('next')])),
  level('moon', ship('rock'), fire(),
    who('boss', 'sparky', 660, 230, { size: 2, flip: true, color: '#ff5c4d' }, [B('start'), B('sound', { sound: 'roar' }), B('forever', {}, { body: [B('up', { n: 2 }), B('copy', { who: 'rock' }), B('down', { n: 4 }), B('copy', { who: 'rock' }), B('up', { n: 2 })] })],
      [B('touch', { who: 'fire' }), B('plus', { n: 1 }), B('shrink'), B('grow')], [B('reach', { n: 16 }), B('sound', { sound: 'boom' }), B('win')]),
    who('rock', 'rock', 400, 40, {}, [B('start'), B('hide')], [B('copied'), B('speed', { speed: 'fast' }), B('left', { n: 1 }), B('until', {}, { test: B('edge'), body: [B('left', { n: 1 })] }), B('remove')])),
], 5);

const jumper = (place: string, x: number) =>
  who('zippy', 'zippy', x, ground(place, 'zippy', 0.8), { falls: true, size: 0.8 }, [B('start'), B('steer', { how: 'all' })], [B('touch', { who: 'crab' }), B('hurt'), B('sound', { sound: 'uhoh' }), B('goto', { spot: 'home' })]);
const gem = (id: string, x: number, y: number) => who(id, 'gem', x, y, { size: 0.8 }, [B('touch', { who: 'zippy' }), B('plus', { n: 1 }), B('sound', { sound: 'coin' }), B('remove')]);
const flag = (x: number, y: number) => who('flag', 'flag', x, y, {}, [B('touch', { who: 'zippy' }), B('sound', { sound: 'yay' }), B('next')]);
const crab = (place: string, x: number, slow = true) =>
  who('crab', 'snap', x, ground(place, 'snap', 0.7), { size: 0.7, falls: true }, [B('start'), B('speed', { speed: slow ? 'slow' : 'normal' }), B('forever', {}, { body: [B('ahead', { n: 1 }), B('if', {}, { test: B('edge'), body: [B('turn')] })] })]);
const islandHop = game('island-hop', 'Island Hop', [
  level('beach', jumper('beach', 60), crab('beach', 560), who('i1', 'grass', 260, 340), who('i2', 'grass', 480, 240), who('i3', 'log', 280, 150), gem('g1', 260, 290), gem('g2', 480, 190), gem('g3', 280, 105), flag(730, 394)),
  level('forest', jumper('forest', 60), crab('forest', 500, false), who('i1', 'crate', 250, 386), who('i2', 'grass', 430, 270),
    who('lift', 'log', 620, 200, {}, [B('start'), B('speed', { speed: 'slow' }), B('forever', {}, { body: [B('up', { n: 2 }), B('down', { n: 2 })] })]), who('i3', 'grass', 345, 120), gem('g1', 430, 220), gem('g2', 250, 310), flag(320, 47)),
]);

const petParty = game('pet-party', 'Pet Party', [
  level('valley',
    who('miso', 'miso', 130, ground('valley', 'miso'), { falls: true }, [B('tap'), B('sound', { sound: 'boing' }), B('jump', { n: 3 }), B('say', { text: 'Meow!' })]),
    who('pup', 'pup', 300, ground('valley', 'pup'), { falls: true }, [B('tap'), B('sound', { sound: 'pop' }), B('spin', { n: 2 }), B('say', { text: 'Woof!' })]),
    who('hoppy', 'hoppy', 470, ground('valley', 'hoppy'), { falls: true }, [B('tap'), B('repeat', { n: 3 }, { body: [B('jump', { n: 1 }), B('sound', { sound: 'boing' })] })]),
    who('egg', 'egg', 640, ground('valley', 'egg', 1.3), { size: 1.3, falls: true }, [B('tap'), B('sound', { sound: 'magic' }), B('look', { art: 'sparky' }), B('grow'), B('sound', { sound: 'roar' }), B('wait', { n: 2 }), B('shrink'), B('look', { art: 'egg' })]),
    who('buzz', 'buzz', 400, 130, {}, [B('start'), B('forever', {}, { body: [B('ahead', { n: 1 }), B('if', {}, { test: B('edge'), body: [B('turn')] })] })], [B('tap'), B('sound', { sound: 'tune' }), B('spin', { n: 1 })])),
]);

const sharkEscape = game('shark-escape', 'Shark Escape', [
  level('sea',
    who('finn', 'finn', 120, 400, {}, [B('start'), B('speed', { speed: 'fast' }), B('steer', { how: 'all' })], [B('reach', { n: 8 }), B('sound', { sound: 'yay' }), B('win')]),
    who('chomper', 'chomper', 660, 100, { flip: true }, [B('start'), B('wait', { n: 1 }), B('speed', { speed: 'slow' }), B('forever', {}, { body: [B('toward', { who: 'finn', n: 1 })] })], [B('touch', { who: 'finn' }), B('hurt'), B('sound', { sound: 'uhoh' }), B('goto', { spot: 'home' })]),
    who('gem', 'gem', 400, 250, {}, [B('touch', { who: 'finn' }), B('plus', { n: 1 }), B('sound', { sound: 'coin' }), B('goto', { spot: 'random' })])),
]);

export const STARTERS: Starter[] = [
  { project: petParty, about: 'Tap everyone and see what they do' },
  { project: starShower, about: 'Catch the stars, dodge the fizzers' },
  { project: sharkEscape, about: 'Grab 8 gems before the shark gets you' },
  { project: keyQuest, about: 'Find the key, open the door, mind the ghosts' },
  { project: islandHop, about: 'Run and jump to the flag' },
  { project: spaceZap, about: 'Zap the bats, then beat the dragon' },
];
