# Step 40: tabs of screens, the app's own pages in the menu, groups that fold

From Tarol Atlas: its menu had 76 entries, 59 from the model and 17 written by hand in `App.svelte`, one per list, link and
diagram. The owner agreed on 2026-12-25 to group it by what people look for. That needs a page with tabs of several screens and
groups that fold, which [phone-menu.md](phone-menu.md#5-not-in-this-step) left open.

## 1. Changes (every public API and behaviour change)

* **`ScreenModel.navigation.under`** (Tarol-Language D-81): the screen has no entry of its own. The entry is the screen it is
  under; above the pages of both stands one row of links (`nav.t-screen-tabs`, named by the entry's title), the entry's screen
  first, then the others in the model's order. A caller who may not open the entry's screen gets the first of its tabs as the
  entry. The row shows on a screen's own page, on a further list of it and on every page of a screen the app writes; not on one
  record's page, nor on an app's page below a list (`/hosts/table`). It is not printed.
* **`ScreenModel.code`** (D-82): the app writes the page. `routes` renders it as before, or `screens` by its name at its route.
* **`ScreenAppProps.navFold`** (default false: nothing changes): each group's heading is a button (`aria-expanded`,
  `aria-controls`), the group of the page shown is open, the others until opened. Going to a page opens its group. What the
  caller folds or opens lasts until they leave the app or come back to that group. Closed to its icons (`navClosed`), the menu shows every entry, as a
  heading can't be shown there.
* **Changed:** a page of the app's own `routes` below a screen's route marks that screen as current; it marked none.
* **Changed:** a screen of `figures` alone (a start page) is marked as current on its page; it wasn't. Its four visual baselines
  (`Figures`) are renewed for it, made in CI's container image; the other 172 passed there unchanged.
* **Changed:** in the menu the entry has `aria-current="true"` when the page shown is one of its other tabs (the link leads to
  another page), and `AppShell` styles every `aria-current`, not only `page`; the phone's menu opens at it.

## 2. Tests **[verified]**

`test/menu.test.ts`: 12 tests in Chromium, with axe on the tabs and on the folded menu.

## 3. Not in this step

* The folded state is not kept over a reload.
* An entry the app adds by hand (`navGroups`) does not open its group: ScreenApp doesn't know its pages. Declare the page in the model.

## 4. Bundle sizes **[verified]**

| Bundle | Before | Now | Budget before | Budget (SV-53) |
|---|---|---|---|---|
| `AppShell` gzip | 3.97 kB | 3.99 kB | 4.25 kB | 4.25 kB |
| `ScreenApp` gzip | 33.65 kB | 34.83 kB | 34 kB | 35 kB |
| `ScreenApp` brotli | 28.09 kB | 28.96 kB | 28.5 kB | 29.5 kB |

## 5. Skill evaluation checklist (`tarol-screens`)

* Task: "show the inputs and outputs beside the processes, not in the menu" → `navigation under ProcessesScreen` in the model and
  regenerated files; no tab component in the app.
* Task: "put our map into the Business group" → a screen `implemented in code` in the model and a `routes` entry.
* Task: "the menu is too long" → `navigation under` first, then `navFold`; no CSS on `.t-nav-*`.
