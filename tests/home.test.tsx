import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'react-dom/test-utils';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/App';
import { GAMES, usesPlayTime } from '../src/lib/games';
import { LEARN_ART } from '../src/home/LearnArt';

const CARDS = resolve(__dirname, '../public/cards');
let host: HTMLDivElement;
let root: Root;
function render(path: string) {
  host = document.createElement('div');
  document.body.appendChild(host);
  act(() => {
    root = createRoot(host);
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>,
    );
  });
}
const links = (el: Element) => Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href'));

describe('home page', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it('puts camera games on top, then big games, Learn, and the simple arcade games last', () => {
    render('/');
    expect(links(host.querySelector('#shelf-big')!)).toEqual(['/leafleap', '/basketball', '/racing', '/dinotrucks', '/jellyjam', '/dinoduel', '/cricket']);
    expect(links(host.querySelector('#shelf-classic')!)).toEqual(['/dino', '/roboshooter', '/blaster', '/chess', '/snake']);
    expect(Array.from(host.querySelectorAll('section[id^="shelf-"]')).map((s) => s.id)).toEqual(['shelf-camera', 'shelf-big', 'shelf-learn', 'shelf-classic']);
    const learn = links(host.querySelector('#shelf-learn')!);
    expect(learn.slice().sort()).toEqual(GAMES.filter((g) => g.category === 'learn').map((g) => `/${g.id}`).sort());
  });

  it('shows every game once, and Dino Convoy only as a small sign at the bottom with no picture', () => {
    render('/');
    for (const g of GAMES) expect(links(host).filter((h) => h === `/${g.id}`), g.id).toHaveLength(1);
    const convoy = host.querySelector('a[href="/dinoconvoy"]')!;
    expect(convoy.closest('footer')).not.toBeNull();
    expect(convoy.querySelector('img')).toBeNull();
    expect(links(host.querySelector('footer')!)).toEqual(['/dinoconvoy', '/parent']);
  });

  it('has a picture for every card, small enough to load quickly', () => {
    let total = 0;
    for (const g of GAMES.filter((x) => x.shelf !== 'grownups')) {
      if (!g.pictures) {
        expect(LEARN_ART[g.id], g.id).toBeDefined();
        continue;
      }
      const files = [`${g.id}.webp`, ...(g.pictures === 'live' ? [`${g.id}-live.webp`] : [])];
      for (const f of files) {
        expect(existsSync(resolve(CARDS, f)), f).toBe(true);
        const kb = statSync(resolve(CARDS, f)).size / 1024;
        expect(kb, f).toBeLessThan(f.includes('-live') ? 500 : 130);
        total += kb;
      }
    }
    expect(total).toBeLessThan(3200);
  });

  it('opens Fizzquake with no play time and takes none, while other Play games still ask for a code', () => {
    render('/fizzquake');
    expect(host.querySelector('iframe')!.getAttribute('src')).toBe('/fizzquake/index.html');
    expect(host.textContent).not.toContain('Play time needed');
    expect(host.querySelector('header')!.textContent).not.toMatch(/left|Free play/);
    act(() => root.unmount());
    host.remove();
    render('/leafleap');
    expect(host.querySelector('iframe')).toBeNull();
    expect(host.textContent).toContain('Play time needed');
  });

  it('keeps every camera game together with what it needs, and none of them takes play time', () => {
    render('/');
    const camera = GAMES.filter((g) => g.shelf === 'camera');
    expect(camera.map((g) => g.id)).toContain('fizzquake');
    expect(links(host.querySelector('#shelf-camera')!)).toEqual(camera.map((g) => `/${g.id}`));
    for (const g of camera) {
      expect(g.embedSrc, g.id).toBeDefined();
      expect(usesPlayTime(g), g.id).toBe(false);
    }
    // the needs are said once, for all of them
    expect(host.querySelectorAll('#shelf-camera .bp-needs')).toHaveLength(1);
    expect(host.querySelector('#shelf-camera .bp-needs')!.textContent).toContain('never saved or sent');
    // every other Play game but the grown-ups' one still needs play time
    expect(GAMES.filter((g) => !usesPlayTime(g)).map((g) => g.shelf).sort()).toEqual([...camera.map(() => 'camera'), 'grownups', ...Array(6).fill('learn')].sort());
  });

  it('shows the stars earned on a card', () => {
    window.localStorage.setItem('brainplay:progress:math', JSON.stringify({ unlockedStage: 2, stages: { 1: { passed: true, stars: 3, bestScore: 10 } } }));
    render('/');
    expect(host.querySelector('a[href="/math"]')!.textContent).toContain('★ 3');
  });
});

describe('stage pages', () => {
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it('opens stages in order and keeps later ones locked', () => {
    window.localStorage.setItem('brainplay:progress:logic', JSON.stringify({ unlockedStage: 3, stages: { 1: { passed: true, stars: 3, bestScore: 10 }, 2: { passed: true, stars: 1, bestScore: 6 } } }));
    render('/logic');
    expect(links(host.querySelector('main')!)).toEqual(['/logic/stage/1', '/logic/stage/2', '/logic/stage/3']);
    expect(host.querySelectorAll('[aria-disabled]')).toHaveLength(7);
    expect(host.textContent).toContain('4 / 30 stars earned');
  });
});
