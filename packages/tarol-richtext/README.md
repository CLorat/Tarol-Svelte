# @clorat/tarol-richtext

Formatted text for [Tarol](https://github.com/CLorat/Tarol-Net): a form to store it in, the check of what a field allows, and
an editor. Headings, bullets and numbers up to four levels deep, bold, italic, the application's own styles, web addresses,
links to things of the application, undo, and blocks and signs of the application's own. No dependency.

**Supported: current Chrome and Edge, on desktop and Android. Others are not tested yet.** One real Android phone has tried it;
the tests play the keyboards of others through the browser's debugging protocol.

This is the engine. It has no toolbar and no dialogs yet: an application, or the next step of this package, brings them.

| Import | What | brotli |
|---|---|---|
| `@clorat/tarol-richtext` | the stored form: `read`, `normal`, `toJson`, `plain`, `markdown`, `search`, `outline` | 3.7 kB |
| `@clorat/tarol-richtext/check` | `check(rules, text)`: the same check as the server's (`Tarol.RichText`) | 4.7 kB |
| `@clorat/tarol-richtext/editor` | `createEditor` and what an extension needs | 29 kB |

## Write

```ts
import { createEditor } from '@clorat/tarol-richtext/editor';

const editor = createEditor({
  text: { v: 1, parts: [] }, // as the server gave it
  rules: { headings: [1, 2], lists: true, bold: true, italic: true, webLinks: true, targets: ['role'] },
  label: 'Description', // for a screen reader
  names: { role: { 'warehouse-manager': 'Warehouse manager' } },
  onChange: checkSoon,
  onSelect: () => boldButton.setAttribute('aria-pressed', String(editor.on('bold'))),
});
const unmount = editor.mount(document.querySelector<HTMLElement>('#description')!);

let timer = 0;
function checkSoon() {
  clearTimeout(timer); // it looks at the whole text: not on every letter
  timer = setTimeout(() => (saveButton.disabled = editor.toDos().length > 0), 300);
}

boldButton.onclick = () => editor.run('bold');
saveButton.onclick = async () => {
  const text = editor.stored();
  await save(text);
  editor.saved(text); // the history stays
};
```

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
| `insertBlock`, `insertInline`, `data` | an own kind and its data |
| `undo`, `redo`, `selectAll` | |

Keys: Ctrl+B, I, Z, Shift+Z, Y, Alt+0 to 3, Ctrl+Shift+7 and 8, Alt+Up and Down, Tab and Shift+Tab in a list. `- `, `1. ` and `# ` at the
start of a paragraph begin a list or a heading. F2 goes into an own kind, Escape comes back. After an `@`, `editor.asked()` says what to look for.

What the field no longer allows stays in a stored text, but nobody can write it anew.

Ctrl and a click follow a link, in a new tab or as `onFollow` wants it; while the text can only be read, a click does. An address
that `isAddress` refuses, such as `javascript:`, stays in a stored text and is never a link. Whoever draws a text without the
editor has to ask `isAddress` too.

For a screen reader: `onObject` says that a picture or an own object is selected or gone, for the application to announce in its own
words, and `names.image` names pictures without a description.

## Read

```ts
import { outline, plain, read } from '@clorat/tarol-richtext';

const text = read(json); // JSON of another shape throws a TypeError
list.textContent = plain(text, { role: { r1: 'Driver' } });
const lines = outline(text.parts); // the flat parts as nested lists, for whoever draws the text
```

## An own kind

An extension brings blocks and signs with what draws them, commands, keys and signs that begin a block. The skill
`tarol-richtext` has a checklist as an example, `lab/demo.ts` in the repository three more.

## Not yet

Tables, pictures and own objects are drawn, kept, selected, moved and taken out, but not changed. HTML from Word, Excel or
a web page comes in as plain text, its lists by their signs. No dragging, no toolbar, no Svelte component.

Licence: AGPL-3.0-only, or a commercial licence from the copyright holder.
