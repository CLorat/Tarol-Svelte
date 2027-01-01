# @clorat/tarol-richtext

Formatted text for [Tarol](https://github.com/CLorat/Tarol-Net): a form to store it in, the check of what a field allows, an editor with
its toolbar, a view for reading and one that compares two versions. Headings, lists up to four levels deep, tables, pictures, bold, italic, the
application's own styles, web addresses, links to things of the application ("@"), undo, dragging, pasting with formatting from other
programs, and blocks and signs of the application's own. No editor library is in it.

**Supported: current Chrome and Edge, on desktop and Android. Others are not tested.** One real Android phone has tried the engine without
tables, pictures and toolbar; everything newer has only been tried by tests that play phones and other programs.

| Import | What | brotli |
|---|---|---|
| `@clorat/tarol-richtext` | the stored form: `read`, `normal`, `toJson`, `plain`, `markdown`, `search`, `outline` | 4.2 kB |
| `@clorat/tarol-richtext/check` | `check(rules, text)`: the same check as the server's (`Tarol.RichText`) | 5.3 kB |
| `@clorat/tarol-richtext/svelte` | `FormattedTextEditor`, `FormattedTextView`, `FormattedTextComparison` for Svelte 5 | 14, 8 and 13 kB; once an editor is shown it loads 81 kB more |
| `@clorat/tarol-richtext/editor` | `createEditor`, the engine without a toolbar, and what an extension needs | 63 kB |

`./svelte` needs Svelte 5 and `@clorat/tarol-design`; the others need nothing. An application with the default screens of
`@clorat/tarol-components` writes none of this: a formatted text of its model has the editor and the view already (`richtext` on `ScreenApp`).

## Write

```svelte
<script lang="ts">
  import { type FormattedText } from '@clorat/tarol-richtext';
  import type { TextRules } from '@clorat/tarol-richtext/check';
  import { FormattedTextEditor, type Found } from '@clorat/tarol-richtext/svelte';

  interface Props {
    /** As the server gave it. */
    stored: FormattedText;
    /** What the field allows, as the server has it. */
    rules: TextRules;
    find: (words: string, signal: AbortSignal) => Promise<readonly Found[]>;
    save: (text: FormattedText) => void;
  }
  let { stored, rules, find, save }: Props = $props();
  let value = $derived(stored);
  let busy = $state(false);
</script>

<FormattedTextEditor
  bind:value
  bind:busy
  {stored}
  {rules}
  label="Description"
  names={{ role: { 'warehouse-manager': 'Warehouse manager' } }}
  search={(words, kinds, signal) => find(words, signal)}
/>
<button disabled={busy} onclick={() => save(value)}>Save</button>
```

* The toolbar offers what `rules` allow. `search` brings "@", `upload` and `image` bring pictures.
* `busy` is true while a picture is on its way: it is in the text when it is stored, not before. Ask before somebody leaves the page.
* Below the text stands what is still to do; `refused` puts what the server said among it, each leading to its place.
* It stands in a `ThemeRoot` of tarol-design, which decides the language and the look.
* On a phone the toolbar stands above the keyboard, and the keyboard makes the window smaller. Say so in the page:
  `<meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content">`.

A picture is made smaller before it is sent, to 2,000 pixels and 2 MB if nothing else is said (`pictures`), and loses what a camera
writes into it. SVG is refused: it can hold a program.

## Read and compare

```svelte
<FormattedTextView {text} {names} href={(target, id) => `#/${target}s/${id}`} image={(id) => pictureOf(id)} />
<FormattedTextComparison {comparison} {names} labels={{ before: 'Approved', after: 'Draft' }} />
```

Where only words are needed, in a list for instance, `.` is enough:

```ts
import { plain, read } from '@clorat/tarol-richtext';

const text = read(json); // JSON of another shape throws a TypeError
row.textContent = plain(text, { role: { r1: 'Driver' } });
```

## What comes from Word, Excel, Google and web pages

Headings, lists with their levels and numbers, tables, bold, italic, links and pictures come along; words with tabs become a table. What the field
doesn't allow comes as words. What can't come along is said with the toolbar: pictures on a server (they are never loaded: their server would
learn who reads what; their places are marked and take a file), colours, merged cells, deleted and hidden words, comments. **How sure this is:** LibreOffice and Chrome were recorded; Word, Excel,
Google and Outlook are made up after public recordings and descriptions. `docs/migration/richtext-2-paste.md` says which is which.

## The engine alone

```ts
import { createEditor } from '@clorat/tarol-richtext/editor';

const editor = createEditor({
  text: { v: 1, parts: [] },
  rules: { headings: [1, 2], lists: true, tables: true, bold: true, targets: ['role'] },
  label: 'Description', // for a screen reader
  onChange: checkSoon,
  onSelect: () => boldButton.setAttribute('aria-pressed', String(editor.on('bold'))),
});
const unmount = editor.mount(document.querySelector<HTMLElement>('#description')!);

let timer = 0;
function checkSoon() {
  clearTimeout(timer); // it looks at the whole text: not on every letter
  timer = setTimeout(() => (saveButton.disabled = editor.errors().length > 0), 300);
}

boldButton.onclick = () => editor.run('bold');
saveButton.onclick = async () => {
  const text = editor.stored();
  await save(text);
  editor.saved(text); // the history stays
};
```

`errors()` keeps the text from being saved. `toDos()` is all there is to put right, also what was stored before and is no longer allowed: that
may stay.

`editor.run(name, arg)` does what a button does and says whether it could; `can` and `on` say what a button looks like.

| Command | Argument |
|---|---|
| `kind` | `{ kind: 'paragraph' \| 'bullet' \| 'number' }`, `{ kind: 'heading', level: 1 }`; once more: a paragraph again |
| `indent`, `outdent`, `move` | an item goes with all that belongs to it; `move` takes `{ by: -1 }` or `{ by: 1 }` |
| `start` | `{ at: 5 }` begins to count there, `null` counts on |
| `bold`, `italic`, `plain` | |
| `style`, `textStyle` | a key of the application's styles, `null` for none |
| `link` | an address, `null` takes the whole link away |
| `insertTarget` | `{ target: 'role', id: 'warehouse-manager' }` |
| `insertTable` | `{ rows: 3, columns: 3 }` |
| `row`, `column` | `{ op: 'before' \| 'after' \| 'remove' \| 'back' \| 'on' }`, for all that are selected |
| `head` | whether the first row is the head |
| `insertBlock`, `insertInline`, `data` | an own kind and its data |
| `removePart` | takes the item, picture or table at the caret out, with all that belongs to it |
| `undo`, `redo`, `selectAll` | |

Pictures come with `editor.upload(files)`, and `editor.uploads()` says how far they are.

Keys: Ctrl+B, I, Z, Shift+Z, Y, Alt+0 to 3, Ctrl+Shift+7 and 8, Alt+Up and Down, Tab and Shift+Tab in a list and from cell to cell; Escape and then Tab
leaves the text. `- `, `1. `, `1) ` and `# ` at the start of a paragraph begin a list or a heading. Deeper steps are counted a. and i. The component shows all of them under "More", "Keys".

What the field no longer allows stays in a stored text, but nobody can write it anew. An address that `isAddress` refuses, such as
`javascript:`, stays in a stored text and is never a link. Whoever draws a text without these components has to ask `isAddress` too.

## An own kind

An extension brings blocks and signs with what draws them, commands, buttons, keys, signs that begin a block and rules for pasting. In Svelte
`fromSvelte(Component)` draws one. The skill `tarol-richtext` has a checklist as an example, `lab/demo.ts` in the repository three more.

## Not in it

Tables in tables, pictures in cells, merged cells, column widths, colours, writing by two people at once (the newer text is offered, one of the two
is taken), and dragging by a finger. Not tested: Firefox, Safari and iPhones, screen readers, the real Word, Excel and Google on a real
clipboard, and more than one real phone.

Licence: AGPL-3.0-only, or a commercial licence from the copyright holder.
