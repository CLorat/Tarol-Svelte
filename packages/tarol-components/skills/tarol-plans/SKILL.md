---
name: tarol-plans
description: >-
  Use when showing where things are on a picture in a Tarol app: a floor plan, a drawing of a vehicle, a site, a diagram
  with pins, or a drawing to look at. Covers PlanView, PlanCutout and PlanThumbnail from @clorat/tarol-components/plans:
  sheets, pins, filter, list, "where is it?", a spot for something new, print. Do not add a map or canvas library, place pins over an image by hand, or show
  pins without the list.
---

# tarol-plans

## Rules

1. Import from `@clorat/tarol-components/plans`; the main entry doesn't have it. All need a `ThemeRoot` above for the
   colours and the language; their words (English, German) come along. To change one, put `plan.<id>` into the app's messages.
2. `sheets`: the pictures of one plan, in order: `{ id, name, src, width, height, small? }`. `width` and `height` are those
   of the picture: they say how far down a spot can be, so a wrong one moves every pin. `small` is the same picture with 1,600
   pixels on its longer side; with it, the large one is loaded only when somebody zooms in. **If an address can't say who is
   signed in**, `src` and `small` are functions `(signal) => Promise<Blob | string>`, each called once somebody sees that
   picture. Throw what went wrong: the view says it, with "Try again". It makes the object URL, keeps it and gives it back: fetch
   nothing before, make no URL of your own. `file` is the picture's id, or it is fetched again whenever you make new functions.
   Several views of one sheet fetch it once if the component around them calls `sharePlanPictures()` while it is made (not the
   app's outermost one: what is kept goes with that component).
3. `items`: **everything that belongs to the plan, also what isn't on it**:
   `{ key, thing?, name, kind?, state?, note?, href?, place?, inside?, above?, placed?, gone?, plan?, holder? }`. **One thing at two
   spots is two items with two keys and the same `thing`**, with the same kind and state: it is counted once ("40 entries, 3 further pins"),
   and each says "pin 1 of 2". Without items at all the plan is a drawing to look at: leave `items` out, don't give `[]`.
4. `place` is `{ sheet, x, y }`: 10,000 is the width of the sheet, across and down, whole numbers. Store it like that; never
   pixels or percent. A spot on a sheet that isn't there, or beside the picture, is listed as "No longer on the plan" and
   never drawn.
5. Say why something has no spot, and it gets the right group: `inside` (the `thing` it stands in, whose pins then all
   count it, or the `key` of one item), `above: { name, href }` (it is on the plan of something above this one), `placed: true` (it has a place on
   another plan), `gone: true` (its place doesn't count any more). Without any of them: "Not placed yet". If your own filter
   leaves out a room whose things are still shown, give the room with `holder: true`: its pin says what is in it, and it isn't counted.
6. `kinds` (`{ key, name, one?, symbol? }`, the pin's letters) and `states` (`{ key, name, tone? }`) are the two rows of the
   legend. They are the filter: no legend of your own, and no colour for a kind. `tone` is `danger`, `warning`, `accent`,
   `success` or `muted`, each with its own sign.
7. `bind:filter`, `bind:sheet` and `bind:at` are what a link needs: keep them in the address. `filter={{ states: ['open'] }}`
   starts with the open ones; the line above always says "9 of 200 shown: Open" with "Show all".
8. If the server has filtered before, say it with `narrowed={{ total, text, onclear }}`. If there are more than you read,
   set `more`: then every number has a plus ("40+"), as it is at least that many. If the server can count them, give
   `numbers={{ total, filter, kinds, states, without, sheets, groups, holds }}` instead ("1,000 of 4,300 shown"): `filter` is the one they
   were counted with, and they count only while it is on, so ask again when `filter` changes. At most 1,000 pins are drawn on a sheet.
9. `at` is the key of one item: its sheet opens, zoomed in, with its card, even if the filter would hide it. It may be set
   before the items are read; a key that isn't among them is said.
10. `onspot(place)` offers a spot for something new (by a tap, or a cross moved by keys). Give it **only to who may create
    it**, and open your form there: nothing is saved by the plan.
11. An item with `href` is a link; without one, `onopen(item)` opens it. `href`, `plan` and `above.href` are used as they
    are: **if people typed the address, take only `https:`** (a `javascript:` one would run). `card` (a snippet) adds to the
    card; `symbol` draws a kind's symbol: an SVG, not text, which would be missing in the pin's name.
12. Only what the person may see belongs in `items`: every number is counted from them. `note="Shows what you may see."`
    says so, and is printed.

## Example

```svelte
<script lang="ts">
  import { PlanView, type PlanFilter, type PlanItem, type PlanPlace } from '@clorat/tarol-components/plans';

  interface Camera {
    id: string;
    name: string;
    due: boolean;
    place: PlanPlace | null;
  }
  const { cameras, mayAdd }: { cameras: Camera[]; mayAdd: boolean } = $props();
  const items = $derived(
    cameras.map((c): PlanItem => ({
      key: c.id,
      name: c.name,
      kind: 'camera',
      state: c.due ? 'due' : 'ok',
      href: `#/cameras/${c.id}`,
      place: c.place ?? undefined,
    })),
  );
  let filter = $state.raw<PlanFilter>({ states: ['due'] });
  let at = $state<string>();
</script>

<PlanView
  label="Building 2"
  sheets={[{ id: 'g', name: 'Ground floor', src: '/plans/g.png', small: '/plans/g-small.webp', width: 5826, height: 4120 }]}
  {items}
  kinds={[{ key: 'camera', name: 'Cameras', one: 'Camera' }]}
  states={[
    { key: 'due', name: 'Inspection overdue', tone: 'danger' },
    { key: 'ok', name: 'In order', tone: 'success' },
  ]}
  bind:filter
  bind:at
  onspot={mayAdd ? (p) => (location.hash = `#/cameras/new?sheet=${p.sheet}&x=${String(p.x)}&y=${String(p.y)}`) : undefined}
/>
```

On the page of the thing itself, `PlanCutout` shows the piece of the sheet around it:
`<PlanCutout name={c.name} plan="Building 2" sheet={sheets.find((s) => s.id === c.place.sheet)} place={c.place} href="#/plan?at=…" />`.
A row of drawings, each opening its plan: `<PlanThumbnail {sheet} href="#/plan?sheet={sheet.id}" />`, or `onopen`.

## Common mistakes

| Mistake | What happens |
|---|---|
| only what has a place is given in `items` | nobody sees what isn't placed yet |
| two items for one thing without `thing` | "3 cameras" where there is one |
| `items={[]}` for a drawing nothing belongs on | "0 entries", "Nothing to show on this sheet", and no sheet is printed |
| `place` in pixels | the pins are at a wrong spot, or "No longer on the plan" |
| `width` and `height` of the small picture with other proportions | the picture is pulled, the pins are beside what they mean |
| the same `key` twice | `Error: PlanView: duplicate key "…"` |
| the same sheet `id` twice | `Error: PlanView: duplicate sheet "…"` |
| `onspot` for everybody | "New here" for people whose form is refused |
| all pictures fetched as blobs before the plan is shown | the page waits for megabytes nobody looks at; give functions |
| `numbers` without the `filter` they were counted with | they are taken for those without a switch, and ignored as soon as one is on |
| a list or a filter of your own beside it | said twice; give `narrowed` if the server filters |
| `PlanView` from `@clorat/tarol-components` | `Module '"@clorat/tarol-components"' has no exported member 'PlanView'` |

## Notes

The height of the view is `--t-plan-height` (default: the form of the sheet, at most 65vh). The wheel scrolls the page; Ctrl
and wheel, two fingers and the buttons zoom. "Print" gives a page per sheet with numbers and what they are, and the filter on
each. Who may move an entry gets `onplace`; that, the upload of sheets and the server's stored form are in the skill
`tarol-plans-edit`.
