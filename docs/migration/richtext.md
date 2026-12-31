# Step 48: an editor for formatted text, part 1: the engine

The owner decided on 2026-12-31 to build the editor for formatted text ourselves, with a stored form of our own, instead of putting one
on a library: "Go full self Made". `Tarol.RichText` is the same form on the server. This step is the new package `@clorat/tarol-richtext`
without a toolbar; part 2 brings the Svelte components, changing tables and pictures, and HTML from Word.

**Supported: current Chrome and Edge, on desktop and Android. Others not yet tested** (owner, 2026-12-31).

## 1. Changes (every public API and behaviour change)

All of it is new; no other package changes.

* **`.`**, the stored form: `read` (strict: JSON of another shape throws), `normal`, `toJson`, `mark`; `plain`, `markdown`, `search`, `filled`,
  `lengthOf`, `nameOf`; `numbers`, `outline`, `isItem`; `newId`. A text is `{ v: 1, parts: [...] }`, a flat list; the nesting of lists comes
  from `level`. What a newer version wrote is kept.
* **`/check`**: `check(rules, text, options)`, the server's check in the page: at most 20 errors, none twice. What a stored text has may
  stay although the field no longer allows it. `limits`, `isAddress`.
* **`/editor`**: `createEditor(options)` gives an `Editor`: `mount`, `stored`, `run`, `can`, `on`, `load`, `saved`, `hold`, `toDos`,
  `asked`, `readOnly`, `rules`, `names`, `focus`, `goTo`, `destroy`. `Extension` brings an application's own blocks, signs, commands, keys and
  input rules; `changeOf` builds the change of a command, also in a cell of a table. The types of a selection are called `TextSelection` and
  `TextRange`: `Selection` and `Range` are the browser's. `onObject` tells of a picture that is selected or gone, `onFollow` of a link
  that somebody follows, `onLost` of what a paste or an undo couldn't bring.
* **The clipboard**: out in the package's own form, as clean HTML and as plain text; in from its own form and plain text. An HTML from
  another program comes in as its plain text, where lines that begin with "1. ", "- " or "• " are the items of a list. A phone's
  keyboard types what is on its own clipboard, without a paste: what was copied in this editor comes back whole nevertheless.
* **No dependency**, no code of an editor library.

How it works, for whoever changes it:

* The model (`model/`) is pure and needs no page. A change is a list of steps; each can be taken back and says where a place goes.
* The browser writes only within one text node of one line; a `MutationObserver` reads it back. All else is prevented and done by a
  command. What can't be prevented (a phone's keyboard) is remembered, the page is drawn again and the command is run.
* **Nothing that comes from outside is trusted.** A stored address becomes a link only if `isAddress` takes it (else a `span` with its words): an
  application may have no strict policy. Every part of a piece on the clipboard goes through the check, and what is none becomes its words.
  What an extension throws is caught at one place (`guarded`).
* A step names ids, also the columns that the cells of a row belong to. Who keeps a change says whether it goes into the history. After a
  save or other rules, undo brings what it gives back into order (`mend`); what that changed is taken back before the next undo.
* What the page shows is what the model draws. The tests compare the two after every step.
* `U+FEFF` stands on both sides of every target: a caret needs a place there, and a phone's keyboard must not join the target's name with
  the word beside it. It can't be in a stored text.
* Beside a picture there is no line, and Chromium says nothing about what is typed there. A hidden empty line takes the caret.

## 2. Tests

| | Where | |
|---|---|---|
| the shared samples of the contract | `test/corpus.test.ts`, `edit.test.ts` | the same files as the server's tests; run unchanged |
| random changes | `test/property.test.ts` | after each: the check finds nothing new, undo to the start and redo to the end give the same JSON, also with saves in between, every place is there. `ROUNDS`, `SEED` |
| nested lists | `test/nested.test.ts` | every list of four items with every level, each with Enter, Backspace and Tab at each place |
| steps, commands, history, clipboard, check, extension | `test/*.test.ts` | |
| the cases of the browser, played on the model | `e2e/model.test.ts` | the same table as with real keys, in Node |
| pieces that no editor wrote | `test/clipboard.test.ts` | 3,000 texts with members of the wrong kind, pasted: the server takes every result. `PIECES` |
| the page | `test/view/*` (Vitest in Chromium) | 600 random texts: drawn step by step = drawn anew; writing by other programs; axe without a violation |
| real keys, mouse, clipboard, phone keyboards | `e2e/` (Playwright, on the built page `lab/` under a strict policy) | 718 tests; the cases were written from the contract alone, against the test interface, without a look at the editor's code |
| random writing with all of it | `e2e/monkey.spec.ts` | `RICHTEXT_MONKEY_SEED`, `_RUNS`, `_STEPS`; a failure is made short and says how to play it again |

**How far the tests notice a mistake [verified].** Each of the 47 places where the check reports an error was taken out once: a test failed each
time. Of the rest a sample was broken, one place at a time (a condition always or never true, a statement gone, half of an `and`). This was measured before the reviews, so the code that came with them isn't in the numbers:

| | Broken | Noticed | |
|---|---|---|---|
| model, form, check, clipboard | 311 of 1,558 places | 256 | by the tests in Node alone |
| the page (`view/`) | 46 of 1,134 places | 21 | by the tests in the browser, without the random ones |

The rest was read. Many are second safeguards or only save time; where one was a real gap, it got a test afterwards. So **the page's code is
tested less closely than the model's**: about half of its conditions can be broken without a fixed test failing.

**Phones [verified] only by simulation.** The e2e tests play Gboard, Samsung Keyboard and SwiftKey through Chromium's debugging protocol: from
the browser on it is the code that runs on Android. What the keyboards send is written from what is known of them. **One real phone was tried** (owner, 2026-12-31: Android, Chrome's
WebView 159): writing, lists, moving and deleting were right **[verified]**. It sent every letter as `insertText`, without a composition, and
the list on its keyboard's clipboard as typed text, which came in as paragraphs; that is fixed. The robot doesn't play a keyboard without
compositions yet. Other phones and keyboards are **[unverified]**.

**Firefox and WebKit [unverified].** The CI job `richtext-other-browsers` shows what works there and fails nothing. It has not run yet.

### Recording a real phone

Before a release: open the lab on the phone (`pnpm --filter @clorat/tarol-richtext lab`, then `vite preview`), and in its console over
`chrome://inspect`:

```js
window.heard = [];
for (const n of ['keydown', 'keyup', 'compositionstart', 'compositionupdate', 'compositionend', 'beforeinput', 'input', 'selectionchange'])
  document.addEventListener(
    n,
    (e) => heard.push([n, e.key, e.keyCode, e.inputType, e.data, e.cancelable, e.isComposing, getSelection().focusOffset, Math.round(e.timeStamp)]),
    true,
  );
```

Do the cases of `e2e/cases/phone.ts` by hand, `copy(JSON.stringify(heard))`, and compare with what `e2e/lib/phone.ts` sends. To see first:
a word beside a target, a suggestion taken from the bar, two blanks, Backspace held down, the selection handles over a picture.

## 3. Bundle sizes **[verified]**

| Bundle (brotli) | Now | Budget |
|---|---|---|
| `.` | 3.7 kB | 3.8 kB |
| `./check` | 4.7 kB | 5 kB |
| `./editor`, with the form and the check | 29.3 kB | 30 kB |

The design had planned 25 kB for the editor. The rest is what Chrome and phones need beside pictures and targets, and 2 kB of it what
the reviews asked for: checking what is pasted, undo after a save, own kinds that fail, F2. The budget is the owner's to confirm (SV-66). An app that has no editor loads none of it.

Speed on a text at the limits (1,500 parts, 199 kB), the smallest of five runs on a busy machine **[verified]**: opening 66 ms; a letter
0.7 ms of script and 11 ms with everything the browser does; Enter 3 ms of script; undo 4 ms; `stored()` 0.1 ms; bold over the whole text
95 ms. With the machine at eight times its cores the same took three to four times as long.

## 4. Limits

* **No toolbar and no component**: the engine alone is not yet usable by a person. Part 2.
* Tables, pictures and own objects are drawn, kept, selected, moved and taken out, not changed. Steps and changes for cells are in the
  model; a selection in a cell is only a type yet, and `select` refuses it.
* HTML from Word, Excel or a web page loses its formatting. No dragging: the browser's own is switched off.
* Changes by another person at the same time are not merged. The steps are made for it, nothing uses them so.
* Right click, Copy on a selected picture is probably grey, as the browser sees only a caret there; Ctrl+C works **[unverified]**.
* Asking 13 buttons whether they can be pressed takes 45 ms when 1,500 paragraphs are selected, nearly all of it for `outdent`; 3 ms with a
  caret (measured in Node).
* An application can't draw something of its own over the text yet, such as the caret of another person or an upload that runs.
* A table is drawn as a whole: a change in one with 200 rows and 12 columns takes 37 ms **[verified by a review]**.
* A block that an extension begins with signs (`inputRules`) doesn't begin in a paragraph that belongs to an item of a list.
* `markdown` writes an address that `isAddress` refuses as a link, as the server does. Whoever makes HTML of it has to check it.
* What undo can't bring back after a save, because the field forbids it now, is only counted in `onLost`.
* An address that is pasted over a word, or typed, stays text: only the command `link` makes a link.
* Arrow up or down out of a word that is being composed: Chromium forgets the column when the word ends, so the next line may be entered
  some letters beside it.
* When a composed word is ended by a command, the page loses the focus for a moment. That a phone's keyboard doesn't flicker is **[unverified]**.

## 5. Skill evaluation checklist (`tarol-richtext`)

* Task: "let people format the description, with bold and lists" → `createEditor` with the field's `rules`, `mount`, buttons over
  `run`/`can`/`on`, saving `stored()` and then `saved()`. No editor library, no Markdown.
* Task: "show the description in the list" → `read` and `plain`; no `innerHTML`.
* Task: "a checklist in the text" → an `Extension` with a block of `place: 'line'`, `alt`, `check`, and the kind in `rules.blocks`.
* Mistake to avoid: saving `parts()`; `load` after a save (the history is gone); `document.execCommand`; writing into the editor's DOM.
* Mistake to avoid: `toDos()` on every letter; a button that takes the focus (`mousedown` without `preventDefault`).
* Mistake to avoid: a control of an own kind in the order of Tab, or one without `focus`: no key reaches it.
* Mistake to avoid: drawing `run.link` as an `<a>` without `isAddress`.
