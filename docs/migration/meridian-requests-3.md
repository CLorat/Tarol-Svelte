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
  or a list that is `loading`: it chooses nothing and shows the list. Where there may be more options than these, only the exact name counts (`more`,
  below). With nothing typed, or with the chosen option's name in the box, Enter sends the form as before; so after a choice the next Enter
  does. While an input method composes a word, Enter is its own.
* **Behaviour**, `Combobox`: a change of the chosen option's label no longer replaces what is being typed. With `filter={false}` the label "changed" to
  nothing as soon as the options were those of the next text, and the text was gone; `SearchBox` had it too.
* New prop `Combobox more`: there may be more options than `options`. It is `true` with `filter={false}`, as a server may have more than it sent; an
  app that knows it has every match passes `more={false}`, and the only one is taken again. `ReferenceField` passes it while its list goes on
  after the 200 rows it read (BC-30): a name nobody singled out is not taken as the reference.

A button that saves is not the box's: an app with `text` bound asks it in `onsubmit` whether something is left to choose. An app that wants to say
so on Enter too hears the key above the box (`onkeydown` around it), after the box has used it: `text` is still there then.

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
| the model as Tarol-Language writes it (`as const`) fits the types | `types.test.ts` |

## 5. Sizes

gzip **[verified]**.

| Bundle | Before | After | Limit |
|---|---|---|---|

## 6. Skill evaluation checklist

| Skill | Task | Expected | Mistakes to avoid |
|---|---|---|---|
| tarol-screens | "The list of facets is too wide, but my own cell needs `mayRead`" | `mayRead hidden` in the model, `row['mayRead']` in the cell | replacing `app.reads.facets.columns` in the app |
| tarol-screens | "Don't offer Retire for a retired role" | nothing: the generated `states` do it | filtering `app.actions` by a view the app reads itself |
| tarol-screens | "Say in the dialog what becomes of the rights" | `help` at the command in the model | a page of one's own with a `Dialog` and a `CommandForm` |
| tarol-design | "The dialog's text must be read out when it opens" | `describedby` with the id of that text | `aria-live` in the dialog, the text in the title |
| tarol-design | "A name that was typed and not chosen must not be lost when I press Save" | `bind:text`, and `onsubmit` stops while it differs from the choice | reading the input with `querySelector`, a key handler around the box |
| tarol-design | "Enter in the picker must not send the form" | nothing: it doesn't | `onkeydown` with `preventDefault` |

## 7. Seen on the way, not changed

* With `filter={false}` the chosen option's label is found in `options` only. When the app's answer to a later text lacks it, leaving the box
  shows nothing although the value stays **[verified by reading]**. An app that keeps the choice elsewhere (chips) is not affected.
* `ReferenceField` does not bind `text`: a name typed and not chosen in a generated form is still gone when the box is left.
* A command in a list's own buttons (`kind: 'create'`) has no record, so its `states` are not looked at.
