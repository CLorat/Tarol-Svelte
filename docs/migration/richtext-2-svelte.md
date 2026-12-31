# Step 48, part 2: the editor a person can use

The engine of part 1 gets its Svelte components: an editor with a toolbar, a view for reading and one that compares two versions. The
default screens use them, and tarol-codegen knows their types. No editor library, no new dependency from outside this repository.

## 1. Changes (every public API and behaviour change)

**`@clorat/tarol-richtext/svelte`** (new entry; it depends on `@clorat/tarol-design` and on Svelte)

* **`FormattedTextEditor`**: a field of a form. `value` (bindable) is set only when the text changes, in the form it is stored in;
  `rules` say what is offered. `search` for "@", `image` and `upload` for pictures, `kinds` for blocks of the application, `refused` for what
  the server said about places of the text, `busy` (bindable) while a picture is on its way, `engine()` for a command from beside the
  toolbar. It loads the engine and all that writes when it is mounted; until then the text can be read at the same place.
* **`FormattedTextView`**: headings from `rank` on, lists within lists, tables that scroll in themselves, pictures that open large. A target is
  a link only if `href` answers. What a newer version wrote is said, never dropped.
* **`FormattedTextComparison`**: the server's comparison (`TextComparison`), with what changed in words at the side, not only in
  colour. What didn't change is folded.
* **`fromSvelte(Component)`**: draws an own kind with a Svelte component.
* **`richtextEn`, `richtextDe`**: all words, to be put under an application's own. They are in the components already.

**`.` and `./check`**: the types `TextComparison`, `TextPartChange` and what they consist of; `usageOf(rules, text)` says how near a text is
to its nearest limit.

**`@clorat/tarol-design`**

* `MenuButton`: items with `checked` (`menuitemcheckbox`), `hint` and `separator`; `keepFocus` for a toolbar over a text; a snippet `item`;
  further attributes go to the button.
* `Dialog`: `--t-dialog-width` instead of 32rem.

**`@clorat/tarol-svelte`**: `form.register('text.*')`: a field shows the server's errors below its path; they no longer stand above the
button as well.

**`@clorat/tarol-components`** (it depends on `@clorat/tarol-richtext` now, and loads it only where a text is shown)

* `CommandForm` has the editor for a field of the shape `formatted` or with the hint `formatted`; the rules come from the manifest's
  `texts`. Where they say `code`, `ScreenApp` takes them as `rules` (`writeGuide.text` or `text`). Without rules the text can only be read, the
  form says so and the console says what is missing.
* `ScreenDetail` shows the fields in a read's `texts` as formatted text over the whole width.
* `ScreenApp` takes `richtext`: `search`, `names` and `wantNames`, `href`, `image`, `upload`, `pictures`, `kinds`, `styles`, `problem`.
* A form with a text opens in a wide dialog that Escape and a click beside it don't close: what was written would be gone.
* `ChangeForm` takes `busy`: it can't be sent yet. `FormattedField` is the field for a form of one's own.

**`@clorat/tarol-codegen`**: a schema with `x-tarol-type` `FormattedText`, `TextPart` or `TextRun` becomes the type of
`@clorat/tarol-richtext`, not one of its own (Tarol-Language S-28); its shape is `{ type: 'formatted' }`. **Breaking** for a client generated from
such a server: its application needs the package.

## 2. How it works, for whoever changes it

* **The toolbar** is one list of tools (`tools.ts`), each with its places. As many as fit are buttons, the rest stands under "More" in the
  same order. Its width is read when the text stands (`measured.ts`): earlier, a page as wide as its content answers too little and the toolbar
  jumps (0.028 of layout shift, seen in the catalogue).
* **A pointer never takes the focus out of the text**: a phone would close its keyboard. By a key a menu takes it, and gives it back.
* **"@"** leaves the focus in the text (`aria-activedescendant`). A search waits 150 ms; a late answer of an older search is dropped.
* **Words** are in `words-*.ts`, one file per view, so that who only reads loads only those. A test compares both languages with every code of
  the check and every member of `Lost`.
* **Types that cross a component stand in TypeScript files** (`props.ts`, `ToolbarHandle`): to the linter everything from a `.svelte` file is
  `any`.
* The look is global below one root (`TextLook.svelte`), as the engine draws its own elements: the same while a text is written, read and
  compared.

### Suppressions

| Where | What | Why |
|---|---|---|
| `LinkDialog`, `AskDialog`, `UploadBox` | `state_referenced_locally` | a dialog begins with what it was opened with; the box is told of a change by `update` |
| `Toolbar`, `AskedList` | `a11y_interactive_supports_focus`, `a11y_click_events_have_key_events`, `a11y_no_static_element_interactions` | the focus is on the buttons, or stays in the text whose keys choose in the list |
| `ViewPart`, `ComparedTable` | `a11y_no_noninteractive_tabindex` | a table that scrolls has to be reached by keys |
| `TablePicker` | `a11y_no_noninteractive_element_interactions` | one slider in two directions, with its keys on the group |
| `FormattedTextEditor` | `a11y_click_events_have_key_events`, `a11y_no_static_element_interactions` | a click on the label focuses the text, as a label of an input does |
| `FormattedField` | `no-console` | for whoever builds the application; the reader is told below the field |

## 3. Tests

| | Where |
|---|---|
| every button by its name, what stands under "More" at 320 to 1,280 px, keys and focus, "@" with slow, failing and late answers, dialogs, value, limits, uploads, both languages, no word cut on its button | `packages/tarol-richtext/test/svelte` (Vitest in Chromium) |
| axe in every state: light, dark, forced colours | `accessible.test.ts` there; `apps/docs` for the pages |
| every comparison of the server's corpus | `comparison.test.ts` |
| what an application loads that only reads | `test/bundle.test.ts` |
| the form and the detail of the default screens | `packages/tarol-components/test/formatted.test.ts` |
| the types | `packages/tarol-codegen/test` |

Checks were proven by breaking what they watch, one at a time: thirteen places in `./svelte`, eight in the default screens **[verified]**.

**The robot on the component [verified].** The cases of `e2e/` with real keys, mouse and clipboard were played once on `lab/component.html`
instead of the engine's own page, with two lines in `robot.ts` that wait for the engine (not committed): 517 of 523 on the desktop
and all 125 of the simulated phones passed. Of the six, five ask for something that this page doesn't have (another order of Tab because of
the toolbar, a second editor, a box that scrolls); the sixth, a click on a table that begins the text, fails on the engine's page too.

## 4. Sizes **[verified]** (brotli)

| Bundle | Measured | Planned |
|---|---|---|
| `FormattedTextView`, with the form it reads | 7.7 kB | 3 |
| `FormattedTextComparison` | 12.4 kB | 2.5 |
| `FormattedTextEditor`, before the field is shown | 14.1 kB, 7.7 of it the view | |
| once it is shown: the engine and all that writes | 77.7 kB, 60.8 of it the engine | 12 beside the engine |

The plan counted the views without the stored form, the words and the look that they need. The engine grew by pictures and by the readers of
Word, Excel and pages since the limits were set, so two limits of `tarol-richtext` are too low now. `CommandForm` has 1.4 kB (gzip) more.

A letter in a text of 1,500 parts and 450 kB took 24 to 40 ms from the key to the picture in the whole component, without a task over
50 ms **[verified, on this machine]**. `changeForm` compares the whole text with `JSON.stringify` on every change: 1 ms for that text.

## 5. Limits

* **No real phone has seen the components [unverified]**: they were tried with Chromium's touch and small windows. A keyboard on the screen
  makes the window smaller; whether the toolbar then stands above it on every phone is to be seen on one.
* The visual baselines of the four new pages have to be made in CI's container.
* A command whose input says which text somebody started from (`startedFrom` against the view's `textMark`) gets an ordinary text field in the
  default form: the manifest doesn't say what fills it (BC-37). Until then the application gives it with `inputs`.
* The headings of a text are larger than the title of a default detail.
* The editor shows a target without a name as `[role]`, the view as `[Role]`.
* A comparison says "Moved" but not from where, and for a table only "Changed".
* Changes by two people at once are not merged: the newer text is offered, and one of the two is taken.

## 6. Evaluation checklist

* Task: "let people format the description of a guide" in a hand-written form → `FormattedTextEditor` with `bind:value`, `rules`, `stored`;
  the form waits for `busy`; `refused` gets the errors below the field's path.
* Task: "show it on the detail" → `FormattedTextView` with `names` and `href`; not `{@html}`, not the editor with `readOnly`.
* Task: "a checklist in the text" → an `Extension` with `fromSvelte(Box)`, its kind in `rules.blocks`, a `toolbar` entry.
* Task: a default screen with the rules in code → `rules={{ 'writeGuide.text': … }}` on `ScreenApp`.
* Mistake to avoid: importing `./svelte` where only `plain` is needed (a list): `.` has it.
* Mistake to avoid: a new `rules` or `kinds` object on every draw; `kinds` are read once.
* Mistake to avoid: a dialog around the editor that Escape closes.
