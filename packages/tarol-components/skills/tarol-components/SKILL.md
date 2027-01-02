---
name: tarol-components
description: >-
  Use when building a Tarol app's screens from default components: a table of a backend list or of rows in memory, a
  list page with filters, search and CSV, loading/empty/error states, a form bound to a backend change, the page shell,
  or a calendar. Covers DataTable, Column, ListScreen, ListQuery, listRows, toCsv, QueryState, ChangeForm, FormField, AskBeforeLeaving, mayLeave, AppShell and Calendar
  from @clorat/tarol-components. Do not render large lists with a plain {#each}, fake a List, write your own CSV,
  loading/error branches or calendar grid, or map server field errors by hand.
---

# tarol-components

## Rules

1. The components need `setTarol(...)` (from `@clorat/tarol-svelte`) and a `ThemeRoot` (from `@clorat/tarol-design`)
   above them, plus `import '@clorat/tarol-design/tokens.css'` once.
2. `DataTable` takes `list` (a `list(...)` result) **or** `rows` (an array the app computed), `columns`, `rowKey`, a
   `caption` (accessible name) and a `cell` snippet (default: the column's `text(row)`). Over a list a column's
   `sort: { value, direction, reverse? }` names the backend's `sort` member (`reverse`: the member of the other direction,
   for a second click); `bind:sort` to a `$state` the list's request reads;
   paging is "load more". Over rows a column's `sortBy(row)` sorts in the browser (`sortFirst`, a second click
   reverses; `bind:sort` is the column key, `bind:sortDirection`). Above 200 rows only visible rows render. `filter`
   narrows the shown rows in the browser; paging stays the list's. `wrap: true` lets a column's text break.
2a. A list page: `<ListScreen title {rows} {columns} {filters} rowKey csv="systems" bind:chosen>`: "n of m", a chip
   per filter opening "All" and its values with their row counts (`ListFilter`: `key`, `label`, `values(row)`), a
   search over the columns' `text`, sorting, and "Download CSV" of exactly the rows shown (formula guard, UTF-8 BOM).
   With `list` instead of `rows` the backend filters: give `options`, read `chosen[key]` (null = all) in the list's
   query. If that query takes a part of a text (`[Contains]` in Tarol-Net), `searchIn={['Name', 'Key']}` (labels) shows the search:
   `bind:search`, and `q: search.trim() || undefined` in the query; it changes once the typing pauses. `toCsv(columns, rows)` for your own.
   `tabs` (the read's `ListTabModel`s) and `bind:tab`: over rows a tab keeps the rows its filter of that key has the
   value for; over a `list` put the tab's `query` into yours. A tab hides the chips it fixes.
   `multiple: true` on a `ListFilter`: checkboxes, `chosen[key]` is an array, a row with any value is kept (OR within,
   AND across). The query bar: `{#snippet bar()}<ListQuery filters={filters.map((f) => ({ ...f, choices:
   filterChoices(rows, f) }))} bind:chosen bind:search />{/snippet}`, then `query={bar}` and `bind:search` on ListScreen
   (`kind:db,file-share c:high erp`). `listRows(rows, columns, filters, { chosen, search, tab }, tabs)` is ListScreen's
   rule, to keep the same rows elsewhere.
3. Wrap reads in `QueryState state={…}`: it shows skeletons for the first read, the empty text, the violation's message
   with a retry and its reference (the request id a user can quote), and a stale note while the list catches up with
   your own write.
4. Forms: `const form = changeForm(...)`, then `<ChangeForm {form} submitLabel>` with `<FormField {form} path label
   rules>` per field. `path` is the backend's field path (`reserve`, `lines[1].quantity`); pass the field's `rules` so
   messages show the bounds, else they come from the server's 400. Coded refusals (403, 409) appear above the submit
   button with their reference and `reasons`; a warning (TN-37) gets a Confirm button. `type`: text, number, email,
   password, tel, url, `checkbox` (boolean), `select`/`radio` with `options={[{ value, label }]}` (an enum member, `null`
   until chosen; `placeholder` for a select; without `required` a select can go back to `null`), `date` (`YYYY-MM-DD`) and `time` (`HH:mm`), both `null` when empty. A row of
   a list is a path too: `path="windows[{i}].to"` gets the server's `windows[3].to` error.
   With `changeForm(…, { from: () => view.value })`, a field changed on the server while being edited shows "Use the
   new value" / "Keep mine"; until that is decided a save is refused. An input of your own needs the same: put
   `<FieldConflict {form} path text={(theirs: string[]) => theirs.join(', ')} />` beside the control, both in one element.
4a. Who leaves the page or closes the dialog with something unsaved in a `ChangeForm` is asked first, at a link, back, Escape, the cross and
   a closed tab, whatever the router: write no `beforeunload` and no guard. `ask={false}` for a form nobody minds losing. For anything
   else that would be lost put `<AskBeforeLeaving when={() => note !== saved} />` beside it. Before a way that is no link
   (`goto()`, signing out): `if (await mayLeave()) signOut()`. Another tab of `Tabs` asks as well, unless `keep` names the one that is left.
   A link is asked about before its own `onclick`: what opens something is a button.
5. `AppShell title nav actions` gives the skip link and the landmarks; pages go in its children. Beside the page the menu stays in view and
   scrolls by itself when it is higher than the window: write no `position: sticky` for it. Below 40rem a
   menu button opens `nav`, `actions` and `navFoot` as a full-screen menu that closes on a link or a hash change; do not
   write your own hamburger. `navPosition="bottom"` makes the nav a bottom bar there instead (a `<ul>` of a few links); the page then scrolls in `main`
   (`main.scrollTo`, not `window.scrollTo`). Do not add your own fixed bottom nav. `navHead`/`navFoot` (`(closed)`) and
   `bind:navClosed` (closed to `.t-nav-icon`s; `.t-nav-label` stays the name); widths `--t-shell-nav-width`.
5a. One aggregate's page: `<DetailLayout query={view} title={(a) => a.title}>` with snippets `children(a)`, `meta(a)`,
   `actions(a)`, `aside(a)`; it renders the `h1` and the loading/error states. Do not wrap it in `QueryState` again.
5b. Global search: `<SearchBox label onselect={(hit) => open(hit.type, hit.aggregate)} />`; `types`, `limit`,
   `minLength` (2), `debounce` (150 ms), `snippets` (default `true`), `describe` (text after the title, e.g. the type's
   name; it never replaces the title). Hits are `SearchHit` (`type`, `id`, `aggregate`,
   `title`, `score`, `snippet?`, `highlights?`); the snippet is plain text with UTF-16 ranges: render your own with
   `highlight(snippet, highlights)` → `{ text, mark }[]` as text nodes and `<mark>`.
5c. `DataTable` is a grid with keyboard navigation: at most one widget (link, button) per cell. Focus follows the row
   by `rowKey` through live re-sorts: `rowKey` is the row's id, never its index.
5d. Calendar: `<Calendar label bind:date bind:view entries={(day) => …} tone={(e: E) => 'danger'} locale="de">` with
   `{#snippet entry(e: E)}{e.title}{/snippet}`; days are `YYYY-MM-DD`, `view` is `month` (dots), `week` or `day` (dot and
   text). Enter on a day opens the day view, or calls `onselect(day)`. Pass `today` from the app's time zone. Never give
   a day button an `aria-label` without its visible number (axe `label-content-name-mismatch`).
   Calendar and ListScreen need a ThemeRoot (texts from `en`/`de`).
6. All visible text comes from props (your labels) or the message catalogue; never literal text inside the components.

## Example

```svelte
<script lang="ts">
  import { ChangeForm, FormField } from '@clorat/tarol-components';
  import { changeForm, type Rule } from '@clorat/tarol-svelte';

  const rules: Record<string, readonly Rule[]> = { reserve: [{ rule: 'Range', code: 'Range', min: 1, max: 1000000 }] };
  const form = changeForm(
    (i: { reserve: number | null }) => ({ method: 'POST', path: '/auctions', body: i }),
    { reserve: null },
    { rules, onSuccess: (r) => goto(`/auctions/${(r.value as { id: string }).id}`) },
  );
</script>

<ChangeForm {form} submitLabel="Create auction">
  <FormField {form} path="reserve" label="Reserve" type="number" rules={rules['reserve']} required />
</ChangeForm>
```

## Common mistakes

| Mistake | What happens |
|---|---|
| `{#each auctions.items}` for thousands of rows | every row in the DOM; `DataTable` virtualizes above 200 |
| a fake `List` around computed rows | no paging or revalidation anyway: pass `rows={…}` |
| `list` and `rows` together, or neither | svelte-check: `Type 'never[]' is not assignable to type 'undefined'`, or `… is not assignable to type 'DataTableProps<Row>'` |
| a `sortBy` on a column of a `list` table | ignored: the backend sorts; give `sort: { value, direction }` |
| `sort` held but not read by the list's request | the header changes, the data does not |
| a hand-wired `<input type="checkbox">` for a consent | no server error on it, no `aria-invalid`: use `FormField type="checkbox"` |
| `FormField path="Reserve"` (C# casing) | no error shown: server paths are camelCase (`reserve`) |
| no `rules` on a FormField | the message has no bounds ("The value is out of range.") |
| `getByRole('combobox', { name: 'Framework' })` in tests of a ListScreen | not found: a filter is a chip (`button` named by its label, or "label: value"); click it, then the `menuitemradio` |
| `rows` of a whole list read only to search it, or a timer around `search` | a `list` with `searchIn`; the pause is built in |
| a `ListQuery` and ListScreen not both bound to the same `chosen` and `search` | the bar and the chips disagree |
| `getByRole('cell')` in tests of a DataTable | the cells are `gridcell`s (the table is a grid) |
| ESLint `no-unsafe-*` on `row` in a `cell` snippet (or `e` in a Calendar `entry`) | typescript-eslint cannot infer a generic component's snippet types: write `{#snippet cell(row: AuctionRow, c: Column)}`, `rowKey={(r: AuctionRow) => r.id}`, `{#snippet entry(e: E)}` (svelte-check infers them) |
| `<AskBeforeLeaving when={dirty} />` | svelte-check: a boolean is no function; `when={() => dirty}`, which is called when somebody leaves |
| a form asks although nobody typed | code filled `form.values`: give what is saved with `from` or `form.reset(values)` |
| `changeForm` for a search or a filter | it asks before somebody leaves: bind `chosen` and `search`, or `ask={false}` |
| content below a `QueryState` jumps when the data arrives (CLS) | pass `rows` close to the page size, or reserve a `min-height` |
| a search snippet in `{@html}` | never: it is plain text; use `highlight()` and text nodes |

## Typed lint in an app

typescript-eslint's typed rules read no `.svelte` file, so an app's **own** component is opaque to them: a type from
its `<script module>` is unresolved, a callback's parameter (`onSent={(c) => …}`) is `any` (`no-unsafe-*`). Recipe: put types and pure functions that components share in a
`.ts` module (`import type { Sent } from './sent.js'`), and annotate the parameter: `onSent={(c: Sent) => …}`. The
packages' components are typed (generated `.svelte.d.ts`), so `onselect={(id) => …}` on `MenuButton` needs nothing; their
item and parameter types are exported (`MenuItem`, `TabItem`, `ComboboxOption`, `FieldControl`, `QueryStateSource`,
`SearchHit`, `Column`, `ListFilter`), props through `ComponentProps<typeof X>` from `svelte`. Never switch the rules off.

## Notes

Built only from public primitives of `@clorat/tarol-design`; replace any component by composing the same primitives.
A change history: `ChangeHistory` over `changeHistory(…)`, see the `tarol-change-history` skill.
