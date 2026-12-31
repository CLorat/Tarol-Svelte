# Step 46: an editor for formatted text, part 1: the engine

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
  input rules; `changeOf` builds the change of a command.
* **The clipboard**: out in the package's own form, as clean HTML and as plain text; in from its own form and plain text. An HTML from
  another program comes in as its plain text.
* **No dependency**, no code of an editor library.

How it works, for whoever changes it:

* The model (`model/`) is pure and needs no page. A change is a list of steps; each can be taken back and says where a place goes.
* The browser writes only within one text node of one line; a `MutationObserver` reads it back. All else is prevented and done by a
  command. What can't be prevented (a phone's keyboard) is remembered, the page is drawn again and the command is run.
* What the page shows is what the model draws. The tests compare the two after every step.
* `U+FEFF` stands on both sides of every target: a caret needs a place there, and a phone's keyboard must not join the target's name with
  the word beside it. It can't be in a stored text.
* Beside a picture there is no line, and Chromium says nothing about what is typed there. A hidden empty line takes the caret.

## 2. Tests

| | Where | |
|---|---|---|
| the shared samples of the contract | `test/corpus.test.ts`, `edit.test.ts` | the same files as the server's tests; run unchanged |
| random changes | `test/property.test.ts` | after each: the check finds nothing new, undo to the start and redo to the end give the same JSON, every place is there. `ROUNDS`, `SEED` |
| nested lists | `test/nested.test.ts` | every list of four items with every level, each with Enter, Backspace and Tab at each place |
| steps, history, clipboard, check, extension | `test/*.test.ts` | |
| the page | `test/view/*` (Vitest in Chromium) | 600 random texts: drawn step by step = drawn anew; writing by other programs; axe without a violation |
| real keys, mouse, clipboard, phone keyboards | `e2e/` (Playwright, on the built page `lab/` under a strict policy) | @E2E@ cases; written by another person from the contract alone, who knew the editor only by its test interface |
| random writing with all of it | `e2e/monkey.spec.ts` | `RICHTEXT_MONKEY_SEED`, `_RUNS`, `_STEPS`; a failure is made short and says how to play it again |

@MUTATION@

**Phones [verified] only by simulation.** The e2e tests play Gboard, Samsung Keyboard and SwiftKey through Chromium's debugging protocol: from
the browser on it is the code that runs on Android. What the keyboards send is written from what is known of them **[unverified]**. No real phone
was tried.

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
| `.` | 3.6 kB | 3.8 kB |
| `./check` | 4.6 kB | 5 kB |
| `./editor`, with the form and the check | 27.2 kB | 28 kB |

The design had planned 25 kB for the editor. The rest is what Chrome and phones need beside pictures and targets. The budget is the
owner's to confirm (SV-64). An app that has no editor loads none of it.

Speed on a text at the limits (1,500 parts, 199 kB), the smallest of five runs on a busy machine **[verified]**: @SPEED@

## 4. Limits

* **No toolbar and no component**: the engine alone is not yet usable by a person. Part 2.
* Tables, pictures and own objects are drawn, kept, selected, moved and taken out, not changed. A selection of cells is in the model, not
  in the page.
* HTML from Word, Excel or a web page loses its formatting. No dragging: the browser's own is switched off.
* Changes by another person at the same time are not merged. The steps are made for it, nothing uses them so.
* Right click, Copy on a selected picture is probably grey, as the browser sees only a caret there; Ctrl+C works **[unverified]**.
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
* Mistake to avoid: a control of an own kind in the order of Tab.
