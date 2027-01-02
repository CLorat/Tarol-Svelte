---
name: tarol-screens
description: >-
  Use when an app should show a Tarol model's screens, navigation and command forms without writing each screen. Covers
  ScreenApp (hash router, navigation by role, default list, detail and forms), its overrides (screens, pages, cells, values,
  asides, inputs, routes, navGroups, findings), its locale, notation, users (usersFrom) and menu (tabs, navFold, navHead, navFoot,
  navClosed), ScreenActions, CommandForm, ReferenceField, RecordFields, RecordTable, Findings, tarol-codegen's `shapes` and Tarol-Language's `screens.ts`. Do not
  hand-write routes, columns or form fields the model already has, and do not decompile or web-search the packages.
---

# Screens from the model

## Rules

* Inputs are generated, never written: `app` from Tarol-Language's `screens.ts` (screens, reads, pickers, hints,
  errorFields, `navigation(roles)`, `actions(screen, roles)`), `requests`, `rules` and `shapes` from tarol-codegen's
  module, `en`/`de` from Tarol-Language's `messages.ts`.
* Put the model's texts in `ThemeRoot` **before** the components' (`messages={[en, uiEn]}`): error codes
  (`Rental.BikeOut`) and enum labels are translated through it. Also pass them as `texts` (labels).
* `setTarol(client)` above `ScreenApp`. `ScreenList`, `ScreenDetail`, `CommandForm` and `ReferenceField` need a
  `ScreenApp` above them.
* Routing is by hash: `#/rentals`, `#/rentals/<id>`. Links between records come from the model (`href`), never by hand.
* Roles only show and hide screens and buttons; the server decides every read and change.
* Override by name, flat keys: `'<request>.<field>'` or `'<field>'` for `cells`, `values`, `inputs`; `<request>` for
  `pages` and `asides`; the screen's name for `screens`; a route pattern for `routes` (matched first).

## Example

```svelte
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { ScreenApp } from '@clorat/tarol-components';
  import { en as uiEn, ThemeRoot } from '@clorat/tarol-design';
  import { setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { requests, rules, shapes } from './lib/api.js'; // tarol-codegen
  import { en } from './lib/tarol/messages.js'; // Tarol-Language
  import { app } from './lib/tarol/screens.js'; // Tarol-Language

  const props: { client: TarolClient; roles: readonly string[] } = $props();
  setTarol(untrack(() => props.client));
</script>

{#snippet state(row: Readonly<Record<string, unknown>>)}<strong>{String(row['state'])}</strong>{/snippet}
{#snippet map(params: Readonly<Record<string, string>>)}<h1>Map of {params['station']}</h1>{/snippet}

<ThemeRoot messages={[en, uiEn]}>
  <ScreenApp
    {app}
    api={{ requests, rules, shapes }}
    roles={props.roles}
    texts={en}
    title="Rentals"
    navLabel="Screens"
    cells={{ 'myRentals.state': state }}
    routes={{ '/map/:station': map }}
  />
</ThemeRoot>
```

What the defaults do:

* **List** per list read: the model's columns but the `hidden` ones (still in `row`, readable by whoever reads the list) and labels (`field.<Aggregate>.<column>`), enum labels, enum and boolean
  filters as chips, a search box for a list with `search name, key` in the model (sent as `q`; its placeholder names the columns), sortable columns from the list's `sort`, the first column links to the detail, a reference column (or the
  copied name standing for it) links to the referenced detail. Creating commands of the screen are buttons opening
  `CommandForm` in a `Dialog`; after success the app opens the new record.
* **Detail** per view (`/route/:id`; a per-tenant aggregate's view at the screen's route): every field, references as
  links by name, a record or a list of records as a table (`field.<Record>.<member>` headers, references inside linked by
  name), the screen's changing commands in an "Actions" menu, those the view's `state` allows (an action's
  `states`); each form starts from the view and sends its version. `command.<Command>.help` stands above the form.
  A command on a list of records' rows (`rowActions`) is a button on each row whose `when` member is true, its form
  filled from the row. It sends the version of the row it was opened on: after another person's change it is refused, the
  page reads the newer row, and the command is opened again there.
  A view's `related` lists (`related Sensors by linkedAssets` in the model) follow the fields: the list filtered by this
  record, headed `related.<View>.<List>`, for the roles `app.may` allows, without the column it is fixed by.
* **Tabs** of a list (`tab "unlinked" Sensors where openLink = false` → the read's `tabs`): "All" and each tab; a tab sends
  its fixed `query` and hides those chips. `#/sensors?tab=unlinked` opens the list on a tab (an unknown key: "All").
* **Figures** (a screen's `figures`: `{ key, label, request, query?, by?, tab? }`): above the list at the screen's route, or
  alone on a screen without reads. Each is the backend's `total` of the list with `query` fixed, and with `by` the rows per
  value of that filter (`facets`, the list's `shapes.reads.<list>.facets`); a referenced value is named by its picker, an
  enum by `enum.<Enum>.<value>`. It links to the list on its `tab`. Never count rows of a page in the browser: past 200
  rows the figure is wrong. Standalone: `<Figures figures={…} />` inside a ScreenApp.
* **Navigation**: the screens the roles may open, grouped by the model's groups; a group's heading is `nav.<group>`.
  `navHead` and `navFoot` (snippets taking `closed`) are the menu's head and foot; `bind:navClosed` (start it `false`)
  adds a toggle that closes the menu to its `icons`. On a phone a menu button opens it full screen, with `actions` in it;
  `navPosition="bottom"` makes it a bar at the bottom instead. A screen's model `icon "server"` (`screens[].icon`)
  renders through one `icon` snippet that takes the name; an `icons` entry for the screen wins.
  A screen the model puts under another one (`navigation under ProcessesScreen`) has no entry: it is a tab above that
  screen's pages. `navFold` folds the groups of a long menu; the group of the page shown is open.
* **A page of the app in the menu**: declare it in the model (`screen MapScreen implemented in code { route "/map" … }`), then
  render it with `routes={{ '/map': map, '/map/:id': region }}` or `screens={{ MapScreen: map }}`; entry, tab, icon, text and
  roles come from the model. `nav` and `navGroups` are for entries no model knows.
* **Pages on a second screen**: `windows={PageWindows}` (tarol-components) gives every page a button that opens it in a browser
  window of its own. Links there lead the app's window; put `data-t-stay` on the links that change the page itself (a diagram's
  sites). The page is created anew in its window. A page with a part in a window (`Undock`, `UndockTabs`) is kept while the app
  goes on. `?tab=` is ScreenApp's (another value makes the page anew): give a page's own tabs another name in the address.
* **Values**: numbers, dates, instants and durations (a `TimeSpan`: "1 hr 10 min") in ThemeRoot's `locale`, or
  ScreenApp's `locale` (`en-GB`); `notation={{ date: { dateStyle: 'long' }, dateTime: { dateStyle: 'long', timeStyle:
  'short', hourCycle: 'h23' }, duration: 'short' }}` (or `long`, `narrow`, `digital`, or the app's own unit texts
  `{ day: 'd', hour: 'h', minute: 'min', second: 's' }` for "1 h 10 min"). A member the model types `User`
  (the read's `users`) shows the person's name with `users={usersFrom(client)}` (Tarol-Net's `GET /users`, one call per
  page), else the id. A detail's heading is its view's `title` member (else the picker's name, else the screen's title). A reference shows by
  its picker's label; a label that is itself a reference (`labelRef`) shows by that aggregate's picker, one step deep.
* **Findings** (`findings={{ route: '/findings', title, count: { code: [...] } }}`): a page of `GET /findings` with each
  finding's severity, its message `finding.<code>` with its values and a link to its item, read again every 15 s; the
  navigation entry (`icon`: a snippet) shows the backend's total for `count` (default: the errors). `extra`: findings the
  app computes, merged and counted. `live: '<app>.findings-changed'` (Tarol-Net `e.FindingsChanged()`, a push connection in
  `setTarol`) re-reads both on each message; keep `refresh`, findings only the clock changes send none.
* **Form** per command, from `shapes.changes.<request>`: an input per field kind (a reference is a `Combobox` over the
  aggregate's picker list, and asks the server where the model searches that list by the column that names its rows; a record one input per member, a list of records a row per entry), the backend's rules
  checked in the browser. "(required)" stands at what must be filled in, never at a yes/no; an empty optional text is sent as
  `null`. A 400's field error and a code the model maps (`errorFields`) appear at the field; other
  refusals above the button; a warning offers "Confirm".
* **Formatted text** (a field of the shape `formatted`): the form has the editor of `@clorat/tarol-richtext`, the detail its view; write
  neither. The rules come from the model (`texts`); where it says `code`, give them: `rules={{ 'writeGuide.text': rules }}`. What only the
  app knows goes in `richtext={{ search, names, wantNames, href, image, upload, pictures, kinds, styles, problem }}`; without `search` there is no
  "@", without `upload` no picture. See the `tarol-richtext` skill.
* **Plans** (fields of the shapes `plan` and `place`): the form changes the sheets or the place, the detail shows small pictures or the
  piece of the sheet, and one plan with the lists and records that the model puts on it, where who may places them. Give `plans={{ picture, upload }}`
  (`picture(id)`: an address, or a function that fetches the file; called when it is seen);
  the rest is in the model. `on(field)`, everything whose plan a place may be on, only where the model leaves it to code. See the `tarol-plans-edit` skill.

Overrides: `screens` (a whole screen: `(screen) => …`), `pages` (a read's page: `(params)`), `cells` (`(row, column)`),
`values` (a detail field: `(value, field, view)`), `asides` (beside a detail: `(view)`), `inputs` (a form field:
`(form, path, label)`; set `form.values[path]`, call `form.touch(path)`, and put a `FieldConflict` beside the control), `routes` (`(params)`), `nav` (extra `<li>`
entries before the screens), `navGroups` (`{ Landscape: snippet }`: `<li>` entries after a group's screens), `actions` (header), `home` (the route of `#/`), `base` (the hash path the app lives below when the page has a
hash router of its own: `base="/admin"` gives `#/admin/rentals/1`), `ask` (`(command) => command !== 'note'`: every form asks before somebody
leaves it with something unsaved, but for the commands it says `false` of).

A page of one's own (`pages`, `routes`) offers the commands: `<ScreenActions read="systems" />` (create buttons),
`<ScreenActions read="systemDetails" {id} view={detail} />` (the menu; `detail` is its `query`). Labels:
`text(texts, [key], humanize(name))`.

## Common mistakes

| Mistake | What you see |
|---|---|
| Model texts missing from `ThemeRoot` | "Something went wrong." instead of "The bike is out." at the field |
| `cells={{ myRentals: { state } }}` (nested) | the override is ignored: keys are flat (`'myRentals.state'`) |
| No `setTarol` above `ScreenApp` | `tarol-svelte: call setTarol(client) in a parent component first` |
| A record member that is itself a record or a list | the form says "Member: this app has no input for it yet."; provide `inputs` |
| A hand-written findings page with its own timer and message lookup | not needed: `findings` on `ScreenApp`, `extra` for the app's own |
| A short `refresh` (1 s) so an alert shows at once, or `refresh: 0` once `live` is set | `live` for writes; `refresh` stays for clock-only findings |
| `toLocaleString()` in a `cells` override, or restyling `.t-shell-*` for a menu head | the browser's locale; use `notation`, `formatValue(…, ctx.format)`, `navHead`/`navFoot`/`navClosed` |
| Filtering `app.actions` by the record's state, or replacing `columns` in the app | the model says both: `states` come from its commands, `hidden` stands at the column |
| Copying ScreenDetail's id lookup and Dialog into a page of one's own | `ScreenActions` |
| A picker that doesn't find a record behind the first 200 | its list has no `search`, or one without the column that names the row: `search name, …` in the model |
| A `navGroups` entry for a page of the app, with `navFold` | its group folds while its page is shown: declare the page in the model |
| `Undock` around single pages, or `window.open` | `windows={PageWindows}` |
| Hiding a screen to protect data | hiding is cosmetic; the server's access rules decide |

## Notes

* No reflection, no `eval`, no runtime dependency beyond Svelte; everything is data plus components.
* Sizes (gzip, without Svelte and tarol-design): `ScreenApp` ~35 KB, `CommandForm` ~7 KB. A model's data adds a few KB.
* Use the plain components (`ListScreen`, `DetailLayout`, `ChangeForm`, `FormField`) for a screen that is nothing like
  the defaults, and render it through `screens` or `pages`.
