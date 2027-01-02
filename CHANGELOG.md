# Changelog

All notable changes to the tarol-svelte packages. The format follows Keep a Changelog; versions follow SemVer.

## [Unreleased]

## [0.8.0]

Tarol is in beta: used by real applications, and the API may still change before 1.0. The first pre-release is `0.8.0-beta.1`,
built and tested against Tarol-Net `0.8.0-beta.1` (SV-20) and in lockstep with `@clorat/tarol`. To upgrade from
`0.1.0-preview.36`: an implementation of `TarolClient` of your own needs `run`; regenerate a client with a file view.
`0.8.0-beta.2` is built against Tarol-Net `0.8.0-beta.2` (a seed that is recorded, the in-memory store refused outside
Development, the reaction worker's heartbeat, the grant checked before the input is read; CLorat/Tarol-Net#214 … #217) and
in lockstep with `@clorat/tarol` `0.8.0-beta.2`: reading a whole list, a request timeout, and fixes from the review.
`0.8.0-beta.3` is built against Tarol-Net `0.8.0-beta.3` (the code of `0.8.0-beta.2`; a lockstep release there) and in lockstep
with `@clorat/tarol` `0.8.0-beta.3`: the outbox sends what is stored while a send runs (CLorat/Tarol-Svelte#141).
`0.8.0-beta.4` is built against Tarol-Net `0.8.0-beta.4`, which closes five security findings of high severity (read its
changelog before upgrading), and in lockstep with `@clorat/tarol` `0.8.0-beta.4`.
`0.8.0-beta.5` is the same code as `0.8.0-beta.4`, built against Tarol-Net `0.8.0-beta.5` (also unchanged) and in lockstep with
`@clorat/tarol` `0.8.0-beta.5`; it is the first release with an SBOM.
`0.8.0-beta.6` is built against Tarol-Net `0.8.0-beta.6`, which closes the findings of medium severity in its packages and breaks
what its changelog lists (read it before upgrading), and in lockstep with `@clorat/tarol` `0.8.0-beta.6`. An app with an outbox
or kept reads: name the person in `onSignOut` (below).
`0.8.0-beta.7` is the same code as `0.8.0-beta.6`, built against Tarol-Net `0.8.0-beta.7` (also unchanged) and in lockstep with
`@clorat/tarol` `0.8.0-beta.7`, which ships the licences of what it bundles.
`0.8.0-beta.8` is the same code as `0.8.0-beta.7`, built against Tarol-Net `0.8.0-beta.8` (also unchanged) and in lockstep with
`@clorat/tarol` `0.8.0-beta.8`; it is the first release meant for the public npm registry too.
`0.8.0-beta.9` is built against Tarol-Net `0.8.0-beta.9` (its test kit for reactions grew; nothing an app calls changed) and in lockstep
with `@clorat/tarol` `0.8.0-beta.9`, whose models can put a screen under another one and name the pages an app writes itself.
`0.8.0-beta.10` is the same code as `0.8.0-beta.9`, built against Tarol-Net `0.8.0-beta.10` (a service that does not answer no longer
holds up the host's other work; the change log names the application a change came through) and in lockstep with `@clorat/tarol`
`0.8.0-beta.10`.
`0.8.0-beta.11` adds parts of a page in browser windows of their own and a movable divider, built against Tarol-Net `0.8.0-beta.11` (the code
of `0.8.0-beta.10`) and in lockstep with `@clorat/tarol` `0.8.0-beta.11`.
`0.8.0-beta.12` adds windows of their own for every page of an app (`<ScreenApp windows={PageWindows} … />`), built against Tarol-Net
`0.8.0-beta.12` (the code of `0.8.0-beta.10`) and in lockstep with `@clorat/tarol` `0.8.0-beta.12`.
`0.8.0-beta.13` signs a person in again, or takes a code by e-mail, for a change that needs it, and has a page for the technical settings;
built against Tarol-Net `0.8.0-beta.13` (read its changelog: users not seen for 365 days are forgotten) and in lockstep with `@clorat/tarol`
`0.8.0-beta.13`.
`0.8.0-beta.14` compiles without deprecation warnings on Svelte 5.62 and later, and a beta is npm's `latest`; built against Tarol-Net
`0.8.0-beta.14` and in lockstep with `@clorat/tarol` `0.8.0-beta.14`.
`0.8.0-beta.15` keeps an edit form from overwriting another person's change behind a proxy that compresses, and makes dialogs, choices and
lists easier to use with the keyboard; built against Tarol-Net `0.8.0-beta.15` and in lockstep with `@clorat/tarol` `0.8.0-beta.15`.
`0.8.0-beta.16` searches a list and a reference on the server, names the item of a list in the change history, and offers a command only where it
can be called; built against Tarol-Net `0.8.0-beta.16` and in lockstep with `@clorat/tarol` `0.8.0-beta.16`.
`0.8.0-beta.17` has an editor for formatted text (the new package `@clorat/tarol-richtext`) and the view of a plan, and mends faults of histories, lists and
menus that applications found; built against Tarol-Net `0.8.0-beta.17` and in lockstep with `@clorat/tarol` `0.8.0-beta.17`. To upgrade: an application whose
server has a formatted text adds `@clorat/tarol-richtext`; a request function that writes `$state` is refused by Svelte.

`0.8.0-beta.18` changes plans and reads from the model what stands on them, and keeps a dialog open when somebody clicks beside it; built against Tarol-Net
`0.8.0-beta.18` and in lockstep with `@clorat/tarol` `0.8.0-beta.18`. To upgrade: a `Dialog` that a click beside it should close gets `closeOnBackdrop`.

`0.8.0-beta.19` lets a function fetch the pictures of a plan, for applications whose files ask who is signed in, and takes the numbers of a plan from outside;
built against Tarol-Net `0.8.0-beta.19` and in lockstep with `@clorat/tarol` `0.8.0-beta.19`. To upgrade: see "Changed" below.

`0.8.0-beta.20` asks before something typed is lost, counts a thing with several pins on a plan once, and has the small picture of a whole sheet;
built against Tarol-Net `0.8.0-beta.20` and in lockstep with `@clorat/tarol` `0.8.0-beta.20`. To upgrade: see "Changed" below.

### Added in 0.8.0-beta.20

* `/plans`: **one thing with several pins is counted once.** `PlanItem.thing` says which entries are one: the line, the switches, the states and "in here" count things, sheets, headings of the list and bubbles count pins, and
  the line says "3 further pins", so that it adds up. Each says "pin 1 of 2"; `inside` may name a thing, whose pins then all count what is in it ([plans-4.md](docs/migration/plans-4.md)).
* `/plans`: **"Another place"** in the card and the list with `PlanView`'s `further`: placing begins on the sheet, at the spot and as close as somebody looks. `PlanPlacing` has `start`, and `takeOff` may be a function of the entry.
  The `key` that `further` gives is the one that the place has in `items` once it is saved; one that has a place already is an error. Nothing is put on the thing's own pin before somebody has chosen a spot.
* `/plans`: **a plan to look at**: `PlanView` without `items` has no list, switch or number, and prints every sheet. `PlanThumbnail` is the small picture of a whole sheet, a link or a button that opens it, fetched once it is seen.
* `/plans`: `upload` is told which picture is the small one (`how.small`; `SendingSheet`, `SendSheetPicture`), in `ScreenApp`'s `plans` too.
* **Nothing typed is lost without a word.** Who leaves a page or closes a dialog while a form there has something unsaved is asked first: stay, or leave and lose it. At a link, the browser's back and forward, Escape and the cross; when the tab is closed
  the browser asks. By itself in `ChangeForm`, `CommandForm` and `ScreenApp`, with a router by paths or by the hash; never when nothing was changed or after a save ([leaving.md](docs/migration/leaving.md)).
* `<AskBeforeLeaving when={() => …} />` for anything else that would be lost, and `mayLeave()` for a way of the application's own, such as signing out.
* `changeForm`: `form.unsaved`, and `form.hold(open, discard?)` for a field that holds something which isn't in the values. `PlanSheetsField` does so for a question nobody has answered, an upload that failed and one on its way.
* `Dialog`, `Tabs`: a `t-leave` event before somebody closes the dialog, or another tab takes the panel away; who prevents it keeps it.
* `form.register(path, blank?)`: what a field writes where nobody entered anything (`false` of a box) isn't unsaved.

### Changed in 0.8.0-beta.20

* `PlanPlacing` keeps the entry that is being placed when `items` no longer has it, as one without a place: "Undo", "Next" and what is said stay right. It said that the entry isn't among these. If somebody else took it off, that is said, and the spot is kept. Upgrade: an application that relied on that closes it itself; give the
  `items` from before while they are read again, not an empty list.
* `PlanViewProps.items` may be `undefined`. Upgrade: nothing, unless code reads it from the type.
* Forms ask before somebody leaves them (above). Upgrade: nothing; take out a question of your own, or switch this one off with `ChangeForm`'s `ask={false}` or `ScreenApp`'s `ask={(command) => …}`. A double of `Form` needs `unsaved` and `hold`, and a language
  of your own the messages `ui.leaveTitle`, `ui.leaveWhy`, `ui.leave` and `ui.stay`. An end-to-end test that types and then goes elsewhere has to answer.
  **Values that your code sets in `form.values` count as typed:** give what is saved with `from` or `form.reset(values)`, or the form asks although nobody typed. A link whose own `onclick` does something else than leave is asked about too: make it a button.
* Another tab of `Tabs` asks too, if a form in the panel that goes has something unsaved. Upgrade: name the tab in `keep` if its form should stay, or if its `changeForm` is made outside of the tabs: that keeps its values, and the question
  would say that they are lost.
* `AdminApp`: the settings ask before what was typed there is lost. Upgrade: nothing.
* `CommandForm`: the ticked values of a list of choices are sent in the order of the boxes, no longer in the order somebody ticked them. Upgrade: nothing, unless the backend reads something from that order.
* `form.reset()` also drops what fields hold, and its values count as saved.
* "Skip to content" of `AppShell` moves the focus and no longer writes `#t-main` into the address: where the hash is the route that was another page, and what was typed was gone. Upgrade: nothing, unless something reads that hash.
* `PlanPlacing` leaves the focus where it is when it opens below a choice (a select, an input, radio buttons, tabs) that has it: who goes through several plans with the arrow keys stays there. Opened by a button it takes the focus as before.
* The button that puts a sheet back is called "Put back Roof" for a screen reader, as it reads, and no longer "Put Roof back". Upgrade: a test that looks for the old name.
* Bundle budgets raised (SV-75): `ChangeForm` + `FormField` 5.7 kB, `CommandForm` 15.2, `ScreenApp` 46.2, svelte bindings 5.9, `Dialog` 2.3, `ScanInput` 5.7, `ThemeRoot` 4.35, tarol-design 23.5.
* Bundle budgets of `/plans` raised (SV-74): `PlanView` 27.3 kB, `PlanPlacing` 10.5 (17 alone), `PlanSheetsField` 22.8, `PlanCutout` 6.7.

### Fixed in 0.8.0-beta.20

* `placeToDo` looks at all the plans of a thing that is in the list for each of them: a place on a sheet of the second was `Place.SheetGone`. `placeOn` says "on another plan" for it. `PlaceCheck.ToDo` of Tarol.Plans does the same.
* `Dialog` gives the focus back once. The browser says a moment late that a dialog was closed, and the dialog then took the focus again from whoever had gone on by keyboard in the meantime: Enter opened it a second time.
* `PlanSheetsField` offers "Try again" for an upload that a busy server refused (`File.Busy`, 503), and then sends only what isn't there yet; it had only "Leave it out".

### Added in 0.8.0-beta.19

- tarol-components: a picture of a plan may be a function that fetches it (`FetchPicture`), where an address can't say who is signed in: `src` and `small` of a `PlanSheet`, `sheetsOf`, `picture` of `PlanSheetsField` and of `plans` on `ScreenApp`. It is called once somebody sees the picture, for the large one with the first zoom; aborted when nobody looks any more; shared by everything in one view; at most 32 MiB are kept, and the object URLs are made and revoked by the view. `PlanSheet.file` says which file it is, so that it isn't fetched again after a read; `sheetsOf` sets it. `sharePlanPictures()` lets several cutouts on a page share what they fetch.
- tarol-components: `holder` of a `PlanItem`, for a room that your own filter leaves out and whose things are still shown: it has its pin, says that it is only there for what is in it, and is counted and listed nowhere.
- tarol-components: `numbers` on `PlanView` (`PlanNumbers`), how many entries there are of each sort where not all are sent: "1,000 of 4,300 shown", on the switches, sheets, groups and pins. They count only for the switches they were counted with, and never if they are less than what is drawn. `more` on `PlanPlacing`.

### Changed in 0.8.0-beta.19

- tarol-components: a plan's picture that can't be had has "Try again" beside the words, also with an address, and a `PlanCutout` says it at all. If only the large one is missing, the page says that it shows the small one. The words stand below the sheet, no longer on it.
- tarol-components: the default screens ask `plans.picture` for a picture when it is seen, no longer for all of them at once. A detail whose pictures can't be had shows its plan with the pins and "Try again"; it went back to the tables.
- tarol-components: the default screens print the small picture of a sheet (1,600 pixels), and the large one only if the small one can't be had or somebody has zoomed in. They printed the large one. `PlanView` with addresses prints as before.
- tarol-components: a bubble of a plan counts only entries that are shown, not the rooms that are only there for what is in them.
- tarol-components: to upgrade, code that reads `src` or `small` of a `PlanSheet` as a string asks `typeof … === 'string'` first (what `sheetsOf` makes of addresses keeps strings), and `plan.again` is in `plansEn` and `plansDe`, no longer in `sheetsEn` and `sheetsDe`.

### Added in 0.8.0-beta.18

- tarol-components: `@clorat/tarol-components/plans` changes plans too. `PlanPlacing` puts an entry on a sheet, moves it or takes it off: a cross stands in the middle and the sheet moves under it, by mouse, finger, arrow keys or a typed measure, or the entry takes the spot of another one. The application saves (`onplace`); a refusal or a lost connection keeps the spot and says why, who doesn't wait for a slow one leaves and is told later if it wasn't saved (`onclose`), "Undo" brings back what was as long as nobody else has put the entry elsewhere since, and "Next" goes on with what has no place. `PlanView` has "Place" and "Move" where an application gives `onplace` (and `mayPlace`), and loads `PlanPlacing` with the first press.
- tarol-components: `PlanSheetsField`, the sheets of a plan in a change form: pictures become sheets (turned upright, made smaller if the server wouldn't take them, with a small one each), with names, an order, out and back. A new drawing for a sheet is laid over the old one with the question "Do the entries still fit?"; one with other proportions is refused before it is sent. The form isn't sent while such a question is open or a picture has failed. It says that a page of a PDF has to be saved as a picture first. Two people who change one plan get the usual choice.
- tarol-components: the stored form of Tarol.Plans, `PlanSheets` and `PlaceOnPlan`, with `readPlan`, `readPlace`, `sheetsOf`, `placeOn` and `placeToDo`, which make of it what the views take. `PlanSheet` and `PlanPlace` of the views are unchanged.
- tarol-components: `CommandForm` and `ScreenDetail` change and show fields of the shapes `plan` and `place`; `plans` on `ScreenApp` gives what the model doesn't say (where files are, how one is stored, on whose plans a place may be).
- tarol-components: the default screens read what the model says about plans (`ScreenAppModel.plans`, `ReadModel.places` and `.entries`, `plan` of a `related` list). A form offers every plan that a place may be on, and stops at the most sheets; a detail shows one `PlanView` with its lists and records in the place of a table for each, and puts them on it and takes them off with the model's commands; a place in a list says what it is on and leads there. `plans` on `ScreenApp` then needs only `picture` and `upload`, which are told whose sheets they are for. `on` and `items` still come first, and without this in the manifest nothing changes.
- tarol-components: `mayTakeOff` on `PlanView`, and `sheets` on `ScreenList`: the names of the sheets that the page around the list shows.
- tarol-codegen: a schema with `x-tarol-import` (`{ name, from }`) becomes a type of that npm package, imported and exported again, instead of one of the client's own. `PlanSheets`, `PlaceOnPlan` and `FormattedText` get the shapes `plan`, `place` and `formatted` by it. Without it, and for every document of an older server, the client is the same as before.
- tarol-richtext: `cleanText` of `/check`: a text without the characters that nobody would see, as the server wants a name.
- tarol-design: `closeOnBackdrop` on `Dialog`, for one that only shows something: a click beside it closes it.

### Changed in 0.8.0-beta.18

- tarol-design: a click beside a `Dialog` no longer closes it, which lost what was typed. An application that wants it gives `closeOnBackdrop`. The overview of keys of the text editor and the camera of `ScanInput` still close by it.
- tarol-components: a place on a plan, and the sheets of one, are words in a list, a table of records and a change history ("Not placed yet", "Placed on a plan", what it is on, the sheets' names). They were JSON, or each id and number.
- tarol-components: a list of records on a detail (`RecordTable`) has no column for the records' own id, as a list has none.

### Fixed in 0.8.0-beta.18

- tarol-design: a text marked with the mouse beyond the edge of a `Dialog` closed it: the browser makes a click beside it of that. With `closeOnBackdrop` the press has to begin there too.
- tarol-components: a reference's box no longer asks for the last search again when a form is saved right after something was chosen.
- tarol-design: a `Dialog` that was closed with Escape, its cross or a click beside it, and is opened again at once, stays open, as one that the application closed already did.
- tarol-components: `PlanView` said "On the plan of {name}" for an entry with `placed` and no `above`. It says "On another plan".
- tarol-components: `PlanView` on a phone made Svelte warn in the console (`derived_inert`) when something more was read while it appeared. Nothing was shown wrong.

### Added in 0.8.0-beta.17

- `@clorat/tarol-richtext` (new package): formatted text. `.` reads and writes the stored form of `Tarol.RichText` and gives its words, `/check` is the server's check in the page, `/editor` is an editor without a library: headings, lists up to four levels deep, bold, italic, styles, web addresses, links to things of the application, undo, and blocks of the application's own. What a field forbids, an address that would run something, and a piece on the clipboard that no editor wrote never get into the text. Supported are current Chrome and Edge, on desktop and Android; others are not tested yet (docs/migration/richtext.md).
- tarol-richtext: `/svelte` with `FormattedTextEditor` (the editor with its toolbar, "@", dialogs for links and pictures, and what is still to do), `FormattedTextView` for reading and `FormattedTextComparison` for two versions; `fromSvelte` draws a block of the application's own with a Svelte component. In English and German.
- tarol-richtext: tables are written and changed (rows, columns, selected cells, Tab and arrows, lists in cells); pictures come from a file, the clipboard or a camera, are made smaller before they are sent and get a description; words, parts and pictures are dragged; an address that is typed becomes a link. A text has at most 50 pictures instead of 20, as on the server.
- tarol-richtext: paste with formatting from Word, Excel, Google Docs, LibreOffice, Outlook and web pages, and words with tabs as a table. What can't come along is said. Nothing pasted gets into the page as HTML, and a picture on a server is never loaded.
- tarol-components: `ScreenApp`, `CommandForm` and `ScreenDetail` write and show the formatted texts of a model; `richtext` on `ScreenApp` gives what only the app knows. `FormattedField` is the field for a form of your own, and `ChangeForm` takes `busy`.
- tarol-components: `@clorat/tarol-components/plans` (new entry): `PlanView` shows where things are on a picture: several sheets with a pin for each thing, pan, zoom and pinch, kinds and states as switches that are also the legend, and beside it a list that says the same, with what isn't placed and why. Pins that would touch are one bubble; `at` goes to one thing, `onspot` offers a spot for something new, and "Print" gives a page per sheet with numbers. `PlanCutout` is the small piece of a sheet around one thing. Plain data, no library, in English and German; the other entry is unchanged.
- tarol-design: `MenuButton` has items to tick (`checked`), `hint`, `separator`, a snippet `item` and `keepFocus` for a toolbar over a text; the width of a `Dialog` is `--t-dialog-width`.
- tarol-svelte: `form.register('text.*')`: a field shows the server's errors for all paths below its own.

### Changed in 0.8.0-beta.17

- tarol-components: the menu of `AppShell` (and `ScreenApp`) beside the page stays in view while a long page is scrolled, and scrolls by itself when it is higher than the window; it ends at the window's end, no longer at the page's. On a phone nothing changes. What an app shows over the edge of the menu has to be a `popover` now: the menu cuts it off otherwise.
- tarol-components: `QueryState` says "Updating…" also over an empty list that is behind this client's own change, and `ChangeHistory` then leaves out "No changes yet.".
- **Breaking**, tarol-codegen: a formatted text of the server (`x-tarol-type` `FormattedText`, `TextPart`, `TextRun`) is the type of `@clorat/tarol-richtext`, no longer one of the client's own: the application needs that package.

### Fixed in 0.8.0-beta.17

- tarol-design: a `MenuButton` takes the room beside it instead of half the window, opens within the window wherever its button is, and its last entry fades while more follow. In forced colours an entry that is off no longer looks ticked.
- tarol-design: `Field` gets as narrow as the form it stands in: with large letters a dialog on a phone cut it off.
- tarol-design: a key pressed right after a `MenuButton` was opened goes into its menu. It went to the button, and Escape left the menu open.
- tarol-design: the menu of a `MenuButton` stays in the window with a long entry (30rem wide at most) and breaks a long word, and a typed letter moves to the next entry that begins with it. The label of a field breaks a long word too, which made the page wider than a phone.
- tarol-svelte: a `changeHistory` that was opened right after a change shows it without being opened again. While the server's change log is behind (`stale`), the history asks again by itself, five times within about half a minute. It keeps waiting for a pushed message also when the page gets the focus meanwhile, and what is shown stays as it is while it asks.
- tarol-svelte: `loading` of `list`, `query`, `all` and `changeHistory` is true from the moment their question changes, not from the effect that sends it, and until the new answer also when a next page of the question before ends first. A `Combobox` over a list, in which Enter had been pressed for the new text, took the only row found for the text before. The function that gives the request may read `$state` and must not write it.
- tarol-svelte: `all` of a list with several pages shows what changed on the first page also when a read was given up after that page. The next read got the page as unchanged and kept the old rows until something changed again.
- tarol-svelte: an `action` that is refused because the data is older than the server's (409 `Stream.VersionConflict`) reads the page's data again before its run ends, as a form with `from` does. Every further press was refused too, until something else read again.
- `Dialog` stays open when it is opened again right after it closed. The browser says a moment late that it was closed, and that closed the new one. `onclose` is not called for the time before then.

### Added in 0.8.0-beta.16 (docs/migration/meridian-requests-3.md)

- tarol-components: a list leaves out a column that the model marks `hidden`; its rows still carry it. `ReadModel.columns` holds names or
  `{ name, hidden }` now: code that reads the names from it has to take both.
- tarol-components: the "Actions" menu and the buttons on a record's rows offer only the commands that can be called in the record's state
  (`states` of an action, `state` of the view).
- tarol-components: a command's help (`command.<Command>.help` in the model's texts) stands above its form and is read out with the dialog's
  title. A `Dialog` of your own does the same with `describedby`.
- tarol-design: `Combobox bind:text` is the text in the box. Bound, it stays when the box is left, so an app can see that something is typed and
  not chosen; `''` takes it back.
- tarol-design: `Combobox more` says that there may be more options than these, so Enter takes the exact name only. It is on with `filter={false}`;
  pass `more={false}` when the options are every match. `ReferenceField` sets it while its list has more rows than it read.
- tarol-components: `FieldConflict`, the "changed meanwhile" notice of a form with `from` for an input of your own. `FormField` had it alone;
  `ReferenceField`, `RecordFields`, `ScanField` and `CommandForm`'s lists and choices have it now too.

### Added in 0.8.0-beta.16 (docs/migration/items-and-search.md)

- tarol-svelte: `Change.item`, the item of a list inside the object that an event is about (`[AuditItem]` of Tarol.Audit), or `null`.
  tarol-components: `ChangeHistory` starts the entry with it, and `ChangeTexts.item` has it for a `change` snippet.
- tarol-components: a list that the model searches (`search name, key`; `ReadModel.search`) has a search box in `ScreenApp`: the server looks for the
  text (`?q=`). `ListScreen searchIn` shows it over a `list` of your own. It needs a Tarol-Net with `[Contains]`.
- tarol-components: `ReferenceField` asks the server for what is typed where the model searches the picker's list by the column that names its
  rows. It looked through the first 200 rows only.
- tarol-design: `Combobox empty` replaces "No matches.", for example with the reason why a search failed.

### Changed in 0.8.0-beta.16

- tarol-design: Enter in a `Combobox` whose options are `loading` chooses when they are there, unless somebody types on, presses Escape or
  leaves the box. This holds for `ReferenceField` and `SearchBox` too.
- tarol-components: `ListScreen` over a `list` says when a read failed. The rows of the read before stood there without a word.
- tarol-design: Enter in a `Combobox` with a text that is typed and not chosen no longer sends the form. It chooses the option of exactly that
  name, else the only one shown, else it shows the list (SV-64). The next Enter sends. This holds for `ReferenceField` and `SearchBox` too.
- tarol-components: the "changed meanwhile" notice says a value as the field shows it (a choice's text, yes or no, a date and a number in the
  page's language, — for nothing), and after the decision the focus is in the field.

### Fixed in 0.8.0-beta.16

- tarol-design: a text that is the name of the choice was wiped from a `Combobox` as soon as the options were those of another text: "Zeno" on
  the way to "Zenobia".
- tarol-svelte: two items of a list that one save changed were one change with every field twice, and `ChangeHistory` broke at it.
- tarol-design: with `filter={false}` a text typed after a choice was wiped by the server's answer to it, in `SearchBox` too.
- tarol-components: a generated form whose reference, record, list, choices or scanned text somebody else had changed too was refused until it was
  closed. It asks now which value counts, and saves.

### Added in 0.8.0-beta.15 (docs/migration/meridian-requests.md)

- tarol-svelte: `list(…, { key: (row) => row.id })` shows a row once when its sort value changed between two pages. The same key twice
  inside one page stays an error of the table.
- tarol-svelte: `changeHistory(…, { changesOnly: true })` asks the server for changes only, so a page of refused calls cannot hide them. It
  needs a Tarol-Net whose audit list takes several kinds, and a client generated from it.
- tarol-components: `Column.sort.reverse` names the list's sort in the other direction; a second click on the header turns the sort around.

### Changed in 0.8.0-beta.15

- tarol-codegen: a map of any JSON is `Record<string, unknown>` instead of `object`, and `additionalProperties: {}` is no longer refused.
  Regenerate the client. It refuses some values that `object` took: one typed as an `interface` (use `type`, or spread it), an array for a
  map, and in `JsonNode` an array with `null` in it or a `readonly` one.
- tarol-svelte: a form with `from` moves on to the newer version while the user types, as long as no field was changed on both sides
  (SV-62). A list's `total` is the count of the newest page.
- tarol-components: an optional `FormField type="select"` has an empty first choice, which is `null`.
- tarol-design: a `Button` is `aria-disabled` while `loading`, no longer `disabled`: it does nothing and looks the same, but keeps the focus. A
  selector on `:disabled` does not match it any more (docs/migration/meridian-requests-2.md).
- tarol-design: a `Dialog` starts at the first input of its body (of radio buttons at the chosen one), not at the button that closes it;
  `autofocus` wins, and an input further down than the window does not count.

### Fixed in 0.8.0-beta.15

- tarol-client: the version of a view is read from a tag with more behind it, too: `"5-<hash>"` of a view built for its reader, and
  `"5-zstd"` or `"5-gzip"`, which Caddy makes of `"5"` when it compresses the answer. Without the version an edit form sent no
  `If-Match`, and a save overwrote another person's change without a word (docs/migration/version-tags.md). **Update soon if a
  compressing proxy is in front of your app.**
- tarol-design: the list of a `Combobox` and the menu of a `MenuButton` fit the window: they open where there is room and scroll, the list to
  the option the arrow keys are at (docs/migration/meridian-requests-2.md).
- tarol-design: an Escape that closes the list of a `Combobox` or empties its text no longer closes the dialog around it. In a
  box that was not used since it got the focus, Escape no longer takes the choice away.
- tarol-design, tarol-components: a long word in the heading of a `Dialog` or a `DetailLayout` breaks instead of widening the page.
- tarol-components: "Load more" of a `ChangeHistory` keeps the focus while the next page is read.
- tarol-components: a command on a row sends the version of the row it was opened on. When the page had read another person's change
  meanwhile, it overwrote that change without a word; now it is refused, and the page reads the newer row for the next time it is
  opened.
- tarol-svelte: while the server builds a list (`Projection.Building`), `query`, `list`, `all` and `changeHistory` ask again every 5 seconds;
  nobody has to load the page again. `refresh()` reads nothing after its component is gone.
- tarol-codegen, tarol-components: a generated form no longer marks an optional text of a `notEmpty` type, or a yes/no, as "(required)", and
  sends an empty optional text as `null` inside a record too. Regenerate the client. A form of your own has to send `null` for such a text:
  the browser no longer refuses `''` there, the server does.
- tarol-components: the links of a generated list, detail, record table and findings page have the accent colour, no longer the
  browser's blue.
- tarol-svelte: a form can start from reactive values (`$state`) with lists; a row action on such a record could not open.
- tarol-svelte: after `Stream.VersionConflict` a form with `from` reads the page's data again, so its second save works.
- tarol-svelte: with `optimistic` and `from`, a version conflict no longer takes away what the user typed.
- tarol-svelte: with `from`, what the user types while a save is sent is no longer reported as a conflict with that save.
- tarol-components: `FormField` shows the server's bounds; `CommandForm` keeps a new line in a list of texts; a record table no longer
  widens a detail on a phone; `ChangeHistory` keeps "Load more" while there are older rows.

### Changed in 0.8.0-beta.14

- On npmjs.org a beta is now `latest`, so `npm install` without a version gets the newest one; it got `0.8.0-beta.7` until now.
  `next` stays at `0.8.0-beta.13` there. GitHub Packages is unchanged.
- The packages on npmjs.org are published with provenance: npm shows the commit and the workflow run they were built from.
- The components use `class={…}` and `{const … = $derived(…)}` instead of `class:` and `{@const}`, which Svelte 5.62 deprecates. The
  peer range stays `^5.58.0`.

### Added in 0.8.0-beta.13 (docs/migration/sign-in-again.md, admin.md)

- A change that needs a sign-in just now, or one with a second factor (Tarol-Net's `FreshSignIn`): `violation.signIn`,
  `client.signInAgain`, `form.signIn` and `form.signInAgain()`; `ChangeForm` shows a "Sign in again" button, and tarol-oidc asks for the
  credentials again and comes back to the page. See `docs/migration/sign-in-again.md`.
- A one-time code by e-mail for such a change (Tarol-Net's factor `email`): `ChangeForm` sends for it and takes it, with `form.signInCode`,
  `form.requestCode()` and `form.submitCode(code)`; `violation.signIn.codeFor` says that one helps.
- tarol-admin: a page for the technical settings of Tarol-Net's `AddAdminSettings` (the mail server with a test e-mail, when users are
  forgotten), `section="settings"` of `AdminApp`. See `docs/migration/admin.md`.

### Changed in 0.8.0-beta.13

- The 401 with the challenge of RFC 9470 is not answered with a token refresh, and in the outbox it fails that one change instead of
  pausing the queue.

### Added in 0.8.0-beta.12 (docs/migration/page-windows.md)

- tarol-components: `<ScreenApp windows={PageWindows} … />` puts a button in every page's corner that opens the page in a browser
  window of its own. Links followed there lead the app's window; a link with `data-t-stay` changes the window's own page.
  A page with a part in a window (`Undock`, `UndockTabs`) is kept while the app goes on, so the part's window stays open.
- tarol-design: the texts `ui.undockPage` and `ui.undockedPage`; a catalogue of your own for another language needs them.

### Fixed in 0.8.0-beta.12

- tarol-design: a part of a page that is itself in a window can go into another window; the browser blocked it.

### Added in 0.8.0-beta.11 (docs/migration/undock.md)

- tarol-design: `Undock` shows any part of a page in a browser window of its own, e.g. on a second screen, with the app's styles,
  theme, texts, contexts and state. Closing the window brings the part back.
- tarol-design: `UndockTabs`, tabs whose panels can be opened in windows of their own.
- tarol-design: `SplitPane`, two panes with a divider to drag, click or move with the keys.
- tarol-design: `Tabs` takes `keep` (panels that keep their state while another tab is selected) and `actions` (buttons beside the
  tabs).

### Changed in 0.8.0-beta.11

- tarol-components: lists, their filter chips and the table's keys work in another window (`Undock`).

### Added in 0.8.0-beta.9 (docs/migration/menu-tabs.md)

- tarol-components: a screen the model puts under another one (`navigation under ProcessesScreen`, Tarol-Language D-81) is a tab
  above that screen's pages instead of a menu entry (`ScreenModel.navigation.under`).
- tarol-components: a screen the app writes (`implemented in code`, D-82, `ScreenModel.code`) has its entry or tab from the model;
  the app renders it through `routes` or `screens`.
- tarol-components: `ScreenApp` takes `navFold`: the navigation's groups fold, and the group of the page shown is open.

### Changed in 0.8.0-beta.9

- tarol-components: a page of the app's own `routes` below a screen's route (`/scopes/:id/statement`) marks that screen in the
  menu; it marked none. A screen of `figures` alone is marked on its page. `AppShell` marks any entry with `aria-current` (it asked for `page`), as the entry of a tab has `true`.

### Added in 0.8.0-beta.7

- Releases can go to the public npm registry as well as GitHub Packages (SV-52): the same files, by trusted publishing, once the
  owner has set it up (docs/migration/release.md).
- Tarol has a logo (`assets/tarol.svg`), also the icon of the docs app.

### Security in 0.8.0-beta.6 (docs/migration/offline-person.md)

- tarol-client: the outbox sends a change only with the session of the person and tenant that queued it. It compared nothing
  before: on a shared device, entries loaded for the last person (`scope` from `lastSession`) went out with the token of the
  person who signed in next. Entries of others stay stored for their own person.
- tarol-client: `outbox.clear()` and `reads.clear()` did nothing, without an error, once the session was gone (in
  `onSignOut`, after `logout()`). They take a scope now (`clear('<tenant>/<person>')`); without one they use `scope()`, or
  the last scope they saw when it is `null`, and they reject when they know none. Clear, then `logout()`.
- tarol-oidc: `onSignOut` gets the session that ended. **Use it to name the person**:
  `onSignOut: (ended) => { if (ended) void reads.clear(scopeOf(ended)); }`. With two tabs and a `scope` that falls back to
  `oidc.lastSession()`, `clear()` without an argument in `onSignOut` removes the data of the person who signed in in the
  other tab, unsent changes included, and leaves the data of the person who was signed out.
- tarol-codegen: text of the OpenAPI document can no longer become code of the generated module
  ([docs/migration/codegen-escaping.md](docs/migration/codegen-escaping.md)). Paths, topic names, topic versions and presence
  topics and the query names of changes and operations were written as they came, so a crafted document ran its code in the
  app, in CI or on a developer's machine. The output for ordinary documents is the same, byte for byte.

### Changed in 0.8.0-beta.6

- tarol-client: after a change of person `flush`, `submit`, `retry`, `confirm` and `discard` load that person's entries
  themselves; `entries`, `pending` and `failed` are empty until then and while nobody is signed in. `submit` takes the scope
  when it is called. `needsSignIn` is also set when the session ends during a send.
- tarol-client: `offlineReads` does not keep an answer that arrives after `clear()` or after the session changed, and does
  not answer a request with a kept read when another person signed in meanwhile.
- tarol-codegen: a `GenerateError` instead of a broken module for an operation id, a schema, a topic, a stream or an
  `x-tarol-id` that gives no identifier, for a query value of a change or an operation whose name is none, and for a
  `{name}` in a path without its path parameter. A warning on stderr is one line without control characters.

### Added in 0.8.0-beta.6

- tarol-client: `ChangeOptions.when`: asked before every attempt, `false` stops the change without sending it.
- tarol-oidc: the parameter of `onSignOut`, `OidcSession | null` (`null`: nobody was signed in). Callbacks without a
  parameter need no change.

### Changed in 0.8.0-beta.6 (the site menu on phones; docs/migration/phone-menu.md)

- tarol-components: below 40rem `AppShell` (and `ScreenApp`) no longer stacks the navigation above the page
  ([docs/migration/phone-menu.md](docs/migration/phone-menu.md)). The header is one row that stays at the top, with a menu
  button that opens the site menu over the whole screen: the header's `actions`, every navigation entry, and `navFoot`. It
  closes on a link, a hash change, its close button and Escape. A count in the navigation shows as a dot on the button.
- tarol-components: on phones `navClosed` has no effect, the header's `actions` are in the site menu, and `navHead` is in its
  head. An app that styled the phone's drawer (`.t-shell-nav-head`, `[data-closed]` below 40rem) removes those rules.
  `navPosition="bottom"` and wider screens are unchanged.

### Added in 0.8.0-beta.5 (docs/migration/release.md)

- Every GitHub release has an SBOM (`tarol-svelte-<version>.cdx.json`, CycloneDX 1.6): the packages with their hashes and the
  third-party packages they bring ([docs/migration/release.md](docs/migration/release.md)). Products move to a new version with
  `tarol upgrade` or the `roll-forward` workflow of Tarol-Language.

### Changed in 0.8.0-beta.4 (the security release of Tarol-Net)

- No change in the packages' code. A client of a Tarol-Net `0.8.0-beta.4` backend can see new answers: 400 `Text.Reserved` or
  `Text.Nul` for text the store cannot keep, at most 100 field errors, and 403 or 404 for a row by id a rule or a scope refuses.
  The admin page's dead letters have the kind `projections` too: the streams a projection or the search set aside.

### Fixed in 0.8.0-beta.3 (Tarol Workbook WS-32 (a); docs/migration/outbox-wakeup.md)

- tarol-client: the outbox sends a change stored while a send is running ([docs/migration/outbox-wakeup.md](docs/migration/outbox-wakeup.md)).
  `submit` during a send stored the entry, joined that send, which worked on the entries it had started with, and answered
  `queued`; nothing sent the entry until the next `submit`, `flush()` or `online` event. A send now takes the oldest pending
  entry until none is left, so it also takes an entry that `retry(key)` or `confirm(key)` set pending again meanwhile. A
  `flush()` called just as a send ended joined it and sent nothing; it starts a new send now.
- tarol-client: two `outbox.submit` calls in one turn got the same `sequence`; each gets its own now.
- tarol-client: an outbox entry updated (`retry`, `confirm`, a refusal) while it was removed (sent, `discard`, `clear`) stayed
  in the store and came back with the next `load()`; it is removed from the store now.

### Changed in 0.8.0-beta.3 (the same step)

- tarol-client: `outbox.submit` resolves when its own entry was attempted, not at the end of the send it joined, and gives
  that attempt's answer (`sent` or `failed` where it answered `queued` before). `flush()`, `retry(key)` and `confirm(key)`
  resolve when the send ends, which now includes what was stored meanwhile.
- tarol-client: after `outbox.dispose()` no send sets a retry timer (a running one, a `flush()` by hand, a `submit` offline).
- tarol-client: the outbox's listeners hear of a send's end after the retry timer is set, and also when the send rejects
  (the store failed). A `flush()` called from a listener joins the send that runs or ends, as before.

### Added in 0.8.0-beta.2 (review findings; docs/migration/read-all.md, timeout.md)

- tarol-client: `readAll(client, path, { query, max })` reads a whole list (review findings SVC-2, VIS-2, ATL-1, DATA-3;
  [docs/migration/read-all.md](docs/migration/read-all.md)): it follows `next` to the last page, at most `max` rows (default
  5000), and answers `Rows` with `complete: false` when the list was cut there. A page that fails fails the read.
- tarol-svelte: `all(() => request, { max })`, the rune over it for a page that computes on every row (a graph, a join, a
  sum): `items`, `complete`, `truncated`, and the states and revalidation of `list`.
- tarol-client: a request timeout (review finding SVC-14; [docs/migration/timeout.md](docs/migration/timeout.md)):
  `ClientOptions.timeout` (default 30 s) and `fileTimeout` (default 5 min, for a change with `files` and an operation with
  `file`), and `timeout` per call on `ChangeOptions`, `ReadOptions` and `OperationOptions`; `0` for none.

### Changed in 0.8.0-beta.2 (the request timeout)

- tarol-client: an attempt that takes longer than its timeout, from sending to the end of the answer's body, is aborted and
  counts as a network failure (repeated with the same idempotency key, then `Network`); it waited as long as the browser
  before. `fetch` always gets a signal. The push connection gives up a negotiate or a handshake without an answer after
  30 s and tries again.

### Fixed in 0.8.0-beta.2 (review findings; docs/migration/list-revalidation.md, token-failure.md)

- tarol-svelte: a revalidation of a `list` (window focus, an own change, a pushed message, `refresh()`) no longer drops the
  pages loaded with `more()` (review finding SVC-4; [docs/migration/list-revalidation.md](docs/migration/list-revalidation.md)).
  It reads the loaded pages again, each by the cursor before it (one that did not change is a 304), at most 20; it read the
  first page only before. `refresh()` therefore keeps the pages too. The answer of a `more()` whose cursor a revalidation
  replaced meanwhile is dropped instead of appended.
- tarol-client: a token provider that throws or rejects (tarol-oidc's does when its access token has expired and the identity
  provider can't be reached) no longer makes `read`, `change` and `run` throw (review finding SVC-1;
  [docs/migration/token-failure.md](docs/migration/token-failure.md)). Nothing is sent without the token and the call answers `Network`, after
  asking again like for a network failure; a kept offline read is answered from the store. A `refresh()` that throws after
  a 401 is `Network` instead of an exception. The outbox keeps such an entry pending and tries again instead of rejecting `submit`.

### Added in 0.8.0-beta.1 (Tarol Workbook's requests; docs/migration/workbook-requests.md)

- tarol-components: `ScreenApp` takes `navPosition="bottom"`, AppShell's bar at the bottom of a phone.
- tarol-client: `TarolClient.run(request)` for operations (Tarol-Net N-47: calling another system, making a document), with
  `OperationRequest`, `OperationOptions`, `FileAnswer` and `saveFile`
  ([docs/migration/operations.md](docs/migration/operations.md)). An implementation of `TarolClient` of your own (a test's
  fake) needs `run`.
- tarol-codegen: `x-tarol-kind: operation`: `tarol(client).operations.<op>(…)`, a file answer as `FileAnswer`; read with GET
  and answering JSON it is a read in `queries`.
- tarol-design: `ScanInput` `labelHidden` (the label stays the input's name), `PhotoInput` `compact` (no empty preview box).

### Changed in 0.8.0-beta.1

- tarol-design: `ScanInput` calls `onscan` when Enter ends an entry too, a keyboard scanner's or a typed one; it was called for
  the camera only.

### Fixed in 0.8.0-beta.1

- tarol-codegen: a file view's shape has `fields: {}`, so `ScreenApp` takes the generated `shapes` of a model with a photo.
  Regenerate a client with a file view.

## [0.1.0]

The first release of tarol-svelte: 7 packages under `@clorat/` on GitHub Packages. Its first pre-release is
`0.1.0-preview.2` (2026-11-21), the version of Tarol-Net it is built and tested against (SV-20); there is no
`0.1.0-preview.1` here. The "in 0.1.0-preview.N" parts list what each pre-release added; `0.1.0-preview.3` is built
against Tarol-Net `0.1.0-preview.3`, `0.1.0-preview.5` against Tarol-Net `0.1.0-preview.5` (there is no tarol-svelte
`0.1.0-preview.4`), `0.1.0-preview.6` against Tarol-Net `0.1.0-preview.6`, `0.1.0-preview.11` against Tarol-Net `0.1.0-preview.11` (there are no
tarol-svelte `0.1.0-preview.7` … `0.1.0-preview.10`), `0.1.0-preview.12` against Tarol-Net `0.1.0-preview.12`,
`0.1.0-preview.13` against Tarol-Net `0.1.0-preview.13`, `0.1.0-preview.14` against Tarol-Net `0.1.0-preview.14`,
`0.1.0-preview.15` against Tarol-Net `0.1.0-preview.15`. `0.1.0-preview.16` is the same code as
`0.1.0-preview.15`, built against Tarol-Net `0.1.0-preview.16` (the same code too), cut so that all three Tarol parts share the
version of `@clorat/tarol` `0.1.0-preview.16`. `0.1.0-preview.17` is built against Tarol-Net `0.1.0-preview.17` (the same
code as preview.16) and fixes the change form of a view with a list. There is no tarol-svelte
`0.1.0-preview.18` (its tag landed on main after a merge that broke CI and was not published). `0.1.0-preview.19` is built
against Tarol-Net `0.1.0-preview.19`: records in forms and details, a findings page, commands on a record's rows, tabs of
fixed filters and related lists, ScreenApp's icons, the navigation's look and a codegen fix for an aggregate named by a
reserved word. `0.1.0-preview.20` is built against Tarol-Net `0.1.0-preview.20`: Tarol Atlas's requests of round 2
(tabs on `ListScreen`, an app's own navigation entries and findings, `ScreenActions`, a named row type per list) and fixes of
related lists and reference pickers. `0.1.0-preview.21` is built against Tarol-Net `0.1.0-preview.21`: ThermoSphere's requests
of round 2 (values in the app's locale and notation, users by name, a detail's title, the findings icon, the menu's head,
foot and closed state) and findings read again when the backend pushes that they changed. There is no tarol-svelte
`0.1.0-preview.22` (Tarol-Net `0.1.0-preview.22` was followed by `0.1.0-preview.23` before it was cut); `0.1.0-preview.23` is
built against Tarol-Net `0.1.0-preview.23`: ThermoSphere's requests of round 3 (`SearchBox`'s `describe` after the title, the
app's own duration units, pickers named through a reference). `0.1.0-preview.24` is built against Tarol-Net
`0.1.0-preview.24` (the same code as preview.23, cut for this release): a list's filters as chips and AppShell's header on
a phone. `0.1.0-preview.25` is built against Tarol-Net `0.1.0-preview.25` (the same code as preview.24, cut for this
release): several values per filter, the query bar and ListScreen's row rule for Tarol Atlas. `0.1.0-preview.26` is built
against Tarol-Net `0.1.0-preview.26` (max and min rollups, CLorat/Tarol-Net#183), cut so that all three parts share the
version; no change in the packages. `0.1.0-preview.27` is built against Tarol-Net `0.1.0-preview.27` (rollups within a
hierarchy and facet counts, CLorat/Tarol-Net#185, #186): a screen's icon from the model and figures without rows. `0.1.0-preview.28`
is built against Tarol-Net `0.1.0-preview.28` (the store before the host starts, every aggregate audited, matched rollups,
CLorat/Tarol-Net#188 … #190): a figure's enum values by their texts. `0.1.0-preview.29` is built against Tarol-Net
`0.1.0-preview.29` (the seed runner, CLorat/Tarol-Net#192), cut so that all three parts share the version; no change in the
packages. There is no tarol-svelte `0.1.0-preview.30` (Tarol-Net `0.1.0-preview.30` capped the projection batches running at once,
CLorat/Tarol-Net#197, with no change for the client). `0.1.0-preview.31` is built against Tarol-Net `0.1.0-preview.31`
(Microsoft Entra ID as an identity provider, CLorat/Tarol-Net#199): the Entra ID preset of `@clorat/tarol-oidc`. There are no
tarol-svelte `0.1.0-preview.32` and `0.1.0-preview.33` (Tarol-Net's were a version for `@clorat/tarol` and maintenance).
`0.1.0-preview.34` is built against Tarol-Net `0.1.0-preview.34` (files, CLorat/Tarol-Net#206 … #209): photos in change forms and a detail's photos.
`0.1.0-preview.35` is built against Tarol-Net `0.1.0-preview.35` (the same code as preview.34, cut so that all three parts share
the version of `@clorat/tarol` `0.1.0-preview.35`, which adds `scan` and `Photo`): a field typed or scanned.
`0.1.0-preview.36` is built against Tarol-Net `0.1.0-preview.36` (the same code as preview.35, cut so that all three parts share
the version of `@clorat/tarol` `0.1.0-preview.36`, whose edits keep a stored photo they leave out): the stored photo on edit forms.

### Added in 0.1.0-preview.36 (the stored photo on edit forms, step 29; docs/migration/edit-photos.md)

- The stored photo on edit forms (step 29, Tarol-Language D-70): a change opened on a detail shows the view's photo for its
  photo input of the same name (`CommandForm.photos`, `ScreenActions.photos`, filled by `ScreenDetail` with the signed
  links it shows), and an optional input says that the photo is kept unless another is chosen (`PhotoInput`,
  `ui.photoKept`); no file part is sent then. "Remove" takes back a photo chosen in the form; the stored one is removed by
  a command of its own.

### Changed in 0.1.0-preview.36 (edit photos)

- Budget (SV-50, accepted): `ThemeRoot` 4 kB with the new text.

### Added in 0.1.0-preview.35 (scan, step 28; docs/migration/scan.md)

- A field typed or scanned (step 28, S-21, Tarol-Language `scan`, D-68): `ScanInput` (`@clorat/tarol-design`) is a text
  input whose Enter moves on, as a keyboard scanner (Zebra DataWedge) needs, and with "Scan" (the camera through
  `BarcodeDetector`) where the browser has it on a touch device. `ScanField` (`@clorat/tarol-components`) binds it to a
  change form, `CommandForm` renders it for a `scan` hint with the formats of `ScreenAppModel.scans`, and `FieldKind` adds
  `'scan'`. Skill `tarol-scan`.

### Changed in 0.1.0-preview.35 (scan)

- Budgets (SV-48): `ScanInput` 5.5 kB, tarol-design everything 17 kB, `ScreenApp` 33 / 27.5 kB with the scan field.

### Added in 0.1.0-preview.34 (photos, steps 26 and 27; docs/migration/photos.md, detail-photos.md)

- Photos (step 26, Tarol-Net files): `ChangeRequest.files` sends a change as `multipart/form-data` (an `input` part with the
  body as JSON, a part per file) and `fileLink(client, path)` asks a file view for a signed link (`@clorat/tarol-client`);
  tarol-codegen types a change's `x-tarol-files` as `Blob` members with `FileSize`/`FileType` rules and a file view
  (`x-tarol-kind: file`) as `tarol(client).files.<op>(p)`; `PhotoInput` (`@clorat/tarol-design`) takes or picks a photo with a
  preview and optional scaling, `PhotoField` (`@clorat/tarol-components`) binds it to a change form, and `CommandForm`
  renders it for image files. Skill `tarol-photos`.
- A detail's photos (step 27, Tarol-Language `Photo`, D-69): `ReadModel.photos` (`{ field, request }`, new type
  `PhotoModel`) and `ScreenDetail` showing each photo the roles may read through a signed link to its file view, "No photo
  yet." for a record without one.

### Changed in 0.1.0-preview.34 (photos)

- `changeForm` keeps a `Blob` member as it is (it was turned into `{}` by the input's JSON round trip); another file is
  another intent with a new idempotency key, and a draft leaves files out.
- Budgets (SV-46, accepted): `ThemeRoot` 3.9 kB, tarol-design everything 16 kB, `ScreenApp` 32 / 27 kB, `CommandForm` 8.5 kB;
  (SV-47) `ScreenApp` 32.5 kB gzip with the detail's photos.

### Fixed in 0.1.0-preview.34 (docs/migration/admin.md)

- `@clorat/tarol-admin`: the data-subject tab no longer offers the previous export after an erasure or while a new export
  loads; that export still held the personal data the erasure removed.

### Added in 0.1.0-preview.31 (Entra ID; docs/migration/oidc.md §7)

* `@clorat/tarol-oidc/entra-id`: a Microsoft Entra ID preset for backends secured by `Tarol.Security.EntraId`
  (CLorat/Tarol-Net#199, Tarol-Net 0.1.0-preview.31): `entraId`, `organizations`, `entraIdScopes`, `entraIdTenant`, `entraIdRoles`, `entraIdClaims`,
  `entraIdIssuers`, `EntraIdOptions`; skill `tarol-oidc-entra-id`.
* `@clorat/tarol-oidc`: `OidcOptions.issuers` (`OidcIssuers`), for a server whose ID tokens each name another issuer than
  its discovery document (Entra ID's `organizations`).
* `@clorat/tarol-oidc`: `OidcClaimsMapping.subject`, the user's id when it is not `sub`; the Entra ID preset maps it
  from `oid`, the backend's actor.


### Fixed in 0.1.0-preview.28 (Tarol Atlas 56; docs/migration/figures.md §4a)

* `Figures` names a figure's values `by` an enum by the enum's texts (`enum.ProcessKind.ValueCreating`), through the row
  field of the same name, where it showed the member (`ValueCreating`): a generated filter's enum is inline, without a name
  (Tarol Atlas 56; [figures.md](docs/migration/figures.md) §4a).

### Added in 0.1.0-preview.27 (Tarol Atlas 47, 48; Tarol-Language D-60; docs/migration/figures.md, screen-icons.md)

* A screen's icon from the model ([screen-icons.md](docs/migration/screen-icons.md)): `ScreenApp` takes `icon`, one snippet
  that receives the name a screen's model gives (`icon "server"`, Tarol-Language D-60, `ScreenModel.icon`); an `icons` entry
  for the screen still wins.
* Figures without rows (Tarol Atlas 47, [figures.md](docs/migration/figures.md)): `Page` types Tarol-Net's facet counts
  (`facets`, `facetsCapped`), tarol-codegen generates `<List>Facets` and lists a list's facets in `shapes`, and
  tarol-components' `Figures` (also a screen's `figures` in ScreenApp) shows the backend's counts per value.
* A list's tab in the route (Tarol Atlas 48): `#/sites?tab=open` opens the list on that tab.

### Changed in 0.1.0-preview.27 (Tarol Atlas 48)

* `hashPath` leaves the hash's query part out (`#/sites?tab=open` → `/sites`).

### Added in 0.1.0-preview.25 (Tarol Atlas's requests 25, 26, 29; docs/migration/list-query.md)

* `@clorat/tarol-components`: `ListFilter.multiple`: several values per filter, as checkboxes; a row with any of them is
  kept. `ListScreenProps.chosen` holds an array for such a filter (`ChosenValue`; **type change**: `string | null` →
  `string | readonly string[] | null`).
* `@clorat/tarol-components`: `ListQuery`, a query bar (`kind:database,file-share c:high erp`) bound to the same `chosen`
  and `search` as the chips, with completion; `ListScreen`'s `query` snippet puts it in place of the search field;
  `parseQuery`, `formatQuery`, `completions` are its language.
* `@clorat/tarol-components`: `listRows` and its parts (`rowChosen`, `rowMatches`, `tabRows`, `filterChoices`, …):
  ListScreen's rule for the rows it keeps, to keep the same rows elsewhere.
* `@clorat/tarol-design`: texts `ui.query`, `ui.queryFilter`, `ui.queryValue`, `ui.queryOne` (en, de).

### Changed in 0.1.0-preview.24 (Tarol Atlas on tablets; docs/migration/filter-chips.md)

* `@clorat/tarol-components`: `ListScreen`'s filters, and so every generated list's, are a row of chips instead of a grid of
  selects (**behaviour change**, no API change). A chip opens "All" and the values, with the number of rows each keeps
  over `rows`, as a menu below it, or as a sheet at the bottom of a phone's screen; above 8 values a field narrows them;
  "Clear filters" resets them. Tests that chose a filter with `selectOptions` on its `combobox` click its `button` and
  then a `menuitemradio` (step 23, [filter-chips.md](docs/migration/filter-chips.md)).
* `@clorat/tarol-components`: `AppShell` below 40rem puts the header's `actions` on a line of their own (**fix**: an app's
  own search made a phone's page wider than the screen).
* `@clorat/tarol-design`: texts `ui.clearFilters` and `ui.findValue` (en, de).

### Changed in 0.1.0-preview.23 (ThermoSphere's request S-17; docs/migration/thermosphere-requests-3.md)

* `@clorat/tarol-components`: `SearchBox`'s `describe` adds its text after the hit's title instead of replacing it, as
  its documentation said.

### Added in 0.1.0-preview.23 (ThermoSphere's requests S-18, S-19)

* `@clorat/tarol-components`: `DurationUnits`: `Notation.duration` and `formatDuration` take the app's own unit texts
  ("1 h 10 min").
* `@clorat/tarol-components`: `pickers[…].labelRef`: a reference whose picker label is itself a reference (a quality
  event named by its goods) shows by that reference's name, not by an id (S-19, with Tarol-Language D-57).

### Added in 0.1.0-preview.21 (ThermoSphere's requests S-8, S-13 to S-16; docs/migration/thermosphere-requests-2.md)

* `@clorat/tarol-components`: ScreenApp's `locale` and `notation` (`Notation`: `Intl` options for dates and instants, a
  duration style); `formatValue` takes a `ValueFormat` (locale, notation, a user's name); `formatDuration` writes a
  `TimeSpan` in words ("1 hr 10 min", "1 Std. 10 Min."); dates, instants and durations of the default screens follow
  them (S-13).
* `@clorat/tarol-components`: `FindingsPage.icon`, the findings entry's icon (S-14).
* `@clorat/tarol-components`: ScreenApp's `users` (`UserResolver`) and `usersFrom(client)` (Tarol-Net's `GET /users`):
  the members the manifest marks as `users` show the person's name, one call per page (S-15).
* `@clorat/tarol-components`: `ReadModel.title`: a detail is headed by its view's `title` member (S-16).
* `@clorat/tarol-components`: AppShell's and ScreenApp's `navHead`, `navFoot` and bindable `navClosed` (a toggle closes
  the menu to its icons, a drawer on phones), `--t-shell-nav-width` and `--t-shell-nav-closed-width` (S-8).
* `@clorat/tarol-codegen`: a `TimeSpan` (ASP.NET's pattern) has the shape `duration`.
* `@clorat/tarol-design`: `Translate.locale` (ThemeRoot's locale on the translator); text `ui.menu`.

### Added in 0.1.0-preview.21 (findings pushed to the page; docs/migration/findings-push.md)

* `@clorat/tarol-components`: `FindingsPage.live` and `Findings`' `live`: the push topic that says the findings changed
  (Tarol-Net's `e.FindingsChanged()`, `<app>.findings-changed`); the page and the navigation count read again on its
  messages, after their position, and after a reconnect. `refresh` stays the fallback for findings the clock changes.

### Changed in 0.1.0-preview.21 (ThermoSphere's requests)

* `@clorat/tarol-components`: the default screens, `Findings`, `ChangeHistory` and `Calendar` format numbers and dates in
  ThemeRoot's locale (before: the browser's; `Calendar`: `en`). An invalid date is shown as written, not "Invalid Date".

### Fixed in 0.1.0-preview.20 (Tarol Atlas's requests; docs/migration/atlas-requests.md)

* `@clorat/tarol-components`: a detail whose view has two related lists of one list (by two columns) no longer fails with
  `each_key_duplicate`; the related lists are keyed by list and column (Atlas 15).
* `@clorat/tarol-design`: `Combobox` shows the label of its value however it was set (another input, options that arrive
  later); a pre-filled reference picker shows the record's name (Atlas 11, 13).
* `@clorat/tarol-components`: a list of references lists its chosen entries after its label; a list field is marked
  required only when it needs entries (`NotEmpty`, `Count` with a minimum), not for `Required` (Atlas 11).

### Added in 0.1.0-preview.20 (Tarol Atlas's requests)

* `@clorat/tarol-components`: `ListScreen` takes `tabs` (the manifest's `ListTabModel`s), `tab` (bindable) and `tabText`:
  "All" and a tab each; over `rows` a tab keeps the rows its filters have the value for, over a `list` the caller's query
  reads the tab's `query`; a tab hides the filters it fixes. ScreenList draws its tabs through it (Atlas 16).

* `@clorat/tarol-components`: ScreenApp's `navGroups`: an app's own navigation entries in a model's navigation group,
  after its screens (Atlas 17).

* `@clorat/tarol-components`: `Findings`' `extra` and `FindingsPage.extra`: findings the app computes, merged into the
  page in the backend's order (errors first) when they pass its filter, and counted in the navigation (Atlas 18).

* `@clorat/tarol-components`: `ScreenActions` (a read's creating buttons or changing menu with their forms, for a page of
  one's own; `start` opens a form with a row's values), `ScreenActionPreset`; `humanize` and `text` are exported. ScreenList
  and ScreenDetail use it (Atlas 8).

* `@clorat/tarol-codegen`: a named row type per list operation, `<Operation>Row` (`TarolFindingsRow` for `GET /findings`,
  whose item is inline); typed queries read `Page<<Operation>Row>` (Atlas 7).

### Changed in 0.1.0-preview.20 (Tarol Atlas's requests)

* `@clorat/tarol-components`: a related list (`ScreenList` with `fixed`) leaves out the columns it is fixed by and the
  names copied through them (Atlas 19).

### Added in 0.1.0-preview.19 (ThermoSphere's requests S-6 to S-10, S-12; docs/migration/thermosphere-requests.md)

* `@clorat/tarol-codegen`: a record's shape carries its schema name (`record`), so its members are named by the model's
  texts (`field.<Record>.<member>`); typed queries take `ReadOptions` after their query
  (`api.queries.x(query, { readAfter, signal })`).
* `@clorat/tarol-components`: `CommandForm` edits a record (one input per member) and a list of records (a row per entry,
  Add and Remove) through `RecordFields`; a detail shows a record or a list of records as a table (`RecordTable`) with
  member labels and references by name and link; `formatValue` labels a record's members from the texts and
  `referencedAggregates` finds the references inside records; `Findings` (a page of `GET /findings`) and `ScreenApp`'s
  `findings` option (a route, a navigation entry with a count); navigation group headings from the texts `nav.<group>`,
  in the model's case, and navigation links in the accent colour. New exports: `Findings`, `RecordFields`, `RecordTable`,
  `blankRecord`, `findingText`, `memberLabel`, `Finding`, `FindingsPage`.
* `@clorat/tarol-components`: a command on the rows of a detail's list of records (S-12, Tarol-Language's `on <field> when
  <member>: Command { input <- row.member  other choose row.a, row.b }`): `ReadModel.rowActions`, a button on each row that
  offers it, its form with the row's values (`CommandForm`'s `fixed` and `choices`), `RecordTable`'s `action` column. New
  export: `RowActionModel`.
* `@clorat/tarol-components`: tabs of fixed filters on a list's page and lists of the rows that refer to a detail (S-11,
  Tarol-Language's `tab "…" List where f = v` and `related List by column`): `ScreenReadModel.tabs` (`ListTabModel`),
  `ReadModel.related`, `ScreenAppModel.may`; `ScreenList` takes `fixed` and `title`, `ListScreen` takes `level`. New
  export: `ListTabModel`. `@clorat/tarol-design`: `ui.allRows`.
* `@clorat/tarol-design`: `ui.add`, `ui.entry`, `ui.removeEntry`, `ui.severityError`, `ui.severityWarning`, `ui.severityInfo`
  in `en`, `de`.
* `@clorat/tarol-components` (Tarol Atlas's request, not ThermoSphere's): ScreenApp's `icons` prop, an icon per screen (by its name: `{ SystemsScreen: icon }`)
  before its title in the navigation, e.g. an inline `<svg>` (sized to 1.25em). It is decorative: hidden from assistive
  technology, the title still names the link. Screens without one show their title alone, as before.

### Changed in 0.1.0-preview.19

* `@clorat/tarol-components`: `fieldKind` answers `record` and `records` where it answered `unsupported`; an `inputs`
  override still wins. A required record field starts with its members (`initialInput`). Navigation group headings are no
  longer upper case.
* `@clorat/tarol-components`: AppShell's side navigation has a look of its own: links without underline, each a padded
  row with rounded corners, a hover background, the current page (`aria-current="page"`) on a muted background with an
  accent bar, a focus ring; an icon before a link's text lines up. It applies to an app's own `nav` entries and to
  ScreenApp's; ScreenApp's group headings line up with the links. Before, the links had the browser's default look (Tarol
  Atlas: "looks from the starting times of the internet"). ScreenApp's links keep the accent colour (S-8) through the
  new custom property `--t-shell-nav-link` (AppShell's link colour; default `--t-color-fg`); its hover underline and bold
  current page give way to the row's hover and current-page marks. The AppShell and ScreenApp visual baselines are new.
* `@clorat/tarol-components`: `ScreenApp`'s findings count asks the backend for the total of `count`'s filter
  (`count=true`, one row) instead of counting the rows it read, so it no longer stops at the page's limit.

### Fixed in 0.1.0-preview.19

* `@clorat/tarol-codegen`: an aggregate named by a reserved word (`Interface`, `Package`, `Default` …) gave a client that
  didn't compile: its id's path value was destructured as `{ interface }`, which strict mode refuses ("'interface' is a
  reserved word"). Such a value is now bound to a local name (`{ interface: interface_ }`); the input's property keeps the
  backend's name. Found by Tarol Atlas's `Interface` aggregate.
* `@clorat/tarol-components`: the navigation marks only the screen shown as current. A screen whose route starts with
  another's (`/assets/types` below `/assets`) marked both.
* `@clorat/tarol-components`: a list column of records names the references inside them (a fixed child's asset type), as
  a detail does; it showed their ids.

### Fixed in 0.1.0-preview.17

* `@clorat/tarol-components`: a change opened on a ScreenDetail whose view holds a list (a list of references, enum values
  or texts) opens its form again. `initialInput` copied the view's values with `structuredClone`, which refuses the
  Svelte proxy that `query` keeps its value in: the menu item threw `DataCloneError` and no dialog opened (found by Tarol
  Atlas: "Set certificate installations", "Change vendor").


### Added in 0.1.0-preview.15 (change history, Tarol Atlas; docs/migration/change-history.md)

* `@clorat/tarol-svelte`: `changeHistory(requests.tarolAudit, () => ids, options)` over Tarol.Audit's `MapAudit`: ids
  sent as arrays of at most `maxTargets` (100), pages merged newest first, `more()` over `after`, one change per event
  (`Change`, `ChangedField`), `Read`/`Denied` only with `access`, revalidation like `list` (focus, own changes, `live`
  about one of the ids). Pure helpers `chunkTargets`, `compareRows`, `mergePages`, `toChanges`.
* `@clorat/tarol-components`: `ChangeHistory` (an ordered list with labels from the messages `event.<Stream>.<Event>`,
  `field.<Owner>.<field>`, `enum.<Type>.<Value>`, ids named by `label`, values in the locale, withheld values, Load
  more, snippets `change`/`value`/`empty`, `showTarget`, `rows`), `batchLabels`, `changeEventId`, `changeFieldId`.
* `@clorat/tarol-design`: `Translate.has(id)` (optional) and the `ui.history*` texts in `en` and `de`.
* `@clorat/tarol-codegen`: `limits.<read>.<param>` with a read's query bounds (`minItems`, `maxItems`, `minimum`,
  `maximum`, as numbers) when the document has them (Tarol-Net #164); no `limits` export otherwise.
* `@clorat/tarol-svelte`: `changeHistory(…, { limits: limits.tarolAudit })` splits ids by the server's `target.maxItems`
  and caps `limit` at its `maximum` (`HistoryLimits`).

### Added in 0.1.0-preview.15 (screens from the model, Tarol Atlas; docs/migration/screens.md)

* `@clorat/tarol-components`: `ScreenApp` (an app from Tarol-Language's `screens.ts` and tarol-codegen's `shapes`: hash
  router, navigation by role, a default list per list read, a detail per view, a form per command, not-found, overrides
  for a screen, page, cell, detail field, aside, form input and extra routes; `base` to live below a page's own hash
  router), `ScreenList`, `ScreenDetail`,
  `CommandForm`, `ReferenceField`, the screen context and the model functions (`fieldKind`, `initialInput`, `cleanInput`,
  `routesOf`, `matchRoute`, `hashPath`, `detailRoute`, `createActions`, `changeActions`, `formatValue`) and types;
  `FormField` types `datetime` and `textarea`.
* `@clorat/tarol-codegen`: the `shapes` export (enums, and the fields of every change's body and every read, as data).
* `@clorat/tarol-svelte`: `changeForm` option `errorFields` (a coded refusal shown at its field).
* `@clorat/tarol-design`: `TextField` `multiline` and type `datetime-local`; texts `ui.notFound`, `ui.home`,
  `ui.actions`, `ui.cancel`, `ui.choose`, `ui.remove`, `ui.onePerLine`, `ui.inputMissing`, `ui.yes`, `ui.no`.

### Added in 0.1.0-preview.14 (array query values, Tarol Atlas; docs/migration/array-query.md)

* `@clorat/tarol-client`: `QueryValue` takes `readonly (string | number | boolean)[]`; `url()` and `read()` repeat the
  key once per element, in order (`{ tags: ['a', 'b'] }` is `?tags=a&tags=b`, a Tarol-Net set filter); an empty array
  sends nothing. The read cache key holds every element in order.
* `@clorat/tarol-codegen`: an array query parameter is `readonly T[]` (enums, branded ids, strings, numbers, booleans),
  so a generated list query with a set filter fits `client.read`, `query()` and `list()`; a change with an array query
  value gets a `qs` that repeats the key. An array of objects or of nullable items is refused with a `GenerateError`.

### Added in 0.1.0-preview.13 (graph, Tarol Atlas; docs/migration/graph.md)

* `@clorat/tarol-components`: `Graph` (boxes and arrows in layers from left to right: a box is a link, a button or
  plain with a `node` snippet; arrows with `weight` and `edgeLabel`, repeated as a list; `dimmed` boxes; zoom and pan),
  `GraphProps`, `graphLayout(keys, edges, options)` (deterministic: cycles cut, longest-path layers, an edge that skips
  a layer through the gaps, barycentre sweeps), `graphEdgePath`, `GraphEdge`, `GraphLayout`, `GraphLayoutOptions`,
  `GraphNodePlace`, `GraphEdgePlace`; the skill `tarol-graph`.
* `@clorat/tarol-design`: `en`/`de` texts `ui.zoomIn`, `ui.zoomOut`, `ui.zoomFit`, `ui.graphEdges`, `ui.graphEdge`.

### Added in 0.1.0-preview.13 (list screen, Tarol Atlas; docs/migration/list-screen.md)

* `@clorat/tarol-components`: `DataTable` takes `rows` (an array) instead of `list`: the headers sort in the browser by
  `Column.sortBy`, starting in `sortFirst`, a second click reverses (`bind:sortDirection`). `Column<T>` with `sortBy`,
  `sortFirst`, `text` (the default cell, the CSV value, the search text) and `wrap`. `ListScreen` (title with "n of m",
  filters with "All", search, CSV download), `ListFilter`, `toCsv(columns, rows)` (RFC 4180, formula guard),
  `SortDirection`.
* `@clorat/tarol-design`: `Select` `anyLabel` (a choosable first entry that sets `null`); `en`/`de` texts `ui.search`,
  `ui.any`, `ui.count`, `ui.countLoaded`, `ui.csv`.

### Changed in 0.1.0-preview.13

* `@clorat/tarol-design`: a caller's `onchange` on `Select` now runs (after the bound value is set); it was dropped.
* `@clorat/tarol-components`: `DataTableProps<T>` is a type alias (`list` or `rows`, exactly one); `cell` is optional.
  A table over a `list` behaves as before.

### Added in 0.1.0-preview.12 (keyed topics and presence for application events, Tarol Atlas; docs/migration/app-events.md)

* `@clorat/tarol-client/push`: `subscribe(topic, key, handler)` (hub `SubscribeKey`, replayed after a reconnect),
  `PushedMessage.key`, `Topic.keyed`, `isKey`, `onRefused`'s `key`, the `Hub.Key` refusal. Needs a Tarol-Net with
  `AddUiEvents` (Tarol-Net messaging.md §29).
* `@clorat/tarol-codegen`: keyed topics of `x-tarol-topics` as `{ topic, keyed: true } as Topic<T, string, true>`.
* `@clorat/tarol-svelte`: `live(topic, { key, onMessage, push })`; the second argument may still be a `PushClient`.
* `@clorat/tarol-codegen`: presence topics (`"presence"` in `x-tarol-topics`, Tarol-Net `Presence`; `TopicDescription.presence`).

### Changed in 0.1.0-preview.11

* `@clorat/tarol-oidc`: `oauth4webapi` 3.8.9 (was 3.8.8).
* Built and tested against Tarol-Net `0.1.0-preview.11`: its authorization middleware's 401 and 403 carry `Tarol-Request-Id`
  (BC-21), so `Result.requestId` and the "Reference" are there too; a creation's 201 `id` carries `x-tarol-id` (BC-19), so
  generated clients type it as the aggregate's id (`Created<AuctionId>`, no `asId`); the subject export has a declared schema
  (BC-20), so `@clorat/tarol-admin`'s generated client types it as `SubjectExportDocument`; role-map refusal codes of
  conditioned and relation grants are listed in `x-tarol-errors`. The codegen fixture is the sample's document at that commit.
  No API change in the packages' own code.

### Added in 0.1.0-preview.6

* `@clorat/tarol-oidc`: `revoke()` revokes the refresh token at the server (RFC 7009) and signs out here without navigating (TS-25).
* `@clorat/tarol-oidc`: `login({ returnTo, acr, maxAge, prompt })` for a stronger or fresh sign-in, and `session.factors` (the `amr` claim) (TS-24).
* `@clorat/tarol-oidc`: `restore()` resolves `'offline'` without navigating when offline or the authorization server does not answer; opt-in `lastSession` and `oidc.lastSession()` (subject, tenant, roles; no tokens) for an app opened offline (TS-23).
* `@clorat/tarol-components`: `DataTable filter` shows only the rows a function keeps; paging stays the list's (TS-22).
* `@clorat/tarol-svelte`: `allowNull(change)` and `FormInput<I>`: a form whose required members may be `null` until the user chooses; `changeForm`'s `initial` no longer narrows the input type (`NoInfer`) (TS-21).
* `@clorat/tarol-svelte`: `changeForm(…, { draft })` keeps an unfinished input in browser storage, restores it and clears it on success or `reset()` (TS-20). New: `DraftOptions`, `DraftStorage`.
* `@clorat/tarol-design`: `defineMessages(...parts)` merges catalogue parts and throws on a key with two different texts (TS-17).
* `@clorat/tarol-design`: `Select` and `RadioGroup` (generic over the value, `null` until chosen), `TextField type="time"`. `@clorat/tarol-components`: `FormField type="select" | "radio" | "date" | "time"` with `options` and `placeholder` (TS-16).
* `@clorat/tarol-svelte`: `action(change, options)` for a change without a form: `run(input, { expectedVersion })`, `pending`, `violation`, `code`, `requestId`, `reset()` (TS-15).
* `@clorat/tarol-svelte`: `changeForm(…, { awaitRevalidation: true })` resolves a successful submit after the queries its change revalidates have read again, so "Saved" shows the saved view and a next submit starts from it (TS-14).
* `@clorat/tarol-svelte`: `Query.ready` and `List.ready`, `true` once the first value (page) arrived and never back to `false`; `loading` stays `true` on every revalidation (TS-13).
* `@clorat/tarol-codegen`: `x-tarol-constants` (backend constants as `export const <Name> = <literal> as const`) and a check of `x-tarol-types` (schemas no operation references; an unknown name is a `GenerateError`) (TS-10). New: `OpenApiDocument["x-tarol-types"]`, `OpenApiDocument["x-tarol-constants"]`, `ConstantValue`.
* `@clorat/tarol-components`: `AppShell navPosition="bottom"` (TS-1, from Tatalu): below 40rem the navigation is a one-row,
  sticky bar at the bottom of the viewport with targets of at least 44 px; above it, the side navigation. The default
  (`side`) is unchanged.
* `@clorat/tarol-design`: the catalogue key `AlreadyExists` (en, de).
* `@clorat/tarol-design`: `Checkbox` (label, hint, error with `aria-describedby`/`aria-invalid`, required marker; binds
  `checked`). `@clorat/tarol-components`: `FormField type="checkbox"` binds a boolean member by path, touched on the change,
  with the server's error of its path (TS-4).

### Fixed in 0.1.0-preview.6

* `@clorat/tarol-design`: `Tabs` with more tabs than fit scroll inside the tab list instead of widening the page; the focus ring is drawn inside the tab (TS-18).
* `@clorat/tarol-svelte`: a submit blocked by a client rule on a path no field shows (and the input has no value for) reports it in `formError` instead of returning silently (TS-12). New: `Form.register(path)`; `@clorat/tarol-components` `FormField` calls it.
* `@clorat/tarol-codegen`: nullable members are `T | null` (TS-9): `oneOf`/`anyOf` of `{type: "null"}` and one schema (a `$ref`, an enum, a record), and a type array with `"null"`, also `["null", "object"]` with members (`Option<Record>`, now a type alias `{…} | null` instead of an interface); no `Required` rule for a nullable member. `@clorat/tarol-svelte`: `changeForm` skips the rules of a nullable record's members while it is `null`.
* `@clorat/tarol-design`: `Field` (and so `TextField`, `NumberField`, `DateField`, `FormField`) puts a (no-break) space between
  the label and the required marker: "Vorname (Pflichtfeld)", not "Vorname(Pflichtfeld)" (TS-5).

### Changed in 0.1.0-preview.6

* `@clorat/tarol-components`: `AppShell navPosition="bottom"` on a phone is exactly the viewport's height and the page scrolls in the main landmark between header and bar, so nothing is ever under the bar and the document does not scroll; `main` is a tab stop in that mode (TS-19).
* `@clorat/tarol-client`: `ChangeRequest<T = undefined>` carries the result type of a change (type only); `TarolClient.change` and `@clorat/tarol-svelte` `changeForm` infer it. `@clorat/tarol-codegen` types the request of a creation as `ChangeRequest<Created<…>>`, so `changeForm(requests.createX, …)` needs no `<I, Created>` (TS-11).
* `@clorat/tarol-codegen`: an operation without `x-tarol-kind` (an app's plain endpoint) is skipped with a warning and named
  in the header comment instead of failing the generation (TS-3); `--strict` / `GenerateOptions.strict` keeps the error.
  New: `GenerateOptions.strict`, `GenerateOptions.onWarning`.

* `@clorat/tarol-design`: `translator` falls back from an unknown `X.Y` to the generic `Y` before `error.generic` (TS-2):
  `ChildDayCare.NotFound` reads as `NotFound`'s text.

### Added in 0.1.0-preview.5

* `@clorat/tarol-codegen`: typed `topics` from the backend's `x-tarol-topics` (Tarol-Net BC-25); `live: topics.bidPlaced`
  and `live(() => topics.bidPlaced)` check the name and type the payload. `@clorat/tarol-client`: `PushedMessage.revision`
  and `.position`, `ReadOptions.readAfter`, the type `Topic`.

* `@clorat/tarol-svelte`: `changeForm(…, { from })` for edit forms over a live view: untouched fields follow the server,
  edited ones keep the input and report `conflict(path)`; the submit sends the version the edit started from (SV-26).
* `@clorat/tarol-components`: `FormField` shows a polite "changed meanwhile" notice with "Use the new value" / "Keep mine".

### Changed in 0.1.0-preview.5

* `@clorat/tarol-svelte`: live lists read again after the pushed message's position (`Tarol-Read-After`), so they never
  show the row from before the event; a live view skips a message whose revision it already has (Tarol-Net BC-23).

* `@clorat/tarol-svelte`: a live query whose request names a `subject` revalidates only for messages of that stream, and
  pushed messages are coalesced (one read in flight, one after it); `LiveTopic` and `ReadRequest.subject` are new
  (SV-24).
* `@clorat/tarol-codegen`: the request of a view by id carries `subject` (the `x-tarol-id` path parameter).

### Fixed in 0.1.0-preview.5

* `@clorat/tarol-components`: `DataTable` keeps keyboard focus on the same row (by `rowKey`) when a live update re-sorts
  or removes rows; before, focus fell to `<body>`.

### Added in 0.1.0-preview.3

* `apps/docs`: the component catalogue on GitHub Pages (`pages.yml`, SV-21): the `VITE_TAROL_PAGES=1` build without login,
  push and the screens that need the sample.

* Release: a `consumer` job after `publish` installs the published packages from GitHub Packages and uses them
  (`eng/consumer.mjs`, SV-23).

### Fixed in 0.1.0-preview.3

* `@clorat/tarol-codegen`: the installed `tarol-codegen` command did nothing and exited 0 (also with `--check`), because
  the entry check compared file names and the bin is a link named `tarol-codegen`; it compares the resolved paths now.

### Added in 0.1.0-preview.2

* `tag.yml` (Actions → Tag): creates the release tag `v<version>` on `main` after `eng/release.mjs check` and starts
  `release.yml` on it, for releases without local git. `release.yml` now also publishes when dispatched on a `v*` tag.
* `@clorat/tarol-admin` 0.1.0 (step 10, BC-10): `AdminApp` (dead letters: re-drive, discard, re-drive all; projection
  versions: drop a superseded one; a data subject: export, erase, an incomplete erasure repeated), `adminEn`, `adminDe`,
  `adminErrors`. `@clorat/tarol-client`: `Problem.extensions`. `@clorat/tarol-codegen`: only the used client types are
  imported. The docs app: `#/admin` replaces the data-subject example screen.
* `@clorat/tarol-svelte` (BC-5, BC-11): `Form.detail(path)`, `Form.requestId`, `Query`/`List.requestId`.
  `@clorat/tarol-components`: `FormField` shows the bounds of the server's detail; `ChangeForm` and `QueryState` show the
  error's reference. `@clorat/tarol-design`: `ui.reference`.
* `@clorat/tarol-codegen` (BC-3, BC-4): `x-tarol-kind` required, admin and `me` operations, `x-tarol-errors` as
  `<Op>Code` unions and `errors`, `x-tarol-id` on path parameters, `x-tarol-email` checked, `Required` kept next to
  `x-tarol-rules`. `@clorat/tarol-client`: `Result<T, C>` (codes), `ClientCode`. `@clorat/tarol-svelte`: **fix** `flags: "u"`.
* `@clorat/tarol-components` (BC-8): `SearchBox` shows the backend's snippet under each title with the matched words in
  `<mark>`, all as text; `highlight()`, `Highlight`, `Segment`. `@clorat/tarol-design`: `Combobox` `item` snippet
  (budget 3.1 KB).
* `@clorat/tarol-client` (BC-5, BC-11, BC-12, BC-14, BC-16): `Invalid.details` (the backend's `errorDetails`),
  `requestId` on every result; `/push` refusals are `HubRefusal` codes (`Hub.Forbidden`, `Hub.Topic`, `Auth.Tenant`,
  `Hub.Disconnected`, `Hub.Error`) found inside SignalR's text (**breaking**: `onRefused` and `publish` gave the raw text).
  Catalogue messages for `Unknown`, `Request.UnsupportedMediaType` and the hub codes.
* Release: `release.yml` publishes a tag `v*` to GitHub Packages behind the environment `release`; `eng/release.mjs`
  (version, checks, notes).
* `apps/docs`: the component catalogue (a page per component with a live example, its source, props from the types and
  the keyboard table), tokens, five guides; catalogue checks (axe, CLS) and the CI job `visual` (SV-12).
* `@clorat/tarol-components`: `FormField` checks a field that shows an error while typing (**fix**: a corrected form
  needed two clicks, because the blur removed the error line under the pointer).
* `apps/docs`: ArtFlow example screens and the end-to-end suite against `samples/Sagas` (INP, CLS, axe); CI job `e2e`.
* `@clorat/tarol-components`: `DetailLayout`, `SearchBox`; `DataTable` is a
  keyboard-navigable grid (**behaviour change**: cells are `gridcell`s).
* `@clorat/tarol-svelte`: optimistic changes: `Query.patch`/`List.patch` and `changeForm(…, { optimistic })`, rolled back
  on any failure (409 included); `FormOptions<T, I>`.
* `@clorat/tarol-design`: `Combobox` (APG list autocomplete on `popover`), `MenuButton`, `Tabs`, `DateField`; message
  `ui.noResults`.
* `@clorat/tarol-oidc` 0.1.0: `createOidc` (authorization code + PKCE on oauth4webapi, tokens in memory, refresh at 80 %
  and on a 401 with coalescing, `restore()` by `prompt=none`, logout through the end-session endpoint) and `/zitadel`
  (`zitadel`, the four scopes, roles of the project, the backend's tenant id).
* `@clorat/tarol-codegen` 0.1.0: `tarol-codegen <openapi> -o <file> [--check]`; generates types, `requests`, `rules` and
  `tarol(client)` from a Tarol backend's OpenAPI document.
* `@clorat/tarol-design` 0.1.0: tokens (light, dark, compact density, reduced motion), `ThemeRoot`, `Button`, `Field`,
  `TextField`, `NumberField`, `Dialog`, `Toaster`, `Spinner`, `Skeleton`, `VisuallyHidden`, catalogues `en` and `de`.
* `@clorat/tarol-components` 0.1.0: `DataTable` (keyset paging, backend sort, virtualization above 200 rows),
  `QueryState`, `ChangeForm`, `FormField`, `AppShell`.
* `@clorat/tarol-svelte` 0.1.0: `setTarol`, `query`, `list` (keyset), `changeForm` (server field errors by path, client
  rules, idempotent retries), `live`; revalidation on focus, own changes and push topics.
* `@clorat/tarol-client` 0.1.0: `createClient` (changes with idempotency keys and `If-Match`, reads with the ETag cache
  and `Tarol-Read-After`, `Result`/`Violation`, `Id`, `Page`, `TokenProvider`) and `/push` (`connectPush`, the SignalR
  JSON client that never stops reconnecting).
* Foundation: pnpm workspace, strict TypeScript, ESLint/Prettier, Vitest, size-limit, publint/attw, API Extractor, CI,
  CodeQL, Dependabot.

* Design: philosophy, overview with the backend interface inventory, plan, evaluation notes, owner decisions SV-1 … SV-15,
  and the backend changes BC-1 … BC-17 proposed for Tarol-Net.
