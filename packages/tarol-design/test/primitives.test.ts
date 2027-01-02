import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../dist/tokens.css';
import { expectAccessible } from './axe.js';
import AnySelect from './fixtures/AnySelect.svelte';
import Choices from './fixtures/Choices.svelte';
import Consent from './fixtures/Consent.svelte';
import DialogHost from './fixtures/DialogHost.svelte';
import Form from './fixtures/Form.svelte';
import LocaleHost from './fixtures/LocaleHost.svelte';
import Locale from './fixtures/Locale.svelte';
import Photo from './fixtures/Photo.svelte';
import Scan from './fixtures/Scan.svelte';
import ToastHost from './fixtures/ToastHost.svelte';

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
  JSON.parse(document.querySelector('[data-testid=values]')?.textContent ?? '{}') as Record<string, unknown>;

describe('the locale of the texts', () => {
  it("is ThemeRoot's locale on the translator, for components that format values (ThermoSphere S-13)", () => {
    render(LocaleHost, { locale: 'de' });
    expect(document.querySelector('main p')?.textContent).toBe('de');
  });

  it('is undefined without a ThemeRoot', () => {
    render(Locale);
    expect(document.querySelector('p')?.textContent).toBe('none');
  });
});

describe('fields and buttons', () => {
  it('label, hint and error are wired to the input and pass axe', async () => {
    render(Form, { error: 'Enter between 3 and 80 characters.' });
    const input = page.getByLabelText(/Title/);
    await expect.element(input).toHaveAttribute('aria-invalid', 'true');
    await expect.element(input).toHaveAccessibleDescription('3 to 80 characters Enter between 3 and 80 characters.');
    await expect.element(input).toBeRequired();
    await expectAccessible();
  });

  it('binds text and number values; an empty number is null', async () => {
    render(Form);
    await userEvent.type(page.getByLabelText(/Title/), 'Irises');
    await userEvent.type(page.getByLabelText('Reserve'), '150');
    expect(values()).toEqual({ title: 'Irises', reserve: 150 });
    await userEvent.clear(page.getByLabelText('Reserve'));
    expect(values()['reserve']).toBeNull();
  });

  it('a button is type=button by default and loading makes it aria-disabled with aria-busy, not disabled', async () => {
    render(Form, { loading: true });
    const save = page.getByRole('button', { name: 'Save' });
    await expect.element(save).toHaveAttribute('type', 'button');
    await expect.element(save).toBeDisabled(); // aria-disabled counts
    expect((save.element() as HTMLButtonElement).disabled).toBe(false);
    await expect.element(save).toHaveAttribute('aria-busy', 'true');
  });

  it('is keyboard operable: Tab reaches the controls in order, Enter activates the button', async () => {
    render(Form);
    await userEvent.tab();
    expect(document.activeElement).toBe(page.getByLabelText(/Title/).element());
    await userEvent.tab();
    await userEvent.tab();
    expect(document.activeElement?.textContent).toContain('Save');
    await userEvent.keyboard('{Enter}');
    expect(values()['title']).toBe('clicked');
  });

  it('German texts come from the de catalogue', async () => {
    render(Form, { locale: 'de' });
    await expect.element(page.getByText('(Pflichtfeld)')).toBeInTheDocument();
    // TS-5: a space between the label and the marker in the DOM ("Title (Pflichtfeld)", not "Title(Pflichtfeld)")
    expect(document.querySelector('label')?.textContent.trim()).toBe('Title\u00a0(Pflichtfeld)');
    expect(document.querySelector('.t-root')?.getAttribute('lang')).toBe('de');
  });
});

describe('checkbox (TS-4)', () => {
  const consent = () =>
    JSON.parse(document.querySelector('[data-testid=consent]')?.textContent ?? '{}') as { terms: boolean };

  it('is a labelled box with hint and error wired like every field, and passes axe', async () => {
    render(Consent, { error: 'Accept the terms to go on.' });
    const box = page.getByRole('checkbox', { name: /I accept the terms/ });
    await expect.element(box).toHaveAttribute('aria-invalid', 'true');
    await expect.element(box).toHaveAccessibleDescription('Read them first Accept the terms to go on.');
    await expect.element(box).toBeRequired();
    await expectAccessible();
  });

  it('binds checked from a click on the label and from the keyboard (Space)', async () => {
    render(Consent);
    await userEvent.click(document.querySelector('label')!);
    expect(consent().terms).toBe(true);
    expect(document.activeElement).toBe(page.getByRole('checkbox').element()); // the label click focuses the box
    await userEvent.keyboard(' ');
    expect(consent().terms).toBe(false);
  });

  it('shows the required marker after a space, in German too', () => {
    render(Consent, { locale: 'de' });
    expect(document.querySelector('label')?.textContent.trim()).toBe('I accept the terms\u00a0(Pflichtfeld)'); // a no-break space: Svelte keeps it, and the marker never wraps alone
    expect(page.getByRole('checkbox').element().getBoundingClientRect().height).toBeGreaterThanOrEqual(20);
  });
});

describe('select and radio group (TS-16)', () => {
  it('a select is a labelled native select with a placeholder, binds the value or null, and passes axe', async () => {
    render(Choices, { error: 'Choose one.' });
    const select = page.getByRole('combobox', { name: /State/ });
    await expect.element(select).toHaveAttribute('aria-invalid', 'true');
    await expect.element(select).toHaveAccessibleDescription('Choose one.');
    await expect.element(select).toBeRequired();
    expect(values()['state']).toBeNull();
    await userEvent.selectOptions(select, 'Schleswig-Holstein');
    expect(values()['state']).toBe('SH');
    await expectAccessible();
  });

  it('anyLabel is a choosable first entry that sets null, so a filter can be cleared', async () => {
    render(AnySelect);
    const select = page.getByRole('combobox', { name: 'State' });
    expect(values()['state']).toBe('SH');
    await userEvent.selectOptions(select, 'All states');
    expect(values()['state']).toBeNull();
    await expect.element(select).toHaveValue('');
    await userEvent.selectOptions(select, 'Hamburg');
    expect(values()['state']).toBe('HH');
    await expectAccessible();
  });

  it("runs the caller's onchange after its own handler (the bound value is already set)", async () => {
    render(AnySelect);
    await userEvent.selectOptions(page.getByRole('combobox', { name: 'State' }), 'Hamburg');
    expect(values()).toEqual({ state: 'HH', changes: ['HH'] });
  });

  it('a radio group is a fieldset with a legend, hint and error, arrow keys move the choice, targets are 44 px', async () => {
    render(Choices, { error: 'Choose one.' });
    const group = page.getByRole('radiogroup', { name: /Setting/ });
    await expect.element(group).toHaveAccessibleDescription('Where you care Choose one.');
    await expect.element(group).toHaveAttribute('aria-invalid', 'true');
    const home = page.getByRole('radio', { name: /At home/ });
    await expect.element(home).toBeChecked();
    await expect.element(home).toHaveAccessibleDescription('In your own flat');
    home.element().focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(values()['setting']).toBe('Rooms');
    const row = page.getByText('In rented rooms').element().closest('label');
    expect(row?.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    await expectAccessible();
  });
});

describe('themes', () => {
  const token = (name: string) => getComputedStyle(document.querySelector('.t-root')!).getPropertyValue(name).trim();

  it('applies light and dark tokens and the compact density only inside .t-root', async () => {
    render(Form, { theme: 'dark', density: 'compact' });
    expect(token('--t-color-bg')).toBe('#15171c');
    expect(token('--t-density')).toBe('0.75');
    expect(getComputedStyle(document.body).getPropertyValue('--t-color-bg')).toBe(''); // nothing global
    await expectAccessible();
  });

  it('light theme passes axe too', async () => {
    render(Form, { theme: 'light' });
    expect(token('--t-color-bg')).toBe('#ffffff');
    await expectAccessible();
  });
});

// A closed <dialog> leaves the accessibility tree, so role locators cannot find it to assert "not visible".
const isOpen = () => document.querySelector('dialog')?.open ?? false;

describe('dialog', () => {
  it('opens modal with focus inside, closes on Escape and returns focus to the opener', async () => {
    render(DialogHost);
    const opener = page.getByRole('button', { name: 'Open' });
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Delete auction' });
    await expect.element(dialog).toBeVisible();
    expect(dialog.element().contains(document.activeElement)).toBe(true);
    await expectAccessible();
    await userEvent.keyboard('{Escape}');
    await expect.poll(isOpen).toBe(false);
    expect(document.activeElement).toBe(opener.element());
    await expect.element(page.getByTestId('closed')).toHaveTextContent('1');
  });

  it('closes from its footer and its close button', async () => {
    render(DialogHost);
    for (const name of ['Keep', 'Close']) {
      await page.getByRole('button', { name: 'Open' }).click();
      await page.getByRole('button', { name }).click();
      await expect.poll(isOpen).toBe(false);
    }
    await expect.element(page.getByTestId('closed')).toHaveTextContent('2');
  });

  it('asks what is in it before somebody closes it, as often as that keeps it, and never for its footer', async () => {
    render(DialogHost);
    await page.getByRole('button', { name: 'Open' }).click();
    const text = page.getByText('The auction is deleted for everyone.');
    const heard: (() => void)[] = [];
    // the event goes up from the dialog
    const end = new AbortController();
    onTestFinished(() => {
      end.abort();
    });
    document.body.addEventListener(
      't-leave',
      (e) => {
        heard.push((e as CustomEvent<() => void>).detail);
        e.preventDefault();
      },
      { signal: end.signal },
    );
    const keep = page.getByRole('button', { name: 'Keep' });
    keep.element().focus();
    for (const n of [1, 2, 3]) {
      await userEvent.keyboard('{Escape}');
      await expect.poll(() => heard.length).toBe(n);
      await expect.element(text).toBeVisible();
      await expect.element(keep).toHaveFocus();
    }
    // a browser may let nobody stop the second Escape in a row: the dialog is opened again, with the focus where it was
    const dialog = document.querySelector('dialog')!;
    dialog.dispatchEvent(new Event('cancel', { cancelable: false }));
    dialog.close();
    await expect.poll(() => heard.length).toBe(4);
    await expect.element(text).toBeVisible();
    await expect.element(keep).toHaveFocus();
    await page.getByRole('button', { name: 'Close' }).click();
    expect([heard.length, isOpen()]).toEqual([5, true]);
    await expect.element(page.getByTestId('closed')).toHaveTextContent('0');
    heard[0]?.();
    await expect.poll(isOpen).toBe(false);
    await page.getByRole('button', { name: 'Open' }).click();
    await keep.click();
    await expect.poll(isOpen).toBe(false);
    await expect.element(page.getByTestId('closed')).toHaveTextContent('2');
    expect(heard.length).toBe(5);
  });

  it('one that isn’t dismissible stays at any number of Escapes', async () => {
    render(DialogHost, { dismissible: false });
    await page.getByRole('button', { name: 'Open' }).click();
    for (let n = 0; n < 3; n++) {
      await userEvent.keyboard('{Escape}');
      await new Promise((done) => setTimeout(done, 50));
      expect(isOpen()).toBe(true);
    }
    // where the browser closes it all the same, it is opened again, and nobody is asked
    const heard = vi.fn();
    document.body.addEventListener('t-leave', heard);
    const dialog = document.querySelector('dialog')!;
    for (let n = 0; n < 2; n++) {
      dialog.dispatchEvent(new Event('cancel', { cancelable: false }));
      dialog.close();
      await new Promise((done) => setTimeout(done, 50));
      expect(isOpen()).toBe(true);
    }
    document.body.removeEventListener('t-leave', heard);
    expect(heard).not.toHaveBeenCalled();
    await expect.element(page.getByTestId('closed')).toHaveTextContent('0');
  });

  // real presses of the mouse: what is beside a dialog is its ::backdrop, and a press there has the <dialog> as its target
  const everything = () => page.elementLocator(document.documentElement);
  const beside = { x: 5, y: 5 };
  const clickBeside = () => userEvent.click(everything(), { position: beside, force: true });
  const markText = () =>
    userEvent.dragAndDrop(page.getByText('The auction is deleted for everyone.'), everything(), {
      targetPosition: beside,
      force: true,
    });
  const seen = (): string[] => {
    const all: string[] = [];
    document.querySelector('dialog')!.addEventListener('click', (e) => all.push((e.target as Element).localName));
    return all;
  };

  it('stays open when somebody clicks beside it, so nothing that was typed is lost', async () => {
    render(DialogHost);
    await page.getByRole('button', { name: 'Open' }).click();
    const clicks = seen();
    await clickBeside();
    expect(clicks).toEqual(['dialog']);
    expect(isOpen()).toBe(true);
  });

  it('with `closeOnBackdrop` a click beside it closes it, but not a text that is marked beyond its edge', async () => {
    render(DialogHost, { closeOnBackdrop: true });
    const opener = page.getByRole('button', { name: 'Open' });
    await opener.click();
    const clicks = seen();
    await markText();
    // the browser makes a click of it, on the dialog
    expect(clicks).toEqual(['dialog']);
    expect(isOpen()).toBe(true);
    await clickBeside();
    await expect.poll(isOpen).toBe(false);
    await expect.element(page.getByTestId('closed')).toHaveTextContent('1');
    expect(document.activeElement).toBe(opener.element());
  });

  it('`closeOnBackdrop` does nothing for one that only its own buttons close', async () => {
    render(DialogHost, { closeOnBackdrop: true, dismissible: false });
    await page.getByRole('button', { name: 'Open' }).click();
    await clickBeside();
    expect(isOpen()).toBe(true);
  });

  it('stays open when a file dialog in it is closed: that is a `cancel` too, and it bubbles', async () => {
    render(DialogHost);
    await page.getByRole('button', { name: 'Open' }).click();
    document.querySelector('input')!.dispatchEvent(new Event('cancel', { bubbles: true }));
    flushSync();
    expect(isOpen()).toBe(true);
  });

  it('gives the focus back once: whoever has gone on by then is not taken back', async () => {
    render(DialogHost, {});
    const open = page.getByRole('button', { name: 'Open' });
    await open.click();
    const dialog = document.querySelector('dialog')!;
    const next = document.body.appendChild(document.createElement('button'));
    const told = new Promise((done) => {
      dialog.addEventListener('close', done, { once: true });
    });
    dialog.close();
    expect(document.activeElement).toBe(open.element());
    next.focus(); // before the browser says that it is closed, which it does a moment late
    await told;
    expect(document.activeElement).toBe(next);
    next.remove();
  });

  it.each(['the cross', 'a click beside it', 'Escape'])('opened again at once after %s it stays open', async (how) => {
    render(DialogHost, { closeOnBackdrop: true });
    await page.getByRole('button', { name: 'Open' }).click();
    const dialog = document.querySelector('dialog')!;
    const told = new Promise((done) => {
      dialog.addEventListener('close', done, { once: true });
    });
    if (how === 'the cross') dialog.querySelector<HTMLElement>('.t-dialog-close')!.click();
    else if (how === 'Escape') dialog.requestClose();
    else {
      dialog.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      dialog.click();
    }
    flushSync();
    expect(isOpen()).toBe(false);
    document.querySelector<HTMLElement>('main > button')!.click();
    flushSync();
    await told;
    flushSync();
    expect(isOpen()).toBe(true);
    await expect.element(page.getByTestId('closed')).toHaveTextContent('0');
  });

  it('opened again at once it stays open: the browser says later that it was closed before', async () => {
    render(DialogHost);
    await page.getByRole('button', { name: 'Open' }).click();
    const button = (name: string) => page.getByRole('button', { name }).element() as HTMLElement;
    const [open, keep] = [document.querySelector<HTMLElement>('main > button')!, button('Keep')];
    const told = new Promise((done) => {
      document.querySelector('dialog')?.addEventListener('close', done, { once: true });
    });
    keep.click();
    flushSync();
    expect(isOpen()).toBe(false);
    open.click();
    flushSync();
    await told;
    flushSync();
    expect(isOpen()).toBe(true);
    await userEvent.keyboard('{Escape}');
    await expect.poll(isOpen).toBe(false);
    await expect.element(page.getByTestId('closed')).toHaveTextContent('1');
    expect(document.activeElement).toBe(open);
  });

  it('a non-dismissible dialog ignores Escape and has no close button', async () => {
    render(DialogHost, { dismissible: false });
    await page.getByRole('button', { name: 'Open' }).click();
    for (let i = 0; i < 3; i++) await userEvent.keyboard('{Escape}');
    expect(isOpen()).toBe(true);
    expect(page.getByRole('button', { name: 'Close' }).query()).toBeNull();
  });
});

describe('toasts', () => {
  it('announces info politely and errors assertively; info disappears after its timeout', async () => {
    vi.useFakeTimers();
    try {
      render(ToastHost);
      page
        .getByRole('button', { name: 'Info' })
        .element()
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      page
        .getByRole('button', { name: 'Error' })
        .element()
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      flushSync();
      expect(document.querySelector('[role=status]')?.textContent).toContain('Bid placed');
      expect(document.querySelector('[role=alert]')?.textContent).toContain('Payment failed');
      vi.advanceTimersByTime(1000);
      flushSync();
      expect(document.querySelector('[role=status]')?.textContent).not.toContain('Bid placed');
      expect(document.querySelector('[role=alert]')?.textContent).toContain('Payment failed');
    } finally {
      vi.useRealTimers();
    }
    await expectAccessible();
  });
});

describe('PhotoInput', () => {
  function choose(capture: boolean, file: File): void {
    const input = [...document.querySelectorAll<HTMLInputElement>('input[type=file]')].find(
      (i) => i.hasAttribute('capture') === capture,
    )!;
    const list = new DataTransfer();
    list.items.add(file);
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const state = () => document.querySelector('[data-testid=state]')?.textContent;

  it('is a group named by its label, its file inputs out of the tab order, and passes axe', async () => {
    render(Photo, { camera: true });
    await expect.element(page.getByRole('group', { name: 'Photo' })).toBeInTheDocument();
    const take = page.getByRole('button', { name: 'Take photo' });
    await expect.element(take).toHaveAccessibleDescription('A side view');
    page.getByRole('button', { name: 'Choose photo' }).element(); // both buttons, the camera's first
    expect([...document.querySelectorAll('input[type=file]')].map((i) => i.getAttribute('tabindex'))).toEqual([
      '-1',
      '-1',
    ]);
    expect(document.querySelector('input[capture]')?.getAttribute('capture')).toBe('environment');
    await userEvent.tab();
    expect(document.activeElement).toBe(take.element());
    await expectAccessible();
  });

  it('opens the camera input from "Take photo", sets the value from it, and removes an optional photo', async () => {
    render(Photo, { camera: true });
    const opened = vi.fn();
    document.querySelector('input[capture]')!.addEventListener('click', (e) => {
      e.preventDefault();
      opened();
    });
    await page.getByRole('button', { name: 'Take photo' }).click();
    expect(opened).toHaveBeenCalledOnce();
    choose(true, new File([new Uint8Array(3)], 'p.jpg', { type: 'image/jpeg' }));
    await expect.poll(state).toBe('3 1');
    await expect.element(page.getByRole('img', { name: 'Photo' })).toBeInTheDocument();
    await page.getByRole('button', { name: 'Remove photo' }).click();
    await expect.poll(state).toBe('none 2');
    await expect.element(page.getByText('No photo yet.')).toBeInTheDocument();
  });

  it('has no "Remove" for a required photo and no camera button when asked not to', async () => {
    render(Photo, { camera: false, required: true });
    choose(false, new File([new Uint8Array(3)], 'p.jpg', { type: 'image/jpeg' }));
    await expect.poll(state).toBe('3 1');
    expect(page.getByRole('button', { name: 'Remove photo' }).query()).toBeNull();
    expect(page.getByRole('button', { name: 'Take photo' }).query()).toBeNull();
  });
  it('says an optional stored photo is kept until another is chosen; a required one is sent anew', async () => {
    const stored = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
    render(Photo, { camera: false, current: stored });
    const choose1 = page.getByRole('button', { name: 'Choose photo' });
    await expect.element(choose1).toHaveAccessibleDescription('Kept unless you choose another. A side view');
    await expect.element(page.getByRole('img', { name: 'Photo' })).toHaveAttribute('src', stored);
    expect(page.getByRole('button', { name: 'Remove photo' }).query()).toBeNull();
    choose(false, new File([new Uint8Array(3)], 'p.jpg', { type: 'image/jpeg' }));
    await expect.poll(state).toBe('3 1');
    await expect.element(choose1).toHaveAccessibleDescription('A side view');
    await page.getByRole('button', { name: 'Remove photo' }).click();
    await expect.element(page.getByRole('img', { name: 'Photo' })).toHaveAttribute('src', stored);
    await expect.element(choose1).toHaveAccessibleDescription('Kept unless you choose another. A side view');
  });

  it('does not say a required stored photo is kept', async () => {
    render(Photo, { camera: false, required: true, current: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' });
    await expect.element(page.getByRole('button', { name: 'Choose photo' })).toHaveAccessibleDescription('A side view');
  });
});

describe('PhotoInput, compact', () => {
  it('has no empty box, and shows the photo once there is one', async () => {
    render(Photo, { camera: false, compact: true });
    await expect.element(page.getByRole('button', { name: 'Choose photo' })).toBeInTheDocument();
    expect(document.querySelector('.t-photo-preview')).toBeNull();
    expect(page.getByText('No photo yet.').query()).toBeNull();
    await expectAccessible();
    await unmount(app!);
    render(Photo, { camera: false, compact: true, current: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' });
    await expect.element(page.getByRole('img', { name: 'Photo' })).toBeInTheDocument();
  });
});

describe('ScanInput', () => {
  const state = () => document.querySelector('[data-testid=state]')?.textContent;
  const g = globalThis as { BarcodeDetector?: unknown };
  const media = navigator.mediaDevices as { getUserMedia: (c: MediaStreamConstraints) => Promise<MediaStream> };
  const original = media.getUserMedia.bind(media);
  afterEach(() => {
    delete g.BarcodeDetector;
    Object.defineProperty(media, 'getUserMedia', { value: original, configurable: true });
  });

  /** A BarcodeDetector that knows `supported` and sees `codes` one frame after another; a camera that is a canvas. */
  function fakeScanner(supported: string[], codes: string[][]) {
    const asked: { formats?: string[] }[] = [];
    const streams: MediaStream[] = [];
    g.BarcodeDetector = class {
      constructor(o?: { formats?: string[] }) {
        asked.push(o ?? {});
      }
      static getSupportedFormats = () => Promise.resolve(supported);
      detect = () => Promise.resolve((codes.shift() ?? []).map((rawValue) => ({ rawValue })));
    };
    const getUserMedia = vi.fn((constraints: MediaStreamConstraints) => {
      expect(constraints.audio).toBe(false);
      const canvas = document.createElement('canvas');
      canvas.getContext('2d')?.fillRect(0, 0, 10, 10);
      const stream = canvas.captureStream();
      streams.push(stream);
      return Promise.resolve(stream);
    });
    Object.defineProperty(media, 'getUserMedia', { value: getUserMedia, configurable: true });
    return { asked, streams, getUserMedia };
  }

  it('is a labelled text field; without BarcodeDetector there is no "Scan", and passes axe', async () => {
    render(Scan, { camera: true });
    await expect
      .element(page.getByRole('textbox', { name: 'Bike' }))
      .toHaveAccessibleDescription('The code on the sticker');
    await new Promise((r) => setTimeout(r, 50));
    expect(page.getByRole('button', { name: 'Scan' }).query()).toBeNull();
    await expectAccessible();
  });

  it('hides its label visually on request; it stays the name', async () => {
    render(Scan, { labelHidden: true });
    await expect.element(page.getByRole('textbox', { name: 'Bike' })).toBeInTheDocument();
    const label = document.querySelector('.t-field label')!.getBoundingClientRect();
    expect([label.width, label.height]).toEqual([1, 1]);
    await expectAccessible();
  });

  it('reports no entry for an Enter in the empty field', async () => {
    render(Scan);
    await page.getByRole('textbox', { name: 'Bike' }).click();
    await userEvent.keyboard('{Enter}');
    await expect.poll(state).toBe('||0|0');
  });

  it("takes a scanner's keyboard entry: Enter moves to the next field and does not send the form", async () => {
    render(Scan);
    await page.getByRole('textbox', { name: 'Bike' }).click();
    await userEvent.keyboard('B-42{Enter}');
    await expect.poll(state).toBe('B-42|B-42|0|1');
    expect(document.activeElement).toBe(page.getByRole('textbox', { name: 'Note' }).element());
  });

  it('scans with the back camera: the first code fills the field, the dialog closes, the camera stops', async () => {
    const s = fakeScanner(['qr_code', 'code_128', 'ean_13'], [[], ['B-7']]);
    render(Scan, { camera: true, formats: ['code_128', 'qr_code'] });
    await page.getByRole('button', { name: 'Scan' }).click();
    const dialog = page.getByRole('dialog', { name: 'Bike' });
    await expect.element(dialog.getByRole('status')).toHaveTextContent('Hold the camera over the code.');
    await expectAccessible();
    await expect.poll(state).toBe('B-7|B-7|0|1');
    expect(dialog.query()).toBeNull();
    expect(s.getUserMedia).toHaveBeenCalledWith({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    expect(s.asked).toEqual([{ formats: ['code_128', 'qr_code'] }]);
    expect(s.streams[0]?.getTracks().map((t) => t.readyState)).toEqual(['ended']);
  });

  it('stops the camera when cancelled, and says so when it cannot open', async () => {
    const s = fakeScanner(['qr_code'], []);
    render(Scan, { camera: true });
    await page.getByRole('button', { name: 'Scan' }).click();
    await expect.poll(() => s.streams.length).toBe(1);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect.poll(() => s.streams[0]?.getTracks().map((t) => t.readyState)).toEqual(['ended']);
    s.getUserMedia.mockImplementationOnce(() => Promise.reject(new DOMException('denied', 'NotAllowedError')));
    await page.getByRole('button', { name: 'Scan' }).click();
    await expect
      .element(page.getByRole('dialog').getByRole('status'))
      .toHaveTextContent('The camera could not be opened. Type the code instead.');
  });

  it('offers no "Scan" for formats the browser cannot read, or on a desktop unless asked', async () => {
    fakeScanner(['qr_code'], []);
    render(Scan, { camera: true, formats: ['ean_13'] });
    await new Promise((r) => setTimeout(r, 50));
    expect(page.getByRole('button', { name: 'Scan' }).query()).toBeNull();
    await unmount(app!);
    app = undefined;
    render(Scan, { formats: ['qr_code'] }); // the test browser has a fine pointer
    await new Promise((r) => setTimeout(r, 50));
    expect(page.getByRole('button', { name: 'Scan' }).query()).toBeNull();
  });
});
