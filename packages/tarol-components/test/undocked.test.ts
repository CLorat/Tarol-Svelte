import { mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import UndockedList from './fixtures/UndockedList.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('a list in a window of its own (Undock)', () => {
  it('its filter chips and its grid take focus and keys there', async () => {
    const open = vi.spyOn(window, 'open');
    app = mount(UndockedList, { target: document.body });
    await page.getByRole('button', { name: 'Open' }).click();
    const w = open.mock.results[0]?.value as Window;
    const find = (selector: string) => w.document.querySelector<HTMLElement>(selector);
    const names = () =>
      [...w.document.querySelectorAll('tbody tr')].map((r) => r.querySelector('td')?.textContent.trim());
    const cell = () => w.document.activeElement?.closest('td')?.textContent.trim();
    const press = (key: string) =>
      w.document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await vi.waitFor(() => {
      expect(names()).toEqual(['Billing', 'Atlas', 'Search']);
    });

    const chip = find('[aria-haspopup=dialog]');
    chip?.click();
    await vi.waitFor(() => {
      expect(w.document.activeElement?.getAttribute('aria-checked')).toBe('true'); // "All"
    });
    // placed below its chip in this window, whatever the app's window measures
    const below = Math.round(
      (find('[role=dialog]')?.getBoundingClientRect().top ?? 0) - (chip?.getBoundingClientRect().bottom ?? 0),
    );
    expect(below).toBe(4);
    press('ArrowDown');
    press('ArrowDown');
    expect(w.document.activeElement?.textContent).toContain('svelte');
    (w.document.activeElement as HTMLElement).click();
    await vi.waitFor(() => {
      expect(names()).toEqual(['Atlas']);
      expect(w.document.activeElement).toBe(chip);
    });

    find('th[tabindex="0"], th [tabindex="0"], [role=grid] [tabindex="0"]')?.focus();
    press('ArrowDown');
    await vi.waitFor(() => {
      expect(cell()).toBe('Atlas');
    });
    // dismissed with a click on nothing: focus goes back to the chip
    chip?.click();
    await vi.waitFor(() => {
      expect(w.document.activeElement?.getAttribute('aria-checked')).toBe('true');
    });
    (w.document.activeElement as HTMLElement).blur();
    find('[role=dialog]')?.hidePopover();
    await vi.waitFor(() => {
      expect(w.document.activeElement).toBe(chip);
    });
    // all rows again: when a live update takes the focused row away, focus goes to the row in its place
    chip?.click();
    await vi.waitFor(() => {
      expect(w.document.activeElement?.getAttribute('aria-checked')).toBe('true');
    });
    press('Home');
    (w.document.activeElement as HTMLElement).click();
    await vi.waitFor(() => {
      expect(names()).toEqual(['Billing', 'Atlas', 'Search']);
    });
    const last = find('tbody tr:last-child td');
    last?.focus();
    expect(w.document.activeElement).toBe(last);
    await page.getByRole('button', { name: 'Remove the last' }).click();
    expect(names()).toEqual(['Billing', 'Atlas']);
    await vi.waitFor(() => {
      expect(cell()).toBe('Atlas');
    });
  });
});
