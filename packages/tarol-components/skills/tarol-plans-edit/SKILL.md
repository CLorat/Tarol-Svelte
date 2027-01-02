---
name: tarol-plans-edit
description: >-
  Use when people change a plan in a Tarol app: place, move or take off something on a floor plan or drawing, upload the
  sheets of a plan, give one a new drawing, or when the server's PlanSheets and PlaceOnPlan (Tarol.Plans) come into
  PlanView. Covers PlanPlacing, PlanView's onplace, PlanSheetsField, sheetsOf, placeOn, ScreenApp's plans. Do not write a
  drag and drop of pins, an upload for drawings, or a conversion of your own.
---

# tarol-plans-edit

Showing a plan: skill `tarol-plans`. All of this comes from `@clorat/tarol-components/plans`.

## Rules

1. **The server's form and the view's are two.** A client generated from Tarol.Plans has `PlanSheets` and `PlaceOnPlan` from
   here, with ids of files. `sheetsOf(plan, (id) => address)` makes the `sheets` of PlanView, or with a function that fetches the file; `placeOn(place, here, plans)`
   gives an item its `place`, `placed` or `gone`. `placeToDo(place, plans)` says why a place doesn't count, with the server's code.
   A thing with two plans is in `plans` twice; the plan that is shown goes into `here` too.
   A value that came from elsewhere as JSON is read with `readPlan` and `readPlace` (`undefined` if it is none).
2. **Placing:** give PlanView `onplace(item, place)`, and `mayPlace(item)` if not everybody may place everything. It saves and
   returns the client's `Result`; `place` is `undefined` when the entry is taken off. PlanView then has "Place" and "Move", and
   loads what does it with the first press. Give the changed item back in `items`; one that is gone after taking it off may be left out.
   While `items` are read again give the old ones: an empty list says that somebody has taken all off.
   **More places for one thing:** `further={(i) => mayAdd(i) ? { key: crypto.randomUUID(), thing: i.thing ?? i.key, name: i.name, kind: i.kind } : undefined}`
   gives "Another place"; `onplace` then gets that entry: a `key` that isn't saved yet is a new place. **Save the place under that `key`, and give
   it back in `items` under it**; if the server makes the ids, keep a map from its id to the `key`.
3. A refusal and a lost connection keep the spot and say why: return the `Result`, don't throw and don't show it yourself; words for
   your own codes are the app's messages.
4. Save on the **entry**, with its version: two people who place two things don't meet, and who moves the same one as somebody else is
   told. Save with `action`: after `Stream.VersionConflict` it reads the entries again before it answers, so the next try can work.
   Don't save the whole plan.
5. Taking off is a request of its own, without a place. One route with `{ place: null }` is refused by a server that wants a place there.
6. `PlanPlacing` is the same alone, for the page of one thing: `sheets`, `items` (**all** of the plan, for "Same spot as"),
   `bind:item` (its key), `onplace`, `onclose(unsaved)`. Who doesn't wait for a slow connection leaves before it is saved: then `unsaved` is a promise of
   the words why it wasn't, or of nothing. Show them; PlanView does. `takeOff={false}` where a place is required, or a function of the item. It takes the focus when it opens,
   but not from a choice above it (a select, radio buttons, tabs): an application can offer several plans there.
7. **Sheets:** `PlanSheetsField` in a `ChangeForm`, bound by `path`, with `picture(id)`, `bind:busy`, which `ChangeForm` takes, and
   `upload(blob, { name, small, signal, progress })`, the same function as for the pictures of a formatted text; `small` is the one of at
   most 1 MB. Throw the server's `code` (`File.Busy` offers "Try again"). Files are sent at once, the plan with the form, which isn't
   sent while a question about a new drawing is open or a picture has failed; who leaves then is asked first, and `form.reset()` drops both.
8. Give it `stored` (the saved plan) and `items` (what stands on the sheets): the first is what a new drawing is compared with, the
   second is counted before a sheet goes and shown when somebody is asked "Do the entries still fit?".
9. Never give a sheet an id of your own choosing and never use one again: every place on it names the id. A new drawing with the same
   proportions keeps the sheet; another building or floor is a new sheet. The field does both.
10. It takes JPEG, PNG and WebP, at most 50 sheets. A page of a PDF has to be saved as a picture first.
11. In `ScreenApp` give `plans={{ picture, upload }}`, no more: `picture(id, sheets)`, `upload(blob, how, sheets)`, where `sheets` says whose
    they are (`{ aggregate, id, field, at }`). On whose plan a place may be, how many sheets there may be and which list stands on a plan is in the
    model; a detail then has the PlanView itself. Write no page for it. Only where the model says `code`, or its manifest says nothing of
    plans, does a place need `on(field)`: everything whose plan it may be on.

## Example

```svelte
<script lang="ts">
  import { PlanView, placeOn, sheetsOf, type PlanItem, type PlanSheets, type PlaceOnPlan, type SavePlace } from '@clorat/tarol-components/plans';
  import { action } from '@clorat/tarol-svelte';

  interface Camera {
    id: string;
    name: string;
    version: number;
    place: PlaceOnPlan | null;
  }
  const { building, cameras, mayPlace }: { building: { id: string; name: string; plan: PlanSheets }; cameras: Camera[]; mayPlace: boolean } =
    $props();
  const here = $derived({ of: building.id, plan: building.plan });
  const items = $derived(cameras.map((c): PlanItem => ({ key: c.id, name: c.name, ...placeOn(c.place, here, [here]) })));

  // `awaitRevalidation`: "Undo" and "Next" then send the version that there is after this change
  const put = action(
    (i: { id: string; place: PlaceOnPlan }) => ({ method: 'PUT', path: `/cameras/${i.id}/place`, body: { place: i.place } }),
    { awaitRevalidation: true },
  );
  const takeOff = action((i: { id: string }) => ({ method: 'DELETE', path: `/cameras/${i.id}/place` }), { awaitRevalidation: true });
  const save: SavePlace = ({ key: id }, place) => {
    const expects = { expectedVersion: cameras.find((c) => c.id === id)?.version };
    return place ? put.run({ id, place: { of: building.id, ...place } }, expects) : takeOff.run({ id }, expects);
  };
</script>

<PlanView
  label={building.name}
  sheets={sheetsOf(building.plan, (id) => `/files/${id}`)}
  {items}
  onplace={mayPlace ? save : undefined}
/>
```

A file that needs the token: `picture` gives a function (here, in `PlanSheetsField` and in `plans` of `ScreenApp`) that is called once
the picture is seen, for the large one with the first zoom. Throw a refusal: the page says it, with "Try again".

```ts
const picture = (id: string) => async (signal: AbortSignal) => {
  const r = await client.run<FileAnswer>({ method: 'GET', path: `/files/${id}`, file: true }, { signal });
  if (!r.ok) throw new Error(r.violation.kind);
  return r.value.blob;
};
```

`cameras` comes from a `query` or `list`, which both actions read again. The sheets, in the building's form:

```svelte
<ChangeForm {form} submitLabel="Save plan" {busy}>
  <PlanSheetsField {form} path="plan" label="Plan" stored={() => building.plan} {items} picture={(id) => `/files/${id}`} {upload} bind:busy />
</ChangeForm>
```

## Common mistakes

| Mistake | What happens |
|---|---|
| `onplace` for everybody | "Place" for people whose change is refused |
| `onplace` that shows an error and returns nothing | it says "That did not work." as well; return the `Result` |
| `client.change` with the version, and nothing that reads again | "Put it here" is refused for ever after somebody else's change: use `action` |
| no version | who saves last overwrites the other one without a word |
| only the placed entries in `items` | "Next" has nothing to go on with |
| `further` with the `key` of an entry that has a place | an error: that place would be moved |
| a new place that comes back under the server's id | it is drawn twice, and "Undo" goes to a key nobody knows |
| `ChangeForm` without `busy` | the plan is saved without the picture that is still on its way |
| `PlanSheets` given to PlanView's `sheets` | a type error: use `sheetsOf` |

## Notes

The field turns a camera's picture upright, makes one that is too large smaller, and makes the small one: the server checks all three again. What the server refuses in a plan stands at its sheet (`plan.<id of the sheet>`). In a form made by `ScreenApp` a place is
saved with the form, in PlanView at once.
