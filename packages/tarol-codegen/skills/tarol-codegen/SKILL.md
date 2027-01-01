---
name: tarol-codegen
description: >-
  Use when a tarol-svelte app needs a typed client for its Tarol backend, when the backend added or changed an entry, or
  when the generated api file is out of date. Covers the tarol-codegen CLI (-o, --check), the generated requests, rules
  and tarol(client), and GenerateError. Do not hand-write fetch calls or route strings, edit the generated file, or
  add an OpenAPI generator from another vendor.
---

# tarol-codegen

## Rules

1. Generate from the backend's own document: `tarol-codegen <url or file> -o src/lib/api.ts`. The backend serves it when
   it calls `AddOpenApi(o => o.AddTarolEndpoints())` and `MapOpenApi()` (`/openapi/v1.json`).
2. Never edit the generated file; regenerate after every backend change. In CI run the same command with `--check`
   against a committed copy of the document: it exits 1 when the file is stale. Every failure (a document it cannot
   translate, a missing file, an HTTP status other than 2xx, a body that is not JSON) exits 1 with one line
   `tarol-codegen: …` on **stderr** and nothing on stdout; `wrote <file>` is the only stdout. So `tarol-codegen … >/dev/null`
   still shows the error, but a script must check the exit code (`set -e`, `&&`), never chain with `;`.
3. Use the three exports:
   * A list with facets (Tarol-Net `?facets=`) reads `Page<XRow, XFacets>`: `requests.x({ facets: ['state'], limit: 1 })`,
     then `page.facets?.state` (`{ value, count }[]`, each value typed as its filter). `shapes.reads.x.facets` names them.
   * `requests.<op>(…)` builds a `ReadRequest` or `ChangeRequest`: pass it to `list(() => requests.x(q))`,
     `query(() => requests.y(p))`, `changeForm(requests.z, initial)` from `@clorat/tarol-svelte`. A view by id carries
     `subject` (its stream id) and `stream`, so its `live` topics skip messages about other aggregates.
   * `topics.<name>` from the backend's `x-tarol-topics` (Tarol-Net `0.1.0-preview.5`): `live: topics.bidPlaced` and
     `live(() => topics.bidPlaced)` are checked names with a typed payload (`PushedMessage<BidPlacedV1>`); the name is
     the part after the system (`artflow.bid-placed` → `bidPlaced`), or the whole name when two systems share it. A
     keyed topic (`"keyed": true`, Tarol-Net `AddUiEvents`) is `{ topic, keyed: true } as Topic<T, string, true>`: pass
     its key, `live(() => topics.sessionChanged, { key: () => id })` or `push.subscribe(t.topic, id, handler)`. A
     presence topic (`"presence": "<topic>"`, Tarol-Net `Presence`) is keyed too; its payload `UiPresence` is the whole
     list of users subscribed to that key of `<topic>`: show the last message, never add up messages.
   * `tarol(client).changes.<op>(input, { key, expectedVersion })` and `.queries.<op>(…, { readAfter, signal })` for code outside components
     (`readAfter`: a position from another client's change or a pushed message).
   * `rules.<op>` for `changeForm(…, { rules })`: the backend's rules and codes per field path (`lines[].quantity`).
   * `limits.<read>.<param>` (`minItems`, `maxItems`, `minimum`, `maximum`): a read's published query bounds, e.g.
     `changeHistory(requests.tarolAudit, ids, { limits: limits.tarolAudit })`; absent when no read has bounds.
4. Names are the backend's operation ids (its C# type names) in camelCase: `CreateAuction` → `createAuction`.
5. Lists have no `offset`: page with `after` (keyset). A set filter (an array query parameter, Tarol-Net `string[]? Tags`)
   is `readonly T[]` (`roles?: readonly VendorRole[]`): `requests.vendors({ roles: ['Supplier', 'Carrier'] })` sends
   `?roles=Supplier&roles=Carrier`. An array of objects or of nullable items is refused with a `GenerateError`.
   A list's row is `<Operation>Row` (`MyAuctionsRow`, `TarolFindingsRow` for `GET /findings`): name it, never repeat it.
6. Path members and body members go into one input object: `placeBid({ auction, amount })`.
7. Ids are branded (`AuctionId = Id<'Auction'>`): brand a route value or a plain id once with `asId<'Auction'>(s)` from
   `@clorat/tarol-client` (it throws on a non-UUID). The 201 of a creation is a plain `string` id for now (backend BC-19).
8. Nullable members are `T | null`: `oneOf`/`anyOf` of `{type: "null"}` and one schema (`PersonName?`, `Gender?`,
   `Option<PostalAddress>`) and a type array with `"null"` (`["null", "object"]` with members is `type X = {…} | null`). A
   map of any JSON (`IReadOnlyDictionary<string, JsonElement>`) is `Record<string, unknown>`: check a value before use. A
   nullable member has no `Required` rule; the rules of a nullable record's members are skipped while it is `null`.
9. Types and constants no operation uses come from the backend's document root: `x-tarol-types` (schema names; each is
   exported as a type, an unknown name is a `GenerateError`) and `x-tarol-constants` (`export const Name = <literal> as
   const;`). Import them from the generated file; never copy a backend enum or constant by hand. A schema with
   `x-tarol-import` (a formatted text, a plan, a place on one) has its type in that npm package: install it.
10. A change with files (`x-tarol-files`) takes a `Blob` per file member and checks it with `FileSize`/`FileType` rules;
   a file view (`x-tarol-kind: file`) is `tarol(client).files.<op>(p)` → `Result<FileLink>` (a signed link), and
   `shapes.changes.<op>.files` describes the files (`types`, `maxBytes`, `optional`). See the `tarol-photos` skill.
11. An operation (`x-tarol-kind: operation`: it calls another system or makes a document) is
   `tarol(client).operations.<op>(input, { signal })`; one read with GET that answers JSON is in `queries`. A file answers a
   `FileAnswer`: `const r = await api.operations.runPdf({ run }); if (r.ok) saveFile(r.value);`. `rules.<op>` checks its body.
12. Results carry the operation's codes: `Result<undefined, PlaceBidCode>`; `r.violation.code === 'Bid.TooLow'` is checked
   by TypeScript. `errors.placeBid` lists them at run time.

## Example

```ts
import { asId, createClient } from '@clorat/tarol-client';
import { tarol } from './api';

const api = tarol(createClient({ baseUrl: '/api', tokens }));
const created = await api.changes.createAuction({ reserve: 100 });
if (created.ok) {
  const auction = asId<'Auction'>(created.value.id);
  const bid = await api.changes.placeBid({ auction, amount: 150 }, { expectedVersion: created.value.version });
  if (!bid.ok && bid.violation.kind === 'error' && bid.violation.code === 'Bid.TooLow') showTooLow();
}
```

## Common mistakes

| Mistake | What happens |
|---|---|
| `''` for a member that may be `null` and whose text may not be blank | the generated rules ask for nothing there, the server refuses `''`: send `null` (a generated form does) |
| `auctionSearch({ offset: 10 })` | TypeScript error: `offset` does not exist (keyset paging only) |
| `auctionSearch({ sort: 'Price' })` | TypeScript error: only the backend's sort members are allowed |
| an OpenAPI 3.0 document | `GenerateError: #/openapi: OpenAPI 3.0.x is not supported (3.1 or later)` |
| a schema the generator cannot type exactly | `GenerateError` with its JSON pointer; fix the backend contract, do not patch the output |
| a schema `Page<Order>`, an operation id `create-`, `{id}` in a path without its parameter | `GenerateError: … gives no identifier` / `… is not a path parameter`; name it in the backend |
| passing a row's or a URL's `string` where an `AuctionId` is expected | TypeScript error; brand it once with `asId<'Auction'>(s)` (a view row's `Guid Id` carries no `x-tarol-id`) |
| an operation without `x-tarol-kind` (an app's plain endpoint) | skipped with `tarol-codegen: warning: … skipped, no x-tarol-kind` and named in the header comment; call it with your own code. With `--strict` (`{ strict: true }`): `GenerateError: …/x-tarol-kind: x-tarol-kind is required` |
| hiding a plain endpoint from the document (`ExcludeFromDescription`) only to make the generator pass | not needed any more: it is skipped |
| `bid.violation.code === 'Auction.NotSeller'` on a `PlaceBid` result | TypeScript error: not one of `PlaceBidCode` or the client's own codes |

## Notes

The generated module imports only types from `@clorat/tarol-client`; its runtime is ≈ 85 B gzip per backend entry
(1,340 B for the sample's 16 entries, admin and search included).
