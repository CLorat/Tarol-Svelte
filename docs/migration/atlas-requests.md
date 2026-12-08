# Tarol Atlas's requests (round 2)

Tarol Atlas (CLorat/Tarol-Atlas, `catalogue/ui`) wrote around what the default screens could not do; its requests are in
its `docs/upstream-suggestions.md`, section "Tarol-Svelte". This step builds those still open in 0.1.0-preview.19. Every
public API or behaviour change is listed here. Labels as in the [philosophy](../architecture/philosophy.md). Each item
was reproduced by a test that failed before the change (named per item; the failure was proven once by running the test
on the code before).

| Request | What | Here |
| --- | --- | --- |
| 15 | Two related lists of one list break a detail page | built |

## 15: two related lists of one list

**Finding confirmed.** ScreenDetail keyed its related lists by `request`; a view listing one list twice (`related Links
by source`, `related Links by target`) has two entries with that key, Svelte throws `each_key_duplicate` and the page
shows nothing.

**Change.** The related lists are keyed by `request` and `column`.

**[verified]** `tarol-components/test/records.test.ts`, "shows two related lists of one list, each by its own column": the
fixture's trailer lists its probes by `trailer` and by `home`; each region shows its own rows and the list is read with
`home=["t1"]`. Before the change every detail test of the file failed with `each_key_duplicate`.
