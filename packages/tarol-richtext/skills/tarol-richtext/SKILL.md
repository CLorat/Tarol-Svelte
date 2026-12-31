---
name: tarol-richtext
description: >-
  Use when a page edits, checks or shows formatted text of a Tarol backend (`Tarol.RichText`): headings, lists, bold, links to things of
  the application, blocks of its own. Covers createEditor, its commands and events, check, read, plain, outline and extensions from
  @clorat/tarol-richtext. Do not add ProseMirror, Tiptap, Lexical, Quill or a Markdown editor, and do not write into the editor's DOM.
---

# Formatted text (`@clorat/tarol-richtext`)

## Rules

1. The text is JSON, `{ v: 1, parts: [...] }`, the same as the server's. It is never HTML. Read what came as a string with `read`.
2. Save `editor.stored()`, not `editor.parts()`: only `stored()` is in normal form and without empty lines at the end.
3. After the server took it, call `editor.saved(text)`. Until then `toDos()` compares with the text before, and what that one
   had may still be written although the field no longer allows it. `load` is for another text: the history goes.
4. `editor.toDos()` says what keeps the text from being saved. It checks the whole text: call it some time after the last
   change, not on every one.
5. Buttons only call `run`, `can` and `on`, and are drawn anew in `onSelect`. Never `document.execCommand`, never the DOM.
6. A click on a button must not take the focus from the text: `preventDefault()` on its `mousedown`.
7. `rules` are those of the field, from the server. Another set here lets people write what the server then refuses.
8. Call `editor.destroy()` when the page goes.
9. Drawing a stored text without the editor: `outline` for its lists, and an `<a>` only if `isAddress(run.link)`: a stored text can
   hold `javascript:`.
10. Supported are current Chrome and Edge, on desktop and Android. No toolbar, no table editing, no pasted formatting from
   Word yet.

## An editor

```ts
import { createEditor, type FormattedText, type TextRules } from '@clorat/tarol-richtext/editor';

export function description(host: HTMLElement, bold: HTMLButtonElement, text: FormattedText, rules: TextRules) {
  const editor = createEditor({
    text,
    rules,
    label: 'Description',
    names: { role: { r1: 'Driver' } },
    onSelect: () => {
      bold.disabled = !editor.can('bold');
      bold.setAttribute('aria-pressed', String(editor.on('bold')));
    },
    onError: (e) => console.error(e),
  });
  editor.mount(host);
  bold.addEventListener('mousedown', (e) => e.preventDefault());
  bold.addEventListener('click', () => editor.run('bold'));
  return editor;
}
```

A list for `@`: in `onSelect` read `editor.asked()`, `{ target: 'asset,role', words: 'dri' }` or null; on a choice
`editor.run('insertTarget', { target: 'role', id: 'r1' })` puts it in the place of the `@` and the words.

## A block of its own

```ts
import { changeOf, type Extension } from '@clorat/tarol-richtext/editor';

export const checklist: Extension = {
  name: 'checklist',
  blocks: [
    {
      kind: 'acme.check', // with a dot; the server registers the same name
      place: 'line', // a line of text with something before it; 'object' is one whole thing
      check: (data) => (Object.keys(data).every((k) => k === 'done') ? undefined : 'done'),
      alt: (data) => (data['done'] ? '[x]' : '[ ]'), // what it says where nobody draws it: search, plain text
      draw(host, first) {
        let now = first;
        const box = host.ownerDocument.createElement('input');
        box.type = 'checkbox';
        box.ariaLabel = 'Done';
        box.tabIndex = -1; // Tab leaves the text; F2 comes to `focus` below, Escape goes back
        box.addEventListener('change', () => now.set(box.checked ? { done: true } : null));
        host.append(box);
        const update = (next: typeof first): void => {
          now = next;
          box.checked = next.data['done'] === true;
          box.disabled = !next.editing;
        };
        update(first);
        return { update, destroy: () => box.remove(), focus: () => box.focus() }; // F2 comes here
      },
    },
  ],
  commands: {
    'acme.list': {
      run(state) {
        const { selection } = state;
        const part = selection.kind === 'text' ? selection.head.part : selection.part;
        return changeOf(state).set(part, { kind: 'acme.check', level: 1 });
      },
    },
  },
  keys: { 'Mod+Shift+9': 'acme.list' },
  inputRules: [{ at: /^\[\]$/, run: 'acme.list' }], // "[]" and a blank at the start of a paragraph
};
```

`now.set` is a step like every other one: undo takes it back. A command returns a `Change` and changes nothing itself;
`run(state, arg, asking)` is also called to ask whether it can: a command that goes through many lines may stop at the first then. What a new
kind can't have (`start`, `style`) goes by itself, and `alt` is said anew from the data; a line never becomes an object.
The field's rules have to name the kind: `blocks: ['acme.check']`.

## Common mistakes

| Mistake | What happens |
|---|---|
| the kind isn't in `extensions` | the block shows its `alt` and can only be moved or taken out; `Text.UnknownKind` for a new one |
| the kind isn't in `rules.blocks` | `run` gives false; `Text.NotAllowed` on save |
| `alt` of the data and the stored one differ | `Text.Alt` |
| a number as data that JSON and .NET write differently (1e-9) | `Text.Data` with the detail `number` |
| `draw` throws | the block shows its `alt`, `onError` hears of it, the text stays whole |
| a command or `check` throws | `run` and `can` give false, the text can't be saved (`Text.Data`); `onError` hears of it once |
| the text is put into the page by `innerHTML` | there is no HTML: use `outline` and draw it, or `plain` |
