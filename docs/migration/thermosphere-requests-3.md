# ThermoSphere's requests, round 3 (S-17 to S-19)

ThermoSphere's upgrade to 0.1.0-preview.21 (CLorat/Thermosphere, `ui/`) used the round 2 features and found three things
the components still lack; S-19 needs Tarol-Language's manifest too. The requests are in Tarol-Language's `docs/framework-changes.md` (S-17 to S-19). Every public
API or behaviour change is listed here. Labels as in the [philosophy](../architecture/philosophy.md).

| Request | What | Here |
| --- | --- | --- |
| S-17 | SearchBox's `describe` adds to a hit's title, as its documentation says | built: the title stays, `describe`'s text follows it, muted |
| S-18 | A duration in the design's notation, "1 h 10 min" | built: `Notation.duration` takes `DurationUnits` |
| S-19 | A reference to a record whose picker label is itself a reference shows by name, not by id | built: `pickers.<A>.labelRef`; needs Tarol-Language's manifest (D-57) |

## Decisions of this step

* **`describe` adds, never replaces.** Its documentation said "next to a hit's title"; the code put its text in the title's
  place, so ThermoSphere's hits read only "Asset" [verified: ThermoSphere's screenshots of 2026-12-10]. Now the option's
  label is the title (what the input shows once a hit is chosen) and `describe`'s text follows it in the list as
  `.t-hit-kind`, " · " and the text, in the muted colour the snippet already uses (no new colour pair, so the contrast
  checks hold). An app that wants another order writes its own list with `highlight`.
* **A duration's units can be the app's own.** The `short` style is the locale's: "1 hr 10 mins" in en-GB, "1 hr 10 min"
  in en-US [verified in Chromium 1243: `Intl.NumberFormat` `unitDisplay: 'short'`], and a design that writes "3 min" and
  "1 h 10 min" has no style for it (`narrow` is "1h 10m" in English and "1h 10 Min." in German). `DurationUnits`
  (`day`, `hour`, `minute`, `second`, one text each) writes the number in the locale, a space and the text, the same for
  one and many: it is meant for abbreviations. A notation is per locale already (ScreenApp's `notation`), so is each text.
  A function was not chosen: the two-largest-units rule and the sign would be the app's to repeat.

* **A label that is a reference is named one step deep.** Tarol-Language (D-57) labels a picker by its aggregate's view
  `title` when the picker list has that member as a column, and writes `labelRef: '<Aggregate>'` when the member is a
  reference: ThermoSphere's quality event is named by its goods, the goods by their reference ("DN-1001"). `referenceNames`
  reads the `labelRef` aggregate's picker list too (once per page, as every picker list) and names the record through it;
  `ReferenceField`'s options and a detail's fallback heading do the same (the field reads the second picker list itself, so CommandForm stays within its 7.5 kB: 7.44 kB gzipped, measured). One step only, so a chain of labels can't loop;
  when the referenced row is not on the first page (200 rows) or has no picker, the record shows by its own id, as before
  [verified: test/thermosphere.test.ts]. Without `labelRef` nothing changes.

## Contract with Tarol-Language

* `pickers.<Aggregate> = { list, label, labelRef? }`; `labelRef` is the plain aggregate name, as `reads.*.references` uses
  it (Tarol-Language D-57, on its branch `claude/exciting-rubin-0n6b5x`).

## Public API and behaviour changes

* `@clorat/tarol-components`
  * Changed: `SearchBox` shows `describe(hit)` after the hit's title instead of in its place; the option's label (and
    the input's text once chosen) is always the title (S-17).
  * New: `DurationUnits`; `Notation.duration` and `formatDuration`'s `style` take it (S-18).
  * New: `ScreenAppModel.pickers[…].labelRef`: references named through a label that is itself a reference, in lists,
    details and reference fields (S-19).

## Evaluation checklist for the skills

* tarol-components: a search box with the type's name → `describe={(hit) => t('type.' + hit.type)}`, and the title still
  shows; not a `describe` that repeats `hit.title`.
* tarol-screens: "durations as 1 h 10 min" → `notation={{ duration: { day: 'd', hour: 'h', minute: 'min', second: 's' } }}`,
  per locale; not a theme rule or a hand-written formatter.
