# ThermoSphere's requests, round 2 (S-8, S-13 to S-16)

ThermoSphere's MVP prototype (CLorat/Thermosphere, `ui/`) still wrote around the default screens after 0.1.0-preview.19:
it restyled AppShell's private classes for its menu, its generated screens showed values in the browser's locale, users by
their ids and a quality event headed by an empty member. The requests are in Tarol-Language's `docs/framework-changes.md`
(S-8's open part, S-13 to S-16). This step builds them in Tarol-Svelte; S-15 and S-16 need Tarol-Language's manifest and
S-15 a Tarol-Net endpoint, both built in parallel against the contract below. Every public API or behaviour change is
listed here. Labels as in the [philosophy](../architecture/philosophy.md).

| Request | What | Here |
| --- | --- | --- |
| S-8 (open part) | AppShell slots for the menu's head and foot, a closed state | built: `navHead`, `navFoot`, bindable `navClosed` on AppShell and ScreenApp |
| S-13 | Values in the app's locale and notation: dates, 24-hour time, durations in words | built: ThemeRoot's locale on the translator, ScreenApp `locale` and `notation`, codegen's `duration` |
| S-14 | The findings entry takes an icon | built: `FindingsPage.icon` |
| S-15 | A user shown by name, not by id | built here: `ReadModel.users`, ScreenApp `users`, `usersFrom(client)`; needs Tarol-Language (`users`) and Tarol-Net (`GET /users`) |
| S-16 | A detail headed by what names its record | built here: `ReadModel.title`; needs Tarol-Language (`title`) |

## Decisions of this step

* **The locale comes from ThemeRoot.** The translator in the context (`getMessages()`) carries ThemeRoot's `locale`
  (`Translate.locale`), so every component formats in the app's language without a second context (+30 B on ThemeRoot).
  ScreenApp's `locale` overrides it for values only: ThermoSphere's texts are `en` and its dates `en-GB`. `ChangeHistory`
  and `Calendar` default to it too.
* **A notation is `Intl` options, not a format language.** `Notation` has `date` and `dateTime` (`Intl.DateTimeFormatOptions`:
  `{ dateStyle: 'long', timeStyle: 'short', hourCycle: 'h23' }`) and `duration` (`short`, `long`, `narrow`, `digital`).
  What is not given is what the code did before: `toLocaleDateString` and `toLocaleString`'s fields, now in the app's
  locale. A date is read and written in UTC, so it is the same day everywhere. Formatters are made once per locale and
  options (a list formats every cell with a few).
* **A duration is a TimeSpan.** Tarol-Net's OpenAPI writes a `TimeSpan` as a string with ASP.NET's constant pattern
  `^-?(\d+\.)?\d{2}:\d{2}:\d{2}(\.\d{1,7})?$` and no `format` [verified by reading ThermoSphere's `ui/src/lib/openapi.json`,
  e.g. a stability budget's `used`]; tarol-codegen gives exactly that pattern the shape `duration`. `formatDuration` writes
  its largest unit that is not zero and the next one when that is not zero either, fractions of a second left out; zero is
  "0 min". The units are `Intl.NumberFormat`'s (`style: 'unit'`), so they are the locale's: `short` "1 hr 10 min",
  "2 days 3 hr", "1 Std. 10 Min."; `long` "1 hour, 10 minutes", "1 Stunde, 10 Minuten" (`Intl.ListFormat`); `narrow`
  "1h 10m"; `digital` the backend's text. `Intl.DurationFormat` is not used: Node 22 lacks it and it is not in every
  supported browser; its output differs ("1 hr, 10 min").
* **The findings entry's icon is `findings.icon`** (a snippet), not a key of `icons`: a key could collide with a screen's
  name, and the findings page is configured in one place.
* **Users are named by a resolver.** ScreenApp's `users: (ids, signal) => Promise<ReadonlyMap<string, string>>`; the ids a
  page shows (the members in the read's `users`) go to it in one call (one turn of the event loop), each id once per app;
  the names are kept for the app. `usersFrom(client)` reads `GET /users?id=…`, 50 ids per read. Without `users` nothing is
  read and a user is shown by its id, as before. A user inside a record (a `RecordTable` member) is not named: the
  manifest lists a read's own members only.
* **The heading.** A view's `title` member, formatted as its field is (a reference by name, a user by name), heads the
  detail; when the member is empty, the picker list's name, else the screen's title, as before.
* **The menu.** `navHead` and `navFoot` are snippets that get the closed state (an app shows a smaller badge or initials).
  `navClosed` set (`true` or `false`) adds a toggle at the menu's head: a ghost `Button` named `ui.menu` ("Menu", "Menü")
  whose `aria-expanded` is the state (the disclosure pattern; one text, not "Open menu"/"Close menu", which also kept
  ThemeRoot within 3.6 kB). Closed, the menu is `--t-shell-nav-closed-width` (default 4rem) wide; a link with an icon
  (`.t-nav-icon`) shows only it, its `.t-nav-label` visually hidden (still the link's name); a link without an icon keeps
  its label; a group's heading (`.t-nav-heading`) is hidden the same way and the group is a line; the count sits on the
  findings icon. Below 40rem a closed side menu is its head only, a drawer that opens over the page's top. The open width
  is `--t-shell-nav-width` (default `minmax(10rem, 14rem)`), so a theme sets a width instead of outranking AppShell's grid
  rule. The app owns the state (bind it, keep it in `localStorage`, follow the width); AppShell does not read the viewport.

## Contract with the other repositories

* **Tarol-Language** (`tarol-ui.json` / `screens.ts`, `reads.<request>`): an optional `users: string[]`, the members (a
  list's columns, a view's fields) whose model type is `User`; and on a view an optional `title: string`, a member name of
  the view. Both are read as given; a member that is not in the read's shape is shown by its id or ignored.
* **Tarol-Net**: `GET /users?id=a&id=b` (operationId `tarolUsers`) answers `200 { "items": [{ "id": "...", "name": "..." }] }`
  with the names from the identity provider's claims; an id it can't name is left out (shown as the id). It must accept at
  least 50 repeated `id` values. A refused read (403, 400) leaves the ids unnamed. Recorded as
  [BC-33](../backend/changes.md). [unverified: the endpoint is built in parallel; tested here against a client double]

## Changes (every public API and behaviour change)

* `@clorat/tarol-codegen`
  * `shapes`: a string with ASP.NET's `TimeSpan` pattern (and no other format) is `{ type: 'duration' }` (before: `text`).
    Its client rule `Pattern` stays.
* `@clorat/tarol-design`
  * `Translate.locale`: ThemeRoot's `locale` on the translator in the context (`undefined` without a ThemeRoot).
  * Text `ui.menu` in `en` ("Menu") and `de` ("Menü").
* `@clorat/tarol-components`
  * `formatValue(value, shape, texts, t, name?, format?: ValueFormat)`: `ValueFormat` `{ locale?, notation?, user? }`.
    Numbers, dates and instants are formatted in `format.locale` (the default pages pass the app's; before: the browser's);
    a `duration` in words (`formatDuration`); a `user` by `format.user(id)`, else the id. An invalid date or instant is
    shown as written (before: "Invalid Date").
  * New: `Notation` (`date`, `dateTime`, `duration`), `ValueFormat`, `formatDuration(value, locale?, style?)`,
    `UserResolver`, `usersFrom(client, path = '/users')`.
  * `FieldShape.type` adds `duration` (from tarol-codegen) and `user` (given by the screens to a member in `users`);
    `fieldKind` answers `text` for both.
  * `ReadModel.users` and `ReadModel.title` (Tarol-Language's manifest).
  * `ScreenApp`: `locale` (default: ThemeRoot's), `notation`, `users`, `navHead`, `navFoot`, `navClosed` (bindable).
    `ScreenList`, `ScreenDetail`, `RecordTable` and `Findings` format with the app's locale and notation; `ScreenList` and
    `ScreenDetail` name the users of the read's `users`; `ScreenDetail` is headed by the view's `title` member.
  * `FindingsPage.icon`: the findings entry's icon.
  * `ScreenContext.format` and `ScreenContext.wantUsers` (both optional).
  * `findingText(f, texts, locale?, dateTime?)`: an instant with the app's `dateTime` options (default as before: short
    date and time).
  * `ChangeHistory` and `Calendar`: `locale` defaults to ThemeRoot's (before: the browser's, and `en`).
  * `AppShell`: `navHead`, `navFoot` (`Snippet<[closed: boolean]>`), `navClosed` (bindable), the toggle, the closed state,
    `--t-shell-nav-width` and `--t-shell-nav-closed-width`; the navigation's content is in a `.t-shell-nav-body`, the nav a
    flex column (no visible change without the new props).
  * ScreenApp's navigation: a link's title is in a `.t-nav-label`, a group's heading has the class `.t-nav-heading`.

## What ThermoSphere can drop

[verified by reading `ui/src/App.svelte` and `ui/src/theme.css` at 0.1.0-preview.19]: the `ts-menu-head` and `ts-menu-foot`
`<li>`s in `nav` become `navHead` and `navFoot`; the toggle button and `data-menu-state` on the root become
`bind:navClosed` (the app keeps its own width rule and `localStorage`); the closed rules
(`:root[data-menu-state='closed'] …`, font-size 0, the count's position) and the phone drawer's rules go; the grid rule
`.t-shell.t-shell[data-nav]` becomes `--t-shell-nav-width: 15.5rem; --t-shell-nav-closed-width: 4.25rem`; the findings
symbol drawn by `a[href='#/findings']::before` becomes `findings.icon`; `locale="en-GB"` and a `notation` on ScreenApp
replace nothing hand-written in the generated screens (they had no way to), and `Live`/`Report` may call `formatValue` or
`formatDuration`. What stays the app's: its badge, its user and sign-out, its colours and sizes.

## Bundle sizes **[verified]**

Measured with the packages' own `size` scripts (Vite + Svelte compiler, production, tarol-design and Svelte external),
2026-12-08:

| Entry | Before (main, 0.1.0-preview.20) | S-13 to S-16 | With S-8 | Budget |
| --- | --- | --- | --- | --- |
| tarol-design `ThemeRoot` (with Toaster, messages de+en) | 3.55 kB gzip | 3.58 kB | 3.59 kB | 3.6 kB (unchanged) |
| tarol-components `AppShell` | 1.90 kB gzip | 1.90 kB | 2.65 kB | 2 → **2.75 kB** (SV-43, proposed) |
| tarol-components `ScreenApp` | 24.05 kB gzip, 20.5 kB brotli | 25.18 / 21.48 kB | 25.92 / 22.04 kB | 24.5 / 21 → **26.5 / 22.5 kB** (SV-43, proposed) |
| tarol-components `CommandForm` | 7.29 kB gzip | | 7.35 kB | 7.5 kB (unchanged) |

Tried first: the toggle as tarol-design's `Button` (external) instead of a styled `<button>` of its own; the CSS comments
of the new rules moved into the component's doc comment (Svelte keeps CSS comments in the bundle); one phone rule for
both grid rules; one formatter cache for dates and numbers; one text `ui.menu` instead of two (ThemeRoot 3,603 B → within
3.6 kB; the cache did not change the size). The rest is the features: S-13 to S-16 (formatters, durations, the users'
batch and cache, the heading, the findings icon) +1.13 kB gzip on ScreenApp; S-8 (slots, toggle, closed and drawer
rules) +0.74 kB on ScreenApp, +0.75 kB on AppShell alone. Not chosen: a separate component for the closed menu (an app
that closes the menu would load both).

## Tests **[verified]**

* tarol-codegen: a `TimeSpan` (and a nullable one) is `duration`, a string with another pattern stays `text`.
  60 passed, 2 skipped.
* tarol-design: the translator's `locale` is ThemeRoot's, `undefined` without one (fails on the code before: `none`
  instead of `de`). 42 passed.
* tarol-components, unit (`test/screens.test.ts`): numbers, dates and instants in a given locale; a written-out date,
  24-hour time from the notation; `formatDuration` (two units, seconds, zero, negative, `de`, `long`, `narrow`, another
  form); `digital`; a finding's instant in the notation; a user by name, an unknown one by id, a list of users; `fieldKind`
  of `user` and `duration`.
* tarol-components, in Chromium with axe (`test/thermosphere.test.ts` over `fixtures/Deviations.svelte`): a list in
  ThemeRoot's `de` (instant, "7.12.2026", "1 Std. 10 Min."); ScreenApp's `en-GB` with a notation ("7 December 2026 at
  13:05", "1 hour, 10 minutes", "2 days, 3 hours"); the page's users named in one call with distinct ids, an unknown one
  by id, the detail names them without another call; `usersFrom` reads 50 ids at a time; no `/users` read without a
  resolver; a detail headed by its `title` member, by the screen's title when it is empty; the findings entry's icon; the
  menu's head and foot, no toggle without `navClosed`; closing to icons (narrower, links keep their names, labels hidden,
  axe passes) and opening again; on a 375 px viewport the closed menu is its head only and opens as a drawer. 163 passed
  (was 148).
* All packages: tarol-admin 7, tarol-client 61 (8 skipped), tarol-codegen 60 (2 skipped), tarol-components 163,
  tarol-design 42, tarol-oidc 36 (5 skipped), tarol-svelte 76.

## Skill evaluation checklist

| Skill | Task | Expected API | Mistake to avoid |
| --- | --- | --- | --- |
| tarol-screens | "Show dates as 7 December 2026 and times in 24-hour format" | `locale="en-GB" notation={{ date: { dateStyle: 'long' }, dateTime: { …, hourCycle: 'h23' } }}` on ScreenApp | `cells`/`values` overrides with `toLocaleString()` |
| tarol-screens | "Show who raised a deviation by name" | `users={usersFrom(client)}`; the model types the member `User` | a `values` override that reads names per cell |
| tarol-screens | "Head the quality event's page by its reference" | the view's `title` in the model | a `pages` override that copies ScreenDetail |
| tarol-screens | "A badge at the top of the menu, the user at its foot, a menu closed to symbols" | `navHead`, `navFoot`, `bind:navClosed`, `icons`, `findings.icon` | restyling `.t-shell-*` and `.t-nav-group` from the theme |
| tarol-components | "Narrow the side menu" | `--t-shell-nav-width` | a `.t-shell.t-shell[data-nav]` grid rule |

## Verification

* **[verified]** format check, build, lint (0 warnings), typecheck (every package and app: 0 errors, 0 warnings), every
  package's tests (numbers above), `pnpm size` (budgets of SV-43 as proposed), `pnpm check:packages`, `pnpm api:check`
  (reports of tarol-codegen, tarol-design, tarol-components regenerated with `pnpm api:update`), `eng:test`.
* `apps/screens` regenerated its rentals client: the settings' `overdueAfter` and `damageWindow` are `TimeSpan`s, now
  `duration` (their form still edits them as text); the docs app's `props.json` lists AppShell's new props.
* `pnpm verify` ran step by step; its `pnpm test` can't launch here (the lockfile's Playwright wants Chromium build 1255,
  which the container lacks and can't download), so each package's tests ran with its own config over the container's
  build instead (numbers above).
* The browser tests ran with the container's pre-installed Chromium (build 1243; the lockfile's Playwright wants 1255): a
  local config under `node_modules`, nothing committed, as in the steps before.
* **[unverified]** The visual baselines: no catalogue page shows the new props, so no baseline changes; AppShell's and
  ScreenApp's default markup gained a wrapper (`.t-shell-nav-body`) and spans (`.t-nav-label`) with the same layout. The
  CI container's visual run confirms it.
* **[unverified]** `GET /users` against Tarol-Net and the manifest's `users` and `title` from Tarol-Language: built in
  parallel to the contract above.
* **[unverified]** ThermoSphere's portal on these packages (its own step after a release).
