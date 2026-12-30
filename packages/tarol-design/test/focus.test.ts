// The focus stays where a person works (docs/migration/meridian-requests-2.md): on a button while it loads, and in a dialog
// at its first input.
import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../dist/tokens.css';
import { expectAccessible } from './axe.js';
import Busy from './fixtures/Busy.svelte';
import Dialogs from './fixtures/Dialogs.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});
function render<P extends Record<string, unknown>>(component: Component<P, object>, props: NoInfer<P>): void {
  app = mount(component, { target: document.body, props });
  flushSync();
}

describe('a button while it loads', () => {
  const calls = () => JSON.parse(document.querySelector('[data-testid=calls]')?.textContent ?? '{}') as object;
  const save = () => page.getByRole('button', { name: 'Save' });

  it('keeps the focus of a keyboard that pressed it, through the answer', async () => {
    render(Busy, {});
    save().element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(save()).toHaveAttribute('aria-busy', 'true');
    await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn))); // a disabled one loses it here
    expect(document.activeElement).toBe(save().element());
    document.querySelector<HTMLElement>('main > button')!.click(); // the answer, without moving the focus
    await expect.element(save()).not.toHaveAttribute('aria-busy');
    await expect.element(save()).not.toHaveAttribute('aria-disabled');
    expect(document.activeElement).toBe(save().element());
    expect(calls()).toEqual({ capture: 1, button: 1, attached: 1, around: 1, submit: 1 });
  });

  it('does nothing on a click, Enter or Space, and an Enter in the form does not send it', async () => {
    render(Busy, { busy: true });
    await expect.element(save()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(save(), { force: true }); // Playwright waits for a button that is not aria-disabled
    save().element().focus();
    await userEvent.keyboard('{Enter} ');
    await page.getByLabelText('Name').click();
    await userEvent.keyboard('Ada{Enter}');
    expect(calls()).toEqual({ capture: 0, button: 0, attached: 0, around: 1, submit: 0 }); // the click into Name
  });

  it("keeps an app's own aria-disabled while it does not load", async () => {
    render(Busy, { locked: true });
    await expect.element(save()).toHaveAttribute('aria-disabled', 'true');
    await expect.element(save()).not.toHaveAttribute('aria-busy');
  });

  it('looks as a disabled one does, and passes axe', async () => {
    render(Busy, { busy: true });
    const style = getComputedStyle(save().element());
    expect([style.opacity, style.cursor]).toEqual(['0.55', 'not-allowed']);
    await expectAccessible();
  });
});

describe('where the keyboard starts in a dialog', () => {
  type Body = 'inputs' | 'picker' | 'autofocus' | 'photo' | 'text' | 'long' | 'radios' | 'chosen radio';
  async function open(body: Body): Promise<void> {
    render(Dialogs, { body });
    await page.getByRole('button', { name: 'Open' }).click();
    await expect.poll(() => document.querySelector('dialog')?.open).toBe(true);
  }

  it('is its first input that can be used, not the button that closes it', async () => {
    await open('inputs');
    expect(document.activeElement).toBe(page.getByLabelText('Name').element());
    await expectAccessible();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => document.querySelector('dialog')?.open).toBe(false);
    expect(document.activeElement).toBe(page.getByRole('button', { name: 'Open' }).element());
  });

  it('is a combobox without opening its list', async () => {
    await open('picker');
    expect(document.activeElement).toBe(page.getByRole('combobox', { name: 'Kind' }).element());
    expect(document.querySelector('.t-listbox:popover-open')).toBeNull();
  });

  it('is the input an app marks with autofocus', async () => {
    await open('autofocus');
    expect(document.activeElement).toBe(page.getByLabelText('Reason').element());
  });

  it('is never the hidden file input of a photo', async () => {
    await open('photo');
    expect(document.activeElement).toBe(page.getByLabelText('Name').element());
  });

  it('is the chosen one of its radio buttons, else the first of them', async () => {
    await open('chosen radio');
    expect(document.activeElement).toBe(page.getByRole('radio', { name: 'Cyd' }).element());
    await userEvent.keyboard('{ArrowUp}');
    await expect.element(page.getByRole('radio', { name: 'Bob' })).toBeChecked();
    await unmount(app!);
    await open('radios');
    expect(document.activeElement).toBe(page.getByRole('radio', { name: 'Ada' }).element());
  });

  it('is its beginning when the first input is further down than the window', async () => {
    await open('long');
    const dialog = document.querySelector('dialog')!;
    expect(dialog.scrollHeight).toBeGreaterThan(dialog.clientHeight);
    expect(dialog.scrollTop).toBe(0);
    expect(document.activeElement).toBe(page.getByRole('button', { name: 'Close' }).element());
  });

  it('is where the browser says without an input', async () => {
    await open('text');
    expect(document.activeElement).toBe(page.getByRole('button', { name: 'Close' }).element());
  });
});
