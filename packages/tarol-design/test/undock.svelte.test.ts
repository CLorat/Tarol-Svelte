import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../dist/tokens.css';
import { expectAccessible } from './axe.js';
import Undocking from './fixtures/Undocking.svelte';
import UndockingPage from './fixtures/UndockingPage.svelte';
import UndockingTabs from './fixtures/UndockingTabs.svelte';

// The windows are real ones: Playwright's Chromium opens them without a blocker (the blocked case is simulated).
let app: ReturnType<typeof mount> | undefined;
let windows: Window[] = [];
let opens: MockInstance<typeof window.open>;
const open = window.open.bind(window);
beforeEach(() => {
  windows = [];
  opens = vi.spyOn(window, 'open').mockImplementation((...args) => {
    const w = open(...args);
    if (w) windows.push(w);
    return w;
  });
});
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  expect(windows.filter((w) => !w.closed)).toEqual([]);
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});
function render(props: ComponentProps<typeof Undocking> = {}): void {
  app = mount(Undocking, { target: document.body, props });
  flushSync();
}
const values = () =>
  JSON.parse(document.querySelector('[data-testid=values]')?.textContent ?? '{}') as Record<string, unknown>;
const there = (selector: string, w = windows.at(-1)) => w?.document.querySelector<HTMLElement>(selector) ?? null;
const button = (text: string) =>
  [...(windows.at(-1)?.document.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim().startsWith(text));
async function undock(): Promise<Window> {
  await page.getByRole('button', { name: 'Open bids' }).click();
  await vi.waitFor(() => {
    expect(there('[data-testid=part]')).not.toBeNull();
  });
  return windows[0]!;
}

describe('undock', () => {
  it('draws the part in a window of its own, with the app’s styles, theme, language, title and context', async () => {
    render({ locale: 'de', theme: 'dark' });
    await expect.element(page.getByTestId('part')).toHaveAttribute('data-out', 'false');
    const w = await undock();
    expect(document.querySelector('[data-testid=part]')).toBeNull();
    expect(there('[data-testid=part]')?.dataset['out']).toBe('true');
    expect(w.document.compatMode).toBe('CSS1Compat');
    expect(w.document.title).toBe('Bids');
    expect(there('[data-testid=text]')?.textContent).toBe('Schließen');
    const root = there('.t-root');
    expect(root?.lang).toBe('de');
    expect(root?.dataset).toMatchObject({ theme: 'dark', density: 'compact', motion: 'reduce' });
    const here = document.querySelector('.t-root');
    expect(here && getComputedStyle(here).backgroundColor).not.toBe('rgb(255, 255, 255)');
    expect(root && w.getComputedStyle(root).backgroundColor).toBe(here && getComputedStyle(here).backgroundColor);
    const bid = button('Bid');
    expect(bid && w.getComputedStyle(bid).borderRadius).toBe('6px'); // the component's own CSS
    await expectAccessible(w.document.documentElement);
    await expectAccessible();
  });

  it('shares the state both ways, and comes back with it', async () => {
    render();
    await undock();
    button('Bid')?.click();
    button('Bid')?.click();
    await vi.waitFor(() => {
      expect(button('Bid')?.textContent.trim()).toBe('Bid 2');
    });
    const input = there('input') as HTMLInputElement;
    input.value = 'Mary';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => {
      expect(values()).toEqual({ undocked: true, count: 2, name: 'Mary' });
    });
    await page.getByRole('button', { name: 'Rename' }).click();
    expect(windows[0]?.document.title).toBe('All bids');
    await page.getByRole('button', { name: 'Bring it back' }).click();
    expect(windows[0]?.closed).toBe(true);
    await expect.element(page.getByRole('button', { name: 'Bid 2' })).toBeInTheDocument();
    await expect.element(page.getByRole('textbox', { name: 'Name' })).toHaveValue('Mary');
    expect(values()['undocked']).toBe(false);
    await expect.element(page.getByRole('button', { name: 'Open bids' })).toHaveFocus(); // what opened it
  });

  it('comes back when somebody closes the window, and takes no focus for it', async () => {
    render();
    const w = await undock();
    const rename = page.getByRole('button', { name: 'Rename' });
    rename.element().focus();
    w.close();
    await expect.element(page.getByTestId('part')).toHaveAttribute('data-out', 'false');
    await expect.element(rename).toHaveFocus();
    expect(values()['undocked']).toBe(false);
    await undock(); // and once more
    expect(windows).toHaveLength(2);
  });

  it('comes to the front when the app asks for it, from anywhere on the page', async () => {
    render();
    const ask = page.getByRole('button', { name: 'Where are they' });
    await ask.click(); // it is in the page: nothing to show, and no window
    expect(windows).toHaveLength(0);
    const focus = vi.spyOn(await undock(), 'focus');
    await ask.click();
    expect(focus).toHaveBeenCalledOnce();
  });

  it('closes its window when the app sets undocked to false, goes away or leaves the page', async () => {
    render();
    const first = await undock();
    await page.getByRole('button', { name: 'Close bids' }).click();
    expect(first.closed).toBe(true);
    await undock();
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    expect(windows[1]?.closed).toBe(true);
    await undock();
    await page.getByRole('button', { name: 'Remove' }).click();
    expect(windows[2]?.closed).toBe(true);
  });

  it('follows the theme and the styles that arrive later', async () => {
    const props = $state<ComponentProps<typeof Undocking>>({});
    render(props);
    const w = await undock();
    props.theme = 'dark';
    await vi.waitFor(() => {
      expect(there('.t-root')?.dataset['theme']).toBe('dark');
    });
    const style = document.createElement('style');
    style.textContent = 'h2 { letter-spacing: 7px }';
    document.head.append(style);
    const spacing = () => w.getComputedStyle(there('h2') as Element).letterSpacing;
    await vi.waitFor(() => {
      expect(spacing()).toBe('7px');
    });
    style.remove();
    await vi.waitFor(() => {
      expect(spacing()).toBe('normal');
    });
  });

  it('shows notifications and dialogs in the window somebody works in', async () => {
    render();
    const w = await undock();
    button('Save')?.click();
    await vi.waitFor(() => {
      expect(there('.t-toast')?.textContent).toContain('Saved');
    });
    const ask = button('Ask');
    ask?.focus();
    ask?.click();
    await vi.waitFor(() => {
      expect(there('dialog')?.matches(':modal')).toBe(true);
    });
    const rename = page.getByRole('button', { name: 'Rename' });
    rename.element().focus(); // somebody goes on in the app's window: the dialog is not modal there
    const closed = new Promise((done) => there('dialog')?.addEventListener('close', done));
    there('.t-dialog-close')?.click();
    await closed;
    expect(w.document.activeElement).toBe(ask);
    await expect.element(rename).toHaveFocus();
  });

  it('a link leads the app’s window, through the app’s router', async () => {
    const onlink = vi.fn();
    render({ onlink });
    await undock();
    const link = there('a');
    link?.click();
    expect(onlink).toHaveBeenCalledWith('/bids/1');
    expect(document.querySelectorAll('a')).toHaveLength(0); // nothing stays behind
    const ctrl = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    link?.addEventListener('click', (e) => {
      setTimeout(() => {
        e.preventDefault();
      });
    });
    there('main, .t-undocked')?.parentElement?.addEventListener('click', (e) => {
      e.preventDefault(); // the test's own: no new tab
    });
    link?.dispatchEvent(ctrl);
    expect(onlink).toHaveBeenCalledTimes(1);
  });

  it('says that the browser blocked the window, and the part stays', async () => {
    opens.mockReturnValueOnce(null);
    render();
    await page.getByRole('button', { name: 'Open bids' }).click();
    await expect.element(page.getByText(/blocked the window/)).toHaveAttribute('role', 'alert');
    await expect.element(page.getByTestId('part')).toHaveAttribute('data-out', 'false');
    expect(values()['undocked']).toBe(false);
    await expectAccessible();
    await undock(); // allowed now
    await page.getByRole('button', { name: 'Bring it back' }).click();
    await expect.element(page.getByText(/blocked the window/)).not.toBeInTheDocument();
  });

  it('leaves what stands in its place, and a blocked window, to the app', async () => {
    const onblocked = vi.fn();
    opens.mockReturnValueOnce(null);
    render({ away: true, onblocked });
    await page.getByRole('button', { name: 'Open bids' }).click();
    expect(onblocked).toHaveBeenCalledTimes(1);
    await expect.element(page.getByText(/blocked the window/)).not.toBeInTheDocument();
    await undock();
    await expect.element(page.getByText(/Elsewhere/)).toBeInTheDocument();
    await page.getByRole('button', { name: 'Dock' }).click();
    await expect.element(page.getByTestId('part')).toBeInTheDocument();
  });
});

describe('undock tabs', () => {
  const texts = () => values()['texts'];

  it('opens the selected panel in a window and keeps it there while another tab is selected', async () => {
    app = mount(UndockingTabs, { target: document.body });
    await page.getByRole('tab', { name: 'Bids' }).click();
    await page.getByRole('textbox', { name: 'Note bids' }).fill('late');
    await page.getByRole('button', { name: 'Open “Bids” in its own window' }).click();
    await vi.waitFor(() => {
      expect(there('[data-testid=bids]')?.dataset['out']).toBe('true');
    });
    expect(windows[0]?.document.title).toBe('Bids');
    expect((there('input') as HTMLInputElement).value).toBe('late');
    await expect.element(page.getByRole('tabpanel', { name: 'Bids' })).toMatchTextContent(/in its own window/);
    await expectAccessible();

    await page.getByRole('tab', { name: 'History' }).click();
    await expect.element(page.getByRole('tabpanel', { name: 'History' })).toMatchTextContent(/Panel history/);
    expect(windows[0]?.closed).toBe(false);
    await page.getByRole('button', { name: 'Open “History” in its own window' }).click();
    await vi.waitFor(() => {
      expect(values()['undocked']).toEqual(['bids', 'history']);
    });
    expect(windows).toHaveLength(2);

    await page.getByRole('tab', { name: 'Bids' }).click();
    const input = there('input', windows[0]) as HTMLInputElement;
    input.value = 'later';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const panel = page.getByRole('tabpanel', { name: 'Bids' });
    await page.getByRole('button', { name: 'Bring it back' }).first().click(); // the one beside the tabs
    expect(windows[0]?.closed).toBe(true);
    await expect.element(panel.getByRole('textbox')).toHaveValue('later');
    await expect.element(page.getByRole('button', { name: 'Open “Bids” in its own window' })).toHaveFocus();
    expect(texts()).toEqual({ bids: 'later' });
    expect(values()['undocked']).toEqual(['history']);
  });

  it('the arrow keys still move between the tabs', async () => {
    app = mount(UndockingTabs, { target: document.body });
    page.getByRole('tab', { name: 'Details' }).element().focus();
    await userEvent.keyboard('{End}{ArrowLeft}');
    await expect.element(page.getByRole('tab', { name: 'Bids' })).toHaveFocus();
    await expect.element(page.getByRole('tabpanel', { name: 'Bids' })).toBeInTheDocument();
  });
});

describe('a part of a page that is in a window', () => {
  it('opens from the window it was clicked in, leads the app, and closes with that window', async () => {
    app = mount(UndockingPage, { target: document.body });
    flushSync();
    await page.getByRole('button', { name: 'Open page' }).click();
    await vi.waitFor(() => {
      expect(there('[data-testid=bids]')).not.toBeNull();
    });
    const outer = windows[0]!;
    // a browser lets only the window that was clicked in open another one
    const openThere = outer.open.bind(outer);
    vi.spyOn(outer, 'open').mockImplementation((...args) => {
      const w = openThere(...args);
      if (w) windows.push(w);
      return w;
    });
    const undockBids = () => outer.document.querySelector<HTMLElement>('.t-undock-tab')!;
    undockBids().focus();
    undockBids().click();
    await vi.waitFor(() => {
      expect(windows).toHaveLength(2);
      expect(there('[data-testid=bids]')?.dataset['out']).toBe('true');
    });
    expect(opens).toHaveBeenCalledOnce();
    expect(there('[data-testid=bids]', outer)).toBeNull();

    there('a')?.click();
    expect(location.hash).toBe('#/bids/1');

    // brought back from the outer window: focus stays with the button there
    [...outer.document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Bring it back')?.focus();
    (outer.document.activeElement as HTMLElement).click();
    await vi.waitFor(() => {
      expect(windows[1]?.closed).toBe(true);
      expect(outer.document.activeElement).toBe(undockBids());
    });
    undockBids().click();
    await vi.waitFor(() => {
      expect(windows).toHaveLength(3);
    });
    outer.close();
    await vi.waitFor(() => {
      expect(windows[2]?.closed).toBe(true);
    });
  });
});
