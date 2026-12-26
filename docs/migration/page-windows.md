# Step 42: any page of ScreenApp in a window of its own

The owner asked on 2026-12-26 for windows of their own in Tarol Atlas ("for Atlas introduce also the undock feature and tabs").
Atlas has some 80 pages, most of them ScreenApp's own lists and details. Wrapping each in `Undock` (step 41) would be the same code
in every app, and an app can't wrap ScreenApp's own pages. So ScreenApp offers it, for every page at once.

## 1. Changes (every public API and behaviour change)

* **`PageWindows`** and `PageWindowsProps` (new, tarol-components), and **`ScreenAppProps.windows`** (default: none, nothing
  changes): `<ScreenApp windows={PageWindows} … />`.
  * Every page (list, detail, start page, findings, the app's own `routes`, `screens` and `pages`) gets a button in its corner that
    opens it in a browser window of its own. The page "does not exist" gets none.
  * The window keeps its page while the app goes on. A plain link followed there opens in the app's window (`Undock`), so a list on
    a second screen leads the app.
  * A link with the attribute **`data-t-stay`** changes the page of the window it is in: the sites or tabs of a diagram.
    In the app's window it is a link like any other.
  * Where the page stood, its heading, "This page is in its own window." and the buttons "Show it" and "Bring it back". The same
    place shows it for the page the window was opened from and for the one it shows now.
  * The window's title is the page's heading, or the app's title when the page has none.
  * Several pages can be in windows at the same time. They close with the app.
  * The button lies in the padding `AppShell` leaves around the page: it takes no room and covers nothing. It is not shown on touch
    screens, below 40rem and in print.
  * **A page with a part in a window** (`Undock`, `UndockTabs`) **is kept** when the app goes to another page: hidden, with its state,
    until the last of those windows closes or the app comes back to it. Without that, a link clicked in the part's window led the app
    to another page and closed the window it was clicked in. Without `PageWindows` a page that is left still closes them (step 41).
* **`Undock`** sends the bubbling DOM event `t-undock` (`detail`: true when the part goes out, false when it comes back) from its
  place on the page. `PageWindows` listens to it.
* **Fixed:** a part (`Undock`, `UndockTabs`) of a page that is itself in a window opens its window from there. It asked the app's
  window, which was not clicked, and the browser blocked it. A link in the second window still leads the app, and closing the first
  one closes the second.
* New texts in `en` and `de`: `ui.undockPage`, `ui.undockedPage`. An app with a catalogue of its own for another language adds them.

## 2. Tests

**[verified]** in Chromium with real windows: `packages/tarol-components/test/screen-app.test.ts` ("pages in windows of their
own", 7 tests, axe in both windows) and end to end on the production build of the docs app (`catalogue.spec.ts`). `packages/tarol-design/test/undock.svelte.test.ts` tests a part of a page in a window. Each of 23
deliberate breaks of the code made one of them fail. Tried in Tarol Atlas with the browser's pop-up blocker on, also for a tab
of a page that is in a window.

**[verified]** The 4 visual baselines (`PageWindows`) were made in the job's own image
(`mcr.microsoft.com/playwright:v1.66.0-noble`); the same run reproduced all 188 existing ones, among them `ScreenApp`'s.

**[unverified]** in Firefox and Safari, as for `Undock`.

## 3. Bundle sizes **[verified]**

| Bundle (gzip) | Before | Now | Budget |
|---|---|---|---|
| `ScreenApp` | 34.83 kB | 34.97 kB | 35 kB |
| `ScreenApp` brotli | 28.96 kB | 29.09 kB | 29.5 kB |
| `PageWindows` (without tarol-design) | | 2.8 kB | 3 kB (new, SV-55) |

An app that doesn't pass `PageWindows` loads neither it nor `Undock` (4.78 kB). As a switch of ScreenApp itself
(`undock={true}`) every app would load both; the first draft was that, and `ScreenApp` grew to 36.3 kB.

## 4. Limits

* The page is created anew in its window, and again when it comes back: what was typed on it and not sent is lost, and a list
  starts at its first page.
* The app's page must stay open; a reload closes the windows (as for `Undock`).
* A page that is kept goes on reading and following pushes, as its part in the window does. A page that goes into a window as a whole
  takes its parts back first.
* `?tab=` is ScreenApp's: another value is another page, made anew. A page with tabs of its own that stand in the address needs
  another name (Tarol Atlas: `?part=`), or the page that is kept is not found again under its new address.
* A component of the app's own that measures itself must use its element's window (`node.ownerDocument.defaultView`), not the
  global one: a `ResizeObserver` of the app's window reports nothing useful there.

## 5. Weak spots of CI, fixed on the way

* The contract tests began while the sample's lists were still being built and got 503: `/health/ready` is the host's readiness,
  not the lists' (Tarol-Net `ProjectionHosts`). The job now waits for a list too (`eng/sample-lists.mjs`, 3 tests).
  The three files run one after another, and the test of a list's `ETag` reads after its own file's last change: a list that is read
  twice changed in between when another file wrote to the same backend.
* tarol-codegen's tests that compile generated code ran over Vitest's 5 seconds beside the browser tests; they have 20.

## 6. Skill evaluation checklist (`tarol-screens`)

* Task: "let people put any page on their second screen" → `windows={PageWindows}`; no `Undock` around single pages, no
  `window.open`.
* Task: "the site links of our diagram should change the diagram, also in its window" → `data-t-stay` on those links.
* Mistake to avoid: `data-t-stay` on every link (nothing leads the app any more).
