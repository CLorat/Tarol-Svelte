# @clorat/tarol-codegen

Generates the typed client of a [Tarol](https://github.com/CLorat/Tarol-Net) backend from its OpenAPI document: one
TypeScript module with the schema types, request builders for the `@clorat/tarol-svelte` runes, typed calls over a
`@clorat/tarol-client`, and the backend's validation rules with their codes. A dev dependency: nothing of it runs in the
browser except the generated module (≈ 80 B gzip per backend entry).

```bash
tarol-codegen http://localhost:5080/openapi/v1.json -o src/lib/api.ts     # or a saved openapi.json
tarol-codegen openapi.json -o src/lib/api.ts --check                       # CI: fails when the file is out of date
```

Exit codes: `0` written (or up to date with `--check`); `1` any failure, with one line `tarol-codegen: …` on stderr (a
document it cannot translate, with its JSON pointer; a missing file; an HTTP status other than 2xx; a body that is not
JSON; a stale file with `--check`); `2` missing arguments (the usage on stderr). Only `wrote <file>` goes to stdout.

```ts
import { createClient } from '@clorat/tarol-client';
import { requests, rules, tarol } from './api';

const api = tarol(createClient({ baseUrl: '/api', tokens }));
const created = await api.changes.createAuction({ reserve: 100 });          // Result<Created>
const page = await api.queries.auctionSearch({ sort: 'HighestBid' });       // Result<Page<AuctionSearchRow>>
await api.queries.auctionSearch({}, { readAfter: pushed.position, signal }); // another client's change is in

// in a component
const auctions = list(() => requests.auctionSearch({ settled }));
const form = changeForm(allowNull(requests.createAuction), { reserve: null }, { rules: rules.createAuction });
```

The backend opts in with `AddOpenApi(o => o.AddTarolEndpoints())` and `MapOpenApi()` (Tarol-Net). What it translates:

| Backend | Generated |
|---|---|
| operation (`operationId` = C# type) | `requests.<name>`, `tarol(client).changes.<name>` or `.queries.<name>` |
| `x-tarol-kind` (`creation`, `change`, `view`, `list`, `search`, `admin`, `me`, `file`, `operation`) | the call's shape; nothing is guessed from the responses. An operation without it is not a Tarol entry: skipped with a warning and named in the header (`--strict` / `{ strict: true }`: an error) |
| creation (201) / change (204) | `Result<Created>` / `Result<undefined>`; input = path members & body |
| view by one `x-tarol-id` path parameter | its request also carries `subject: <id>` and `stream: '<Aggregate>'`, the stream a live query filters messages by (SV-24) |
| `x-tarol-topics` (Tarol-Net BC-25) | `topics.<name>: Topic<Payload, '<Stream>'>` with the payload's schema as its type, imported from `@clorat/tarol-client/push`; nothing without the extension |
| view / list (`{items, next}`) / search / `me` | `Result<View>` / `Result<Page<<Op>Row>>` (a named row type per list, also for an inline item) / the search page; `<Op>Query` without `offset` (keyset only); required query values are required |
| admin (`TarolAdmin…`) | GETs are reads, the others changes with their 200 type; query values such as `tenant` are part of the input; the subject export has no schema (BC-20) and is `unknown` |
| `x-tarol-files` on a change (Tarol-Net FI-B: `multipart/form-data` with an `input` part) | a `Blob` per file member in the input (`photo?: Blob \| null` when optional), `files: { … }` in the request, `FileSize`/`FileType` rules (`File.Empty`, `File.TooLarge`, `File.TypeNotAllowed`) and `shapes.changes.<op>.files` |
| a file view (`x-tarol-kind: file`, FI-B/FI-D) | `requests.<op>(p)` and `tarol(client).files.<op>(p)` → `Result<FileLink>` (a signed link for `<img src>`); `shapes.reads.<op>` with `kind: 'file'` |
| an operation (`x-tarol-kind: operation`, Tarol-Net N-47) | `requests.<op>(input)` (`OperationRequest`) and `tarol(client).operations.<op>(input, { signal })` → its answer, or `Result<FileAnswer>` for binary content; read with GET and answering JSON: a read in `queries`, like a view; `rules.<op>` for its body |
| `minItems` / `maxItems` / `minimum` / `maximum` on a read's query parameter (Tarol-Net #164: the audit's `target`, `limit`) | `limits.<read>.<param>` as numbers, e.g. `limits.tarolAudit.target.maxItems`; no `limits` export when no read has bounds |
| `x-tarol-errors` | `<Op>Code` (a union of the declared codes) in `Result<T, <Op>Code>`, and `errors.<op>` (the list, e.g. to check a message catalogue); a code the backend builds at run time is not declared |
| `TarolProblem` | no type: the client reads problems as its `Violation` |
| `x-tarol-import` `{ name, from }` on a schema | the type that the npm package `from` (or one of its entry points) has under `name`, imported and exported again under the schema's name; the application needs that package. Three have a form field of their own, a shape `{ type: 'formatted' }`, `plan` or `place`: `FormattedText` of `@clorat/tarol-richtext`, `PlanSheets` and `PlaceOnPlan` of `@clorat/tarol-components/plans` |
| `x-tarol-type` `FormattedText`, `TextPart`, `TextRun` (`Tarol.RichText`) without `x-tarol-import` (an older server) | the type of `@clorat/tarol-richtext`, as above |
| `["number","string"]` + pattern (ASP.NET Web defaults) | `number` |
| `Id<T>` with `x-tarol-id` (on schemas and on path parameters) | `Id<'Auction'>` branded types |
| `x-tarol-rules` (the backend's codes, `flags` `i`/`u`), `x-tarol-email` (must be the e-mail check `isEmail` implements), required members; JSON Schema keywords where there are no `x-tarol-rules` (`multipleOf` → `Scale`, decimal places of the JSON number) | `rules.<change>['path']` with the backend codes; patterns `RegExp` cannot read are left to the server |

A construct it cannot translate exactly stops generation with its JSON pointer (`GenerateError`), never `any`. So does a
name that is no TypeScript identifier (an operation id, a schema, a topic, a query value of a change) and a `{name}` in a path
without its path parameter. Every other text of the document (paths, descriptions, enum values, codes) is escaped where it is
written: a document cannot add code to the module. It still decides which paths the app calls: generate from a source you trust.

Licence: AGPL-3.0-only, or a commercial licence from the copyright holder.
