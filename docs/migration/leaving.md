# Step 55: nothing typed is lost without a word

Somebody fills in half a form, follows a link, goes back, or presses Escape, and it is gone. What an application whose fields are defined at run time asked for, and every application with a form has.
Labels as in the [philosophy](../architecture/philosophy.md).

## 1. What was built (every public API and behaviour change)

| New or changed | What |
|---|---|
| `Form.unsaved` (new, `@clorat/tarol-svelte`) | something was typed or chosen that isn't saved (§3), or is held |
| `Form.hold(open, discard?)` (new) | a field says that it holds something that isn't in the values; returns the undo. `reset()` calls `discard` |
| `ChangeForm` | **asks** before somebody leaves with something unsaved or on its way (`busy`). `ask={false}` switches it off |
| `CommandForm`, `ScreenApp`, `ScreenContext` | so do all forms of the default screens. `CommandForm`'s `ask`; `ScreenApp`'s `ask={(command) => …}` says it for each command |
| `AskBeforeLeaving` (new) | `<AskBeforeLeaving when={() => …} />` for anything else that would be lost |
| `mayLeave(within?)` (new) | asks for a way that the package can't see; `Promise<boolean>` |
| `Dialog` (`@clorat/tarol-design`) | before Escape, the cross or a click beside it closes it, a `t-leave` event goes up from it; who prevents it keeps the dialog, and `detail()` closes it. The browser closes it at the second Escape in a row whatever a page says; it is opened again then, and asks |
| `PageWindows` | its button and "Bring it back" ask, for both make the page anew |
| `AppShell` | "Skip to content" moves the focus and leaves the address as it is |
| `PlanSheetsField` | tells its form of a question about a new drawing that nobody has answered, of an upload that failed and of one on its way; `form.reset()` drops them |
| `PlanPlacing` | leaves the focus at a choice above it (§5) |
| `sheetsEn` | "Put back {name}" instead of "Put {name} back" (§6) |
| `en`, `de` | new: `ui.leaveTitle`, `ui.leaveWhy`, `ui.leave`, `ui.stay` |

**What an application has to do.** Nothing to get it. What it can meet:

* **A form that it leaves itself is asked about** where the address is the way: a hash that code sets is one. After a save nothing is unsaved, so `onSuccess` may go anywhere. "Cancel" in a dialog of the default screens doesn't ask: it says itself
  what it does. A button of one's own that sets `open = false` isn't asked either.
* **A question of its own** before leaving is now a second one: take it out, or switch this one off.
* **An end-to-end test** that types and then goes elsewhere stands before a question.
* **A `Form` made by hand** (a double in a test) needs `unsaved` and `hold`.
* **Its own words** for a dialog's title and buttons: the four messages above. A third language needs them, as every message.
* **`#t-main`** is no longer in the address after "Skip to content". In an application whose route is the hash that was another page, and the form was gone.
* **A test that looks for "Put Roof back"** looks for "Put back Roof".

## 2. Which ways are covered **[verified]**

| Way | How |
|---|---|
| A link to another path | the click is stopped before a router hears of it, and made again after "Leave" |
| A link to another hash, or code that sets it | the Navigation API; without it, `popstate` puts the address back |
| The browser's back and forward | the Navigation API. Where the browser doesn't let it be stopped (the second time in a row with nothing but Escape between, or a browser without that API) the address is put back before a router hears of it |
| Another site, closing the tab, loading again | the browser asks, in its own words (`beforeunload`); no page can change those |
| Escape, the cross or a click beside a `Dialog` | its `t-leave` event; only what is in the dialog counts |
| A page that goes to its own window or comes back (`PageWindows`) | the same event; the question stands in the window the form is in |
| The window of a part (`Undock`, `PageWindows`) is closed | the browser asks there |
| Everything else: `goto()` of a router, signing out | `if (await mayLeave()) …` |

Not asked: a link in a new tab, a download, a mail, a place further down on the same page, a tab of `Tabs`, a search or a filter (they are no `changeForm`).

One question stands for everything that is unsaved. Another try while it stands is the way that counts. It goes by itself when the form is saved meanwhile. "Stay" has the focus, Escape stays, and the focus returns to where somebody was. After
"Leave" nothing asks again until somebody does something.

**The smallest thing.** The listeners are in one module that `ChangeForm` uses; there is nothing to put around the application and no router to register. Most of them are there only while a form is. One isn't: `popstate` is heard in the order of
registration, so that one is made when the module is loaded, before an application starts its router.

**WebKit.** A way back that was stopped counts all the same in WebKit's own list, so the next one goes a page too far, and the one to where it believes to be loads the page again. An entry for the page is added there after each question, by
`navigator.vendor`. Seen in the WebKit, Firefox and Chromium of Playwright 1.66.

## 3. What is unsaved

The input is compared with what the form began with, what was sent last, or what the server has (`from`), member by member.

* Changed and changed back is not unsaved. Neither is a field that was empty and is empty in another way (`null`, `''`, spaces, no entry, a record of nothing).
* What the server has anew and the form follows isn't unsaved. A conflict that nobody has decided is.
* `reset(values)`: these count as saved.
* A form with `draft` keeps its input, so nothing is lost: only a chosen file counts, or all of it where the storage refuses.

## 4. Something of one's own

```svelte
<AskBeforeLeaving when={() => note !== saved} />
```

It stands where the thing is: in a dialog it is asked when the dialog is closed. A field of a form says it to the form, so that `reset()` drops it: `$effect(() => form.hold(() => uploading, () => upload.abort()))`.

## 5. `PlanPlacing` and the focus

It took the focus whenever it opened. An application that has a choice of plans above it makes it anew for each, and the arrow keys walked one step and were on the sheet. It now leaves the focus where it is if that is an input,
a select, a combobox, a radio button, an option, a tab or a button that stays pressed, outside of it; it doesn't scroll then either. Opened by any other button or a link it takes the focus as before. The default screens' "On the plan of" had the same fault.

## 6. Called what it shows

"Put back" was called "Put Roof back" for a screen reader; who says "click put back" wasn't heard (WCAG 2.5.3). It is "Put back Roof". axe looks for it only when asked (`label-content-name-mismatch`), so every test of accessibility in the four packages and the
catalogue now asks. It found no other one, and neither did reading every `aria-label` of a button or a link in the packages. A test compares the texts of `/plans` in both languages.

## 7. Sizes **[verified]**

`eng/bundle-svelte.mjs`, gzip.

| Bundle | Before | Now | Budget before | Budget now |
|---|---|---|---|---|
| svelte bindings | 5.47 kB | 5.84 kB | 5.47 | 5.9 (brotli 5.26, 5.25 → 5.3) |
| `Dialog` | 2.2 | 2.29 | 2.2 | 2.3 |
| `ThemeRoot` | 4.25 | 4.32 | 4.25 | 4.35 |
| `ScanInput` | 5.6 | 5.67 | 5.6 | 5.7 |
| tarol-design, everything | 23.2 | 23.36 | 23.2 | 23.4 |
| `ChangeForm` + `FormField` | 3.6 | 5.52 | 3.6 | 5.6 |
| `CommandForm` | 13.1 | 15.03 | 13.1 | 15.1 |
| `ScreenApp` | 44.1 | 46.02 | 44.1 | 46.1 (brotli 38.75, 37.2 → 38.8) |

"Before" is the budget, which each of them nearly filled. `AppShell`, `PageWindows` and everything of `/plans` stay within theirs. The budgets wait for the owner (SV-75).

## 8. Tests **[verified]**

In Chromium, against data and functions of the tests themselves, unless it says otherwise.

* `tarol-svelte/test/unsaved.svelte.test.ts` (14 tests): changed and changed back, ways of being empty, lists, records and files, a save, a refusal, what the server has anew, a conflict, `reset`, `draft` with a storage that works and one that refuses, `hold`.
* `tarol-components/test/leaving.svelte.test.ts` (46, some of them for both routers): a link by mouse and by key; what isn't asked; back where nobody can stop it; a hash that code sets, with and without the Navigation API; closing the tab; Escape three times in a row,
  the cross, a click beside a dialog; only what is in the dialog; several forms are one question; another way while it stands; `ask={false}`; `AskBeforeLeaving`; `mayLeave`; saved while it stands; a phone in German; axe.
* `tarol-components/test/leaving-screens.test.ts`: the forms of `ScreenApp`, opened and closed untouched, each kind of input changed and changed back, after a save, a new record, `ask` for a command, a page that goes to a window and comes back, a formatted text.
* `plan-sheets.svelte.test.ts`, `plan-placing.svelte.test.ts`, `plan-screens.test.ts`: §1's last rows; those about the focus and the name of the button failed on the code before. `tarol-design/test/primitives.test.ts`: `t-leave`, and a dialog that the browser closes whatever a page says.
* `apps/docs/e2e/catalogue.spec.ts`: the browser's real way back with a router by the hash and one by the path, and closing the tab. Run in Chromium, and by hand in the Firefox and the WebKit of Playwright. The page of `AskBeforeLeaving`, light and dark, and its four pictures; the 232 others are as before.

Thirty-six deliberate mistakes in the code, one at a time, each fail at least one of these tests; ten of them only after a test was added or corrected for it, and two lines that no test needed are gone.

## 9. Limits

* A router that listens to `popstate` before this package is loaded hears of a way back that the browser doesn't let anybody stop, and goes. It asks itself: `mayLeave()`.
* `goto()` and `pushState` of a router aren't seen: `mayLeave()`.
* `Undock` itself, a part that goes to its own window or back, doesn't ask: put `mayLeave(part)` before it where a form is in it.
* While a page is kept because a part of it is in a window, a form in that part counts for the browser's own question, also where closing this tab would leave it there.
* A place that is being chosen in `PlanPlacing` and wasn't put anywhere isn't asked about: nothing was decided, and the form itself says so when it is sent.
* "Sign in again" of a change that needs it goes to another site: the browser asks, for the input is lost without `draft`.
* A browser asks when a tab is closed only if somebody has done something on the page. On a phone it may close it without asking.
* After a way back that was put back (§2) the browser's "forward" is gone.
* No screen reader and no real phone has seen it. Safari itself wasn't tried, only Playwright's WebKit.

Suppressions: none. Lint configuration: unchanged.

## 10. Checklist for the skills (`tarol-components`, `tarol-svelte`, `tarol-design`, `tarol-screens`, `tarol-plans-edit`)

| Task | Expected | Mistakes to avoid |
|---|---|---|
| "Warn people before they lose what they typed" | nothing, with `ChangeForm` or `ScreenApp` | a `beforeunload` of one's own; a guard in the router |
| "My upload isn't part of a form" | `AskBeforeLeaving` beside it | `when={uploading}` (a value, not a function) |
| "My field asks a question first" | `form.hold(open, discard)` in an `$effect` | `busy`, which says that the form can't be sent |
| "Sign out from the menu" | `if (await mayLeave()) signOut()` | `confirm()` |
| "This filter form shouldn't ask" | `ask={false}`, or no `changeForm` at all | `reset()` after every letter |
