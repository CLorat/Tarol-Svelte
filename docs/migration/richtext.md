# Step 48: an editor for formatted text, part 1: the engine

The owner decided on 2026-12-31 to build the editor for formatted text ourselves, with a stored form of our own, instead of putting one
on a library: "Go full self Made". `Tarol.RichText` is the same form on the server. This step is the new package `@clorat/tarol-richtext`
without a toolbar; part 2 brings the Svelte components, changing tables and pictures, and HTML from Word.

Sections 1 to 4 say what part 1 was; [section 5](#5-part-2-joined) is what there is now. Part 2 was built in four parts with a note each: the
[engine](richtext-2-engine.md) (tables, pictures, dragging, links), [pasting](richtext-2-paste.md), the [components](richtext-2-svelte.md) and the
[tests from outside](richtext-2-robot.md).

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

## 5. Part 2, joined

### Changed when the parts were joined

* **`Editor.errors()`** says what keeps the text from being saved: what the stored text has already may stay. **`Editor.toDos()`** lists all that can be put
  right, also what is stored and no longer allowed. `toDos()` did the first of the two before, so nobody heard of the second.
* **`names[kind]['']`** is what is said of a target without a name. The editor says `[Role]` like the view.
* **`Editor.reveal()`** brings the caret into view. The component calls it when a phone's keyboard opens or the list for "@" does: the toolbar then lay
  over the line that somebody had tapped. In a dialog that scrolls it always did.
* A key right behind what selects something (F2, Ctrl+K, Alt+F10) counts for that. F2 on a picture was lost before the next frame.
* The grips of a table no longer lie over its first letters, and the toolbar no longer breaks on a phone while it has no width yet.
* tarol-design, `MenuButton`: the focus is in the menu as soon as it is shown. A key right behind the click went to the button.

### Changed after two reviews

One reviewer wrote an instruction with it, one read the code: 25 and 14 findings. Each was done again first, and has a test that failed before it
was put right, or is listed below.

**What can be called**

* `run` and `can` know what each command takes; a wrong argument is an error of the compiler. New command **`removePart`**: a step goes with all that
  belongs to it.
* `Asked.targets` is a list; it was one string with commas. `Editor.drawn()` is gone: only tests used it.
* `Editor.styles` can be set. `upload`, `image`, `pictures`, `pictureOf`, `onFollow` and `drawUpload` are read when they are needed, so they may come
  later or change; the component passes on its `label`, `lang`, `styles` and functions as they change. **`kinds` are read once**, as before.
* `OutlineList.type` is `a` or `i` on the second and third level, `undefined` (1.) on the others: whoever draws a text himself writes it into `<ol type>`.

**What a person sees**

* Deeper steps are counted a., b. and i., ii., in the editor, the view, the comparison, on paper and in what is copied. Nothing stored changes.
* "1)", "a)", "–" and "•" begin a list, typed and pasted.
* **Tab stays in a list and in a table, Escape and then Tab leaves the text.** It went on to the next button where nothing goes deeper, in the middle of
  writing. A screen reader is told (`aria-describedby`).
* Escape that closes something of the editor no longer reaches a dialog around it.
* A click on a name shows that it is selected, and what is typed comes behind it. Names and pictures within selected words look selected too.
* Three clicks take the words of the step, never the picture below it. Two clicks beside a line put the caret at its end.
* A picture or a table at the end has a line behind it, within the field; Enter begins the next step.
* **A picture that didn't come along leaves its place marked**, with "Choose a file" and "Remove". It isn't in the stored text. What else was lost stands with
  the toolbar until it is closed.
* Above a limit the field says which and by how much. Plain text that could never be saved doesn't come in.
* An upright photo is put in at 75, 50 or 25 %, so that it can be seen at once.
* The bar of a picture stands within its upper edge, the address of a link below its line. On paper a field is its text alone.
* The comparison: what belongs to a step stands below its words, "Heading: was level 2, is level 1", "2 of 8 changes".

**tarol-design**: `MenuButton` takes the room that is there, tries all four corners and fades while more entries follow; `Field` gets as narrow as its form.

**Not changed, and why**

* A title of Word and its "Heading 1" both become heading 1: the stored form has no title, and leaving one out would lose words.
* Of the 27 deliberate breaks that no test noticed, 23 have one now. One was a line too many and is gone. Three change nothing that anybody could see: a
  timer and an upload box that end with their element, and a second look at an address that the engine refuses already.

### Tests on the joined tree **[verified]**

| | |
|---|---|
| `pnpm verify`: format, build, lint, types, sizes, packages, API reports, `eng` | without an error |
| all unit and page tests of the repository | 3,492 passed; 215 left out, 192 of them cases that only a page can play |
| the robot on the engine's page, desktop and phone | 1,060 and 269 passed, none left out |
| the same cases on the editor with its toolbar, desktop and phone | 741 and 211 passed |
| the monkey with everything of part 2, 100 steps each | 60 runs on the engine's page and 60 on the component without a problem, after the reviews; 140 before |
| the catalogue with axe | 126 passed |
| the recording of the real phone, played outside the repository | before every input the caret stands where the phone had it |

Each mistake that is listed above got a test that failed before it was put right. The robot found two more in what the reviews had changed, and
has one more rule since: what a selected text goes over looks selected, and nothing else does.

### Sizes **[verified]** (brotli)

| Bundle | Measured | Budget (SV-67) |
|---|---|---|
| `.` | 4.2 kB | 4.2 |
| `./check` | 5.3 kB | 5.4 |
| `./editor` | 62.6 kB | 63.5 |
| `FormattedTextView` | 7.9 kB | 8 |
| `FormattedTextComparison` | 13.0 kB | 13 |
| `FormattedTextEditor`, before it is shown | 14.4 kB | 15 |
| once it is shown, with the engine | 80.7 kB | 82 |

1.6 kB of the engine and 1 kB of the field are what the reviews asked for.

### Limits

* **Not tried by people [unverified]**: any real phone with the toolbar, tables and pictures; Word, Excel, Google and Outlook on a real clipboard; TalkBack and
  NVDA; more than one keyboard of a phone.
* Not in it: tables in tables, pictures in cells, merged cells, column widths, colours, changes by two people merged into one text, dragging by a finger.
* A video that is pasted is counted as a picture in the line that says what was left out.
* The places of missing pictures are gone when the page is loaded again: they are not in the text. The field says so before it is saved.
* The visual baselines of the four new pages of the catalogue have to be made in CI's container.
* The rest is in the notes of the parts.

## 6. Skill evaluation checklist (`tarol-richtext`)

* Task: "an editor without our toolbar" → `createEditor` with the field's `rules`, `mount`, buttons over
  `run`/`can`/`on`, saving `stored()` and then `saved()`. No editor library, no Markdown.
* Task: "let people format the description in our own form" → `FormattedTextEditor` with `bind:value`, `rules` and `busy`; see also
  [richtext-2-svelte.md](richtext-2-svelte.md#6-evaluation-checklist).
* Task: "show the description in the list" → `read` and `plain`; no `innerHTML`.
* Task: "a checklist in the text" → an `Extension` with a block of `place: 'line'`, `alt`, `check`, and the kind in `rules.blocks`.
* Mistake to avoid: saving `parts()`; `load` after a save (the history is gone); `document.execCommand`; writing into the editor's DOM.
* Mistake to avoid: `errors()` or `toDos()` on every letter; a button that takes the focus (`mousedown` without `preventDefault`).
* Mistake to avoid: a control of an own kind in the order of Tab, or one without `focus`: no key reaches it.
* Mistake to avoid: drawing `run.link` as an `<a>` without `isAddress`.
