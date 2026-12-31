# Step 46: what Tarol Meridian built by hand

After step 45 Tarol Meridian still had parts of its own for needs that any app over a model has. This step builds them here. Labels as in the
[philosophy](../architecture/philosophy.md).

## 1. What was missing, and what is there now **[verified]**

| # | Missing | Now |
|---|---|---|
| 1 | A list showed every column its rows carry. Meridian, whose rows also carry four rights, replaced the generated `columns` | a column the model marks `hidden` is in the rows and not in the table |
| 2 | The "Actions" menu and a row's buttons offered commands that the record's state refuses ("Retire" for a retired role) | the page offers what can be called in the state the view shows, and follows it when it changes |
| 3 | The dialog of a command had no room for a sentence that says what it does | the text `command.<Command>.help` stands above the form, and a screen reader reads it with the title |
| 4 | A `Combobox` threw typed text away when the focus left it, without a word: a form with a name typed and not chosen said "saved" | an app that binds `text` keeps it in the box and knows that something is left to choose |
| 5 | Enter on such a text sent the form without it | it chooses the option that can only be meant, and never sends the form |
| 6 | After a choice from a server's answers, the next text was wiped by the answer to it: the option chosen before was not in it any more | typed text stays |
| 7 | "Changed meanwhile" was `FormField`'s alone. A generated form whose reference, references, record, records, choices, texts or scanned text somebody else had changed too was refused at every save until it was closed | each of them says it, and both answers lead to a save |
| 8 | The notice wrote the raw value (`Dry`, `true`, `2026-03-04`, `` for nothing), and after the decision the focus was nowhere | it reads as the field does, and the focus is back in the field |

## 2. Every public API and behaviour change

### `@clorat/tarol-components`

* New type `ColumnModel` (`name`, `hidden?: true`). `ReadModel.columns` is `readonly (string | ColumnModel)[]`, it was `readonly string[]`: code
  that reads the names out of a `ReadModel` has to take both. A generated `app` with names only fits as before.
* **Behaviour**, `ScreenList`: a hidden column is not shown, and nothing is read only to name it (the picker list of a reference, the name of
  a user). Its filter stays, and so does a copied name that leads through it. The first column that is shown links to the record. A
  `cells` override finds the value in `row`.
* New `ScreenActionModel.states?: readonly string[]`.
* `changeActions(read, allowed, state?)`: with the record's state only the actions that can be called in it; without a third argument as
  before.
* **Behaviour**, `ScreenActions` and `ScreenDetail`: the state is the member `state` of the view's value. An action without `states`, and
  every action of a view without a `state` (or one that is not read yet), is offered as before. A command that is open in its dialog when the
  state changes stays open; the server decides about it.
* **Behaviour**, `ScreenActions`: a state may take away the button or the menu's entry that has the focus, after an own command or somebody
  else's change. The focus then goes to the "Actions" button, or to the place where it was, not to the top of the page. That place is an
  empty element once a menu was there.
* **Behaviour**, `ScreenActions` (so `ScreenList` and `ScreenDetail` too): the text `<label>.help` (`command.RetireRole.help`) of an action
  stands above its form.

* New component `FieldConflict` (`form`, `path`, `text`, type `FieldConflictProps`): the notice for an input of one's own, `inputs` of a
  `ScreenApp` among them. It stands beside the control in one element that holds both. `text` says the other one's value; its parameter
  has the type the member has. What Meridian's own `Conflict.svelte` takes fits without a change.
* **Behaviour**, `ReferenceField`, `RecordFields`, `ScanField` and `CommandForm`'s own inputs (choices of a row, boxes, one text per line): they show
  the notice. References are named, a record is said member by member, those the form has no input for too: they may be all that changed. A conflict is about the whole record or list, as `changeForm` compares
  them: "Use the new value" takes all of it. The names for a record's references are read only once there is a conflict, so an id may stand
  there for a moment.
* **Behaviour**, `RecordFields`: a record that is `null` in the view starts with empty members, so that each input has a place to write to. As
  long as nothing is written there it counts as untouched: what somebody else saves in it is taken without a question.
* **Behaviour**, `FormField`: the notice says a choice's text, yes or no, a date, an instant and a number (every digit, no thousands separator, as the input has it) in
  the page's language, and — for nothing.
* **Behaviour**, all of them: after the decision the focus is in the field (its chosen radio button, else its first input, else its first button).
* `RecordFields` has a `div` around its `fieldset` now, and so have the boxes, the radio buttons and the text per line of `CommandForm`.

`PhotoField` has no notice: a view never carries the photo, so there is nothing to compare.

### `@clorat/tarol-design`

* New prop `Dialog describedby`: the id of the text in the body that says what the dialog is about (`aria-describedby`). It is the id and not the
  text, so that an app can describe a dialog by whatever it shows there.

* New bindable prop `Combobox text`: what is in the box. Bound to a text (`''` at first; bound to `undefined` it counts as not bound) it stays when the
  box is left, and `''` from outside takes back what is typed: the box is empty, or shows the choice again where there is one.
  It is the chosen option's label once one is chosen, so "typed and not chosen" is
  `text.trim() !== ''` where the value is always `null` (a box that adds to a list), else a text that differs from the label. The value
  stays the one chosen before until another is chosen or the box is emptied by hand; a text of spaces gives way to it.
* **Behaviour**, `Combobox` without `text`, so `SearchBox` and `ReferenceField` too: leaving the box shows the chosen option again, as before.
* **Behaviour**, `Combobox`: **Enter** on a text that is typed and not chosen never sends the form (SV-64). It takes the option at the
  arrows, else the option of exactly that name (capitals and outer spaces don't count), else the only one shown. Two of that name, several, none
  or a list that is `loading`: it chooses nothing and shows the list (since [step 47](items-and-search.md) it chooses when the loading ends). Where there may be more options than these, only the exact name counts (`more`,
  below). With nothing typed, or with the chosen option's name in the box, Enter sends the form as before; so after a choice the next Enter
  does. While an input method composes a word, Enter is its own.
* **Behaviour**, `Combobox`: a change of the chosen option's label no longer replaces what is being typed. With `filter={false}` the label "changed" to
  nothing as soon as the options were those of the next text, and the text was gone; `SearchBox` had it too.
* New prop `Combobox more`: there may be more options than `options`. It is `true` with `filter={false}`, as a server may have more than it sent; an
  app that knows it has every match passes `more={false}`, and the only one is taken again. `ReferenceField` passes it while its list goes on
  after the 200 rows it read (BC-30): a name nobody singled out is not taken as the reference.

A button that saves is not the box's: an app with `text` bound asks it in `onsubmit` whether something is left to choose. An app that wants to say
so on Enter too hears the key above the box (`onkeydown` around it), after the box has used it: `text` is still there then.

### What Tarol Meridian can drop

By reading its code, not tried there: `Conflict.svelte` (the props of `FieldConflict` fit), the columns it replaces, and the interim code of
`Picker.svelte`: a stand-in of it works over the new box **[verified]** with `filter={false} more={more > 0}`; what is said when several are found
stays its own. `RoleState.svelte` can't go as it is: the menu and the help cover its buttons and its sentence, but its dialog also shows what
the server says about the role (`RoleRetiring.svelte`: how many assets name it, which types and roles use it), and a command's help is one
text for every record. See section 7.

## 3. What Tarol-Language writes

Agreed for both sides, each treats a missing member as before:

* `tarol-ui.json` and `screens.ts`: `reads.<list>.columns` holds the name of a column, or `{ "name": "mayCreate", "hidden": true }`. The columns
  were names only, so a hidden one had to become an object; the others stay as they are.
* `screens[].actions[].states`: the names of the states the command can be called in; left out when it can in any.
* `messages.ts`: `command.<Command>.help`.

`hidden` protects nothing: who may read the list gets the value.

## 4. Tests **[verified]**

In Chromium, the only browser of the suites. Each was seen failing without its part.

| Test | Where |
|---|---|
| a hidden column, and nothing read for it; a hidden reference and a hidden copy | `tarol-components/test/states.test.ts` |
| the menu and a row's button in each state, after an own command and after another person's; without `states` or `state` all | `states.test.ts`, `screens.test.ts` |
| the focus after a command that leaves none, and after another person's change with the menu open or closed; no focus moved from elsewhere | `states.test.ts` |
| the help, seen and as the dialog's description, for a change and a creation; none for a command without it | `states.test.ts` |
| typed text after leaving, beside a chosen value, taken back and set by the app; back to the choice without `text`; a server's answer without the option chosen before | `tarol-design/test/typed-text.test.ts` |
| Enter: the only one, the exact one, two of a name, several, none, a server's answer, options that are a part of all, a loading list, nothing typed, a word being composed | `typed-text.test.ts` |
| both answers for each kind of input (text, number, select, date, scan, reference, references, record, records, no records left, choices, texts): what is said, axe, the focus in the same field, the save with the newer version | `tarol-components/test/conflicts.test.ts` |
| an app's own radio buttons and a form that offers a few values only (`choices` with `from`); a record that was `null`, untouched, filled by both and emptied here | `conflicts.test.ts` |
| Enter in a `ReferenceField` whose list goes on, for one and for several | `conflicts.test.ts` |
| the words in another language, every digit of a number; names read only for a conflict; untouched fields follow without a word; two fields, two decisions | `conflicts.test.ts` |
| the model as Tarol-Language writes it (`as const`) fits the types | `types.test.ts` |

## 5. Sizes

gzip **[verified]**, before and with everything in this note. The budgets of three bundles were too small. `ChangeForm + FormField` stays within what the
owner allowed in SV-63 (3.5 kB). `CommandForm` does not (9.5 kB): the notice is in six kinds of input there. A first version that formatted
with `formatValue` needed 10.6 kB; the values are now said by the few lines that `FormField` uses, and
the inputs that `CommandForm` draws itself share one notice. All of tarol-design is 44 bytes over its old limit (the box's `more`, and the empty text
that an app writes); a page that uses one component never loads all of it.

| Bundle | Before | After | Limit |
|---|---|---|---|
| Dialog | 2.10 kB | 2.09 kB | 2.1 kB |
| Combobox | 3.52 kB | 3.65 kB | 4.8 kB |
| ScanInput | 5.46 kB | 5.47 kB | 5.5 kB |
| all of tarol-design | 21.87 kB | 22.04 kB | 22.05 kB, was 22 kB |
| ChangeForm + FormField | 3.18 kB | 3.48 kB | 3.5 kB, was 3.25 kB |
| CommandForm | 8.97 kB | 9.74 kB | 9.74 kB, was 9 kB |
| ScreenApp | 36.09 kB | 37.12 kB | 40 kB |

## 6. Skill evaluation checklist

| Skill | Task | Expected | Mistakes to avoid |
|---|---|---|---|
| tarol-screens | "The list of facets is too wide, but my own cell needs `mayRead`" | `mayRead hidden` in the model, `row['mayRead']` in the cell | replacing `app.reads.facets.columns` in the app |
| tarol-screens | "Don't offer Retire for a retired role" | nothing: the generated `states` do it | filtering `app.actions` by a view the app reads itself |
| tarol-screens | "Say in the dialog what becomes of the rights" | `help` at the command in the model | a page of one's own with a `Dialog` and a `CommandForm` |
| tarol-design | "The dialog's text must be read out when it opens" | `describedby` with the id of that text | `aria-live` in the dialog, the text in the title |
| tarol-design | "A name that was typed and not chosen must not be lost when I press Save" | `bind:text`, and `onsubmit` stops while it differs from the choice | reading the input with `querySelector`, a key handler around the box |
| tarol-design | "Enter in the picker must not send the form" | nothing: it doesn't | `onkeydown` with `preventDefault` |
| tarol-components | "My own tag input in a generated form must say when somebody else changed the tags" | `<FieldConflict {form} {path} text={…}>` beside the input, in one element with it | `form.conflict` and two buttons by hand, a toast, `JSON.stringify` as `text` |

## 7. Seen on the way, not changed

* A command's dialog has no place for an app's own content beside the static help, such as what the server says about this record (Meridian's
  `RoleRetiring.svelte`). A snippet per command, as `inputs` and `asides` have it, would do. Not built: it is a wish of its own.
* With `filter={false}` the chosen option's label is found in `options` only. When the app's answer to a later text lacks it, leaving the box
  shows nothing although the value stays **[verified by reading]**. An app that keeps the choice elsewhere (chips) is not affected.
* `ReferenceField` does not bind `text`: a name typed and not chosen in a generated form is still gone when the box is left.
* The notice writes a date in the page's language, not in a `ScreenApp`'s `notation`: `FormField` knows no `ScreenApp`.
* A command in a list's own buttons (`kind: 'create'`) has no record, so its `states` are not looked at.
