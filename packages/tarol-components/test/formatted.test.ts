// A formatted text in the default screens: read on a detail, written in a command's form (Tarol-Language S-29).
import type { FormattedText } from '@clorat/tarol-richtext';
import '@clorat/tarol-design/tokens.css';
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { expectAccessible } from './axe.js';
import Formatted from './fixtures/Formatted.svelte';
import Guides from './fixtures/Guides.svelte';
import { guideClient, guides } from './fixtures/guides.js';

let app: ReturnType<typeof mount> | undefined;
beforeEach(() => page.viewport(1024, 768));
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  location.hash = '';
});

const first: FormattedText = {
  v: 1,
  parts: [
    { id: 'aaaaa1', kind: 'heading', level: 1, runs: [{ text: 'Before' }] },
    { id: 'aaaaa2', kind: 'paragraph', runs: [{ text: 'Ask ' }, { target: 'guide', id: 'g2' }] },
  ],
};
type Props = ComponentProps<typeof Guides>;
function render(more: Partial<Props> = {}, texts: Parameters<typeof guides>[0] = 'rules') {
  const guide = guideClient(first);
  location.hash = '#/guides/g1';
  app = mount(Guides, { target: document.body, props: { client: guide.client, app: guides(texts), ...more } });
  flushSync();
  return guide;
}
const box = () => page.getByRole('textbox', { name: 'Steps' });
const write = async () => {
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Write' }).click();
  await expect.element(box()).toBeVisible();
};
const send = () => page.getByRole('dialog').getByRole('button', { name: 'Write', exact: true });
const endOf = async (id: string) => {
  const part = document.querySelector(`dialog [role=textbox] [data-part="${id}"]`)!;
  await userEvent.click(part);
  await userEvent.keyboard('{Control>}{End}{/Control}');
};

describe('a detail', () => {
  it('shows a formatted text as such, with the names and the links of the app, each target asked for once', async () => {
    const wantNames = vi.fn();
    const { tell } = render({
      richtext: {
        names: { guide: { g2: 'Pump a tyre' } },
        wantNames,
        href: (target: string, id: string) => `#/${target}s/${id}`,
      },
    });
    await expect.element(page.getByRole('heading', { name: 'Before' })).toBeVisible();
    await expect.element(page.getByRole('link', { name: 'Pump a tyre' })).toHaveAttribute('href', '#/guides/g2');
    tell();
    await new Promise((done) => setTimeout(done, 50));
    expect(wantNames.mock.calls).toEqual([[[{ target: 'guide', id: 'g2' }]]]);
    await expectAccessible();
  });
});

describe('a form', () => {
  it('has the editor with what the model allows, and sends the text', async () => {
    const { changes, guide } = render();
    await write();
    await expect.element(page.getByRole('button', { name: 'Bold' })).toBeVisible();
    await expect.element(page.getByRole('button', { name: 'Italic' })).not.toBeInTheDocument();
    await expectAccessible();
    await endOf('aaaaa2');
    await userEvent.keyboard(' first');
    await send().click();
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    expect(changes[0]).toMatchObject({ path: '/guides/g1/write' });
    const sent = changes[0]?.body as { text: FormattedText };
    expect(sent.text.parts[1]?.runs).toEqual([{ text: 'Ask ' }, { target: 'guide', id: 'g2' }, { text: ' first' }]);
    expect(guide.text.parts).toHaveLength(2);
  });

  it('what the server refuses in the text stands among the things to do and leads there, until the text changes', async () => {
    const { state } = render();
    await write();
    await endOf('aaaaa2');
    await userEvent.keyboard('!');
    state.answer = {
      ok: false,
      status: 400,
      violation: {
        kind: 'invalid',
        errors: { 'text.aaaaa2': ['Text.TargetUnknown'] },
        details: { 'text.aaaaa2': [{ code: 'Text.TargetUnknown', detail: 'guide' }] },
      },
    } as never;
    await send().click();
    const said = page.getByRole('listitem').getByRole('button');
    await expect.element(said).toBeVisible();
    await expect.element(box()).toHaveAttribute('aria-invalid', 'true');
    // not above the button too, where nobody would know which place is meant
    expect(document.querySelector('.t-form-error')).toBeNull();
    await said.click();
    await expect.element(box()).toHaveFocus();
    await userEvent.keyboard('x');
    await expect.element(said).not.toBeInTheDocument();
    await expect.element(box()).not.toHaveAttribute('aria-invalid');
  });

  it('while a picture is on its way it can’t be sent', async () => {
    let stored!: (id: string) => void;
    const { changes } = render({ richtext: { upload: () => new Promise((done) => (stored = done)) } });
    await write();
    await endOf('aaaaa2');
    const canvas = new OffscreenCanvas(40, 20);
    canvas.getContext('2d');
    const chosen = new DataTransfer();
    chosen.items.add(new File([await canvas.convertToBlob()], 'dock.png', { type: 'image/png' }));
    const input = document.querySelector<HTMLInputElement>('dialog input[type=file]')!;
    input.files = chosen.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await expect.element(page.getByRole('progressbar', { name: 'Sending dock.png' })).toBeVisible();
    // the button waits, and so does Enter
    await expect.element(send()).toHaveAttribute('aria-busy', 'true');
    document.querySelector('dialog form')!.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
    await vi.waitFor(() => {
      stored('new1');
    });
    await expect.element(page.getByRole('progressbar')).not.toBeInTheDocument();
    expect(changes).toHaveLength(0);
    await send().click();
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    expect(changes).toHaveLength(1);
    expect((changes[0]?.body as { text: FormattedText }).text.parts[2]?.image).toBe('new1');
  });

  it('is wide, and neither Escape in the text nor a click beside it closes it', async () => {
    render();
    await write();
    const dialog = document.querySelector('dialog')!;
    expect(dialog.getBoundingClientRect().width).toBeGreaterThan(900);
    await endOf('aaaaa2');
    await userEvent.keyboard('{Escape}');
    dialog.click();
    expect(dialog.open).toBe(true);
    await page.getByRole('button', { name: 'Cancel' }).click();
    expect(dialog.open).toBe(false);
    // another command has the usual dialog
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    expect(document.querySelector('dialog[open]')!.getBoundingClientRect().width).toBeLessThanOrEqual(512);
  });

  it('rules in code come from the app; without them the text can only be read, and the form says so', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render({ rules: { 'writeGuide.text': { italic: true } } }, 'code');
    await write();
    await expect.element(page.getByRole('button', { name: 'Italic' })).toBeVisible();
    expect(error).not.toHaveBeenCalled();
    await unmount(app!);
    document.body.innerHTML = '';
    for (const texts of ['code', 'none'] as const) {
      render({}, texts);
      await write();
      await expect.element(box()).toHaveAttribute('aria-readonly', 'true');
      await expect.element(page.getByText('Steps: this app has no input for it yet.')).toBeVisible();
      expect(error).toHaveBeenCalledOnce();
      error.mockClear();
      await unmount(app!);
      document.body.innerHTML = '';
    }
    app = undefined;
  });

  it('somebody else’s newer text is offered, and taking it goes back to the text', async () => {
    const { guide, tell } = render();
    await write();
    await endOf('aaaaa2');
    await userEvent.keyboard('!');
    guide.text = { v: 1, parts: [{ id: 'bbbbb1', kind: 'paragraph', runs: [{ text: 'Theirs' }] }] };
    tell();
    await expect.element(page.getByText('Changed meanwhile to “Theirs”.')).toBeVisible();
    await page.getByRole('button', { name: 'Use the new value' }).click();
    await expect.element(box()).toHaveTextContent('Theirs');
    await expect.element(box()).toHaveFocus();
  });
});

describe('a field of its own', () => {
  const field = () => {
    const ends = vi.fn();
    const register = vi.fn((path: string) => () => {
      ends(path);
    });
    const text: FormattedText = { v: 1, parts: [{ id: 'aaaaa1', kind: 'paragraph', runs: [{ text: 'One' }] }] };
    interface Held {
      held: () => FormattedText | null;
      send: (now: boolean) => void;
    }
    const made: Held = mount(Formatted, { target: document.body, props: { text, register } });
    app = made;
    flushSync();
    return { ...made, register, ends };
  };
  it('without any words is null, as the command wants it', async () => {
    const { held } = field();
    await expect.element(box()).toBeVisible();
    await box().click();
    await userEvent.keyboard('{Control>}a{/Control}{Backspace}');
    expect(held()).toBeNull();
    await userEvent.keyboard('x');
    expect(held()?.parts).toMatchObject([{ kind: 'paragraph', runs: [{ text: 'x' }] }]);
  });
  it('can’t be written in while the form is being sent', async () => {
    const { send: sending } = field();
    await expect.element(box()).not.toHaveAttribute('aria-readonly');
    sending(true);
    await expect.element(box()).toHaveAttribute('aria-readonly', 'true');
    sending(false);
    await expect.element(box()).not.toHaveAttribute('aria-readonly');
  });
  it('tells the form that it is gone: an error of it is said elsewhere then', async () => {
    const { register, ends } = field();
    expect(register.mock.calls).toEqual([['text'], ['text.*']]);
    expect(ends).not.toHaveBeenCalled();
    await unmount(app!);
    app = undefined;
    expect(ends.mock.calls).toEqual([['text'], ['text.*']]);
  });
});
