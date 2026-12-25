# The generated client holds only the generator's code

A security step for `@clorat/tarol-codegen`. An OpenAPI document is data, often fetched from a URL; the generated module is
code that runs in the app, in tests and in CI.

## 1. What was wrong **[verified]** (`packages/tarol-codegen/test/hostile.test.ts` on `main`'s source: 21 of 21 payloads failed)

| Text of the document | Written into | What a crafted text did |
|---|---|---|
| a path | a template literal | a backtick or `${…}` ran code when the request was built |
| the path of a skipped operation | the `//` header | a line end ran code at import |
| a topic's name, `version`, `presence` | a block comment | `*/` left the comment; in `presence` it ran code at import |
| a query name of a change or an operation | a destructuring pattern and an object literal | code when the request was built |
| an operation id, a schema name, a stream, an `x-tarol-id`, a topic's short name | names of the module | punctuation at the end stayed in the name |
| any text holding `const enc = encodeURIComponent;`, `%IMPORTS%` or the import line | anywhere | the generator searched its own output for them to insert lines, and could insert in the middle of a comment |

Descriptions, enum values, codes, rules, constants and path parameter names were already escaped or checked.

## 2. Changes (every behaviour change)

* **Fix**: each text is escaped for the place it is written to: `inBlock`, `inLine`, `template`, `JSON.stringify`.
* **Fix**: the module is put together from its parts; nothing is searched for in the text.
* **Behaviour change**: a `GenerateError` for a name that is no identifier (letters outside ASCII stay valid) and for a
  `{name}` in a path without its path parameter. The module did not compile in these cases before.
* **Behaviour change**: a warning on stderr is one line without control characters, as errors are.
* No API change. The output is the same for every ordinary document: compared byte for byte with the build of `main` for
  the documents in this repository (docs, screens, admin, the sample) and the rentals example of Tarol-Language, and by the
  reviewed snapshot. **[verified]**

Nobody has to regenerate: a module that was generated from a trusted document is the same.

## 3. Tests

`hostile.test.ts` takes a document with every construct the generator writes text of, puts each of 21 payloads into every
string, number and member name, one at a time, and parses each module: no syntax error, no statement but the generator's
declarations, the payload never an identifier of the code. A refused document counts as closed.

## 4. Not changed

* A document still decides the paths, methods and types. A tampered one can point the app to another endpoint of its own
  backend: generate from a source you trust, and review the diff.
* The CLI reads a document over plain `http:` without a warning; the README's example is a local backend.

## 5. Skill evaluation checklist (`tarol-codegen`)

| Task | Expected | Mistake to avoid |
|---|---|---|
| "The generator says a name gives no identifier" | rename the operation id or the schema in the backend, generate again | editing the generated file; changing the saved document by hand |
