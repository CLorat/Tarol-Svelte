# Step 37: the site menu on phones

Asked by the owner on Dec 25, 2026: a hamburger menu in the app header that opens the full site menu, instead of the
navigation above the page.

## 1. What was wrong

Below 40rem `AppShell` stacked the navigation above the page. **[verified]** at 390 × 844 in the real apps on their seeded
hosts: Tarol Atlas's page began 3,107 px down, below its whole menu; Tarol Workbook's (`navClosed`) began at 118 px, its menu
button in a second row under the header. Both begin at 56 px now.

## 2. Changes (every public API and behaviour change)

No new prop; the texts `ui.menu` and `ui.close` existed. For `navPosition="side"` (the default) below 40rem:

* **The header** is one row of 3.5rem that stays at the top (`position: sticky`), with a menu button (44 × 44 px) beside the
  title. What gets the focus is scrolled to below it (`scroll-padding-top` on `html`).
* **The site menu** is a modal `<dialog>` over the whole screen: `navHead` (or the title) beside the close button, the header's
  `actions`, then the navigation (rows of at least 44 px) and `navFoot`, which scroll below the actions. It opens at the entry
  with `aria-current="page"`. The browser traps the focus, makes the page inert, closes it on Escape and returns the focus.
* **It closes** on a link (also one a path router handles, or to the page already shown), on `hashchange` and `popstate` (an
  app's search opening a hit) and on its close button. A link opened with Ctrl, Cmd or Shift leaves it open.
* **A count** in the navigation (`.t-nav-count`, ScreenApp's findings) shows as a dot on the menu button. It is visual only:
  assistive technology finds the count in the menu.
* **`navClosed` has no effect** there: the site menu always shows its labels, and `navHead` and `navFoot` get `closed` = `false`.
  Before, the closed menu was a drawer above the page.
* **`actions` are in the site menu**, not in the header. Crossing 40rem (a rotated phone) renders them anew, so a text typed
  into an app's search is lost then.
* The page's padding is `--t-space-4` instead of `--t-space-6`.

`navPosition="bottom"`, a shell without `nav`, and screens wider than 40rem are unchanged (Tarol Atlas at 1280 × 800: 0 pixels
differ **[verified]**).

**For apps**: styles for the phone's stacked menu or drawer (`.t-shell-nav-head`, `[data-closed]`, grid rows below 40rem) no
longer apply; ThermoSphere's `theme.css` has such rules, to be removed when it takes this version **[verified by reading]**. A
test that finds the navigation on a narrow viewport opens the menu first, or sets a wider one.

## 3. Tests and proof that each check fails when broken

| Check (`tarol-components/test`) | Broken on purpose | Result |
|---|---|---|
| One header row, the page at full width, the header still there at the page's end (`shell.test.ts`) | `position: static` | 1 failed **[verified]** |
| Closes on a link a path router handles (`shell.test.ts`) | the click handler removed | 1 failed **[verified]** |
| Closes on a hash change (`shell.test.ts`) | `onhashchange` and `onpopstate` removed | 1 failed **[verified]** |
| A count is a dot on the button (`thermosphere.test.ts`) | the dot's style removed | 1 failed **[verified]** |

Also tested, with axe 0: the menu covers the screen, rows of at least 44 px, Escape and the focus, the actions in the menu and
back in the header on a wide screen. `expectAccessible` waits for running animations, as contrast is only right at their end.
The tests of the navigation beside the page now set a wide viewport (Vitest's default is 414 px).

**[unverified]**: a real phone (iOS Safari, Android's back gesture); the checks ran in Chromium with a phone's viewport.

## 4. Bundle sizes **[verified]**

| Bundle | Now | Budget before | Budget (SV-51) |
|---|---|---|---|
| `AppShell` gzip | 3.97 kB | 2.75 kB | 4.25 kB |
| `ScreenApp` gzip | 33.65 kB | 33 kB | 34 kB |
| `ScreenApp` brotli | 28.09 kB | 27.5 kB | 28.5 kB |

## 5. Not in this step

Collapsible groups for a long menu (Tarol Atlas), and an action that stays in the header on phones.

## 6. Skill evaluation checklist (`tarol-components`, `tarol-screens`)

* Task: "the menu is hard to use on phones" → the agent uses `AppShell` or `ScreenApp` as it is; it writes no hamburger, drawer
  or `matchMedia` of its own.
* Task: "put the search in the header" → the agent passes `actions` and knows that a phone shows them in the site menu.
* Mistake to avoid: `navClosed` to close the menu on phones (it is for wider screens).
