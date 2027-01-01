# Step 48, part 2: pasting with formatting

What somebody copies in Word, Excel, Google Docs, Outlook, LibreOffice or on a web page comes into the editor of `@clorat/tarol-richtext`
with its headings, lists, tables, bold, italic, links and pictures. Until now only its words came.

## 1. Changes

* **HTML from other programs is read** (`clipboard/in.ts`, called by `view/page.ts`). What the field doesn't allow stays as words: a
  heading becomes a bold line, an item keeps its sign ("3. "), the cells of a row stand behind each other with a tab between them. What
  can't come along is counted in `Lost`, so that the editor can say it: pictures on a server, colours, merged cells, deleted and hidden words,
  comments.
* **Words with tabs become a table** (`clipboard/tabs.ts`): that is all a phone's keyboard keeps of a sheet. At least two lines, with the
  same number of tabs in each; Excel's cells in quotes, which have line breaks in them, are read as one cell.
* **`PasteRule`** of an extension is asked first, with an element that stands in no page. If it throws, that goes to `reportError` and the
  words come as usual.
* No new public name, no dependency, no code of an editor library.

How it works, for whoever changes it:

| File | What |
|---|---|
| `read-html.ts` | HTML into plain objects. Not with `DOMParser`, see section 2 |
| `read-style.ts` | `style` attributes and the simple rules of a `<style>` (`p.a`, `@list l0:level1`). Not with the browser: a strict policy empties the attribute, and nobody else knows `mso-list` |
| `read-lines.ts` | elements into parts: looks, headings, lists, pictures, tables |
| `read-word.ts` | the signs of items ("iii.", Wingdings), raised and lowered numbers as signs of their own |
| `read-table.ts` | merged cells taken apart, hidden rows left out |
| `read-order.ts` | levels and numbers brought into the order of the stored form; signs that somebody typed ("1. ", "- ") become a list |
| `rtf.ts` | the pictures of Word, which stand only there |

Decisions:

* **A list goes on over what stands between.** In Word a picture or a table between two steps is rarely set in. If the next item counts
  on, it belongs to the step above, or each picture would end the list. Bullets of a list of their own that stand further in are one level below
  the step.
* **A picture on a server is never loaded.** Its server would learn who reads what. It is counted as lost, and its place is marked (`~` in a sample),
  so that somebody can give the file there.
* **Plain text is measured first**, like HTML: of what has more than 1,500 parts or 200 kB nothing comes in, and that is said.
* **Pictures from RTF only if both have the same number.** Else one could come to a wrong place, which nobody would notice.
* **A picture of the cells or words** that a program adds (Excel, LibreOffice) is left aside when there are words.
* **One line without a look** is left to `text/plain`, and takes the look of the place where it goes, as before.
* **Too long is too long.** What is above the limits of a stored text doesn't come in part; only a table is cut at 200 rows and 12
  columns, and that is said (`cut`).

## 2. Nothing in it is trusted

* **The HTML never gets into the page.** It is read into objects that can't load or run anything. The browser's parser gets only the names of
  signs (`&auml;`), under the policy `tarol-richtext`; no other word of the clipboard reaches it.
* **Why no `DOMParser`.** Its time can grow with the square of the length, and the page stands still meanwhile: `<x>` 20,000 times and
  then `</y>` as often, 140 KB, took 5.8 s; 350 KB took 43 s; 700 KB more than a minute **[verified, Chromium 1243]**. A limit on elements would only
  count them afterwards. The price is a reader of our own (2.4 kB) that doesn't build every broken page as a browser does; for what
  people copy, lists, cells and looks are ended by the same rules.
* **Limits**: 5 MB without the data of pictures, 40 MB with it, 300,000 elements, 200 in each other. What stands deeper keeps its words.
* Addresses go through `isAddress`; ids of targets have to look like one, and the field must allow their kind; pictures only as PNG, JPEG, GIF
  or WebP (no SVG).

**Time [verified]**, the best of three in Chromium on a busy machine, before the last changes, which made the slowest ones faster: 5 MB of
words 16 ms, 5 MB in one line 266 ms, 30 MB of a picture as data 222 ms, 100,000 elements in each other 700 ms (afterwards a third of it,
measured in Node), 200,000 pictures 426 ms, 50,000 rules of styles 282 ms. Slowest now: 290,000 raised letters, 3.5 MB, about 1.1 s in Node.

## 3. Size [verified]

| | brotli |
|---|---|
| the editor with the seams of part 2 | 30.6 kB |
| **with reading** | **41.5 kB** |
| the editor without `clipboard/in.ts` and what only it needs | 30.9 kB |

**Reading takes 10.6 kB, not the 5 kB that the plan had guessed.** It is no waste that can be swept out: writing the largest function anew
saved 2 bytes. It is what is read: Word alone needs its own lists, signs, styles, comments and pictures. With tables and pictures of
part 2 the editor would come to about 50 kB.

**Proposal for the owner (SV-67):** load it on its own, `import('../clipboard/in.js')` when the editor first gets the focus. The editor is then 31 kB
at once, and 11 kB follow which nobody waits for. A paste that comes earlier keeps its data and waits. Everything else calls it as now. Not
done: [decisions.md](decisions.md), SV-67.

## 4. Samples, and how sure each is

`test/corpus/clipboard/<program>-<what>.html` beside `.json` with what it should come to. All words are ours. The first lines of each file
say the same as this table.

| Sample | Where its form is known from | Sure |
|---|---|---|
| `libreoffice-writer` (with RTF), `libreoffice-calc` | LibreOffice 24.2 on this machine, copied, and read in Chromium from the real clipboard | recorded |
| `chrome-copy` | a page selected and copied in Chromium | recorded |
| `own-editor` | our own code, where our own form is missing | certain |
| `word-steps`, `word-lists`, `word-table`, `word-pictures` (with RTF), `word-shape` | public recordings of Word 2016 to 2023 on Windows, among the tests of other editors: elements, classes, `mso-` styles, the RTF of Chrome. Written anew, not copied | the parts are seen, the whole isn't |
| `word-changes`: tracked changes, comments, contents, notes, text box | pages that Word saves, and what other editors look for | **least sure** |
| `word-web` | recordings of its paragraphs, lists and tables; heading and picture from descriptions | mixed |
| `excel-range`, `excel-cell`, `excel-web` | recordings; the hidden row and words that run over (`mso-ignore:colspan`) from pages that Excel saves | mostly |
| `google-docs-steps`, `-table`, `-words` | recordings; the title (26 pt) from descriptions | mostly |
| `google-docs-checklist` | descriptions only | not sure |
| `google-sheets-range` | recordings; a line break in a cell isn't seen | mostly |
| `outlook-mail`, `outlook-web`, `mail-web` | mails, and descriptions. No clipboard was seen | not sure |
| `web-…` | pages that we made up, `web-dangerous` with what could do harm | a page can be anything |

Besides these the reader was run over 56 public recordings of Word 2016 to 2023 and some of Excel, Word on the web, Google Docs and Sheets.
They aren't ours, so they aren't in the repository. Lists, levels, numbers, tables and links came as they were there; of 12 with pictures
10 got all of them, in the other two the numbers differ and the pictures are said to be lost **[verified by eye]**. Twelve samples that the author of the
browser tests wrote without knowing this code came to what that author expected **[verified]**.

**To try with the real programs**, best with Chrome or Edge on Windows:

1. Word: a list that goes on behind a picture and behind a table; bullets under steps; a list that begins at 4; "a)", "iii."; tracked changes,
   a comment, a footnote, a text box; a picture behind text; two pictures side by side; words in a style that is called like one of the field's.
2. Word for the web: a heading, a list in a list, a picture.
3. Excel: hidden rows and columns, filtered rows, merged cells, a long text over empty cells, a cell with a line break, 1,000 rows, one cell.
4. Google Docs: a title, a list to tick, a list in a list. Google Sheets: a line break in a cell, a hidden row.
5. Outlook: a signature with a picture, an answered mail; new Outlook and the web.
6. Android: a table from Excel or Sheets, by "Paste" in the menu and by the keyboard's clipboard; Chrome's own copy (does it bring HTML?); Google Docs' app.
7. Never tried at all: Word and Excel for Mac, OneNote, PowerPoint, Pages, Teams, Confluence, Safari and Firefox as the one that pastes.

## 5. What doesn't come, or not well

* Tables in tables, pictures in cells (they go below the table), column widths, colours: as decided for part 2.
* Hidden rows of LibreOffice Calc aren't in its HTML, so nobody can say that they are missing.
* Shapes of Word drawn as EMF, and groups of pictures: lost, and said.
* Numbers such as "1.2.3" come as levels, each with its own number; the sign "a)" is "1." on the first level and "a." below it.
* The number of a heading ("2.1 Scope") stays as words.
* Whether something is "hidden" in a page is known only where its styles say so; Chromium writes them into the elements, other browsers may not.
* `Lost.colours` counts pieces, not colours, and guesses what the page's own colour is: the one of more than half of the words.

## 6. Tests

| | Where | |
|---|---|---|
| the samples | `test/clipboard/corpus.test.ts` | what each comes to; pasted into eight places, a cell and selected cells among them, and with six sorts of rules, checked as the server does, all words kept, one undo gives back what was. `TAROL_WRITE_SAMPLES=1` writes the `.json` anew, to be read in the diff |
| broken HTML | `test/clipboard/fuzz.test.ts` | 1,000 mixes of two samples, cut, doubled, reversed, half of them with random rules; 40,000 were run once. `TAROL_FUZZ`. Then 21 texts that are written to stop the page |
| one by one | `test/clipboard/{html,rtf,tabs,outside}.test.ts` | |
| in the page | `test/view/outside.test.ts`, `e2e/samples.spec.ts` | the names of signs, `PasteRule`, a paste event; every sample over the clipboard of the built page under the strict policy: nothing refused, nothing asked from another server |

**Whether they notice a mistake [verified].** 24 places were broken one at a time. 19 were noticed at once. Four gaps are closed now, and one of
them showed a real mistake: a picture right before the end of the selection was dropped. The last change only made it slower, and stays unnoticed.

**Found by the fuzz, in part 1**: a pasted heading below a pasted item gets the level of the item when the caret stands in a sub-item
(`pasteSlice`). It is right now, and `test/clipboard/fine.ts` looks at it.

## 7. For the others of part 2 (all done)

* **Engine**, in `view/page.ts`: an answer of `readOutside` counts also without parts (too long, only a picture of a server): then nothing goes in
  and `lost` is said. As it is, `text/plain` goes in instead. `pasteText` should give its `lost` to `readTabs(lines, lost)`. The heading above.
* **Joiner**, README: "What comes from Word, Excel, Google and pages", with the list of section 5. Skill: `PasteRule` gets an element without `style` and
  `on…` attributes, in no page; it returns a run or a part without an id. Changelog: "Paste with formatting from other programs; words with tabs
  become a table." The budget of section 3.
