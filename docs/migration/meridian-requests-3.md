# Step 46: what Tarol Meridian built by hand

After step 45 Tarol Meridian still had parts of its own for needs that any app over a model has. This step builds them here. Labels as in the
[philosophy](../architecture/philosophy.md).

## 1. What was missing, and what is there now **[verified]**

| # | Missing | Now |
|---|---|---|
| 1 | A list showed every column its rows carry. Meridian, whose rows also carry four rights, replaced the generated `columns` | a column the model marks `hidden` is in the rows and not in the table |
| 2 | The "Actions" menu and a row's buttons offered commands that the record's state refuses ("Retire" for a retired role) | the page offers what can be called in the state the view shows, and follows it when it changes |
| 3 | The dialog of a command had no room for a sentence that says what it does | the text `command.<Command>.help` stands above the form, and a screen reader reads it with the title |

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

## 7. Seen on the way, not changed

* A command in a list's own buttons (`kind: 'create'`) has no record, so its `states` are not looked at.
