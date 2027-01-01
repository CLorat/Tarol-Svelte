import '@clorat/tarol-design/tokens.css';
import type { Catalogue } from '@clorat/tarol-design';
import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { page } from 'vitest/browser';
import { demo } from '../../lab/demo.js';
import type { Editor, FormattedText, Part } from '../../src/lib/editor.js';
import type { FormattedTextEditorProps, Found } from '../../src/lib/svelte/index.js';
import { names } from '../play.js';
import { all } from '../view/page.js';
import Field from './Field.svelte';
import Shows from './Shows.svelte';

const ends: (() => unknown)[] = [];
afterEach(async () => {
  for (const end of ends.splice(0)) await end();
  document.body.innerHTML = '';
});
beforeEach(() => page.viewport(1000, 800));

/** A paragraph. */
export const p = (id: string, text: string, more: Partial<Part> = {}): Part => ({
  id,
  kind: 'paragraph',
  runs: [{ text }],
  ...more,
});
export const text = (...parts: Part[]): FormattedText => ({ v: 1, parts });

export const found: readonly Found[] = [
  { target: 'role', id: 'r1', name: 'Driver' },
  { target: 'role', id: 'dispatcher', name: 'Dispatcher', hint: 'Hall 2' },
  { target: 'asset', id: 'a1', name: 'Dock 3' },
];

export interface Shown {
  readonly editor: Editor;
  /** The element with the text. */
  readonly text: HTMLElement;
  /** Every value that the page got, the first among them. */
  readonly values: FormattedText[];
  readonly set: (now: Partial<FormattedTextEditorProps>) => void;
  readonly isBusy: () => boolean;
  /** Takes the field out of the page. */
  readonly end: () => Promise<void>;
}

interface Held extends Pick<Shown, 'set' | 'isBusy'> {
  readonly engine: () => Editor | undefined;
}
/** A field in the page, with the engine loaded. */
export async function field(
  given: Partial<FormattedTextEditorProps> = {},
  { lang = 'en', dark = false, words = {} }: { lang?: 'de' | 'en'; dark?: boolean; words?: Catalogue } = {},
): Promise<Shown> {
  const values: FormattedText[] = [];
  const first: FormattedTextEditorProps = {
    value: text(p('a', 'Close the door'), p('b', 'Second')),
    rules: all,
    label: 'Guide',
    names,
    kinds: [demo],
    search: (typed) => Promise.resolve(found.filter((f) => f.name.toLowerCase().includes(typed.toLowerCase()))),
    upload: () => new Promise(() => undefined),
    image: () =>
      Promise.resolve({
        url: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',
        width: 40,
        height: 20,
      }),
    ...given,
  };
  const props = { first, lang, dark, words, onvalue: (value: FormattedText) => values.push(value) };
  const made: Held = mount(Field, { target: document.body, props });
  let here = true;
  const end = async (): Promise<void> => {
    if (here) await unmount(made);
    here = false;
  };
  ends.push(end);
  flushSync();
  const editor = await vi.waitFor(() => {
    const it = made.engine();
    if (!it) throw new Error('not loaded');
    return it;
  }, 10_000);
  await frame();
  return {
    editor,
    values,
    text: editor.element!,
    set(now) {
      made.set(now);
      flushSync();
    },
    isBusy: () => made.isBusy(),
    end,
  };
}

/** What a frame draws. */
export async function frame(): Promise<void> {
  await new Promise((done) => requestAnimationFrame(done));
  flushSync();
}
/** Selects from one offset of a part to another. */
export async function select(editor: Editor, part: string, from: number, to = from): Promise<void> {
  editor.focus();
  editor.run('select', { kind: 'text', anchor: { part, at: from }, head: { part, at: to } });
  await frame();
}
export const tool = (name: string | RegExp) =>
  page.getByRole('toolbar').getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });
/** What the toolbar shows, by name, and what stands under "More". */
export async function shownTools(): Promise<{ bar: string[]; more: string[] }> {
  await frame();
  const name = (e: Element): string =>
    e.getAttribute('aria-label') ?? e.querySelector('span')?.textContent.trim() ?? '';
  return {
    bar: [...document.querySelectorAll('[role=toolbar] [data-tool] > button')].map(name),
    more: [...document.querySelectorAll('[data-tool=more] [role^=menuitem]')].map(name),
  };
}
export const status = () => document.querySelector('[role=status]')?.textContent.trim();
export const inText = (shown: Shown) => {
  expect(document.activeElement).toBe(shown.text);
};

/** Any component of ./svelte in a page of a theme and a language. */
export function show<P extends Record<string, unknown>>(
  what: Component<P>,
  props: P,
  { lang = 'en', dark = false, words = {} }: { lang?: 'de' | 'en'; dark?: boolean; words?: Catalogue } = {},
): { readonly set: (now: Partial<P>) => void } {
  const made: { readonly set: (now: Partial<P>) => void } = mount(Shows, {
    target: document.body,
    props: { what: what as Component, props, lang, dark, words },
  });
  ends.push(() => unmount(made));
  flushSync();
  return {
    set(now) {
      made.set(now);
      flushSync();
    },
  };
}
