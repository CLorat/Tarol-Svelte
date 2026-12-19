# Step 26: photos (Tarol-Net files, FI-B and FI-D)

The owner asked for a component that takes or picks a picture and saves it (2026-12-19), on Android in a PWA and on
desktops. Tarol-Net built the backend in its files family (PR #207: FI-A to FI-D, PR #209: FI-F, both merged): a change
takes `[File(Types, MaxBytes)] FileRef` members as `multipart/form-data`, a file view (`IFileView<TAggregate, TSelf>`) serves
the content, and `?link` on a file view answers a signed link that works without a token for 5 minutes. This step is the
browser side. The model side (a `Photo` type in Tarol-Language, and the detail page showing it) follows in Tarol-Language;
the components read what it writes then.

Everything below is built from Tarol-Net's code at `main` `bee01ff` **[verified by reading]**:
`ChangeEndpoints.Receive` (`src/Changes/Tarol.Changes.AspNetCore/FileEndpoints.cs`: the `input` part, one part per file named
by the member's JSON name, the 400 codes at the member, the key's fingerprint over the JSON and the files' hashes),
`WriteFileLink` (`FileLinks.cs`: `{url, expiresAt}`, a path from `LinkGenerator.GetPathByName`, so with the `PathBase`), and
the OpenAPI document of `OpenApiFileTests` (`x-tarol-files`, `x-tarol-kind: file`, the `link` query parameter).

## 1. What changed

| Package | Change |
|---|---|
| `@clorat/tarol-client` | `ChangeRequest.files?: Record<string, Blob \| null \| undefined>`: with it the change is sent as `multipart/form-data` (part `input` = `body` as JSON with type `application/json`, left out without a body; one part per file that is not `null`/`undefined`; no `content-type` header, fetch writes the boundary). The `FormData` is built once per call, so a retry after a network failure sends the same parts with the same key. New `fileLink(client, path, options?)` → `Result<FileLink>` and `FileLink { url, expiresAt }`: a read of the file view with `?link=` (the client's token, `Tarol-Read-After` after its own changes, no ETag cache: every call signs a new link); the path is resolved against an absolute `baseUrl`, and stays a path on the page's origin with a relative one. |
| `@clorat/tarol-codegen` | A change with `x-tarol-files`: its body schema is the `input` part's (`multipart/form-data`), its input adds a `Blob` per file (`photo: Blob`, optional `photo?: Blob \| null \| undefined`), its request carries `files: { … }` (also with no file chosen, so it is always multipart), its rules add per file `Required` (unless optional), `FileSize` (`File.Empty`, `min: 1`), `FileSize` (`File.TooLarge`, `max`), `FileType` (`File.TypeNotAllowed`, `types`), and `shapes.changes.<op>.files` describes the files. A file view (`x-tarol-kind: file`) generates `requests.<op>(p): ReadRequest` and `tarol(client).files.<op>(p, options)` → `Result<FileLink, <Op>Code>`, and `shapes.reads.<op>` = `{ kind: 'file', params }`. Refused with a `GenerateError`: a file named like a path value or a body member, a file without a name, types or a positive `maxBytes`, `x-tarol-files` on a read, a file view with other query values than `link`. A document without files generates the same bytes as before (the artflow snapshot is unchanged). |
| `@clorat/tarol-svelte` | `Rule.rule` adds `FileSize` (a `Blob`'s `size` within `min`/`max`) and `FileType` (a `Blob`'s `type` in `types`; an empty type passes, the server sniffs), and `Rule.types`. **Behaviour change in `changeForm`:** a `Blob` member (a file) is kept as it is: the input sent is the JSON round trip of the other members with the files put back. Before, `JSON.parse(JSON.stringify(values))` turned a file into `{}`. The text that identifies an intent (and its idempotency key) names a file by its identity (`file:<n>`), so the same file resent keeps the key and another file gets a new one (the backend answers `Idempotency.KeyReused` to the same key with another photo). A draft leaves files out. |
| `@clorat/tarol-design` | `PhotoInput`: a fieldset named by its label with a preview (a fixed 4:3 box, no layout shift), "Take photo" (an `<input type=file capture=environment>`, shown on a touch device or with `camera`), "Choose photo" (the picker), "Remove photo" (an optional photo chosen here); `bind:value` (`Blob \| null`), `current` (a URL shown until a photo is chosen), `accept`, `maxSide` (scales a larger image down to a JPEG of quality 0.85 with `createImageBitmap` and a canvas; a file the browser cannot decode, e.g. HEIC, is passed on unchanged), `disabled`, `onchange`. Texts `ui.takePhoto`, `ui.choosePhoto`, `ui.removePhoto`, `ui.photoNone` in `en`/`de` (not in the primitives' fallback `uiEn`, so `TextField` and `DateField` do not bundle them) and the codes `File.TooLarge` (`{max}`), `File.TypeNotAllowed`, `File.Empty`, `File.TypeMismatch`, `File.NotFound`, `File.TenantErased`. |
| `@clorat/tarol-components` | `PhotoField`: `PhotoInput` bound to a `changeForm` path, with the accepted types and the size bound from the member's rules (`File.TooLarge` says the bound in words: `4 KB`, `10 MB`), `current` as a URL or a call that signs a link (`() => api.files.bikePhoto({ bike })`; 404 `File.NotFound` shows no photo). `ChangeShape.files` and `FileShape`; `initialInput` starts every file `null`; `CommandForm` renders a `PhotoField` for each file of `shapes` whose types are all images (an input override by `<command>.<file>` replaces it; a PDF shows `ui.inputMissing`). |

No backend change is needed (no new BC). One setup note for apps behind a dev proxy: the link is a path on the backend's
origin (`/tarol/files/…`); a proxy that maps `/api` to the backend root has to forward `/tarol/files` too, or the app passes an
absolute `baseUrl`. The skill says so.

## 2. Measurements **[verified]**

`pnpm size` on `main` `80ef4ae` (a worktree) and on this branch, gzip:

| Bundle | Before | After | Budget |
|---|---:|---:|---|
| tarol-client core (`createClient`) | 2.43 kB | 2.50 kB | 3 kB |
| tarol-design `PhotoInput` (with `Button`) | — | 3.81 kB | 4 kB (new, SV-46) |
| tarol-design `ThemeRoot` with de + en | 3.68 kB | 3.83 kB | 3.9 kB (was 3.7, SV-46) |
| tarol-design everything | 13.27 kB | 14.95 kB | 16 kB (was 15, SV-46) |
| tarol-components `ChangeForm` + `FormField` | 2.77 kB | 2.77 kB | 3 kB |
| tarol-components `ScreenApp` (gzip / brotli; tarol-design external) | 31.03 / 26.00 kB | 31.73 / 26.54 kB | 32 / 27 kB (was 31.5 / 26.5, SV-46) |
| tarol-components `CommandForm` (with ReferenceField) | 7.44 kB | 8.16 kB | 8.5 kB (was 7.5, SV-46) |

`PhotoInput` is about 2.5 kB on top of `Button`: the markup, its CSS, the object-URL lifecycle and the scaling. A first
version put the four texts into `uiEn`, which every primitive bundles as its fallback: `TextField` went 36 B and `DateField`
6 B over budget; in `en` they cost `ThemeRoot` only. Lazy-loading the scaling was not tried: it is about 300 B and an
`import()` adds a request when a photo is chosen.

## 3. Decisions

* **SV-46 (proposed, waits for the owner):** the budgets of the table above (`PhotoInput` 4 kB new, `ThemeRoot` 3.9 kB,
  tarol-design everything 16 kB, `ScreenApp` 32 / 27 kB, `CommandForm` 8.5 kB). `ScreenApp` and `CommandForm` grow by about
  0.7 kB each: `PhotoField` (the link, the size in words) and its branch in `CommandForm`. Not chosen: loading `PhotoField` on
  demand (SV-39: a split saves little, adds a request and shifts the layout). Not chosen: the photo texts in `uiEn` (budgets of every field primitive), leaving out
  `maxSide` (a 12-megapixel camera JPEG is 3–8 MB and meets a 4 MB `MaxBytes` often).
* Signed links, not blob URLs from a token-authenticated fetch: Tarol-Net built links for `<img src>` (FI-D) and the browser
  caches the content (`Cache-Control: private, max-age=<left>`); a fetched blob would hold the photo in memory per page.
* The client checks the file before sending (size, type, empty), the server still decides (it sniffs the content):
  a 10 MB upload refused after the transfer is the slow path on a phone.
* "Take photo" only on touch devices by default: a desktop browser ignores `capture` and would open the same picker twice.

## 4. Tests **[verified]**

| Package | New tests |
|---|---|
| tarol-client | 7: multipart parts and no content type, no `input` part without a body and multipart without a file, the retry with the same key and parts, a refused file at its member, the link resolved against an absolute base, kept as a path with a relative one and signed anew per call, the view's 404 |
| tarol-codegen | 5: the input and request of a change with files and of one with only a file, the file rules, the file view's request, call and shapes, the refusals, and a type check of the generated module with an app that calls the change, the link and `changeForm` |
| tarol-svelte | 5: `FileSize`/`FileType` (empty, too large, type, unknown type passes), and in `changeForm` the file kept and sent, the refusals before sending and the server's at the field, the same key for the same photo and a new one for another, no file in the draft |
| tarol-design | 3 (Chromium, axe): the group and its tab order, "Take photo" opening the camera input and "Remove photo", no "Remove" for a required photo and no camera button with `camera={false}` |
| tarol-components | 5 (Chromium, axe): pick, preview and send; the size bound in words and the type before sending; `maxSide` scaling a 400×200 PNG to a 40×20 JPEG; the stored photo through a link and none on 404; `CommandForm` (ScreenApp over the rentals files) asking for the photo `x-tarol-files` names and sending it as a file part |

Deliberate breaks, each caught (`vitest run` of the package's test file, then reverted): the client sending JSON instead of
multipart (2 client tests fail), `FileType` passing every file (1 rules test), the form's intent text without the file's
identity (1 form test: the key for another photo), codegen without `Required` for a required file (1 codegen test), the
link not resolved against the base (1 client test).

Found while testing: `changeForm` turned a chosen `Blob` into `{}` (the JSON round trip of its input), so a photo never
left the form; the fix is the behaviour change above, the first `changeForm` test caught it.

## 5. The skill

`packages/tarol-components/skills/tarol-photos/SKILL.md` (new, about 5 KB), with a pointer from `tarol-client` and
`tarol-codegen`. Evaluation checklist:

| Task | Expected API | Mistakes to avoid |
|---|---|---|
| A form that changes a bike's photo | `changeForm(allowNull(requests.changeBikePhoto), { bike, photo: null }, { rules })`, `PhotoField` with `rules.changeBikePhoto.photo` | `FormData` + `fetch`; the photo in the JSON body |
| Show the stored photo | `current={() => api.files.bikePhoto({ bike })}` or `fileLink(client, path)` | `<img src={client.url(…)}>` (no token: 401); keeping a link past `expiresAt` |
| Phones that send 12-megapixel photos | `maxSide={1600}` | raising `MaxBytes` only |
| Development behind a Vite proxy | forward `/tarol/files` too, or an absolute `baseUrl` | rewriting the link URL in the app |

## 6. Verification **[verified]**

`pnpm verify` (format, build, lint, typecheck, test, size, package checks, API reports, eng tests): exit 0. Tests: 525
passed, 23 skipped (548), 25 of them new. The e2e suites (Playwright against the Tarol-Net sample and the rentals host) were
not run: no file view or file change exists in either backend yet; the rentals host gets one with the Tarol-Language step.
