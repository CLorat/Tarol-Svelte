// Who leaves while something typed isn't saved is asked first (leaving.ts). The page is in Vitest's frame, where a browser doesn't
// let anybody stop its back button: here it is noticed afterwards. apps/docs/e2e/catalogue.spec.ts has the button itself.
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import type { Form } from '@clorat/tarol-svelte';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { expectAccessible } from './axe.js';
import { fakeClient } from './fake.js';
import Leaving from './fixtures/Leaving.svelte';
import { mayLeave } from '../src/lib/index.js';

let app: ReturnType<typeof mount> | undefined;
let form!: Form<{ title: string }, undefined>;
let home = '';
beforeEach(async () => {
  await page.viewport(1024, 768);
  home = location.href;
});
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  history.replaceState(null, '', home);
});

const question = page.getByRole('dialog', { name: 'Leave without saving?' });
const title = page.getByRole('textbox', { name: 'Title' });
const heading = (name: string) => page.getByRole('heading', { level: 1, name });
const stay = () => question.getByRole('button', { name: 'Stay' }).click();
const leave = () => question.getByRole('button', { name: 'Leave and lose it' }).click();
const asks = () => expect.element(question).toBeVisible();
/** No question, also not a moment later. */
async function asksNot(): Promise<void> {
  await new Promise((done) => setTimeout(done, 50));
  expect(question.query()).toBeNull();
}

type Props = Partial<Omit<ComponentProps<typeof Leaving>, 'client' | 'by' | 'onform'>>;
function open(by: 'path' | 'hash', props: Props = {}, client = fakeClient().client): void {
  const at = (route: string) => (by === 'path' ? route : `#${route}`);
  // a page before it, to go back to
  history.pushState({ n: 0 }, '', at('/all'));
  history.pushState({ n: 1 }, '', at('/new'));
  app = mount(Leaving, {
    target: document.body,
    props: { client, by, onform: (f: typeof form) => (form = f), ...props },
  });
  flushSync();
}
const where = (): string => location.pathname + location.hash;

describe.each(['path', 'hash'] as const)('a router by the %s', (by) => {
  it('a link: the question, stay, and then leave', async () => {
    open(by);
    const at = where();
    await title.fill('Green');
    const link = page.getByRole('link', { name: 'All sheds' });
    const heard = vi.fn();
    document.addEventListener('click', heard);
    await link.click();
    document.removeEventListener('click', heard);
    await asks();
    // a router that doesn't look whether somebody stopped it hears nothing
    if (by === 'path') expect(heard).not.toHaveBeenCalled();
    await expect.element(question.getByRole('button', { name: 'Stay' })).toHaveFocus();
    await expect.element(heading('New shed')).toBeInTheDocument();
    await expectAccessible();
    await stay();
    await expect.poll(() => question.query()).toBeNull();
    expect(where()).toBe(at);
    await expect.element(title).toHaveValue('Green');
    await expect.element(link).toHaveFocus();
    // by the keyboard it is the same
    await userEvent.keyboard('{Enter}');
    await asks();
    await leave();
    await expect.element(heading('All sheds')).toBeInTheDocument();
    await asksNot();
  });

  it('asks nobody who typed nothing, took it back, or saved it', async () => {
    open(by);
    const go = async (link: string, to: string) => {
      await page.getByRole('link', { name: link }).click();
      await expect.element(heading(to)).toBeInTheDocument();
      await asksNot();
    };
    await go('All sheds', 'All sheds');
    await go('New shed', 'New shed');
    await title.fill('Green');
    await title.clear();
    await go('All sheds', 'All sheds');
    await go('New shed', 'New shed');
    await title.fill('Green');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => form.pending).toBe(false);
    await go('All sheds', 'All sheds');
  });

  it('asks nobody for a search, for what stays on the page, a tab, a file or a mail', async () => {
    open(by);
    await page.getByRole('textbox', { name: 'Find' }).fill('green');
    await page.getByRole('link', { name: 'All sheds' }).click();
    await expect.element(heading('All sheds')).toBeInTheDocument();
    await page.getByRole('link', { name: 'New shed' }).click();
    await title.fill('Green');
    // what the browser would do with them is none of this page's business
    const seen: string[] = [];
    const end = (e: MouseEvent) => {
      seen.push((e.target as Element).textContent);
      e.preventDefault();
    };
    window.addEventListener('click', end);
    for (const name of ['In a tab', 'As a file', 'Write to us']) await page.getByRole('link', { name }).click();
    window.removeEventListener('click', end);
    expect(seen).toEqual(['In a tab', 'As a file', 'Write to us']);
    await page.getByRole('link', { name: 'New shed' }).click(); // the page that is shown
    await asksNot();
    await expect.element(title).toHaveValue('Green');
  });

  it('“Skip to content” goes there, and leaves the address and the form alone', async () => {
    open(by);
    const at = where();
    await title.fill('Green');
    page.getByRole('link', { name: 'Skip to content' }).element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(page.getByRole('main')).toHaveFocus();
    expect(where()).toBe(at);
    await asksNot();
    await expect.element(title).toHaveValue('Green');
  });
});

describe('a link', () => {
  it.each(['ctrlKey', 'metaKey', 'shiftKey', 'altKey'])(
    'with %s goes elsewhere: this page stays as it is',
    async (key) => {
      open('path');
      await title.fill('Green');
      const seen = vi.fn((e: MouseEvent) => {
        e.preventDefault();
      });
      window.addEventListener('click', seen);
      for (const name of ['All sheds', 'Skip to content']) {
        const how = { bubbles: true, cancelable: true, [key]: true };
        page.getByRole('link', { name }).element().dispatchEvent(new MouseEvent('click', how));
        await asksNot();
      }
      window.removeEventListener('click', seen);
      expect(seen).toHaveBeenCalledTimes(2);
      expect(document.activeElement).not.toBe(page.getByRole('main').element());
    },
  );

  it('with a target that is this window asks as one without', async () => {
    open('path');
    await title.fill('Green');
    const link = page.getByRole('link', { name: 'All sheds' });
    link.element().setAttribute('target', '_self');
    await link.click();
    await asks();
  });

  it.each(['alone', 'with what is around it'])(
    'that is gone once somebody leaves (%s) still is the router’s: the page isn’t loaded anew',
    async (how) => {
      open('path');
      await title.fill('Green');
      // as a link of a part's window is, whose copy is clicked here and taken away at once, or one that a live list took off
      const box = document.createElement('div');
      box.innerHTML = '<a href="/all">From elsewhere</a>';
      document.querySelector('main')!.append(box);
      const link = box.querySelector('a')!;
      link.click();
      (how === 'alone' ? link : box).remove();
      await asks();
      const loads: string[] = [];
      const seen = (e: NavigateEvent): void => {
        if (!e.destination.sameDocument) {
          loads.push(e.destination.url);
          e.preventDefault(); // or the tests themselves would be gone
        }
      };
      navigation.addEventListener('navigate', seen);
      onTestFinished(() => {
        navigation.removeEventListener('navigate', seen);
      });
      await leave();
      await expect.poll(() => location.pathname + String(loads.length)).toBe('/all0');
      await expect.element(heading('All sheds')).toBeInTheDocument();
      expect(link.isConnected).toBe(false);
    },
  );
});

describe('what leads away', () => {
  it('a place further down is on the page, unless the hash is the route', async () => {
    open('path');
    await title.fill('Green');
    await page.getByRole('link', { name: 'Further down' }).click();
    await asksNot();
    expect(location.hash).toBe('#further');
    await expect.element(title).toHaveValue('Green');
    if (app) await unmount(app);
    open('hash');
    await title.fill('Green');
    await page.getByRole('link', { name: 'Further down' }).click();
    await asks();
    await stay();
    expect(location.hash).toBe('#/new');
  });

  it.each(['path', 'hash'] as const)(
    'back with a router by the %s: the page, its address and what was typed stay, or go',
    async (by) => {
      open(by);
      const at = where();
      await title.fill('Green');
      const heard = vi.fn();
      window.addEventListener('popstate', heard);
      history.back();
      await asks();
      window.removeEventListener('popstate', heard);
      expect(heard).not.toHaveBeenCalled();
      expect(where()).toBe(at);
      await userEvent.keyboard('{Escape}');
      await expect.poll(() => question.query()).toBeNull();
      await expect.element(title).toHaveValue('Green');
      await expect.element(title).toHaveFocus();
      expect(where()).toBe(at);
      expect(history.state).toEqual({ n: 1 });
      history.back();
      await asks();
      await leave();
      await expect.element(heading('All sheds')).toBeInTheDocument();
      expect(where()).not.toBe(at);
      expect(history.state).toEqual({ n: 0 });
      await asksNot();
    },
  );

  it('a program that sets the hash', async () => {
    open('hash');
    await title.fill('Green');
    const entries = history.length;
    location.hash = '#/all';
    await asks();
    expect(location.hash).toBe('#/new');
    // stopped before it was there: the way back of the browser is as before
    expect(history.length).toBe(entries);
    await leave();
    await expect.element(heading('All sheds')).toBeInTheDocument();
    expect(location.hash).toBe('#/all');
  });

  it('a program that puts another hash in the place of this one', async () => {
    open('hash');
    await title.fill('Green');
    // the length of the history says nothing once it is as long as it gets
    const seen: string[] = [];
    const hears = (e: NavigateEvent): void => {
      seen.push(e.navigationType);
    };
    navigation.addEventListener('navigate', hears);
    onTestFinished(() => {
      navigation.removeEventListener('navigate', hears);
    });
    location.replace('#/all');
    await asks();
    expect([location.hash, seen]).toEqual(['#/new', []]);
    await leave();
    await expect.element(heading('All sheds')).toBeInTheDocument();
    // in its place again: there is no more to go back to than before
    expect([location.hash, seen]).toEqual(['#/all', ['replace']]);
  });

  it('a place whose id is written with escapes is on the page too', async () => {
    open('path');
    document.getElementById('further')!.id = 'Größe';
    await title.fill('Green');
    location.hash = '#Gr%C3%B6%C3%9Fe';
    await asksNot();
    location.hash = '#Nowhere';
    await asks();
  });

  it.each(['a key', 'a press of the mouse'])('after “Leave” %s is enough to be asked again', async (what) => {
    open('path');
    await title.fill('Green');
    const going = mayLeave();
    await asks();
    await leave();
    expect(await going).toBe(true);
    const again = async (): Promise<boolean | undefined> =>
      Promise.race([mayLeave(), new Promise<undefined>((done) => setTimeout(done, 50))]);
    expect(await again()).toBe(true);
    if (what === 'a key') await userEvent.keyboard('{Shift}');
    else await heading('New shed').click();
    expect(await again()).toBe(undefined);
    await asks();
  });

  it('without the browser’s own way to stop it, a program that sets the hash is noticed too', async () => {
    const own = Object.getOwnPropertyDescriptor(window, 'navigation');
    Object.defineProperty(window, 'navigation', { value: undefined, configurable: true });
    try {
      open('hash');
      await title.fill('Green');
      location.hash = '#/all';
      await asks();
      await expect.element(heading('New shed')).toBeInTheDocument();
      expect(location.hash).toBe('#/new');
      await leave();
      await expect.element(heading('All sheds')).toBeInTheDocument();
      expect(location.hash).toBe('#/all');
    } finally {
      if (own) Object.defineProperty(window, 'navigation', own);
    }
  });

  it('closing the tab: the browser asks, as long as something isn’t saved', async () => {
    const isHeld = (): boolean => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    open('path');
    expect(isHeld()).toBe(false);
    await title.fill('Green');
    expect(isHeld()).toBe(true);
    await title.clear();
    expect(isHeld()).toBe(false);
    await title.fill('Green');
    if (app) await unmount(app);
    app = undefined;
    expect(isHeld()).toBe(false);
  });
});

describe('a dialog with a form', () => {
  const dialog = page.getByRole('dialog', { name: 'Shelf' });
  const name = dialog.getByRole('textbox', { name: 'Name' });
  const opener = page.getByRole('button', { name: 'Add a shelf' });

  it('Escape: as often as somebody stays, and then it closes and the focus is where it was opened', async () => {
    open('path');
    await opener.click();
    await name.fill('Top');
    // without a click between them a browser lets nobody stop the second one
    for (let i = 0; i < 3; i++) {
      await userEvent.keyboard('{Escape}');
      await asks();
      await expect.element(question.getByRole('button', { name: 'Stay' })).toHaveFocus();
      await expect.element(dialog).toBeVisible();
      await userEvent.keyboard('{Escape}');
      await expect.poll(() => question.query()).toBeNull();
      await expect.element(name).toHaveValue('Top');
      await expect.element(name).toHaveFocus();
    }
    await userEvent.keyboard('{Escape}');
    await asks();
    await leave();
    await expect.poll(() => dialog.query()).toBeNull();
    await expect.element(opener).toHaveFocus();
    await asksNot();
  });

  it('what is in a closed one was asked about when it was closed', async () => {
    open('path', { kept: true });
    await opener.click();
    await name.fill('Top');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await asks();
    await leave();
    await expect.poll(() => dialog.query()).toBeNull();
    await page.getByRole('link', { name: 'All sheds' }).click();
    await expect.element(heading('All sheds')).toBeInTheDocument();
    await asksNot();
  });

  it.each(['the cross', 'a click beside it'])('%s', async (how) => {
    open('path', { closeOnBackdrop: true });
    await opener.click();
    const close = async () => {
      if (how === 'the cross') await dialog.getByRole('button', { name: 'Close' }).click();
      else await userEvent.click(dialog, { position: { x: -20, y: -20 }, force: true });
    };
    await name.fill('Top');
    await close();
    await asks();
    await stay();
    await expect.element(name).toHaveValue('Top');
    await name.clear();
    await close();
    await expect.poll(() => dialog.query()).toBeNull();
    await asksNot();
  });

  it('asks about what is in the dialog only, and nothing about a form beside it', async () => {
    open('path');
    await title.fill('Green');
    await opener.click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => dialog.query()).toBeNull();
    await asksNot();
    await expect.element(title).toHaveValue('Green');
  });

  it('the browser’s back asks over the open dialog', async () => {
    open('hash');
    await opener.click();
    await name.fill('Top');
    history.back();
    await asks();
    await stay();
    await expect.element(name).toHaveFocus();
    await expect.element(name).toHaveValue('Top');
  });
});

describe('a tab with a form', () => {
  const tab = (name: string) => page.getByRole('tab', { name });
  const note = page.getByRole('textbox', { name: 'Note' });

  it('another tab takes the form away: by a click and by an arrow key it asks', async () => {
    open('path', { tabs: 'one' });
    await title.fill('Green'); // beside the tabs, and stays
    await tab('Words').click();
    await tab('Form').click();
    await note.fill('long text');
    await tab('Words').click();
    await asks();
    await stay();
    await expect.element(tab('Form')).toHaveAttribute('aria-selected', 'true');
    await expect.element(tab('Words')).toHaveFocus();
    await expect.element(note).toHaveValue('long text');
    tab('Form').element().focus();
    await userEvent.keyboard('{ArrowRight}');
    await asks();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => question.query()).toBeNull();
    await expect.element(tab('Form')).toHaveFocus();
    await tab('Form').click(); // the one that is shown
    await asksNot();
    await userEvent.keyboard('{ArrowRight}');
    await asks();
    await leave();
    await expect.element(tab('Words')).toHaveAttribute('aria-selected', 'true');
    await expect.element(tab('Words')).toHaveFocus();
    await expect.element(title).toHaveValue('Green');
  });

  it('a tab that is kept goes nowhere, so nobody is asked', async () => {
    open('path', { tabs: 'kept' });
    await note.fill('long text');
    await tab('Words').click();
    await asksNot();
    await tab('Form').click();
    await expect.element(note).toHaveValue('long text');
  });
});

describe('who says what', () => {
  it('several forms are one question', async () => {
    open('path', { second: true, upload: true });
    await title.fill('Green');
    await page.getByRole('textbox', { name: 'Other' }).fill('Red');
    await page.getByRole('button', { name: 'Send a file' }).click();
    await page.getByRole('link', { name: 'All sheds' }).click();
    await asks();
    expect(page.getByRole('dialog').elements()).toHaveLength(1);
    await leave();
    await expect.element(heading('All sheds')).toBeInTheDocument();
    await asksNot();
  });

  it('another way while the question stands is the one that counts', async () => {
    open('hash');
    await title.fill('Green');
    (page.getByRole('link', { name: 'All sheds' }).element() as HTMLElement).click();
    await asks();
    location.hash = '#/other';
    expect(page.getByRole('dialog').elements()).toHaveLength(1);
    await leave();
    await expect.poll(() => location.hash).toBe('#/other');
  });

  it('and the one before it is told that somebody stays', async () => {
    open('hash');
    await title.fill('Green');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await asks();
    location.hash = '#/all';
    await expect.element(page.getByTestId('answer')).toHaveTextContent('stays');
    await stay();
    await expect.element(heading('New shed')).toBeInTheDocument();
  });

  it('the question goes with the application, and the next one asks anew', async () => {
    open('path');
    await title.fill('Green');
    const answer = mayLeave();
    await asks();
    // at once, before the browser says that the dialog is closed
    if (app) void unmount(app);
    document.body.innerHTML = '';
    open('path');
    form.values.title = 'Blue';
    const next = mayLeave();
    expect(await answer).toBe(false);
    await asks();
    await leave();
    expect(await next).toBe(true);
  });

  it('another way right after an answer, before the question is gone: “Stay” is asked anew, “Leave” goes that way', async () => {
    open('path');
    await title.fill('Green');
    const press = (name: string): void => {
      (question.getByRole('button', { name }).element() as HTMLElement).click();
    };
    const first = mayLeave();
    await asks();
    press('Stay');
    const second = mayLeave();
    expect(await first).toBe(false);
    await asks();
    press('Leave and lose it');
    const third = mayLeave();
    expect(await second).toBe(false);
    expect(await third).toBe(true);
    await asksNot();
  });

  it('mayLeave asks about a part of the page only', async () => {
    open('path');
    await title.fill('Green');
    expect(await mayLeave(document.querySelector('header')!)).toBe(true);
    const answer = mayLeave(document.querySelector('main')!);
    await asks();
    await stay();
    expect(await answer).toBe(false);
  });

  it('a form that waits for something (`busy`) is asked about although nothing was typed', async () => {
    open('path', { busy: true });
    await page.getByRole('link', { name: 'All sheds' }).click();
    await asks();
  });

  it('a form that says no is left without a word', async () => {
    open('path', { ask: false });
    await title.fill('Green');
    await page.getByRole('link', { name: 'All sheds' }).click();
    await expect.element(heading('All sheds')).toBeInTheDocument();
    await asksNot();
  });

  it('anything else says it with AskBeforeLeaving, for as long as it is so', async () => {
    open('path', { upload: true });
    await page.getByRole('button', { name: 'Send a file' }).click();
    await page.getByRole('link', { name: 'All sheds' }).click();
    await asks();
    await stay();
    await page.getByRole('button', { name: 'Send a file' }).click();
    await page.getByRole('link', { name: 'All sheds' }).click();
    await expect.element(heading('All sheds')).toBeInTheDocument();
  });

  it('mayLeave asks for a way of the application’s own, and then nothing asks again', async () => {
    open('path');
    const out = page.getByRole('button', { name: 'Sign out' });
    const answer = page.getByTestId('answer');
    await out.click();
    await expect.element(answer).toHaveTextContent('goes');
    await title.fill('Green');
    await out.click();
    await asks();
    await stay();
    await expect.element(answer).toHaveTextContent('stays');
    await expect.element(out).toHaveFocus();
    await out.click();
    await leave();
    await expect.element(answer).toHaveTextContent('goes');
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(false);
    // still there, and typing: that isn't to be lost
    await title.fill('Blue');
    await page.getByRole('link', { name: 'All sheds' }).click();
    await asks();
  });

  it('saved while the question stands: it goes, and the page stays', async () => {
    let answer: (() => void) | undefined;
    const c = fakeClient().client;
    const change = c.change.bind(c);
    vi.spyOn(c, 'change').mockImplementation(async (r, o) => {
      await new Promise<void>((done) => (answer = done));
      return change(r, o);
    });
    open('path', {}, c);
    await title.fill('Green');
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('link', { name: 'All sheds' }).click();
    await asks();
    answer?.();
    await expect.poll(() => question.query()).toBeNull();
    await expect.element(heading('New shed')).toBeInTheDocument();
  });

  it('in German on a phone: nothing is wider than the dialog', async () => {
    await page.viewport(360, 740);
    open('hash', { german: true });
    await title.fill('Grün');
    history.back();
    const asked = page.getByRole('dialog', { name: 'Ohne Speichern verlassen?' });
    await expect.element(asked).toBeVisible();
    await expectAccessible();
    const box = asked.element().getBoundingClientRect();
    for (const b of asked.getByRole('button').elements()) {
      const { left, right, height } = b.getBoundingClientRect();
      expect([left >= box.left, right <= box.right, height >= 24]).toEqual([true, true, true]);
    }
  });
});
