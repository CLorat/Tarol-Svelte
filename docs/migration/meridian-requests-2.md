# Step 45: what Tarol Meridian still worked around

Tarol Meridian carried workarounds for faults of these packages after step 43. Each fault was reproduced by a test first. Labels as in the
[philosophy](../architecture/philosophy.md).

## 1. What was wrong, and what is fixed **[verified]**

| # | Fault | Now |
|---|---|---|
| 1 | The list of a `Combobox` was cut off near the bottom of the window, and the arrow keys left the part of it that can be seen | it opens above the input where there is no room below, takes the roomier side of a window lower than 40rem, and scrolls to the option the arrows are at |
| 2 | The menu of a `MenuButton` with 40 entries was longer than the window (1,591 of 768 px) and did not scroll | it is less than half the window high and scrolls |
| 3 | An Escape that closed the list of a `Combobox`, or emptied its text, closed the dialog around it too: everything typed there was gone | that Escape stays in the box; the next one closes the dialog |
| 4 | A long word in the heading of a `Dialog` or a `DetailLayout` made it wider than a phone (904 of 320 px) | it breaks inside the word |
| 5 | A `Button` was disabled while `loading`, and a disabled button loses the focus: after "Save" a keyboard started again at the top of the page. So did "Load more" of `ChangeHistory` | it is `aria-disabled` while it loads: it does nothing, looks the same and keeps the focus |
| 6 | A `Dialog` started at the button that closes it, before the first input of its form | it starts at the first input, unless that is further down than the window |
| 7 | After an update the server builds a list anew and answers 503 `Projection.Building`. The client tries four times, then the page showed "Try again in a moment" (a generated list showed no row and no message, section 6) until somebody loaded it again | it asks again every 5 seconds until the list is there |
| 8 | A command on a row has the row's values of the moment it was opened, but sent the version the view had at the submit. When the page read another person's change meanwhile (the focus is enough), old values went with the newer version and overwrote it without a word ([meridian-requests.md](meridian-requests.md#8-open-a-version-for-a-form-without-from), section 8) | it sends the version of the row it was opened on and is refused with `Stream.VersionConflict`; the page then reads the newer row, so the command opened again works |
| 9 | A generated form marked an optional text as "(required)" and refused to send it empty, when its value type is `notEmpty`; and it marked every yes/no, though off is an answer | neither is marked, and the text is sent as `null` |
| 10 | The links of a generated page had the browser's blue beside the accent colour of everything else, whatever accent an app sets | they have the accent colour |

## 2. Every public API and behaviour change

No new API.

### `@clorat/tarol-design`

* **Behaviour**, `Combobox`: calls `preventDefault()` on an Escape it uses. An app's own Escape handler above it sees `defaultPrevented`.
* **Behaviour**, `Combobox`: an Escape empties the text only after the list was open since the box got the focus. Before, the first Escape in a
  box that nobody had used took its choice away; in a dialog that starts at such a box, which now stays open, a save would have sent that.
* **Behaviour**, `Combobox`: `flip-block` in every window; below 40rem of height the list is on the side with more room, also when a short
  one would fit below. The side is not limited to that room above 40rem: there half the window always holds its 16rem.
* **Behaviour**, `MenuButton`: at most `min(24rem, 50vh − control height)` high. Meridian's own rule, `min(24rem, 60vh)`, was still cut off
  with the button in the middle of a low window (389 of 330 px): neither side has 60vh there.
* **Behaviour**, `Dialog`: the heading has `overflow-wrap: anywhere`.
* **Behaviour**, `Button` while `loading`: `aria-disabled="true"` instead of `disabled`. A click, Enter and Space reach nobody: the submit and
  every handler on the button and around it are stopped in the capture phase. A selector on `:disabled` no longer matches it;
  `toBeDisabled()` of Playwright and Vitest does, and a Playwright `click()` still waits for it. `disabled` itself is unchanged.
* **Behaviour**, `Dialog`: opens with the focus on the first `input`, `select` or `textarea` of its body that is not disabled, hidden or out of
  the tab order (the file inputs of a `PhotoInput`). Of a `RadioGroup` (any `role="radiogroup"`) it is the
  chosen button, where the arrow keys go on from. An element with `autofocus` wins. Without an input, or with one that can be seen only after
  scrolling, the browser says where, as before: a long text is read from its heading. On a phone the keyboard comes up with the focus
  **[unverified]**.
* The message of `Projection.Building` says that the list is being rebuilt and that this takes a moment, no longer to try again (en, de). A
  refused command shows it too: Tarol-Net answers so when a change reads a list that is being built. That command is not sent again by
  itself, so the text promises nothing.

### `@clorat/tarol-svelte`

* **Behaviour**, `query`, `list`, `all` and `changeHistory`: 5 seconds after an answer `Projection.Building` they read again. Any other read
  of them in between (the focus, an own change, `refresh()`, another request) takes its place. `violation` stays until an answer without it;
  another refusal is not asked again. `more()` is not repeated: its page is asked for with the next click.
* **Behaviour**: `refresh()` after the component is gone reads nothing. It read a value that nobody shows, and would now have gone on asking.

### `@clorat/tarol-components`

* **Behaviour**, `DetailLayout`: the heading has `overflow-wrap: anywhere`.
* **Behaviour**, `ChangeHistory`: "Load more" shows the spinner while the history is read, as `DataTable`'s does.
* **Behaviour**, `ScreenActions` (and so `ScreenDetail`): a form opened with `fixed` or `choices` sends the version `view` had at `start`, a
  409 where it overwrote before. After that refusal the client's queries read again, as for a form with `from`; the form
  that is open keeps its row and stays refused. A form without them follows the view as before (SV-62).
* **Behaviour**, `CommandForm` (and so every generated form): a yes/no carries neither "(required)" nor `aria-required`, also with a rule
  `Required`. A consent that must be given is marked by an input of one's own (`inputs`) with `FormField … required`.
* **Behaviour**, `cleanInput`, and so `CommandForm`: an empty text inside a record, or inside a record of a list, is `null` or left out as one
  outside is. It was sent as `''` there, and the server refused it; without this a cleared text in a record would have lost its rule and not
  its refusal.
* **Behaviour**: links written by `ScreenList`, `ScreenDetail`, its record tables and `Findings` have `--t-color-accent`. A page of one's own and
  an override (`cells`, `values`) keep their colours. The visual baselines of `Findings`, `PageWindows`, `RecordTable`, `ScreenApp` and
  `ScreenList` change in the light theme, comfortable and compact: ten pictures. In the dark theme the browser's own link colour is so close to the accent
  that they stay within the tolerance. A comparison before and after, on one machine, showed no other picture changed **[verified]**.

### `@clorat/tarol-codegen`

* **Behaviour**: `rules` of the generated client have no `NotEmpty` for a member that may be `null`, as they have no `Required` (TS-9).
  Regenerate the client. A form written by hand with `changeForm` has to send `null` for a blank text there: `''` is refused by the server
  only, no longer in the browser.

## 3. Tests **[verified]**

In Chromium, the only browser of the suites; Firefox and Safari were not tried **[unverified]**.

| Test | Where |
|---|---|
| the active option in view, the list above, below and in a window of 330 px; the three Escapes, and the one in a box that was not used; 40 menu entries at seven places; the dialog's heading at 320 px | `tarol-design/test/small-window.test.ts` |
| the focus on a loading button and through its answer, with nothing called by click, Enter or Space; an app's own `onclickcapture` and `aria-disabled`; the first input of a dialog, `autofocus`, a photo, radio buttons, a text longer than the window, no input | `tarol-design/test/focus.test.ts` |
| building twice, then the rows, for `list`, `all` and `changeHistory`; a read in between, another request, a page that is gone, another refusal, the position of a pushed message | `tarol-svelte/test/building.svelte.test.ts` |
| the message at a refused command | `tarol-components/test/records.test.ts` |
| "Load more" keeps the focus; a generated form starts at its first input, and its button keeps the focus when the change is refused | `tarol-components/test/history.test.ts`, `records.test.ts` |
| a row's command after another person's change that the page has read meanwhile: refused, and saved once opened on the newer row; without that read, the refusal brings the newer row | `records.test.ts` |
| no `NotEmpty` for a nullable member, from the rules and from the keywords; a blank text in a record is `null`; a yes/no is not marked | `tarol-codegen/test/generate.test.ts`, `screens.test.ts`, `records.test.ts` |
| the colour of a link in a list, a detail, a record's row and a finding | `records.test.ts` |
| the detail's heading at 320 px | `tarol-components/test/detail.test.ts` |

## 4. Sizes

gzip **[verified]**, before and with everything in this note. The owner allowed the budgets to rise once, as far as measured (SV-63 in
[decisions.md](decisions.md)); a raised one is in bold.

| Bundle | Before | After | Limit |
|---|---|---|---|
| `Combobox` | 3.29 kB | 3.52 kB | 4.8 kB |
| `MenuButton` | 1.71 kB | 1.80 kB | 2 kB |
| `Dialog` | 1.93 kB | 2.10 kB | **2 → 2.1 kB** |
| `Button` | 1.35 kB | 1.44 kB | 2 kB |
| `PhotoInput` (with `Button`) | 3.94 kB | 4.01 kB | **4 → 4.05 kB** |
| `ScanInput` (with `Button`, `Dialog`) | 5.24 kB | 5.46 kB | 5.5 kB |
| `Undock` / `UndockTabs` (with `Button`) | 4.82 / 6.75 kB | 4.88 / 6.81 kB | 5 / 7 kB |
| tarol-svelte bindings | 5.25 kB | 5.32 kB | **5.25 → 5.35 kB** |
| `changeHistory` / `all` | 2.88 / 1.55 kB | 2.97 / 1.63 kB | 3.25 / 2 kB |
| `CommandForm` | 8.88 kB | 8.97 kB | 9 kB |
| `ScreenApp` | 35.95 kB | 36.09 kB | 40 kB |
| tarol-design, everything | 21.43 kB | 21.87 kB | 22 kB |

## 5. Skill evaluation checklist

| Skill | Task | Expected | Mistakes to avoid |
|---|---|---|---|
| tarol-design | "A picker in a dialog; Escape must not close the dialog while the list is open" | `Combobox` in `Dialog`, nothing else | an own key handler, `dismissible={false}` |
| tarol-design | "Show that the change is being saved" | `<Button loading={busy}>` | `disabled={busy}`, an own handler that gives the focus back |
| tarol-design | "The rename dialog should start in the second field" | `autofocus` on that input | `setTimeout(() => el.focus())` after `open = true` |
| tarol-svelte | "After an update the page says the list is being rebuilt" | nothing: it appears by itself | `setInterval(() => rows.refresh())`, a reload |
| tarol-screens | "A row's command says that somebody else changed the record" | cancel and open it again: it starts from the newer row | sending it again, or without a version |
| tarol-codegen | "This optional label may not be blank in the model; what does the form ask?" | nothing: a blank one is sent as `null` | adding the rule by hand to the generated file |
| tarol-design | "A menu of thirty commands" | `MenuButton` with all items | an own `max-height` on `.t-menu` |

## 6. Seen on the way, not changed

* After a refused form of one's own without `from`, the page is not read again at once: the newer values come with the next focus.
* A generated list page shows no message when its read is refused: `ListScreen`, `DataTable` and `ScreenList` do not look at `violation`, so a
  list being built, or any failed one, looks like an empty one with "0 loaded". While it is being built it fills by itself now. The findings
  and a detail do show the message. Showing it on a list is a step of its own **[verified by reading]**.
* A dialog without a close button (`dismissible={false}`) whose only input is below the window still opens scrolled down to it: the browser
  puts the focus there **[verified]**.
* A `more()` that is answered with `Projection.Building` waits for the next click.
* The request id of `QueryState`'s message changes with every repeat, so a screen reader may say the message again **[unverified]**.
* A member that may be left out but not be `null` still has its `NotEmpty`, although a generated form leaves a blank
  one out **[verified by reading]**.
