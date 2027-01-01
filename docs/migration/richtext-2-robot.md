# Step 48, part 2: the tests from outside

The tests of part 2 that were written from the contract and the plan alone, before the code they test and without a look at it. They extend
`packages/tarol-richtext/e2e`. Nothing of the package itself changes.

## 1. Changes

* **A keyboard that composes nothing** (`direct` in `lib/phone.ts`): every letter is an `insertText` of its own behind a key 229, a correction
  takes the word out and puts another one in at once, Backspace is held down. One real phone was seen to do that. `phone-itself.phone.spec.ts`
  compares the events of a bare page with the sequence that this phone sent; all cases of `cases/phone.ts` are played with it too, and some
  that only it has.
* **Cases** (`cases/`): `tables`, `pictures`, `links`, `dragging`; about 270 in the notation, which says selected cells now
  (`[a ¦ b ‖ c ¦ d]`), lines and lists in a cell (`- a⏎- b`) and the width of a picture (`img pic1 50% "Hall"`). `cases.test.ts` reads
  each in Node and lets the second check (`lib/reference*.mjs`) look at its texts.
* **What no line can say** has files of its own: `tables.spec.ts` (what can be done where, limits, the clipboard, what is drawn),
  `pictures.spec.ts` (size, kind and hidden data of what is sent, what never leaves, the order, two at a time), `dragging.spec.ts` (by the
  half of a line, Escape, the marker) and `paste.spec.ts`: twelve made-up samples of other programs, each into twelve places, with one undo
  that gives back exactly what was there.
* **The editor with its toolbar** (`component.spec.ts`, `component.phone.spec.ts`): found by role and name alone, in English and German, by
  keys, mouse and fingers. The names stand once, in `lib/component.ts`.
* **The robot looks at more after every action**: looks and the caret in cells, that `[data-selected]` is what is selected, that every
  picture on its way is drawn once. Page and text are read in one state, although a picture may arrive meanwhile.
* **The monkey** makes tables, changes rows and columns, selects cells, sends, retries and gives up pictures while it writes, drags, and pastes what
  other programs give. A failure that can't be made short within two minutes is told as it is.

## 2. How it is run

As before: `pnpm --filter @clorat/tarol-richtext e2e`. Four projects: `chromium` and `phone` on the engine's own page, `component` and
`component phone` with the same cases on the editor with its toolbar (`RICHTEXT_PAGE=component` does it for the monkey, too). Until the parts
were joined, what wasn't there yet waited; nothing does any more.

## 3. What was run, before the parts were joined

What was run on the joined tree is in [richtext.md](richtext.md#5-part-2-joined).

On this branch, against part 1 (Chromium and its phone profile):

| | |
|---|---|
| the whole robot | 592 passed on the desktop, 238 with the phones; the rest waits **[verified]** |
| the monkey, 300 runs of 200 steps, half of them with a phone | 299 without a problem, one mistake found (below) **[verified]** |
| the recording of the real phone, played outside the repository | before every input the caret stands where the phone had it; the end differs only in the pasted lists, which are lists now **[verified]** |

Against all four branches joined in a copy (engine 09fe85a, paste e2f0ee4, svelte 619e2b7), everything switched on:

| | |
|---|---|
| cases, tables, pictures, dragging, pasting, the robot itself | 849 passed, 4 failed: three are the pasted table below, one is a click that part 2 changed (`cases/selecting.ts` leaves it out now) **[verified]** |
| phones, the toolbar, the page | 416 passed, 4 failed: three are the words put right below, one was a test that pressed a key too soon **[verified]** |
| the monkey with all of part 2, 100 runs of 200 steps | no problem, with engine 313d251 and paste 5430e6d **[verified]**; not run with the newer ones |

**Each new check was seen to fail**: `robot-itself.spec.ts` breaks what the page shows or says in one place at a time (another look in a cell,
the caret in another cell, selected cells and pictures that nobody sees). Before the engine had tables, 134 of the 196 cases of tables and links
that ran failed; the rest expects that nothing happens. In the component four things were broken (a German name, an English one, Escape in the
toolbar, the focus at a tap on a hit): seven tests failed.

## 4. Mistakes it found

Each has a case, and all are right now.

| What | Case | Now |
|---|---|---|
| a keyboard without compositions puts a word right in a link: the word isn't linked any more; if it was the only one, the address is gone | `phone.spec.ts`, "of a link is put right" | right: a deletion and what is written right behind it are one step |
| the same, and one undo: the word is gone altogether, the one that was typed doesn't come back | "a word put right, then undone" | right, the same |
| Ctrl+Shift+Left over the name of a target, then an input method: what was composed is lost | `cases/composing.ts`, "over a target selected as a word" | right in engine 09fe85a |
| `@dri` with a composing keyboard and a tap on the hit: the question stays in the text before the target | `component.phone.spec.ts`, "a tap on the strip" | right with engine 09fe85a and svelte 619e2b7 |
| a table pasted into a step stands outside of it, without its level | `cases/tables.ts`, "a table of a page in a step", "words with tabs in a step" | right |
| a key right behind the one that opened a menu goes to the button, not into the menu; Escape then leaves it open (tarol-design, `MenuButton`) | `test/widgets.test.ts` of tarol-design | right: the focus is in the menu as soon as it is shown |

`toDos()` compared with the stored text, so what is stored and no longer allowed was never listed in "things to do". Now `errors()` compares, and
`toDos()` lists everything.

## 5. What is weak

* Phones are played through Chromium's debugging protocol. Only the keyboard without compositions follows a recording of a real one; what Gboard,
  Samsung's and SwiftKey send in cells and to "@" is written from what is known of them **[unverified]**.
* The samples of other programs are made up after what is documented of them. Real programs on a real clipboard are **[unverified]**.
* A long press selects nothing in Chromium without Android: the handles are moved by the test, not by a finger.
* After 200 changes the history has lost its beginning. So in a long run of the monkey only "every undo can be redone" is looked at, not that
  it comes back to the start; the runs of 60 steps look at that.
* Not tested here: two editors in one page that both send pictures, screen readers, Firefox and Safari.
