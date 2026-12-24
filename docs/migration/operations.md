# Step 31: operations

Tarol-Language's `operation … implemented in code` (D-75, S-22 there) is an entry that neither changes an aggregate nor reads
stored data: it asks an AI service, makes a PDF, previews a text. Tarol-Net maps it since N-47 (`IOperation`,
`x-tarol-kind: operation`, its `docs/migration/rest.md` §21). This step gives the browser a typed call for it.

## 1. What changed

| Package | Change |
|---|---|
| `@clorat/tarol-client` | `TarolClient.run(request, { signal })`, `OperationRequest<T>`, `OperationOptions`; `FileAnswer` (`{ blob, name? }`, the name from `Content-Disposition`) for a request with `file: true`; `saveFile(file, name?)` |
| `@clorat/tarol-codegen` | the kind `operation`: `requests.<op>` (`OperationRequest`), `tarol(client).operations.<op>` with the operation's codes, `rules.<op>` for its body; binary content is a `FileAnswer` |

## 2. Decisions

- **`run`, not `change`.** A change sends an idempotency key, is repeated after a network failure and makes the queries
  revalidate. None of that holds for an operation: the backend doesn't deduplicate it, so a repeated `POST` would run twice, and
  it commits nothing by itself. A `GET` is repeated.
- **`GET` with a JSON answer is a read** (`queries`, `ReadRequest`): it has an `ETag`, so `query(() => requests.x())` works.
- **A file is a `Blob`, not a link.** The signed link (`fileLink`) is for stored files; an operation makes its file per request
  and needs the token.
- **Not in this step**: a form over an operation (`changeForm` takes changes) and an entry in `shapes`; no screen is generated
  from an operation yet.

## 3. Breaks

- `TarolClient` has a new required member `run`: a fake of your own needs it.
- A document with `x-tarol-kind: operation` was a `GenerateError` before.

## 4. Measurements **[verified]**

| Bundle | Before (gzip) | After (gzip / brotli) | Budget |
|---|---|---|---|
| tarol-client core | 2.50 kB | 2.74 / 2.52 kB | 3 kB |

No budget is raised. `saveFile` and `fileLink` are left out of a bundle that doesn't call them.

## 5. Tests **[verified]**

- tarol-client: the JSON body, no key, no `onChange`; a `POST` sent once after a network failure and a `GET` twice; the token's
  refresh; a file's type and name (`filename*`, quoted, plain, none); a refused file is its problem; `saveFile`.
- tarol-codegen: the requests of a JSON, a file, an empty and a `GET` operation; the refusals; a type check of the generated
  module, which fails for a code the operation doesn't declare.
- Not run: a call against a real backend. The e2e backend (the rentals host) has no operation yet.

## 6. Skill evaluation checklist

- Task: "a button that downloads the run's PDF" → `const r = await api.operations.runPdf({ run }); if (r.ok) saveFile(r.value)`.
  Mistakes to avoid: `fetch` with a hand-made token; `window.open` (no token); `fileLink`.
- Task: "ask the AI for a draft and show 'later' when it is down" → `api.operations.draftChecklist(input)` and
  `r.violation.code === 'AiUnavailable'`. Mistakes to avoid: `client.change`; `try`/`catch`; a retry loop around a `POST`.
