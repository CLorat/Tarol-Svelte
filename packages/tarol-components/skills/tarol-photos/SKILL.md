---
name: tarol-photos
description: >-
  Use when a Tarol app must take or pick a photo and send it with a change, show a stored photo, or handle the backend's
  file refusals (Tarol-Net [File] FileRef members and file views). Covers ChangeRequest.files, fileLink and FileLink from
  @clorat/tarol-client, the generated files/rules/shapes of tarol-codegen, the FileSize/FileType rules of
  @clorat/tarol-svelte, PhotoField from @clorat/tarol-components and PhotoInput from @clorat/tarol-design. Do not write an
  upload endpoint call with fetch, base64 a photo into JSON, or fetch a photo with the bearer token into a blob URL.
---

# Photos with Tarol (take, pick, send, show)

## Rules

1. A change that takes files (`x-tarol-files` in the OpenAPI document) is generated with a `Blob` per file member:
   `api.changes.registerBike({ name, photo })`. Its request carries `files: { photo }`; the client then sends
   `multipart/form-data` (part `input` = the other members as JSON, one part per file). Never send such a change as
   JSON yourself: the backend answers 415.
2. An optional file (`FileRef?`) is `photo?: Blob | null`; `null`/`undefined` sends no part. A required one is `Blob`;
   with `allowNull(requests.x)` the form starts with `photo: null` and the generated `Required` rule stops the submit.
3. The generated `rules.<change>.<file>` check the file before the bytes go out: `File.Empty`, `File.TooLarge` (`max`
   bytes), `File.TypeNotAllowed` (`types`; a file the browser has no type for passes, the server sniffs and decides).
   The server's refusals (`File.TypeMismatch` and the same codes) arrive at the same field path.
4. A stored photo is shown through its **file view** (`x-tarol-kind: file`): `api.files.bikePhoto({ bike })` returns
   `Result<FileLink>` with a signed `url` (no token needed, about 5 minutes) for `<img src>`. A view without a photo is
   404 `File.NotFound`. Ask again for a new link after `expiresAt`; never cache the URL.
5. A link is a path on the backend's origin (`/tarol/files/…`), resolved against an absolute `baseUrl`. With a relative
   `baseUrl` behind a dev proxy, the proxy must forward `/tarol/files` too.
6. Use `PhotoField` inside `ChangeForm`; `ScreenApp`'s `CommandForm` renders it by itself for image files in `shapes`.
   Set `maxSide` (e.g. 1600) when phones may send 12-megapixel photos: the image is scaled down to JPEG in the browser.
7. The same photo resent keeps its idempotency key; another photo is another intent and gets a new key (the backend
   fingerprints the JSON plus each file's hash).

## Example

```svelte
<script lang="ts">
  import { ChangeForm, PhotoField } from '@clorat/tarol-components';
  import { allowNull, changeForm } from '@clorat/tarol-svelte';
  import { requests, rules, tarol, type BikeId } from './api.js';
  import { client } from './client.js';

  let { bike }: { bike: BikeId } = $props();
  const api = tarol(client);
  const form = changeForm(allowNull(requests.changeBikePhoto), { bike, photo: null }, {
    rules: rules.changeBikePhoto,
  });
</script>

<ChangeForm {form} submitLabel="Save photo">
  <PhotoField
    {form}
    path="photo"
    label="Photo"
    rules={rules.changeBikePhoto.photo}
    current={() => api.files.bikePhoto({ bike })}
    maxSide={1600}
  />
</ChangeForm>
```

A detail page shows a view's photo by itself: Tarol-Language writes `photos: [{ field: 'photo', request: 'rentalDetailsPhoto' }]`
into the view's entry of `app.reads` (a `Photo` field is left out of the view's JSON), and `ScreenDetail` asks the file view
for a signed link when the roles may read it (`app.may`), shows an `<img>` labelled like the field, and `ui.photoNone` for a
record without one (404 `File.NotFound`). Nothing to write for that.

An edit form opened on that detail shows the same photo for a photo input of the same name (the rule that fills the other
inputs from the view), "Kept unless you choose another." under an optional one, and sends no file part when nothing new
is chosen: the model keeps the stored photo then (Tarol-Language D-70). "Remove" only takes back a photo chosen in the
form; removing the stored photo is a command of its own (`photo <- null`). A hand-written `CommandForm` gets them as
`photos={{ photo: url }}`.

`PhotoInput` (`@clorat/tarol-design`) is the same control without a form: `bind:value` (a `Blob | null`), `current`
(a URL), `accept`, `camera`, `maxSide`, `compact` (no empty preview box, for several photos on a phone), `onchange`.

## Common mistakes

| Mistake | What happens |
|---|---|
| Building `FormData` and calling `fetch` | no idempotency key, no problem mapping; use the generated change |
| Sending the stored photo again to keep it (fetching the link and uploading it) | a second stored file; leave the input empty instead |
| Putting the photo into the JSON body (`JSON.stringify` of a `Blob` is `{}`) | the backend never reads a file from JSON: 400 `Required` at the member |
| Sending a file change without `files` (hand-written request) | 415 |
| `<img src={client.url('/bikes/1/photo')}>` | the browser sends no bearer token: 401; ask for a signed link |
| Keeping a link URL in a store for later | 410 `File.LinkExpired` after the lifetime |
| Expecting `capture` to open a camera on a desktop browser | it opens the file picker; `PhotoInput` shows "Take photo" only on touch devices unless `camera` is set |
| A HEIC photo from an iPhone with `types: ['image/jpeg']` | `File.TypeNotAllowed` before sending; iOS usually converts to JPEG for `accept="image/jpeg"` |

## Notes

* No dependency: `FormData`, `createImageBitmap` and a canvas do the work. The camera needs a secure context (HTTPS or
  localhost) on Android; a PWA has the same access.
* Messages: `File.TooLarge` gets `{max}` in words (`4 KB`, `10 MB`); the de and en catalogues have every file code.
