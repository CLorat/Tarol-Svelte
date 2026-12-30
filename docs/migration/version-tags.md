# Step 44: the version of a view behind a compressing proxy

Found while preparing the work that Tarol Meridian needs here. Labels as in the [philosophy](../architecture/philosophy.md).

## 1. What was wrong **[verified]**

The client takes the version of an aggregate from the strong tag of its view, and knew one form only: `"5"`. Two others reach it:

| Tag | From |
|---|---|
| `"5-<hash>"` | Tarol-Net, for a view built for its reader (`ChangeEndpoints.cs`, VA-1b) |
| `"5-zstd"`, `"5-gzip"` | Caddy with `encode zstd gzip`, when it compresses an answer (2.10.2 tried: a JSON of 2,000 bytes; one of 100 bytes keeps `"5"`) |

Then `version` was missing, the form had no `expectedVersion`, no `If-Match` was sent, and the server had nothing to compare: the second
of two people who edited the same record overwrote the first one's change without a word. It depended on the length of the answer, so a
small record worked and a large one didn't.

## 2. Behaviour change

* `Ok.version` is there for these tags, also after a 304. A form that sends it now gets `Stream.VersionConflict` where it overwrote before.
* `If-Match` sends the plain number, the only form the server takes. `If-None-Match` sends the tag as it came: Caddy takes its own ending off.
* A weak tag and one that doesn't begin with a number and a `-` give no version, as before.

No new API. A proxy that makes the tag weak (nginx with `gzip`) still takes the version away **[unverified]**.

## 3. Tests **[verified]**

`tarol-client/test/client.test.ts`: three tags with more behind the version, each also after a 304, seen failing first; six tags that name no
version.

## 4. Skill evaluation checklist

| Skill | Task | Expected | Mistakes to avoid |
|---|---|---|---|
| tarol-client | "Save only if nobody changed the record meanwhile" | `expectedVersion: view.version` | parsing the `ETag`, sending it as `If-Match` |
