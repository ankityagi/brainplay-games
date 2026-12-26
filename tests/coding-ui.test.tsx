import { act } from 'react-dom/test-utils';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { keepCopy, listGames, loadGame } from '../src/games/coding/store';
import { STARTERS } from '../src/games/coding/starters';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
/** Opens a page and waits until the part that loads on its own is there. */
async function open(path: string, ready: string) {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => {
    root = createRoot(host);
    root.render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  });
  for (let i = 0; i < 100 && !host.querySelector(ready); i++) await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  expect(host.querySelector(ready), ready).not.toBeNull();
}
const click = (el: Element | null | undefined) => act(() => { el!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const button = (words: string) => Array.from(host.querySelectorAll('button')).find((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(words));

describe('Code Quest pages', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
  });

  it('its page has the lessons with the stars from before, a way to make a game, and games to change', async () => {
    window.localStorage.setItem('brainplay:progress:coding', JSON.stringify({ unlockedStage: 3, stages: { 1: { passed: true, stars: 3, bestScore: 10 }, 2: { passed: true, stars: 2, bestScore: 8 } } }));
    await open('/coding', '.cq-make');
    expect(host.textContent).toContain('5 / 30 stars earned');
    expect(host.querySelectorAll('a[href^="/coding/stage/"]')).toHaveLength(3);
    expect(host.querySelectorAll('[aria-label="Games to play and change"] article')).toHaveLength(STARTERS.length);
  });
  it('Make a game opens a saved game with Zippy and a start block', async () => {
    await open('/coding', '.cq-make');
    click(host.querySelector('.cq-make'));
    for (let i = 0; i < 50 && !host.querySelector('.cq-name'); i++) await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(host.querySelector<HTMLInputElement>('.cq-name')!.value).toBe('My game');
    expect(host.querySelectorAll('.cq-board [data-b]')).toHaveLength(1);
    expect(listGames()).toHaveLength(1);
  });
  it('a block can be added without dragging, and it is kept', async () => {
    const g = keepCopy(STARTERS[0].project);
    await open(`/coding/make/${g.id}`, '.cq-board');
    const before = host.querySelectorAll('.cq-board [data-b]').length;
    click(host.querySelector('[data-new="tap"]'));
    click(button('Add'));
    expect(host.querySelectorAll('.cq-board [data-b]')).toHaveLength(before + 1);
    await act(async () => { await new Promise((r) => setTimeout(r, 420)); });
    expect(loadGame(g.id)!.levels[0].actors[0].stacks).toHaveLength(2);
    click(button('Undo'));
    expect(host.querySelectorAll('.cq-board [data-b]')).toHaveLength(before);
  });
  it('a game asks before it is deleted', async () => {
    keepCopy(STARTERS[1].project);
    await open('/coding', '.cq-card');
    click(button('Delete Star Shower'));
    expect(listGames()).toHaveLength(1);
    click(Array.from(host.querySelectorAll('.cq-danger'))[0]);
    expect(listGames()).toHaveLength(0);
  });
  it('a game that is not here says so', async () => {
    await open('/coding/play/gone', 'a[href="/"]');
    expect(host.querySelector('canvas')).toBeNull();
  });
});
