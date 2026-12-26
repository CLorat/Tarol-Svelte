# Step 41: parts of a page in windows of their own, and a movable divider

The owner's idea (2026-12-26), looking at Tarol Lens on several screens: "would it be possible to undock parts so that I have
multiple browser windows open … this could also be an idea for Svelte to have as components, and a tab component if not existing".
A trial in Tarol Lens showed how it works; this step builds it for every app.

## 1. Changes (every public API and behaviour change)

* **`Undock`** (new): wraps any part of a page. `undocked` (bindable) set to true in a click handler opens a window with
  `window.open` and draws the part there with Svelte's `mount`, in the same program: state, contexts (`ThemeRoot`'s texts,
  notifications) and functions are the same on both sides. The window gets copies of the document's stylesheets (also of those that
  arrive later) and the attributes of `html`, `body` and the `ThemeRoot` (language, theme, density, motion), kept the same; the part
  is drawn once the stylesheets are loaded.
  * It comes back when the window is closed, when `undocked` is set to false, when the component goes away, and when the page is
    left or reloaded (then the window closes).
  * In its place stands a text with "Show it" and "Bring it back", or the app's `away` snippet.
  * `show()` on the component (`bind:this`) brings the window to the front, for an app that lists its windows somewhere else.
  * A blocked window sets `undocked` back to false and says so above the part, or calls `onblocked`.
  * A plain link in the window leads the app's window: a copy of the link is clicked in the page, so a router sees it. New tabs,
    downloads and other sites stay the browser's.
* **`UndockTabs`** (new): `Tabs` with a button beside them that opens the selected panel in its own window; `undocked` (bindable)
  holds the ids. On touch screens the button is hidden.
* **`SplitPane`** (new): two panes and a divider (WAI-ARIA APG window splitter). It is dragged, clicked (the next of a quarter,
  half and three quarters: WCAG 2.5.7 asks for a way without dragging) or moved with the keys. `only` shows one pane and keeps the
  other's state. Below `stackBelow` the panes of a row stand below each other.
* **`Tabs`**: `keep` (ids of panels that stay rendered, hidden, while another tab is selected) and `actions` (a snippet beside the
  tabs). Without them nothing changes, except one element more around the tab list (`.t-tabbar`).
* **Changed:** `Dialog`, `DataTable` and the filter chips of `ListScreen` look at the window they are in (focus, size), not at the
  app's.
* New texts in `en` and `de`: `ui.undockName`, `ui.undocked`, `ui.undockShow`, `ui.undockBlocked`, `ui.dock`.

## 2. Tests

**[verified]** in Chromium with real windows (`packages/tarol-design/test/undock.svelte.test.ts`, 12; `split.svelte.test.ts`, 8;
`packages/tarol-components/test/undocked.test.ts`, a `ListScreen` in another window), axe in both windows, and end to end on the
production build of the docs app (`catalogue.spec.ts`, 2). Each of 20 deliberate breaks of the code made one of them fail.

**[unverified]** in Firefox and Safari: only Chromium is available here. The code uses `window.open`, `document.write` (an empty window
is in quirks mode, and nothing else gives it a doctype) and `importNode`, which all three have.

**[verified]** The 12 visual baselines (three pages, light and dark, comfortable and compact) were made in the job's own image
(`mcr.microsoft.com/playwright:v1.66.0-noble`), because the artifact store's host is not allowed from this session; the same run
reproduced all 176 existing baselines (SV-12, SV-22).

## 3. Bundle sizes **[verified]**

| Bundle (gzip) | Before | Now | Budget before | Budget (SV-54) |
|---|---|---|---|---|
| `Undock` (with Button and Toaster) | | 4.69 kB | | 5 kB |
| `UndockTabs` (with Undock and Tabs) | | 6.58 kB | | 7 kB |
| `SplitPane` | | 2.09 kB | | 2.25 kB |
| `Tabs` | 1.45 kB | 1.76 kB | 2 kB | 2 kB |
| `ThemeRoot` (texts de+en) | 3.91 kB | 4.00 kB | 4 kB | 4.1 kB |
| tarol-design everything | 16.66 kB | 21.03 kB | 17 kB | 22 kB |
| `ListScreen` | 8.96 kB | 9.02 kB | 9 kB | 9.25 kB |

An app that uses none of them loads none of them.

## 4. Limits, by the browser

* A browser opens a window only for a click, and often one window per click. The app's page must stay open.
* When somebody closes the window, the part comes back without an input in the page, so what stands below it moves.
* Queries refresh on focus of the app's window, not of the other one.
* Remembering where a window stood, and opening on a certain screen, needs a permission (Window Management API): not in this step.

## 5. Skill evaluation checklist (`tarol-design`)

* Task: "let people open the history on their second screen" → `UndockTabs`, or `Undock` with a button; no `window.open`, no second
  route, no `BroadcastChannel`.
* Task: "a list on the left and the detail on the right, resizable" → `SplitPane` with `label` in a container with a height.
* Mistake to avoid: `undocked = true` on load; a part's state kept inside the part and lost when it moves.
* Mistake to avoid: `{#if}` around the pane that holds an `Undock` (the window closes with it): `only`.
