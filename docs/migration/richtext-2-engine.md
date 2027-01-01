# Step 48, part 2: tables, pictures and dragging in the engine

What part 2 changes in the engine of `@clorat/tarol-richtext`. Part 1 drew tables and pictures and moved them; now a person writes in a table,
puts pictures in, and drags. Links that write themselves belong to it, too. The toolbar, the reading of Word and the robot have notes of their own.

## 1. Changes (every public API and behaviour change)

**Tables.**

* A cell is a small text of its own: what works in paragraphs works in it, lists too. Not in a cell: headings, pictures, tables, own blocks.
  The commands of a line run in a cell through one place (`model/cells.ts`), so each is written once.
* `select` takes a point with `row`, `column` and `line`, and `{ kind: 'cells', part, anchor, head }`.
* Commands: `insertTable` (`{ rows, columns }`), `row` and `column` with `{ op: 'before' | 'after' | 'remove' | 'back' | 'on' }`, `head`,
  `tab`. Looks, links and kinds work on all selected cells; Delete empties them; what is typed takes their place.
* Keys: Tab and Shift+Tab from cell to cell, Tab in the last one makes a row; arrows go through cells and out of the table; Shift+arrow over the
  edge of a cell selects cells; Escape goes back into the text; Ctrl+A takes the cell, then the table, then all.
* Mouse: from one cell into another selects cells, Shift+click too. Touch: two handles of 44 px at the corners.
* Selected cells are copied as a table of their own. A table that is pasted into a cell fills the cells from there to the right and down and makes
  what is missing, up to 200 rows and 12 columns; one value fills all selected cells.
* `box` gives the place of a cell, a row, a column, a table and of what is selected. `goTo` goes into the cell of an error's path.

**Pictures.**

* `upload(files, { at } | { replace })`, `uploads`, `busy`; the options `upload`, `pictures`, `drawUpload`, `pictureOf`, `onUploads`. Without
  `drawUpload` the engine shows the picture with a bar.
* A picture on its way is **not** in the text: not in `stored`, `parts` or the history. Its place is held and moves with what happens around it. When
  it is stored it comes as one step, without moving the caret, and not while a word is composed or the text can only be read.
* Two are sent at a time, one is made smaller at a time, in the order in which they were chosen. One that fails stays in its box with a code, and
  can be tried again, get another file (`upload(files, { replace: id })`) or be given up. One that a paste didn't bring has the code `File.Missing`.
* Made smaller by the browser, away from the page (`createImageBitmap`, `OffscreenCanvas`): at most 2,000 px and 2 MB by default. A PNG with
  clear places stays PNG; a photo as PNG becomes JPEG. SVG is refused: it can hold a program.
* Another picture in the place of one (`replace`) keeps its words and its width.

**Dragging.** Words, parts, pictures and targets, within the text a move (with Ctrl a copy), from outside like a paste. A mark shows the place:
between two letters for words, between two parts for something whole. `marker()` gives it. One undo takes a move back and selects what was moved.
Selected cells are not dragged.

**Links.** An address that is typed becomes a link at a blank, at Enter and at a sign that closes; one undo takes only the link. An address that is
pasted over words links them; at a caret it is written as a link.

**For an extension.** `Change` has `lines` (other lines in a cell), `empty` (an empty cell) and `cells` (what a change touched in tables). Of
`Setting.stored` only `get` is promised now: in a cell it is worked out when somebody asks.

**Changed from part 1.**

* What is pasted into the words of a step belongs to the step. It stood outside, and the rest of the step with it.
* A heading that is pasted behind an item keeps its rank.
* A keyboard that composes nothing puts a word right by a deletion and an insertion right behind it: one step now, and the word keeps its link.
* Composing over a target that Ctrl+Shift+Left had selected no longer loses what is composed.
* `run` right behind a key uses what the key selected. `insertTarget` still answers the question when the focus goes for a moment.
* Shift and an arrow on a selected picture take what is beside it along. The picture was let go.
* A second press that comes before the first was dealt with counts.
* `goTo` selects a picture or a table as a whole.
* After the reviews more changed here: [richtext.md](richtext.md#changed-after-two-reviews).

How it works, for whoever changes it:

* Rows are kept by identity: what isn't changed stays the same object. What costs much (the JSON, whether a newer version wrote it, whether the page
  is still right) is kept by row. **Whoever makes something of a whole table has to do it by row**, or a letter costs 2,400 cells.
* What is selected as a whole (a part, cells) has no caret of the browser. A hidden line in the cell, or beside the part, takes what is typed.
* At the end of a press the browser puts its own caret there. What the press selected is held (`grip`) and written again behind that.
* A picture's place is a `Gap`: beside a part, above or below, or in the place of an empty paragraph. If what it hangs on goes, it hangs on what took
  its place; pictures of the same place know their order.

## 2. Tests

| Kind | |
|---|---|
| Node, without the robot's | 960 |
| the page (Chromium, with real keys, mouse and finger over its protocol) | 146 |
| the robot's tests on this engine, desktop and phone (they are the robot's, `part2-robot`) | 1,135 passed, none failed |

* The property test makes tables, cells and dragging: random commands, undo and redo keep one id each, the normal form, the check, and every step
  can be taken back; words that are moved are all still there. 1,500 texts on each run; **24,000 others passed** by hand **[verified]**.
* Pictures that arrive, fail, are given up or tried again among random commands: each comes once, and nothing waits for ever. 150 texts on each
  run, 800 by hand **[verified]**.
* **Breaking one place after the other** (a random place of the new lines: a condition turned round, a statement gone, a number off by one):

| | Broken | Noticed at first | Noticed with the tests that it led to |
|---|---|---|---|
| new code, three runs at different places | 132, 82 of them in `view/` | 87 | about 106 |
| part 1's code in `view/`, two runs | 80 | 46 | not counted again; part 1 said 21 of 46 |

  The goal was four of five at first; it was two of three. Of the 26 that are left in the new code about 20 change nothing that anybody could see, as far as reading tells: a second safeguard, a guard for the compiler, a type.
  The others are the look for the next letter when a keyboard takes up a word again, equal lines at the end of a cell, a list of commands within a
  command (`storing`), and the side of an object that a click beside it means.

* What part 1 left open in the page has tests now (`test/view/keys.test.ts`, `keyboards.test.ts`): three clicks, Ctrl+Home and Ctrl+End beside a
  picture, arrows beside a picture, arrows from right to left, a box that is ticked while writing, F2 on something without a focus, undo in a field
  of an own kind, a paste while composing, a text that can only be read, elements that stay when a line is drawn again, the box of what is
  selected, a button that asks for a target.

## 3. Bundle size and speed **[verified]**

| Bundle (brotli) | Now | Part 1 | Budget |
|---|---|---|---|
| `.` | 3.7 kB | 3.7 kB | 3.8 kB |
| `./check` | 4.75 kB | 4.7 kB | 5 kB |
| `./editor`, with the stand-in for the reader of other programs' HTML | 44.2 kB | 29.3 kB | 45 kB; the goal was 44. With the reader: [richtext.md](richtext.md#5-part-2-joined) |

The smallest of five runs on a machine with three times its load, the page built:

| 200 rows, with | 5 columns | 12 columns | Goal |
|---|---|---|---|
| a letter in a cell, script | 2.1 ms | 1.9 ms | 4 ms |
| Enter in a cell, script | 3.7 ms | 4.2 ms | |
| a row more | 2.3 ms | 5.1 ms | 12 ms |
| a column more | 23 ms | the limit | |
| opening | 42 ms | 97 ms | 250 ms |
| a letter with all that the browser does | 23 ms | 30 ms | |

Part 1 took 37 ms for a change in the largest table. The rest of a letter is the browser's: it lays the whole table out again, as each column is as wide
as its words need. A photo of 12 megapixels held the page up for less than 200 ms while it was made smaller.

## 4. Limits

* While cells are selected the browser sees only a caret, so its own menu (right click) offers no Copy; Ctrl+C and the application's menu work.
* No merged cells, no widths of columns, no table in a table, no picture in a cell.
* A picture that is on its way when the page is closed is gone. `busy` says so; an application asks before somebody leaves.
* Arrow up from a table goes to the letter above the caret, not to the column where the way down began.
* Dragging by a finger is off: a finger moves the page. `move` does it.
* How a real phone behaves with the handles, and dragging out of real programs, is **[unverified]**.
* About four of ten places of part 1's code in `view/` can still be broken without a test in the browser failing; many of them are second safeguards.
  The robot's cases were not counted here.
