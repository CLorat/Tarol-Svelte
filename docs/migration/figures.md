# Step 25: figures without rows, and a list's tab in the route (Tarol Atlas 47, 48)

Tarol Atlas's overview reads one page of up to 200 rows of about 25 lists only to count them (open sites per category,
requirements in force per source, active processes per kind, policies in force, drafts, open objectives), so past 200 rows
its figures are wrong **[verified by reading]** (Atlas `ui/src/lib/overview.ts`: `overview()` filters the page it was given).
Atlas filed suggestion 47 ("a list's facet counts") and 48 ("a link to a list's tab").

The backend part is Tarol-Net's facet counts (BC-35; Tarol-Net `docs/migration/queries.md` §28 on the branch
`claude/list-facets`, not merged): `?facets=state,categories` on a generated list counts every row of the filters and the
caller's list scope per value of the list's own enum, `bool?` and `Guid?` filters (an id or enum array per element), and the
page adds `facets` and `facetsCapped`. The manifest part (`figures` on a screen) is Tarol-Language's ([§4](#4-what-tarol-language-writes));
the components read it as described here.

## 1. What changed

| Package | Change |
|---|---|
| `@clorat/tarol-client` | `Page<T, F = Facets>` gains `facets?: Partial<F>` and `facetsCapped?: (keyof F)[]`; `FacetCount<V>` and `Facets` are exported. Types only. |
| `@clorat/tarol-codegen` | A list whose document has the facets gets `<List>Facets` (each value typed as its filter, plus `null`) and reads `Page<Row, <List>Facets>`; its query type takes `facets` as an array of the facet names. `shapes.reads.<list>.facets` names them, and `facets` is no longer one of the list's `filters` (ListScreen would have offered it as a chip). A list without facets generates as before. |
| `@clorat/tarol-components` | `Figures` (needs a ScreenApp): per figure one read of the list with its fixed values, `count: true`, `limit: 1` and, with `by`, `facets: [by]`; the total links to the list (on its tab), the values are named as the list names them (an enum's `enum.<Enum>.<value>`, a reference by its picker, `null` as `ui.figureNone`), `facetsCapped` adds `ui.figureMore`, a failed read shows the error's text. `ScreenModel.figures` / `FigureModel`; `ReadShape.facets`. ScreenApp shows a screen's figures alone (a screen without reads) or above the list at the screen's route. **The route's tab:** `#/sites?tab=open` opens the list on that tab (an unknown key: "All"); `hashPath` leaves the query part out; `hashQuery`, `listRoute`, `figureQuery` are exported. |
| `@clorat/tarol-design` | Two texts, `ui.figureNone` ("None" / "Ohne") and `ui.figureMore` ("and more" / "und weitere"). |

Behaviour changes: `hashPath('#/sites?tab=open')` is `/sites` (it was `/sites?tab=open`, which matched no route); ScreenApp
keys its page by the path and the tab, so a link to another tab of the same list opens it.

## 2. Measurements **[verified]**

| Bundle | Before | After | Budget |
|---|---:|---:|---|
| tarol-client core (gzip) | 2.43 kB | unchanged (types only) | 3 kB |
| tarol-components `ScreenApp` (gzip / brotli) | 29.44 / 24.78 kB | **30.94 / 25.95 kB** | 31.5 / 26.5 kB (raised, SV-45) |
| tarol-components `ListScreen` (gzip) | 8.96 kB | 8.96 kB | 9 kB |
| tarol-design `ThemeRoot` with de + en (gzip) | 3.62 kB | 3.68 kB | 3.7 kB |

`Figures` adds about 1.5 kB to ScreenApp: the component and its CSS (one read per figure, the reference names, the counts in
the app's locale). A first version with four texts put ThemeRoot 3 B over its budget; the failed figure now shows the error's
own text as `QueryState` does and the section's name is the screen's title, so two texts remain. Lazy-loading `Figures` was
tried and dropped: the split also moved shared modules into a chunk the measurement leaves out, so the number would have
understated what an app loads.

## 3. Tests

| Package | Tests | What |
|---|---:|---|
| tarol-codegen | +4 | the facets parameter and `Page<SitesRow, SitesFacets>`; `facets` out of a list's `filters` in `shapes` and its names there; a list without facets unchanged; a start page compiles against the generated client, typed down to the enum, and a facet the list does not have is a type error |
| tarol-components | +8 (`figures.test.ts`, Chromium, axe) | counts past 200 rows with one row read per figure (the exact queries); values named by picker, enum text and `None`; a figure links to its list on its tab and the list opens on it; an unknown tab is "All"; a failed figure shows its error while the others still count; the helpers |

Counts: tarol-codegen 64 passed (2 skipped as before), tarol-components 191 passed, tarol-design 42, tarol-client 61 (8
skipped as before). The browser tests ran on this container's Chromium through a local, uncommitted Vitest config (the
lockfile's Playwright expects a Chromium build that is not installed here).

The catalogue has a `Figures` page (`apps/docs/src/catalogue/examples/Figures.svelte`): a start page of three figures over
the demo auctions, whose in-memory client now filters by `settled` and `seller` and answers `facets`. The catalogue e2e
(render, axe, CLS) passes on it in both themes **[verified]**; its visual baselines were made in the CI image (`mcr.microsoft.com/playwright:v1.65.1-noble`, the docs served from the
host), which reproduced the committed Findings baselines exactly **[verified]** (SV-12).
`hashPath` cuts the query at the first `?` by position instead of `/\?.*$/`, which CodeQL flagged as slow on a hash of many
`?` (js/polynomial-redos); the same result, its tests unchanged.

Red on purpose **[verified]**, each switched off on its own:

| Switched off | Failing |
|---|---|
| codegen: `facets` excluded from the filters | `keeps facets out of a list's filters …` (only after the check was tightened: the first version's pattern stopped at a nested brace and passed) |
| codegen: the facets type parameter | `types the facets parameter …`, `compiles: a start page …` |
| codegen: the facet names in `shapes` | `keeps facets out …` |
| components: the facet left out of the figure's query | 3 tests (`counts each figure …`, `names the values …`, `asks the backend …`) |
| components: the route's tab ignored by the list | `links a figure to its list on its tab …` |
| components: references not named by the picker | `names the values …` |
| components: the page's rows counted instead of `total` | 3 tests |

## 4. What Tarol-Language writes

Built on Tarol-Language's branch `claude/list-facets` (its `docs/language.md` §10, test `figures.test.ts`), not merged:

```
screen OverviewScreen {
  route "/overview"
  title en "Overview" de "Übersicht"
  figures {
    count Sites where state = Open by categories as openSites en "Open sites" de "Standorte in Betrieb"
    count Teams as teams en "Teams"
  }
}
```

```ts
figures: [
  { key: 'open-sites', label: 'figure.OverviewScreen.open-sites', request: 'sites', query: { state: 'Open' }, by: 'categories', tab: 'open' },
  { key: 'teams', label: 'figure.OverviewScreen.teams', request: 'teams' },
]
```

`where` is written and checked as a tab's (`=`, `and`); `by` must be a filter of an enum, a state, a `Bool`, a reference or a
list of them; the name is unique per screen; `tab` is the tab of the first screen showing the list that fixes the same values
(so `listRoute` finds it there). A screen of figures alone has no reads, and its roles are those that may read a figure's
list. The rentals example's station screen shows two figures; `apps/screens` here still holds the rentals files of before
(they are copied from Tarol-Language's generated output when it is released).

## 4a. An enum's values by its texts (Tarol Atlas 56)

`count BusinessProcesses where state = Active by kind` showed `ValueCreating 6` instead of the enum's text. tarol-codegen
writes a query parameter's enum inline (`{ type: 'enum', values: [...] }`): Tarol-Net's OpenAPI gives a filter an inline
schema, so the enum has no name there, while the row's field is the named enum (`{ type: 'enum', enum: 'ProcessKind' }`).
`Figures` now names a value through the row field of the same name when the filter's enum has none, as `ScreenList`
already names a filter's choices; a referenced record and a named enum are unchanged. The component test's fixture now
writes the filter as tarol-codegen does; with it the test fails without the change (`In operation` shown as `Open`)
**[verified]**. tarol-codegen is unchanged: the filter keeps the values the backend accepts.

## 5. Skill evaluation checklist

| Skill | Task | Expected | Mistakes to avoid |
|---|---|---|---|
| `tarol-screens` | a start page with open sites per category | the screen's `figures` (`by: 'categories'`, `tab: 'open'`), or `<Figures>` inside ScreenApp | counting `list(…).items` in the browser |
| `tarol-screens` | a link that opens the "open" tab | `#/sites?tab=open` | a route per tab |
| `tarol-client` | count per state without rows | `read<Page<Row>>(path, { query: { facets: ['state'], limit: 1 } })`, `page.facets.state` | paging through `next` to count |

## 6. Not done

* The docs app has no `Figures` page: it needs a ScreenApp with a model around it; the component tests cover it.
* No e2e scenario: the rentals host has no facets until Tarol-Net's branch is merged and released.
