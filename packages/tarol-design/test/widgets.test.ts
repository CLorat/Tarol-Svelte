import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../dist/tokens.css';
import { expectAccessible } from './axe.js';
import ManyTabs from './fixtures/ManyTabs.svelte';
import Toolbar from './fixtures/Toolbar.svelte';
import Widgets from './fixtures/Widgets.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});
function render<P extends Record<string, unknown>>(component: Component<P>, props: NoInfer<P> = {} as P): void {
  app = mount(component, { target: document.body, props });
  flushSync();
}
const values = () =>
  JSON.parse(document.querySelector('[data-testid=values]')?.textContent ?? '{}') as {
    artist: string | null;
    date: string | null;
    tab: string;
    chosen: string[];
    queries: string[];
  };
const focused = () => document.activeElement;
const open = (el: Element | null) => el?.closest('[popover]')?.matches(':popover-open') ?? false;

describe('combobox', () => {
  it('shows the label of a value set from outside or chosen before its options arrived (Tarol Atlas 11, 13)', async () => {
    render(Widgets, { late: true });
    const artist = page.getByRole('combobox', { name: 'Artist' });
    const painter = page.getByRole('combobox', { name: 'Painter' });
    await expect.element(painter).toHaveValue('');
    await page.getByRole('button', { name: 'Load painters' }).click();
    await expect.element(painter).toHaveValue('Berthe Morisot');
    await page.getByRole('button', { name: 'Pick Manet' }).click();
    await expect.element(artist).toHaveValue('Édouard Manet');
    expect(values().artist).toBe('manet');
    // typing keeps the text; leaving the field shows the chosen option again
    await artist.fill('Mor');
    await expect.element(artist).toHaveValue('Mor');
    await userEvent.tab();
    await expect.element(artist).toHaveValue('Édouard Manet');
  });

  it('filters as you type, moves with the arrows and chooses with Enter', async () => {
    render(Widgets);
    const input = page.getByRole('combobox', { name: 'Artist' });
    await userEvent.click(input);
    await userEvent.keyboard('m');
    const list = document.querySelector('[role=listbox]');
    expect(open(list)).toBe(true);
    await expect.element(input).toHaveAttribute('aria-expanded', 'true');
    // "m" is in Monet, Morisot, Manet; Mary Cassatt too ("Mary")
    expect([...(list?.querySelectorAll('[role=option]') ?? [])].map((o) => o.textContent.trim())).toEqual([
      'Claude Monet',
      'Berthe Morisot',
      'Édouard Manet',
      'Mary Cassatt',
    ]);
    await userEvent.keyboard('o');
    expect(list?.querySelectorAll('[role=option]')).toHaveLength(2);
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    const active = input.element().getAttribute('aria-activedescendant');
    expect(document.getElementById(active ?? '')?.textContent.trim()).toBe('Berthe Morisot');
    expect(focused()).toBe(input.element()); // focus never leaves the input
    await expectAccessible();
    await userEvent.keyboard('{Enter}');
    expect(values().artist).toBe('morisot');
    await expect.element(input).toHaveValue('Berthe Morisot');
    expect(open(list)).toBe(false);
  });

  it('wraps, closes on Escape, clears on a second Escape', async () => {
    render(Widgets);
    const input = page.getByRole('combobox', { name: 'Artist' });
    await userEvent.click(input);
    await userEvent.keyboard('{ArrowUp}');
    const active = () => document.getElementById(input.element().getAttribute('aria-activedescendant') ?? '');
    expect(active()?.textContent.trim()).toBe('Mary Cassatt');
    await userEvent.keyboard('{ArrowDown}');
    expect(active()?.textContent.trim()).toBe('Claude Monet');
    await userEvent.keyboard('{Enter}');
    expect(values().artist).toBe('monet');
    await userEvent.keyboard('{ArrowDown}{Escape}');
    expect(open(document.querySelector('[role=listbox]'))).toBe(false);
    await userEvent.keyboard('{Escape}');
    await expect.element(input).toHaveValue('');
    expect(values().artist).toBeNull();
  });

  it('chooses by click, keeps the focus, and restores the label when left half-typed', async () => {
    render(Widgets);
    const input = page.getByRole('combobox', { name: 'Artist' });
    await userEvent.click(input);
    await userEvent.click(page.getByRole('option', { name: 'Édouard Manet' }));
    expect(values().artist).toBe('manet');
    expect(focused()).toBe(input.element());
    await userEvent.keyboard('{Backspace}{Backspace}x');
    await userEvent.tab();
    await expect.element(input).toHaveValue('Édouard Manet');
    expect(values().artist).toBe('manet');
  });

  it('shows the no-results text from the catalogue and reports queries for a server search', async () => {
    render(Widgets, { serverSide: true, locale: 'de' });
    const input = page.getByRole('combobox', { name: 'Artist' });
    await userEvent.click(input);
    await userEvent.keyboard('Ma');
    expect(values().queries).toEqual(['M', 'Ma']);
    expect(document.querySelectorAll('[role=option]')).toHaveLength(1);
    await userEvent.keyboard('x');
    await expect.element(page.getByText('Keine Treffer.')).toBeVisible();
    await expectAccessible();
  });
});

describe('date field', () => {
  it('binds an ISO date, null when empty, and passes axe', async () => {
    render(Widgets);
    const input = page.getByLabelText('Ends on');
    await expect.element(input).toHaveAttribute('type', 'date');
    await expect.element(input).toHaveAttribute('min', '2026-01-01');
    await userEvent.fill(input, '2026-12-24');
    expect(values().date).toBe('2026-12-24');
    await userEvent.clear(input);
    expect(values().date).toBeNull();
    await expectAccessible();
  });
});

describe('menu button', () => {
  it('opens on Enter at the first item, skips disabled items, chooses with Enter', async () => {
    render(Widgets);
    const button = page.getByRole('button', { name: 'Actions' });
    await expect.element(button).toHaveAttribute('aria-haspopup', 'menu');
    button.element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(button).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(() => focused()?.textContent.trim()).toBe('Edit');
    await expectAccessible();
    await userEvent.keyboard('{ArrowDown}');
    expect(focused()?.textContent.trim()).toBe('Delete'); // Archive is disabled
    await userEvent.keyboard('{ArrowDown}');
    expect(focused()?.textContent.trim()).toBe('Edit'); // wraps
    await userEvent.keyboard('{End}{Enter}');
    expect(values().chosen).toEqual(['delete']);
    expect(open(document.querySelector('[role=menu]'))).toBe(false);
    expect(focused()).toBe(button.element());
  });

  it('opens on Arrow Up at the last item; Escape closes and returns focus', async () => {
    render(Widgets);
    const button = page.getByRole('button', { name: 'Actions' });
    button.element().focus();
    await userEvent.keyboard('{ArrowUp}');
    await expect.poll(() => focused()?.textContent.trim()).toBe('Delete');
    await userEvent.keyboard('{Escape}');
    expect(open(document.querySelector('[role=menu]'))).toBe(false);
    expect(focused()).toBe(button.element());
    expect(values().chosen).toEqual([]);
  });

  it('has the focus at once: the next key can be quicker than the event of the browser', () => {
    render(Widgets);
    const button = page.getByRole('button', { name: 'Actions' }).element() as HTMLElement;
    button.focus();
    button.click(); // as Enter does
    expect(focused()?.textContent.trim()).toBe('Edit');
    const press = (key: string) => focused()?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    press('Escape');
    expect(open(document.querySelector('[role=menu]'))).toBe(false);
    expect(focused()).toBe(button);
    press('ArrowUp');
    press('ArrowUp');
    expect(focused()?.textContent.trim()).toBe('Edit');
  });

  it('toggles by click and closes on a click outside', async () => {
    render(Widgets);
    const button = page.getByRole('button', { name: 'Actions' });
    await userEvent.click(button);
    expect(open(document.querySelector('[role=menu]'))).toBe(true);
    await userEvent.click(button);
    expect(open(document.querySelector('[role=menu]'))).toBe(false);
    await userEvent.click(button);
    await userEvent.click(page.getByRole('heading', { name: 'Widgets' }));
    expect(open(document.querySelector('[role=menu]'))).toBe(false);
  });
});

describe('menu button over a text', () => {
  const button = () => page.getByRole('button', { name: 'Look' });
  const text = () => page.getByRole('textbox', { name: 'Text' });
  const menu = () => document.querySelector('[role=menu]');

  it('opened with the mouse it leaves the focus in the text, before and after a choice', async () => {
    render(Toolbar);
    await userEvent.click(text());
    await userEvent.click(button());
    expect(open(menu())).toBe(true);
    expect(focused()).toBe(text().element());
    await expectAccessible();
    await userEvent.click(page.getByRole('menuitemcheckbox', { name: 'Italic' }));
    expect(open(menu())).toBe(false);
    expect(focused()).toBe(text().element());
    await expect.element(page.getByTestId('chosen')).toHaveTextContent('italic');
  });

  it('opened by a key it takes the focus as always, also after a mouse opened it', async () => {
    render(Toolbar);
    await userEvent.click(text());
    await userEvent.click(button());
    await userEvent.keyboard('{Escape}');
    expect(open(menu())).toBe(false);
    button().element().focus();
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => focused()?.textContent.trim()).toContain('Bold');
    await userEvent.keyboard('{Escape}');
    expect(focused()).toBe(button().element());
    // a command that opens it is no pointer either
    await userEvent.click(button());
    await userEvent.click(text());
    (button().element() as HTMLElement).click();
    expect(focused()?.textContent.trim()).toContain('Bold');
  });

  it('says what is on, shows a shortcut beside the name and a line between two sorts', async () => {
    render(Toolbar);
    await userEvent.click(button());
    const bold = page.getByRole('menuitemcheckbox', { name: 'Bold', exact: true });
    await expect.element(bold).toHaveAttribute('aria-checked', 'true');
    // the colours of the system give every border one of their own: a sign that isn't meant has to be away, not see-through
    const sign = (name: string) =>
      getComputedStyle(page.getByRole('menuitemcheckbox', { name }).element(), '::before').visibility;
    expect([sign('Bold'), sign('Italic')]).toEqual(['visible', 'hidden']);
    expect(bold.element().querySelector('kbd')?.textContent).toBe('Ctrl+B');
    expect(bold.element().querySelector('b')?.textContent).toBe('Bold');
    expect(menu()?.querySelectorAll('hr')).toHaveLength(1);
    await expect.element(page.getByRole('menuitem', { name: 'Without' })).toBeVisible();
    await userEvent.click(bold);
    await userEvent.click(button());
    await expect.element(bold).toHaveAttribute('aria-checked', 'false');
  });

  it('passes its attributes to the button, and one that is off opens nothing', async () => {
    render(Toolbar, { disabled: true });
    await expect.element(button()).toHaveAttribute('title', 'How the letters look');
    (button().element() as HTMLElement).click();
    expect(open(menu())).toBe(false);
    button().element().focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(open(menu())).toBe(false);
  });
});

describe('tabs', () => {
  it('many tabs at 360 px: the tab list scrolls in itself, the page does not, the focused tab is visible (TS-18)', async () => {
    await page.viewport(360, 740);
    try {
      render(ManyTabs);
      const list = document.querySelector<HTMLElement>('[role=tablist]');
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
      expect(list?.scrollWidth).toBeGreaterThan(list?.clientWidth ?? 0);
      expect(list?.scrollHeight).toBeLessThanOrEqual(list?.clientHeight ?? 0); // no vertical scroll from the underline
      page.getByRole('tab', { name: 'Persönliche Daten' }).element().focus();
      await userEvent.keyboard('{End}');
      const last = page.getByRole('tab', { name: 'Datenschutz' }).element();
      expect(document.activeElement).toBe(last);
      const box = last.getBoundingClientRect();
      const frame = list?.getBoundingClientRect();
      expect(box.left).toBeGreaterThanOrEqual(frame?.left ?? 0);
      expect(box.right).toBeLessThanOrEqual((frame?.right ?? 0) + 0.5);
      // the focus ring is drawn inside the tab, so the scrolling list does not clip it
      const style = getComputedStyle(last);
      expect(style.outlineStyle).not.toBe('none');
      expect(parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)).toBeLessThanOrEqual(0);
      await expectAccessible();
    } finally {
      await page.viewport(1024, 768);
    }
  });

  it('asks what is in the panel that would go, and not what is kept', async () => {
    render(Widgets);
    const tab = (name: string) => page.getByRole('tab', { name });
    const heard: { readonly panel: string; readonly go: () => void }[] = [];
    const end = new AbortController();
    onTestFinished(() => {
      end.abort();
    });
    document.body.addEventListener(
      't-leave',
      (e) => {
        heard.push({ panel: (e.target as Element).textContent, go: (e as CustomEvent<() => void>).detail });
        e.preventDefault();
      },
      { signal: end.signal },
    );
    await tab('Details').click(); // it is shown: nothing goes
    expect(heard).toEqual([]);
    await tab('Bids').click();
    expect([heard.map((h) => h.panel), values().tab]).toEqual([['Panel details'], 'details']);
    heard[0]?.go();
    await expect.poll(() => values().tab).toBe('bids');
    expect(focused()?.textContent).toBe('Bids');
    end.abort();
    await userEvent.keyboard('{ArrowRight}');
    expect(values().tab).toBe('history');
  });

  it('one tab stop; arrows select with wrap; Home/End; the panel is labelled by its tab', async () => {
    render(Widgets);
    const details = page.getByRole('tab', { name: 'Details' });
    await expect.element(details).toHaveAttribute('aria-selected', 'true');
    await expect.element(page.getByRole('tab', { name: 'Bids' })).toHaveAttribute('tabindex', '-1');
    details.element().focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(values().tab).toBe('bids');
    expect(focused()?.textContent).toBe('Bids');
    await expect.element(page.getByRole('tabpanel', { name: 'Bids' })).toHaveTextContent('Panel bids');
    await userEvent.keyboard('{End}');
    expect(values().tab).toBe('history');
    await userEvent.keyboard('{ArrowRight}');
    expect(values().tab).toBe('details');
    await userEvent.keyboard('{ArrowLeft}');
    expect(values().tab).toBe('history');
    await userEvent.keyboard('{Home}');
    expect(values().tab).toBe('details');
    await userEvent.tab();
    expect(focused()?.getAttribute('role')).toBe('tabpanel');
    await expectAccessible();
  });
});

describe('themes', () => {
  it.each(['light', 'dark'] as const)('the open widgets pass axe in the %s theme', async (theme) => {
    render(Widgets, { theme });
    await userEvent.click(page.getByRole('combobox', { name: 'Artist' }));
    await expectAccessible();
  });
});
