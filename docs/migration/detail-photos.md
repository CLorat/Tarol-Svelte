# Step 27: a detail's photos (Tarol-Language `Photo`)

Tarol-Language's `Photo` type (D-69, PR #52, merged) leaves a photo field out of its view's JSON and generates a file view
per photo (`RentalDetailsPhoto : IFileView<Rental, …>` at `GET /rentals/{rental}/photo`). Its UI manifest names them on the
view's entry of `reads`, and its access entry for the file view is the view's **[verified by reading]**
(`packages/generator-ui/src/index.ts`, `examples/rentals/ui/src/lib/tarol/screens.ts` at Tarol-Language `main` `7bebb9e`):

```ts
rentalDetails: { kind: 'view', aggregate: 'Rental', …, photos: [{ field: 'photo', request: 'rentalDetailsPhoto' }] }
```

tarol-codegen already types the file view (step 26): `requests.rentalDetailsPhoto(p): ReadRequest` and
`shapes.reads.rentalDetailsPhoto = { kind: 'file', params }`. This step shows the photo on the default detail page. The owner
asked for it on 2026-12-19 ("implement both then merged and release").

## 1. What changed

| Package | Change |
|---|---|
| `@clorat/tarol-components` | `ReadModel.photos?: readonly PhotoModel[]` and the new type `PhotoModel { field, request }`. `ScreenDetail` adds a row per photo below the view's fields, labelled like a field (`field.<Aggregate>.<field>`). It shows the photo only when `app.may(request, roles)` allows it (or the app has no `may`). Once the view has loaded, it asks `fileLink(client, requests[request](params).path)` for a signed link, and asks again whenever the view is read again (after an edit). It shows `<img alt={label}>` with the link, `ui.photoNone` ("No photo yet.") for a 404 `File.NotFound`, and nothing for any other refusal, so the rest of the detail stays. The image keeps its aspect within 24 rem × 18 rem. A manifest without `photos` renders as before. |

No backend change and no new runtime dependency. `ScreenDetail` takes the client from `getTarol()`, the same client its
query uses.

## 2. Measurements **[verified]**

`size-limit` on this branch against `main` `416e8fd` (step 26's numbers):

| Bundle | Before (gzip / brotli) | After (gzip / brotli) | Budget |
|---|---|---|---|
| tarol-components `ScreenApp` | 31.73 / 26.54 kB | 32.14 / 26.89 kB | 32.5 / 27 kB (SV-47: gzip raised from 32 kB) |

Every other bundle is unchanged. The cost is the photo rows and `fileLink` (which `ScreenApp` didn't bundle before).

## 3. Tests **[verified]**

Two tests in `test/screen-app.test.ts`, on `Screens.svelte` with `detailPhoto`. The fixture adds `photos` to
`rentalDetails` and a `rentalDetailsPhoto` request, and only staff may read it:
- a staff member sees `<img name="Photo of the bike" src="/tarol/files/t/f1?sig=s">`, read with `{ link: '' }`, and the page
  passes axe; on a rental without a photo, "No photo yet." and no image;
- a rider never sees the row, and the link is never asked for.

Deliberate breaks, each caught and then reverted:
- ignoring `may` fails the second test;
- treating `File.NotFound` like any other error fails the first.

The rentals copies in `apps/screens/src/rentals` are older than Tarol-Language's example (they lack figures, tabs and the
new lists), so the photo comes from the fixture rather than from a refreshed copy. Refreshing them is a follow-up that changes
other tests' data.

## 4. Breaks

None. `photos` is optional, and the new rows appear only when the manifest names photos.

## 5. Follow-ups

- `CommandForm` could pass the stored photo to a `PhotoField` (`current`) on an edit form. The manifest doesn't say which view
  photo a command input edits, so this needs a Tarol-Language hint first.
- Refresh `apps/screens/src/rentals` from Tarol-Language's example.

## 6. Skill evaluation checklist (tarol-photos)

- Task: "show the rental's photo on its detail page" → nothing to write when the model has a `Photo` field and the app uses
  `ScreenApp`. Mistake to avoid: an `<img src={client.url(...)}>` (401) or a values override that duplicates the default.
- Task: "hide the photo from riders" → access is the model's (`may`), not a component prop.
