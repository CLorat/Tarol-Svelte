---
name: tarol-richtext
description: >-
  Use when a page edits, checks, shows or compares formatted text of a Tarol backend (`Tarol.RichText`): headings, lists, tables, pictures,
  links to things of the application, blocks of its own. Covers FormattedTextEditor, FormattedTextView, FormattedTextComparison, createEditor,
  check, read, plain and extensions from @clorat/tarol-richtext. Do not add another editor library, and do not write into the editor's DOM.
---

# Formatted text (`@clorat/tarol-richtext`)

## Rules

1. The text is JSON, `{ v: 1, parts: [...] }`, the same as the server's. It is never HTML. Read what came as a string with `read`.
2. In a page of the default screens (`ScreenApp`) write nothing: give it `richtext={{ search, names, href, image, upload }}`.
3. In a form of your own use `FormattedTextEditor`, for reading `FormattedTextView`, never the editor with `readOnly`. In a list
   `plain` from `.` is enough: don't load `./svelte` for it.
4. `rules` are those of the field, from the server. Another set here lets people write what the server then refuses.
5. `value` changes with the text; `stored` is the text as it was saved, for what the field no longer allows and may stay.
6. Don't save while `busy`: a picture on its way isn't in the text yet. Ask before somebody leaves the page.
7. A dialog around the editor must not close by Escape or by a click beside it: what was written would be gone.
8. A phone's toolbar needs `interactive-widget=resizes-content` in the page's `<meta name="viewport">`.
9. Drawing a stored text by yourself: `outline` for its lists (`type` goes into `<ol type>`: deeper steps are a. and i.), and an `<a>` only if `isAddress(run.link)`: a stored text can hold `javascript:`.
10. Supported are current Chrome and Edge, on desktop and Android. There are no colours, column widths, tables in tables or pictures in cells.

## A field

```svelte
<script lang="ts">
  import type { FormattedText } from '@clorat/tarol-richtext';
  import type { TextRules } from '@clorat/tarol-richtext/check';
  import type { Picture, SendPicture } from '@clorat/tarol-richtext/editor';
  import { FormattedTextEditor, type Found } from '@clorat/tarol-richtext/svelte';

  interface Props {
    value: FormattedText;
    rules: TextRules;
    find: (words: string) => Promise<readonly Found[]>; // { target: 'role', id: 'r1', name: 'Driver' }
    image: (id: string) => Promise<Picture>; // { url, width, height }
    upload: SendPicture; // (blob, { name, signal, progress }) => the id; throws { code: 'File.TooLarge' }
    busy?: boolean;
  }
  let { value = $bindable(), rules, find, image, upload, busy = $bindable(false) }: Props = $props();
</script>

<FormattedTextEditor bind:value bind:busy {rules} label="Description" search={find} {image} {upload} />
```

`names` is what targets are called, `{ role: { r1: 'Driver' } }`; `''` as an id is what is said of one that has no name.

## The engine without a toolbar

`createEditor({ text, rules, label, onChange, onSelect })` from `./editor`, then `mount(element)` and `destroy()`. Buttons only call `run`, `can`
and `on`, are drawn anew in `onSelect`, and don't take the focus (`preventDefault()` on `mousedown`). Save `stored()`, not `parts()`, and then
call `saved(text)`; `load` is for another text. `errors()` keeps the text from being saved, `toDos()` also lists what was stored and is no longer
allowed: both look at the whole text, so call them some time after a change.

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
The field's rules have to name the kind: `blocks: ['acme.check']`. Pass it as `kinds={[checklist]}` to all three components; they are read once. `fromSvelte(Box)`
from `./svelte` is a `draw`. A rule in `paste` gets an element without its `style` and `on…` attributes, in no page, and gives a run or a part without an id.

## Common mistakes

| Mistake | What happens |
|---|---|
| the kind isn't in `extensions` | the block shows its `alt` and can only be moved or taken out; `Text.UnknownKind` for a new one |
| the kind isn't in `rules.blocks` | `run` gives false; `Text.NotAllowed` on save |
| `alt` of the data and the stored one differ | `Text.Alt` |
| a number as data that JSON and .NET write differently (1e-9) | `Text.Data` with the detail `number` |
| the kind has no button | give the extension `toolbar: [{ command, arg, label, needs: 'acme.check' }]`; it is read once |
| `draw` throws | the block shows its `alt`, `onError` hears of it, the text stays whole |
| a command or `check` throws | `run` and `can` give false, the text can't be saved (`Text.Data`); `onError` hears of it once |
| the text is put into the page by `innerHTML` | there is no HTML: use `outline` and draw it, or `plain` |
