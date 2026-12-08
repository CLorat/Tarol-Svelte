# Tarol Atlas's requests (round 2)

Tarol Atlas (CLorat/Tarol-Atlas, `catalogue/ui`) wrote around what the default screens could not do; its requests are in
its `docs/upstream-suggestions.md`, section "Tarol-Svelte". This step builds those still open in 0.1.0-preview.19. Every
public API or behaviour change is listed here. Labels as in the [philosophy](../architecture/philosophy.md). Each item
was reproduced by a test that failed before the change (named per item; the failure was proven once by running the test
on the code before).

| Request | What | Here |
| --- | --- | --- |
| 15 | Two related lists of one list break a detail page | built |
| 19 | A related list shows every column of its list | built for the fixed column; derived filter columns: see below |

## 15: two related lists of one list

**Finding confirmed.** ScreenDetail keyed its related lists by `request`; a view listing one list twice (`related Links
by source`, `related Links by target`) has two entries with that key, Svelte throws `each_key_duplicate` and the page
shows nothing.

**Change.** The related lists are keyed by `request` and `column`.

**[verified]** `tarol-components/test/records.test.ts`, "shows two related lists of one list, each by its own column": the
fixture's trailer lists its probes by `trailer` and by `home`; each region shows its own rows and the list is read with
`home=["t1"]`. Before the change every detail test of the file failed with `each_key_duplicate`.

## 19: a related list's columns

**Finding confirmed.** A related list (`ScreenList` with `fixed`) showed every column of its list, also the one the page
fixes: on a framework's page each component row said "Uses frameworks: PostgreSQL".

**Change.** `ScreenList` with `fixed` leaves out each fixed column and each column copied through it (`copies`: a
`system.name` when `system` is fixed); the first remaining column links to the row's detail. Its own page (no `fixed`)
shows every column as before.

**Derived filter columns: not done.** The manifest cannot tell them: `ReadModel.columns` lists the visible columns and
`shapes` the filters, and a column that is also a filter is often one a person wants to see (`state`). In Atlas's case the
derived column (`usesFrameworks`) is the one the related list is fixed by, so it is left out now. A list that shows a
derived column only to filter by it should leave it out of its `columns` in the model (a Tarol-Language question, as the
request says). A record column in a list cell stays inline text (`Framework: PostgreSQL; Major: 16`).

**[verified]** `records.test.ts`, "leaves out the column a related list is fixed by": the list by `trailer` has no "On
trailer" header and the list by `home` no "Home" header; the probes' own page has both. It failed on the code before
(the header was there).
