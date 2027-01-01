# A click beside a dialog

Found in use: a dialog with a form was closed by mistake, again and again, and what was typed was gone. Labels as defined in the
[philosophy](../architecture/philosophy.md).

## 1. What was wrong **[verified]**

* **A click beside it closed it**, and nobody was asked. On a form that is never what somebody wants.
* **Marking a text closed it too.** Who presses the mouse in a text field and lets it go beyond the dialog's edge has clicked, for the
  browser, on what both places have in common: the `<dialog>`. That is also the target of a click on its `::backdrop`.
* **Opened again at once, it was lost.** After Escape, the cross or a click beside it `open` became `false` only with the browser's
  `close` event, which comes a moment late. Whoever set `open = true` before that changed nothing, and the event then closed it.

## 2. What it does now

| | Before | Now |
|---|---|---|
| a click beside it | closes it | nothing; with `closeOnBackdrop` it closes it |
| a text marked beyond its edge | closes it | nothing, also with `closeOnBackdrop` |
| Escape, the cross | close it | the same |
| `dismissible={false}` | none of them closes it | the same, whatever `closeOnBackdrop` says |
| `open` after Escape, the cross or a click | `false` with the `close` event | `false` at once; `onclose` comes with the event, as before |

* **The default changed**, and there is no step between: an application that forgets the option loses nothing, one that forgot to switch the old
  behaviour off lost what people typed. "Only where something was typed" was left: a dialog that closes one time and not the next can't be learned.
* **`closeOnBackdrop` is set** in the overview of keys (`tarol-richtext`) and the camera (`ScanInput`): nothing can be lost there.
* A file dialog that is closed without a file fires a `cancel` that bubbles to the dialog around it. It is passed over.

**Size:** `Dialog` is 2.17 kB gzip (about 90 bytes more); three budgets wait for the owner (SV-71).

## 3. Tests

`tarol-design/test/primitives.test.ts`, "dialog", with real presses of the mouse. Six changes of the code, one at a time, each fail a test: the option on by
default, without the place where the press began, without `dismissible`, without the target of `cancel`, and `open` left to the `close`
event for the cross and for Escape.

## 4. Checklist for the skill

| Task | Expected | Mistakes to avoid |
|---|---|---|
| A form in a dialog | `Dialog` alone | `dismissible={false}` only to keep a click out: it takes Escape and the cross too |
| A dialog that shows a picture or a legend | `closeOnBackdrop` | a click handler on the page |
