import { act } from 'react-dom/test-utils';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/App';
import { make, today } from '../src/lib/playcode';
import { PARENT_CODE, getGate, updateGate } from '../src/lib/playgate';

let host: HTMLDivElement;
function render(path: string) {
  host = document.createElement('div');
  document.body.appendChild(host);
  act(() => {
    createRoot(host).render(
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>,
    );
  });
}
function typeAndSubmit(input: HTMLInputElement, value: string) {
  act(() => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  act(() => {
    input.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

describe('coin gate screens', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => host.remove());

  it('shows the code box on a Play game, then the game after a good code', () => {
    render('/racing');
    expect(host.textContent).toContain('Play time needed');
    expect(host.querySelector('iframe')).toBeNull();
    typeAndSubmit(host.querySelector('#play-code')!, make('p2', 20, 3, today()));
    expect(host.querySelector('iframe')).not.toBeNull();
    expect(host.textContent).toContain('20:00 left');
  });

  it("shows Dino Convoy's own locked page whatever the coin gate says, and uses no play time", () => {
    updateGate((s) => ({ ...s, bankSeconds: 600 }));
    render('/dinoconvoy');
    // the game's page asks for the parent code itself (tests/games-registry.test.ts, "parent lock")
    expect(host.querySelector('iframe')?.getAttribute('src')).toBe('/dino-convoy/index.html');
    expect(host.textContent).not.toContain('left');
    expect(host.querySelector('#play-code')).toBeNull();
    expect(getGate().bankSeconds).toBe(600);
  });

  it('marks Dino Convoy, and only it, as for grown-ups on the home page', () => {
    render('/');
    const cards = Array.from(host.querySelectorAll('a')).filter((a) => a.textContent?.includes('Grown-ups only'));
    expect(cards.map((a) => a.getAttribute('href'))).toEqual(['/dinoconvoy']);
  });

  it('keeps Learn games free', () => {
    render('/math/stage/1');
    expect(host.textContent).not.toContain('Play time needed');
  });

  it('parent page sets a PIN and turns the gate off', () => {
    render('/parent');
    const [a, b] = Array.from(host.querySelectorAll('input')) as HTMLInputElement[];
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(a, '2468');
      a.dispatchEvent(new Event('input', { bubbles: true }));
      set.call(b, '2468');
      b.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => {
      a.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(host.textContent).toContain('Coin gate');
    // anyone can set the PIN on a new device, so this page must not give the parent code away
    expect(host.textContent!.replace(/[\s-]/g, '')).not.toContain(PARENT_CODE);
    const off = Array.from(host.querySelectorAll('button')).find((x) => x.textContent === 'Gate off')!;
    act(() => off.click());
    expect(getGate().enabled).toBe(false);
  });
});
