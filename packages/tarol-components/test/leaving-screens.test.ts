// Leaving with something unsaved, in the forms that ScreenApp makes by itself (leaving.ts).
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent, type Locator } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { expectAccessible } from './axe.js';
import Depots from './fixtures/Depots.svelte';
import { depotsClient } from './fixtures/depots.js';
import Guides from './fixtures/Guides.svelte';
import { guideClient, guides } from './fixtures/guides.js';
import { mayLeave } from '../src/lib/index.js';

let app: ReturnType<typeof mount> | undefined;
beforeEach(() => page.viewport(1100, 900));
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  location.hash = '';
});

const question = page.getByRole('dialog', { name: 'Leave without saving?' });
const stay = () => question.getByRole('button', { name: 'Stay' }).click();
const leave = () => question.getByRole('button', { name: 'Leave and lose it' }).click();
const asks = () => expect.element(question).toBeVisible();
async function asksNot(): Promise<void> {
  await new Promise((done) => setTimeout(done, 50));
  expect(question.query()).toBeNull();
}
type Props = Omit<ComponentProps<typeof Depots>, 'client'>;
function render(props: Props = {}, hash = '#/depots/d1', stored: Record<string, unknown> = {}) {
  const server = depotsClient();
  server.save(stored);
  location.hash = hash;
  app = mount(Depots, { target: document.body, props: { client: server.client, ...props } });
  flushSync();
  return server;
}
const dialog = page.getByRole('dialog', { name: 'Change' });
const name = dialog.getByRole('textbox', { name: 'Name', exact: true });
async function open(props: Props = {}, stored: Record<string, unknown> = {}) {
  const server = render(props, undefined, stored);
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Change' }).click();
  await expect.element(name).toHaveValue('North');
  return server;
}
const closes = async () => {
  await userEvent.keyboard('{Escape}');
  await expect.poll(() => dialog.query()).toBeNull();
  await asksNot();
};

describe('a form in a dialog', () => {
  it.each([false, true])('closes without a word if nothing was typed (own inputs: %s)', async (own) => {
    await open({ own });
    await closes();
  });

  it('nor if it only followed what somebody else saved', async () => {
    const server = await open();
    server.save({ name: 'West', size: null, heated: true, docks: [], opened: '2026-05-05', notes: ['a', 'b'] });
    window.dispatchEvent(new Event('focus'));
    await expect.element(name).toHaveValue('West');
    await closes();
  });

  const changes: Record<string, [(d: Locator) => Promise<unknown>, back: (d: Locator) => Promise<unknown>]> = {
    'a text': [
      (d) => d.getByRole('textbox', { name: 'Name', exact: true }).fill('South'),
      (d) => d.getByRole('textbox', { name: 'Name', exact: true }).fill('North'),
    ],
    'a number': [
      (d) => d.getByRole('spinbutton', { name: 'Size' }).fill('5'),
      (d) => d.getByRole('spinbutton', { name: 'Size' }).fill('4'),
    ],
    'a box': [
      (d) => d.getByRole('checkbox', { name: 'Heated' }).click(),
      (d) => d.getByRole('checkbox', { name: 'Heated' }).click(),
    ],
    'a choice': [
      (d) => d.getByRole('combobox', { name: 'Kind' }).selectOptions('Dry store'),
      (d) => d.getByRole('combobox', { name: 'Kind' }).selectOptions('Cold store'),
    ],
    'a member of a record that was empty': [
      (d) => d.getByRole('spinbutton', { name: 'Floor' }).fill('2'),
      (d) => d.getByRole('spinbutton', { name: 'Floor' }).clear(),
    ],
    'the lines of a list': [
      (d) => d.getByRole('textbox', { name: 'Notes' }).fill('new roof\ndry'),
      (d) => d.getByRole('textbox', { name: 'Notes' }).fill('new roof\n'),
    ],
  };
  it.each(Object.keys(changes))('asks for %s, and no longer once it is as before', async (what) => {
    const [edit, back] = changes[what]!;
    await open();
    await edit(dialog);
    await userEvent.keyboard('{Escape}');
    await asks();
    await stay();
    await back(dialog);
    await closes();
  });

  it.each([null, { street: null, city: null, floor: null, lit: null }])(
    'a record that holds nothing (%o) and has a box: nothing was typed, until something is',
    async (address) => {
      await open({ lit: true }, { address });
      const lit = dialog.getByRole('checkbox', { name: 'Lit' });
      await expect.element(lit).not.toBeChecked();
      await lit.click();
      await userEvent.keyboard('{Escape}');
      await asks();
      await stay();
      await lit.click();
      await closes();
    },
  );

  it('a box that had no answer yet, ticked and unticked, is as it was', async () => {
    await open({}, { heated: null });
    for (const isOn of [true, false]) {
      await dialog.getByRole('checkbox', { name: 'Heated' }).click();
      const unload = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(unload);
      expect(unload.defaultPrevented).toBe(isOn);
    }
    await closes();
  });

  it('a box of several, unticked and ticked again, is where it was', async () => {
    await open({}, { days: ['Monday', 'Tuesday'] });
    const monday = dialog.getByRole('checkbox', { name: 'Mondays' });
    await monday.click();
    await userEvent.keyboard('{Escape}');
    await asks();
    await stay();
    await monday.click();
    await closes();
  });

  it('is left without what was typed, with the focus where it was opened', async () => {
    const server = await open();
    await name.fill('South');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await asks();
    await expectAccessible();
    await leave();
    await expect.poll(() => dialog.query()).toBeNull();
    await expect.element(page.getByRole('button', { name: 'Actions' })).toHaveFocus();
    expect(server.sent).toEqual([]);
    // opened again it is as it is saved
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Change' }).click();
    await expect.element(name).toHaveValue('North');
    await closes();
  });

  it('“Cancel” says itself what it does, and a save leaves nothing to ask', async () => {
    const server = await open();
    await name.fill('South');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect.poll(() => dialog.query()).toBeNull();
    await asksNot();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Change' }).click();
    await name.fill('South');
    await dialog.getByRole('button', { name: 'Change', exact: true }).click();
    await expect.poll(() => dialog.query()).toBeNull();
    await asksNot();
    expect(server.sent).toHaveLength(1);
  });

  it('a new record leads to its page without a word', async () => {
    render({}, '#/depots');
    await page.getByRole('button', { name: 'Open a depot' }).click();
    await page.getByRole('textbox', { name: 'Name' }).fill('East');
    await page.getByRole('dialog').getByRole('button', { name: 'Open a depot' }).click();
    await expect.poll(() => location.hash).toBe('#/depots/d1');
    await asksNot();
  });

  it('asks for no form that the app leaves out', async () => {
    const ask = vi.fn((command: string) => command !== 'changeDepot');
    await open({ ask });
    await name.fill('South');
    await closes();
    expect(ask).toHaveBeenCalledWith('changeDepot');
  });
});

describe('a form on a page', () => {
  const inline = () => page.getByRole('complementary').getByRole('textbox', { name: 'Name', exact: true });
  const entry = () => page.getByRole('navigation', { name: 'Screens' }).getByRole('link', { name: 'Depots' });

  it('a link of the navigation asks, and the page stays or goes', async () => {
    render({ own: true });
    await expect.element(inline()).toHaveValue('North');
    await inline().fill('South');
    await entry().click();
    await asks();
    await stay();
    await expect.element(inline()).toHaveValue('South');
    expect(location.hash).toBe('#/depots/d1');
    await entry().click();
    await leave();
    await expect.element(page.getByRole('heading', { level: 1, name: 'Depots' })).toBeInTheDocument();
    expect(location.hash).toBe('#/depots');
    await asksNot();
  });

  it('into a window and back: the page is made anew there, so both ask', async () => {
    const opens = vi.spyOn(window, 'open');
    render({ own: true, windows: true });
    await expect.element(inline()).toHaveValue('North');
    await inline().fill('South');
    const corner = page.getByRole('button', { name: 'Open this page in its own window' });
    await corner.click();
    await asks();
    await stay();
    expect(opens).not.toHaveBeenCalled();
    await expect.element(inline()).toHaveValue('South');
    await corner.click();
    await leave();
    await vi.waitFor(() => {
      expect(opens).toHaveBeenCalledOnce();
    });
    const w = opens.mock.results[0]?.value as Window;
    const input = (): HTMLInputElement => {
      const found = [...w.document.querySelectorAll('aside label')].find((l) =>
        l.textContent.trim().startsWith('Name'),
      );
      return w.document.getElementById(found?.getAttribute('for') ?? '') as HTMLInputElement;
    };
    await vi.waitFor(() => {
      expect(input().value).toBe('North');
    });
    const isHeld = (of: Window): boolean => !of.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    expect([isHeld(w), isHeld(window)]).toEqual([false, false]);
    input().value = 'South';
    input().dispatchEvent(new InputEvent('input', { bubbles: true }));
    flushSync();
    // closing either loses it
    expect([isHeld(w), isHeld(window)]).toEqual([true, true]);
    // but not the app’s window going on
    await entry().click();
    await expect.element(page.getByRole('heading', { level: 1, name: 'Depots' })).toBeInTheDocument();
    await asksNot();
    location.hash = '#/depots/d1';
    const front = vi.spyOn(w, 'focus');
    const back = page.getByRole('button', { name: 'Bring it back' });
    await back.click();
    const asked = (): HTMLElement | null => w.document.querySelector<HTMLElement>('dialog[open]');
    await vi.waitFor(() => {
      expect(asked()?.textContent).toContain('Leave without saving?');
    });
    expect([front.mock.calls.length, w.closed]).toEqual([1, false]);
    [...(asked()?.querySelectorAll('button') ?? [])].find((b) => b.textContent.includes('Leave'))?.click();
    await expect.poll(() => w.closed).toBe(true);
    await expect.element(inline()).toHaveValue('North');
  });
});

describe('a page in its own window', () => {
  const inline = () => page.getByRole('complementary').getByRole('textbox', { name: 'Name', exact: true });
  const input = (d: Document): HTMLInputElement =>
    d.getElementById(
      [...d.querySelectorAll('aside label')]
        .find((l) => l.textContent.trim().startsWith('Name'))
        ?.getAttribute('for') ?? '',
    ) as HTMLInputElement;
  const asked = (w: Window): HTMLElement | null => w.document.querySelector<HTMLElement>('dialog[open]');
  const press = (w: Window, name: string): void => {
    [...(asked(w)?.querySelectorAll('button') ?? [])].find((b) => b.textContent.includes(name))?.click();
  };
  /** The depot's page in its window, with something typed in the form there. */
  async function typed(): Promise<Window> {
    const opens = vi.spyOn(window, 'open');
    render({ own: true, windows: true });
    await expect.element(inline()).toHaveValue('North');
    await page.getByRole('button', { name: 'Open this page in its own window' }).click();
    await vi.waitFor(() => {
      expect(input((opens.mock.results[0]?.value as Window).document).value).toBe('North');
    });
    const w = opens.mock.results[0]?.value as Window;
    input(w.document).value = 'South';
    input(w.document).dispatchEvent(new InputEvent('input', { bubbles: true }));
    flushSync();
    return w;
  }

  it('closed while its question stands: that is an answer, and the next way asks anew', async () => {
    const w = await typed();
    const out = vi.fn();
    void mayLeave(w.document.querySelector('main')!).then(out);
    await vi.waitFor(() => {
      expect(asked(w)?.textContent ?? '').toContain('Leave without saving?');
    });
    w.close();
    await vi.waitFor(() => {
      expect(out).toHaveBeenCalledWith(false);
    });
    await expect.element(inline()).toHaveValue('North');
    await inline().fill('West');
    location.hash = '#/depots';
    await asks();
    await leave();
    await expect.element(page.getByRole('heading', { level: 1, name: 'Depots' })).toBeInTheDocument();
  });

  it('a link that changes the page of its window asks there', async () => {
    const w = await typed();
    const link = w.document.createElement('a');
    link.href = '#/depots';
    link.dataset['tStay'] = '';
    w.document.querySelector('main')!.append(link);
    link.click();
    await vi.waitFor(() => {
      expect(asked(w)?.textContent ?? '').toContain('Leave without saving?');
    });
    press(w, 'Stay');
    await vi.waitFor(() => {
      expect(asked(w)).toBeNull();
    });
    expect(input(w.document).value).toBe('South');
    link.click();
    await vi.waitFor(() => {
      expect(asked(w)).not.toBeNull();
    });
    press(w, 'Leave');
    await vi.waitFor(() => {
      expect(w.document.querySelector('h1')?.textContent).toBe('Depots');
    });
    w.close();
  });
});

describe('a formatted text', () => {
  it('asks once something is written, and not for having been opened', async () => {
    const guide = guideClient({ v: 1, parts: [{ id: 'aaaaa1', kind: 'paragraph', runs: [{ text: 'Ask' }] }] });
    location.hash = '#/guides/g1';
    app = mount(Guides, { target: document.body, props: { client: guide.client, app: guides('rules') } });
    flushSync();
    const box = page.getByRole('textbox', { name: 'Steps' });
    const write = async () => {
      await page.getByRole('button', { name: 'Actions' }).click();
      await page.getByRole('menuitem', { name: 'Write' }).click();
      await expect.element(box).toBeVisible();
    };
    const isHeld = (): boolean => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    await write();
    await userEvent.click(box);
    expect(isHeld()).toBe(false);
    await userEvent.keyboard('more');
    await expect.poll(isHeld).toBe(true);
    history.back();
    await asks();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => question.query()).toBeNull();
    await expect.element(box).toHaveFocus();
    await expect.element(box).toHaveTextContent('Askmore');
  });
});
