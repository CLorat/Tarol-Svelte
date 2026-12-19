# Step 29: the stored photo on edit forms

Step 27 shows a view's photo on its detail page. A change opened from there showed an empty photo input, even when the
record had a photo. The owner asked for the stored photo on edit forms on 2026-12-19 ("go on with the photo on edit
forms").

Tarol-Language decides what an empty photo input means (D-70, built in parallel there): on an edit command, an optional photo
input that is left out keeps the stored photo, and removing it is a command of its own that maps `photo <- null`. The
backend sends no file part for an empty input already (step 26: `ChangeRequest.files` skips `null`), so the client needs
no change for that.

## 1. What changed

**Which photo.** An input shows a stored photo when its name is the same as one of the detail view's `photos[].field`. This
is the rule `initialInput` already uses to fill the other inputs from the view (`screens.ts`), so the manifest needs no new
hint.

| Package | Change |
|---|---|
| `@clorat/tarol-components` | `ScreenDetail` passes the signed links it shows (only those the roles may read, only records that have a photo) to `ScreenActions` as `photos`. `ScreenActions` passes them to the `CommandForm` of a change opened from the view, but not to a form a row opens with values it fixes or offers, the same rule as `from`. New prop `CommandForm.photos?: Readonly<Record<string, string \| (() => Promise<Result<FileLink>>) \| undefined>>`, the stored photo by input name, given to `PhotoField` as `current`. |
| `@clorat/tarol-design` | `PhotoInput` with a `current` photo, no chosen one and not `required` shows "Kept unless you choose another." (`ui.photoKept`, en and de). The text is part of the buttons' description. "Remove" appears only for a photo chosen in the field, as before, and takes it back to show the stored one again. A required input shows no such text, because its change needs a new file. |

No new file view is asked for: the form reuses the link the detail page already has. A link lives a few minutes, and the
image loads as soon as the form opens. No backend change and no new runtime dependency.

## 2. Measurements **[verified]**

`size-limit` (gzip) on this branch against `main` `554f45a`, and brotli of the same bundles:

| Bundle | Before (gzip / brotli) | After (gzip / brotli) | Budget |
|---|---|---|---|
| tarol-design `ThemeRoot` | 3.89 / 3.30 kB | 3.91 / 3.33 kB | 4 kB (SV-50, proposed; was 3.9 kB) |
| tarol-design `PhotoInput` | 3.82 / 3.26 kB | 3.90 / 3.32 kB | 4 kB |
| tarol-design everything | 16.33 / 14.07 kB | 16.46 / 14.19 kB | 17 kB |
| tarol-components `ScreenApp` | 32.48 / 27.11 kB | 32.55 / 27.15 kB | 33 / 27.5 kB |
| tarol-components `CommandForm` | 8.38 kB | 8.40 kB | 8.5 kB |

`ThemeRoot` carries every en and de text. The first wording, "Keeps this photo unless you take or choose another.", was
16 B over the old budget. The shorter text is still 9 B over, so the budget is proposed at 4 kB (SV-50).

## 3. Tests **[verified]**

- `test/screen-app.test.ts`, on `Screens.svelte` with `detailPhoto` and the new `editPhoto`. In the fixture, `returnBike`
  takes an optional photo named like the view's.
  - **Staff:** the dialog shows the stored image (`/tarol/files/t/f1?sig=s`) with "Kept unless you choose another." and no
    "Remove", and passes axe. Choosing a file shows its `blob:` preview without the text. "Remove" brings back the stored
    image. Submitting sends the change with no file part and an empty body.
  - **A rider**, who may not read the photo: the form shows "No photo yet.", no kept text, and the link is never asked for.
- `packages/tarol-design/test/primitives.test.ts`: an optional `PhotoInput` with `current` has the kept text in its
  description, which goes away while a new photo is chosen and comes back after "Remove". A required one never has it.

Deliberate breaks, each caught and then reverted:
- `CommandForm` without `current={photos[name]}` fails the screen test;
- the kept text shown while a new photo is chosen (`kept` without `!value`) fails it too.

## 4. Breaks

None. The new props are optional. A form without `photos` renders as before, and so does a `PhotoInput` without `current`.

## 5. Follow-ups

- The rentals copies in `apps/screens/src/rentals` still lag Tarol-Language's example. Once refreshed, the example's own edit
  command with a photo can replace the fixture's patched `returnBike`.

## 6. Skill evaluation checklist (tarol-photos)

- Task: "let staff replace the rental's photo" → a model command with an optional `photo: Photo?` input. The default detail
  form shows the stored photo and keeps it when none is chosen. Mistake to avoid: downloading the stored photo and sending
  it again (a second stored file).
- Task: "remove the photo" → a command of its own (`photo <- null`), not "Remove" in the form.
- Task: "show the stored photo in a hand-written edit form" → `CommandForm photos={{ photo: url }}`, or `PhotoField
  current={() => api.files.<view>(…)}`.
