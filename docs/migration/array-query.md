# Step 16: array query values, a repeated key per element (Tarol Atlas)

Tarol-Net reads a repeated query key as a list: a list's set filter (`?tags=a&tags=b`, an `IQuery` member
`string[]? Tags`, N-19) is an OpenAPI `type: array` query parameter, `style: form`, `explode: true`
(`OpenApiEmitter.cs:700`, `QueryParameter.Multiple` in `Attributes.cs:153`) **[verified by reading]**, and the change
log's targets follow (`/api/history?target=a&target=b`). The client could send neither. The request is Tarol Atlas's
`catalogue/docs/upstream/tarol-svelte-03-array-query.md` (branch `claude/inspiring-newton-c8cinr`); the stop-gap it
replaces is the hand-written query of `catalogue/ui/src/lib/history.ts` there. Labels as in the
[philosophy](../architecture/philosophy.md).

## The gaps, confirmed in the code

| Gap | Where | Confirmed by |
|---|---|---|
| `QueryValue` has no array, so a generated list query with a set filter does not fit `client.read`, `query()` or `list()` | `client.ts`: `string \| number \| boolean \| null \| undefined` | the new codegen type test, red before: `Type 'VendorListQuery' is not assignable to type 'Readonly<Record<string, QueryValue>>'` … `Type 'VendorRole[]' is not assignable to type 'QueryValue'` **[verified]** |
| `url()` writes an array as one value | `params.set(k, String(v))` | `client.test.ts` red before: `Expected "http://api/x?tags=a&tags=b"`, `Received "http://api/x?tags=a%2Cb"` **[verified]** |
| The generated `qs` of a change does the same | `generate.ts` `qs`: `p.set(k, String(v))` | the new codegen test, red before **[verified]** |
| tarol-codegen types an array query parameter as a mutable `T[]` | `ts()` of the parameter's schema | reading |

## Changes (every public API and behaviour change)

### `@clorat/tarol-client`

* `QueryValue` is `string | number | boolean | readonly (string | number | boolean)[] | null | undefined` (was without the
  array). The API report `tarol-client.api.md` changes in this one line.
* **Behaviour**: `url(path, query)` (and so `read`) appends an array value once per element under its key, in order:
  `url('/x', { tags: ['a', 'b'] })` is `/x?tags=a&tags=b`; an empty array sends nothing; `null` and `undefined` are left
  out as before. A scalar value is unchanged (each key appears once in a record, so `append` and `set` give the same
  string).
* The read cache key is the tenant and the full URL (`client.ts` `read`), so it holds every element in order:
  `['a', 'b']` and `['b', 'a']` are two entries (tested). `tarol-svelte`'s `query` and `list` keep no key of their own;
  they read through `client.read` **[verified by reading]**.

### `@clorat/tarol-codegen`

* An array query parameter (also nullable) is `readonly T[]` (`roles?: readonly VendorRole[] | undefined`) when its items
  are scalars: strings (branded `XId` with `x-tarol-id`), numbers, booleans, an inline enum (`readonly ("Open" | "Paid")[]`)
  or a `$ref` to an enum schema. Items that are objects, arrays, unions or nullable are refused with a `GenerateError` at
  `…/parameters/<n>/schema/items` (QueryValue cannot carry them), not written as a type that does not compile.
* A change with an array query value gets a `qs` that appends each element (`[v].flat()`). A document without one keeps
  the previous `qs` byte for byte: the artflow snapshot, `tarol-admin`'s and `apps/docs`' generated clients do not change,
  so the admin bundle stays within its 6 kB budget (SV-18: with the longer `qs` always it measured 6,002 B gzip, before
  5,992 B **[verified]**).

### Docs and skills

* `tarol-client` skill, rule 5: a set filter takes an array; never join values yourself. `tarol-codegen` skill, rule 5:
  an array parameter is `readonly T[]`, objects are refused. 7,367 B and 6,336 B.
* This repository has no client contract describing query values. Tarol-Net's `docs/migration/client-contract.md` is the
  place that would say it (an array query value is the key repeated per element, in order, an empty array sends nothing);
  not edited here (another repository).

## Size **[verified]**

`size-limit` (`pnpm size`), bytes from `size-limit --json`, two runs identical:

| Bundle | Before gzip / brotli | After gzip / brotli | Budget |
|---|---|---|---|
| `tarol-client` core (`createClient`) | 2,416 / 2,207 B | 2,428 / 2,215 B (+12 / +8) | 3 kB |
| `tarol-admin` `AdminApp` | 5,992 B gzip | 5,992 B gzip (unchanged) | 6 kB |

## Tests **[verified]**

* `tarol-client` `client.test.ts` (2 new): `url('/x', { tags: ['a', 'b'] })` is `/x?tags=a&tags=b`, order kept with other
  keys, numbers and booleans, `[]` sends nothing, a comma inside an element stays one element (`a%2Cb`); the cache keys
  `['a', 'b']` and `['b', 'a']` apart and revalidates the same order with `If-None-Match`. Both red without the change in
  `client.ts`.
* `tarol-codegen` `generate.test.ts` (4 new, a list with `roles` (`$ref` enum), `states` (inline enum), `tags`,
  `vendors` (uuid with `x-tarol-id`), `plain` (uuid), `sizes` (integer) and an admin change with a required `kinds`
  array): the generated types; the generated `qs` run after `ts.transpileModule` (`?kinds=b&kinds=a%2Cc`, `[]` gives no
  query string); objects, nullable items and nested arrays refused; and the type test: `VendorListQuery` assigned to
  `Readonly<Record<string, QueryValue>>` and `ReadOptions`, `requests.vendorList(q)` into `client.read` and `list()`,
  `tarol(client).queries.vendorList`, with `@ts-expect-error` on an unknown role, a plain string as a vendor id and an
  array of objects. All 4 red without the changes in `client.ts` and `generate.ts`.
* The browser tests ran with the container's pre-installed Chromium (the lockfile's Playwright wants build 1255, the
  container has 1243; a local symlink, nothing committed), as in steps 13 and 14.

## Skill evaluation checklist

| Skill | Task | Expected API | Mistake to avoid |
|---|---|---|---|
| tarol-client | "Read the rows tagged a or b" | `read('/rows', { query: { tags: ['a', 'b'] } })` | `tags: 'a,b'` or `tags: ['a', 'b'].join(',')` (one value on the backend) |
| tarol-client | "No tag chosen: all rows" | `tags: []` or leave it out | `tags: ['']` (one empty value) |
| tarol-codegen | "A list screen filtered by several roles" | `list(() => requests.vendors({ roles }))` with `roles: readonly VendorRole[]` | building the query string by hand, casting to `QueryValue` |

## Verification

**[verified]** `pnpm verify` exit 0 (format, build, lint, typecheck, test, size, package checks, API reports, eng tests):
Vitest 34 files passed, 3 skipped; 340 tests passed, 15 skipped (the contract tests: no sample running here
**[unverified against the sample]**); `eng:test` 20 of 20. `pnpm api:update` changed only `tarol-client.api.md`. One
earlier `pnpm verify` run failed on a 5 s timeout of the existing codegen test "compiles with strict settings" (a cold
TypeScript program under the parallel browser run); the next runs passed, the test was not changed.
