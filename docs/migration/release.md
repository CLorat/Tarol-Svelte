# Step 11: release

The same model as Tarol-Net step 17 (`docs/architecture/release.md` there), decided by SV-14:

* `release.yml` on tag `v*` (tags are pushed by the owner only): re-run `ci.yml` (`workflow_call`) → `pack` (build every
  package, size budgets, API Extractor check, `publint`/`attw`, versions equal to the tag, `CHANGELOG.md` has the version,
  notes from it) → `publish` behind the environment `release` (owner approval), `npm publish` to
  `https://npm.pkg.github.com` with `GITHUB_TOKEN` (`packages: write`), then `gh release create --verify-tag`.
  Pull requests and manual runs are dry runs that stop before `publish`.
* The tag must be on `main`. The public npm registry was excluded until SV-52 (below).
* Consumers need an `.npmrc` with `@clorat:registry=https://npm.pkg.github.com` and a token with `read:packages`, even
  for public packages (GitHub Packages requires authentication for installs [verified by reading GitHub's docs via search,
  not tried]).
* No `@clorat/tarol-*` npm package exists yet (owner, SV-14), so the first publish cannot hit the "name linked to another
  repository" 403 from Tarol-Net's step 17.

## Built (step 11)

* `.github/workflows/release.yml`: `ci` (`uses: ./.github/workflows/ci.yml`: build, lint, types, tests, budgets, package
  checks, API reports, e2e, visual) → `pack` → `publish`. Triggers: a tag `v*` publishes; `workflow_dispatch` and pull
  requests that change the release files are dry runs that stop after `pack` (`publish` runs only on a tag push).
* `pack`: the tag must be on `main` (`git merge-base --is-ancestor`); `eng/release.mjs version` turns the tag into the
  version (`v0.1.0-preview.1` → `0.1.0-preview.1`, anything else fails) and `set-version` writes it into every
  publishable `package.json`; then build, `pnpm size` (SV-15), `api:check`, `check:packages` (publint, attw, check-deps),
  `eng/release.mjs check` (scope `@clorat/tarol-*`, the version, AGPL, `publishConfig.registry` =
  `https://npm.pkg.github.com`, README, a shipped skill, and `## [<base version>]` in `CHANGELOG.md`; a dry run warns
  instead), `pnpm pack` of each package (pnpm resolves the internal `workspace:*` ranges to the version), the notes from
  the CHANGELOG section with the consumer's `.npmrc`, and the artifact `release`.
* `publish` (environment `release`, `packages: write`, `contents: write`): `npm publish` of exactly the tarballs `pack`
  verified, with `GITHUB_TOKEN`; a version already on the feed is skipped, so a re-run after a later failure is safe;
  pre-releases get the dist-tag `next`. Then `gh release create --verify-tag` with the notes.
* Pins: the same action SHAs as Tarol-Net (`checkout`, `setup-node`, `upload-artifact`, `download-artifact`; since
  2026-11-21 `upload-artifact` v7.0.2 and `download-artifact` v8.0.2, foundation.md "Node 24 actions").

**Verification** [verified locally; the workflow itself cannot run, no job of this repository gets a runner]:
* `eng/tests/release.test.mjs`: **6** tests (tags, the CHANGELOG section, a complete release and a pre-release, every
  missing piece reported as a deliberate violation, private packages skipped, the notes and their dry-run fallback), part
  of `pnpm eng:test`.
* A rehearsal of the tag path: `version v0.1.0-preview.1`, `set-version`, build, `pnpm pack` of the 6 packages: each
  tarball has the version, `@clorat/tarol-components` depends on `@clorat/tarol-design`, `-svelte`, `-client` at
  `0.1.0-preview.1`, and `@clorat/tarol-oidc`'s tarball has `README.md`, `LICENSE` and `skills/tarol-oidc/SKILL.md`; the
  versions were restored afterwards. `check 0.1.0 --dry-run` passes; without `--dry-run` it fails on the missing
  `## [0.1.0]` section, which the owner writes with the release.

**What the owner does for the first release**: make Actions run in this repository (foundation.md); create the
environment `release` with a required reviewer; move `[Unreleased]` to `## [0.1.0] - <date>` in `CHANGELOG.md` on `main`;
push the tag `v0.1.0` (or `v0.1.0-preview.1`). Never the public npm registry.

## The Tag workflow (2026-11-21, SV-20)

As in Tarol-Net (`tag.yml`, `docs/architecture/release.md` §2.1 there): **Actions → Tag → Run workflow** on `main` with a
version such as `0.1.0-preview.2`. It checks that the version is valid and not tagged yet, runs `eng/release.mjs check`
on the versions the tag will give the packages (set in the runner only, not committed), creates the annotated tag
`v<version>` on `main`'s head and dispatches `release.yml` on it. A tag pushed with `GITHUB_TOKEN` starts no workflow, so
`release.yml`'s `publish` now runs for a `workflow_dispatch` on a `v*` tag as well as for a pushed tag; on a branch a
dispatch stays a dry run. `publish` still waits for the environment `release`.

The first version is **`0.1.0-preview.2`**, Tarol-Net's current release (SV-20); `CHANGELOG.md` has the `## [0.1.0]`
section a `0.1.0-*` pre-release uses. Verified locally: `release.mjs version v0.1.0-preview.2`, `set-version`, `check`:
7 packages, 0 problems; the notes list the 7 packages. The e2e job pins Tarol-Net `main` at `9b68afc` (BC-18 merged).

## The first release: `0.1.0-preview.2` (2026-11-21)

The owner ran **Actions → Tag** with `0.1.0-preview.2` on `main` at `c95baf9` (PR #26 merged) [verified: run data and
logs read through the GitHub API]:

* **Tag** run [#1](https://github.com/CLorat/Tarol-Svelte/actions/runs/44895670161) (10:43:12Z, 13 s): created the
  annotated tag `v0.1.0-preview.2` on `c95baf9` and dispatched `release.yml` on it.
* **Release** run [#8](https://github.com/CLorat/Tarol-Svelte/actions/runs/44895682409) (`workflow_dispatch` on the tag,
  10:43:22Z → 10:48:49Z, all green): `ci / build`, `ci / e2e` (Tarol-Net `9b68afc`), `ci / visual` (88 baselines), then
  `pack`, then `publish`.
* **Published** to GitHub Packages with the dist-tag `next`, each at `0.1.0-preview.2`: `@clorat/tarol-admin`,
  `@clorat/tarol-client`, `@clorat/tarol-codegen`, `@clorat/tarol-components`, `@clorat/tarol-design`,
  `@clorat/tarol-oidc`, `@clorat/tarol-svelte` (7 packages; each tarball lists its `skills/tarol-*/SKILL.md` in the
  `npm notice` output).
* **GitHub pre-release**: [tarol-svelte 0.1.0-preview.2](https://github.com/CLorat/Tarol-Svelte/releases/tag/v0.1.0-preview.2),
  notes from the `## [0.1.0]` section of `CHANGELOG.md`.

**`publish` did not wait for an approval**: the job was created at 10:48:27Z and started at 10:48:31Z, with no waiting
state between. The environment `release` has no required reviewer (or did not exist and was created by the run). The
owner adds one under Settings → Environments → `release` → Required reviewers before the next tag; until then any run of
Tag publishes without a second look.

## The consumer check (SV-23, 2026-11-21)

**By hand first**, on the published `0.1.0-preview.2`, in a scratch app outside the repository: an `.npmrc` with
`@clorat:registry=https://npm.pkg.github.com` and a token with `read:packages` (saved by the owner as a network secret of
the session's environment, never in chat), `npm install` of the 7 packages at `0.1.0-preview.2` with `svelte`, `vite`
and `@sveltejs/vite-plugin-svelte`: all 7 at that version, each with its `skills/tarol-*/SKILL.md` in `node_modules`;
a page with `createClient`, `setTarol`, `ThemeRoot`, `QueryState` and `DataTable` built (78.01 KB / 30.12 KB gzip JS,
7.34 KB / 1.95 KB CSS) and rendered its rows in Chromium with 0 page errors [verified]. It found one bug: **the installed
`tarol-codegen` bin did nothing and exited 0** (codegen.md §8, fixed in PR #28).

The owner chose to make it a job (SV-23): **`consumer`** in `release.yml`, after `publish` (`packages: read`,
`GITHUB_TOKEN`), runs `node eng/consumer.mjs <version>`, which does the same in a temporary directory: `ignore-scripts`,
the 7 packages from GitHub Packages plus Svelte, Vite and the plugin at the repository's versions; every package at the
version with its skill; the installed bin generates the sample's client from the codegen fixture; the page builds and
renders its 2 rows (stub `/api/auctions` on a local server) in the repository's Playwright Chromium. Every problem is
listed; any problem fails the job. `--from <dir>` installs `.tgz` files instead (with `overrides`, so their own
`@clorat` dependencies resolve to the other tarballs), for a rehearsal before a tag.

**Verification** [verified]:
* Against the published `0.1.0-preview.2`: `problem: tarol-codegen: the installed bin wrote no client`, exit 1: the real
  bug is the deliberate violation, and nothing else is reported.
* Against tarballs packed from PR #28 (the fix) as `0.1.0-preview.9`: `7 packages at 0.1.0-preview.9 installed, skills
  present, bin and page work`, exit 0.
* `eng/tests/consumer.test.mjs`: 3 tests (the package list; a complete install; a missing package, another version and a
  missing skill, each reported), part of `pnpm eng:test`.

The release is out when `consumer` runs; a red job means the version is broken for consumers, and the next version fixes
it (a version on the feed is never replaced). `0.1.0-preview.2` fails this check: the next release, with #28, passes it.

## `0.1.0-preview.3` (2026-11-21)

The owner asked for the next release of both repositories. Tarol-Net `main` was still its `v0.1.0-preview.2` commit
`9b68afc`, so Tarol-Net `0.1.0-preview.3` (Tag dispatched by this session at the owner's request) has the same code; it
is cut to keep the versions equal (SV-20), and the `e2e` pin `9b68afc` stays right. tarol-svelte `0.1.0-preview.3`
ships the codegen bin fix (#28), and is the first release with the `consumer` job (#32). Before the tag, the
`[Unreleased]` entries move into `[0.1.0]` as "in 0.1.0-preview.3" parts, which the release notes use; `release.mjs
check 0.1.0-preview.3`: 7 packages, 0 problems [verified].

## 0.1.0-preview.5 (2026-11-22)

Built against Tarol-Net `0.1.0-preview.5` (`380f177`, BC-23 and BC-25), which the `e2e` job now pins; there is no
tarol-svelte `0.1.0-preview.4` (SV-20: the next real release takes Tarol-Net's version). Shipped in the same pull request
as the work it releases (SV-29). `release.mjs check 0.1.0-preview.5` after `set-version`: 7 packages, 0 problems
[verified]. The environment `release` has no required reviewer, which the owner accepted (SV-30).

## 0.1.0-preview.6 (2026-11-26)

Built against Tarol-Net `0.1.0-preview.6`: its code is `main` after Tarol-Net #126 (`c9b662b`, Tatalu rounds 2 and 3, the audit
packages), which the `e2e` job now pins; Tarol-Net's ship commit changes no code. Brings TS-22 … TS-41 (the client side of rounds
2 and 3). `release.mjs check 0.1.0-preview.6` after `set-version`: 7 packages, 0 problems [verified].

## 0.1.0-preview.11 (2026-12-04)

Built against Tarol-Net `0.1.0-preview.11`: the head of its ship PR, Tarol-Net #149 (`cf1ce15`: BC-19 … BC-22, N-5, N-16), which
the `e2e` job now pins (#149's last commit changes only a SignalR test). The first pin (`05a5c32`, before the ship PR) failed the e2e on two real gaps **[verified]**: the 401's new
`requestId` (BC-21, the test expected none) and the export's `JsonElement` members, whose untyped schema `{}` stopped
`tarol-codegen`; Tarol-Net #149 types them as `JsonObject` (`type: object`). The codegen fixture, its snapshot and the generated
clients of `apps/docs` and `@clorat/tarol-admin` are regenerated from the sample's document at that commit. The admin e2e
now expects the one superseded projection version the sample keeps since BC-22 (`Drop bid-count v1`). There are no tarol-svelte `0.1.0-preview.7` … `0.1.0-preview.10`
(SV-20: the next release takes Tarol-Net's version). The packages change only by `oauth4webapi` 3.8.9; the rest since
`0.1.0-preview.6` is development dependencies (Svelte 5.59.2, Vite 8.4.0, Playwright 1.65.1).

## 0.1.0-preview.12 (2026-12-05)

Built against Tarol-Net `0.1.0-preview.12`: `main` after Tarol-Net #150 (`4aaab83`: application events, keyed topics, presence,
messaging.md §29–§30), which the `e2e` job now pins; Tarol-Net's ship PR #151 changes no code. Brings the keyed `subscribe`,
codegen's `keyed` and `presence` topics and `live(…, { key, onMessage })` (docs/migration/app-events.md). The sample's document
is unchanged by it (no application events there: `keyed` and `presence` are written only for such topics) **[verified by
reading]**, so the codegen fixture and the generated clients stay as they are; the release CI's e2e checks that against the
pinned backend.

## 0.1.0-preview.13 (2026-12-05)

Built against Tarol-Net `0.1.0-preview.13`: `main` after Tarol-Net #158 (`96faeba`: Tarol Atlas upstream requests 01 to 04 —
copied query columns, `[Unique]` keys, `MapAudit` in the OpenAPI document, several audit targets in one query — and N-19, set
filters from the request), which the `e2e` job now pins; Tarol-Net's ship PR #159 changes no code. Brings the `Graph` and the
list screen (`ListScreen`, sortable `DataTable` over `rows`, `toCsv`; docs/migration/graph.md, list-screen.md). The sample's
document at `96faeba` equals the codegen fixture except for the server URL (the API started alone against PostgreSQL, its
`/openapi/v1.json` compared member by member; the client generated from it is the committed one) **[verified]**, so the
fixture and the generated clients stay as they are. The full e2e was not run here (Docker Hub refused the image pulls with
429); the release CI's `e2e` job runs it against the pinned backend.

## 0.1.0-preview.14 (2026-12-06)

Built against Tarol-Net `0.1.0-preview.14`: CLorat/Tarol-Net#160 at `b2fe649` (N-21, `[Read]` on an optional reference; the
OpenAPI items of a list of ids), which the `e2e` job now pins; that PR's ship commit changes no code. If #160 is merged
with a merge commit, the pin may move to it (same code). Brings array query values (docs/migration/array-query.md, Tarol
Atlas's request 03). The sample's API has no list of ids (its only `IReadOnlyList<Id<…>>` is a worker method), and every
array in the codegen fixture already has `items` **[verified by reading]**, so the fixture and the generated clients stay
as they are. The e2e was not run here (no Docker); the release CI's `e2e` job runs it against the pinned backend.

## 0.1.0-preview.15 (2026-12-06)

Built against Tarol-Net `0.1.0-preview.15`: its `main` at `9706590` (findings #162, rollup columns #163, the change log's
target array #161 and bounds #164), which the `e2e` job now pins; its ship PR CLorat/Tarol-Net#165 moves public API and
diagnostic files and the changelog only, so it changes no code. Brings the change history (docs/migration/change-history.md)
and screens from the model (docs/migration/screens.md). Before, the `e2e` job pinned `f218a22` (#164); `9706590` adds
#163, which the samples don't use.

## The weekly security test (2026-12-24)

`security.yml`, Mondays 05:57 UTC, by hand, and on a pull request that changes it; Tarol-Net's `security.yml` is the model
(its docs/migration/release.md §25 has the reasons). CodeQL keeps its own schedule.

| Job              | What                                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------------- |
| `dependencies`   | `pnpm audit --prod` (any severity) and OSV-Scanner over `pnpm-lock.yaml` (any severity, development included)        |
| `secrets`        | gitleaks over every commit                                                                                           |
| `workflows`      | actionlint, zizmor (high)                                                                                            |
| `security-tests` | `pnpm lint`; the tests of tarol-oidc, tarol-client and tarol-codegen, with the identity provider in Testcontainers |

- **Exceptions of OSV-Scanner** are in `osv-scanner.toml`, each with a reason and an end (2027-03-31): one moderate advisory
  in `semver` below API Extractor, which no application installs. Three more, in `minimatch` and `glob` below testcontainers, ended
  when those left the lockfile ([step 49](found-in-use.md#7-exceptions-that-matched-nothing-verified)).
- **Lint rules** (`eslint.config.js`, also in CI): `eslint-plugin-svelte`'s recommended set already refused `{@html}`; new are
  its `svelte/no-target-blank`, and ESLint's `no-eval`, `no-new-func`, `no-script-url` and `no-restricted-properties` for
  `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `srcdoc`, `createContextualFragment` and `document.write`. The last one is
  off in tests, which clear the page with `innerHTML = ''`. No source file needed a change.
- **`release.yml`** sets `package-manager-cache: false` on setup-node: a release never reads a cache another run wrote (zizmor,
  cache-poisoning).
- **Proved** **[verified]**: a component with one violation of each rule fails the lint on each; without `osv-scanner.toml`
  OSV-Scanner fails on the four there were; it also fails when osv.dev cannot be reached. **[unverified]**: the workflow on GitHub.

## The SBOM (2026-12-25)

Asked for by the owner, for the three Tarol repositories. Every GitHub release has `tarol-svelte-<version>.cdx.json`, a CycloneDX
1.6 SBOM that `eng/sbom.mjs` writes in `pack` from the tarballs: each package with the SHA-512 of the file `publish` pushes and
the dependencies of the `package.json` inside, and each third-party package at the lockfile's version and hash (today only
`oauth4webapi`). Peer dependencies (`svelte`) are the application's and not listed. `cyclonedx-cli`, pinned by digest, checks it
against the schema; a dry run does the same. No package and no public API changes.

The release is created after the packages are published, so an SBOM on a release also says that its packages are on the feed.
`tarol upgrade` and the `roll-forward` workflow of Tarol-Language, with which products move to a new version, rely on that:
[roll-forward.md](https://github.com/CLorat/Tarol-Language/blob/main/docs/roll-forward.md).

- **[verified]** The SBOM of the 7 packed packages passes the schema; `eng/tests/sbom.test.mjs` has 2 tests with the refusals.
  The step passed on GitHub's runners in a dry run of `release.yml`.
- **[unverified]** That the feed serves the pushed bytes unchanged.

## The public npm registry (2026-12-25, SV-52)

Decided by the owner ("Soll auch dort erscheinen"): the packages are on npmjs.org as well as on GitHub Packages.
The job `publish-npmjs` publishes the same `.tgz` files to registry.npmjs.org after `publish`. It is a job of its own, so a refusal there
stops neither the GitHub release nor GitHub Packages, and can be re-run alone (a published version is skipped). It uses
[trusted publishing](https://docs.npmjs.com/trusted-publishers/): npm accepts GitHub's identity token, and no token is stored.

It is on since `0.8.0-beta.8`. The owner did this once; a new package needs steps 2 and 3 again:

1. An account on npmjs.com with two-factor login, and the scope `@clorat`: the user name `clorat`, or a free organization of that name.
2. The first version with a token, because npm takes a trusted publisher only for a package that exists. On npmjs.com, a granular
   access token: 7 days at most, read and write, only the scope `@clorat`, bypass 2FA. The first eight (`0.8.0-beta.7`,
   `@clorat/tarol` included) went up with a one-time workflow, `npm-first.yml` in commit `ea6e40c`; it, its secret `NPM_TOKEN` and
   the token are deleted after use. `@clorat/tarol-richtext` got an empty `0.0.0-first` the same way before its first release
   (2027-01-01, workflow in commit `e3370f7`), so that no release has to stop halfway.
3. For each package on npmjs.com → Settings → Trusted publisher → GitHub Actions: organization or user `CLorat`, repository
   `Tarol-Svelte`, workflow file `release.yml`, environment `release`, and under the allowed actions tick `npm publish`. Without the tick npm answers the
   publish with 403 "OIDC permission denied for this action" (`@clorat/tarol-richtext` at `0.8.0-beta.17`); tick it, then re-run the
   failed job. Do this shortly before a release: a new entry may lapse when nothing is published with it for two days.
4. This repository → Settings → Secrets and variables → Actions → Variables → **Repository variables**: `NPM_PUBLIC` = `true`. In the
   environment `release` it has no effect: the job's `if` is checked before the environment is opened, and the job is skipped.

Deleting `NPM_PUBLIC` switches it off. Until an application changes its `.npmrc`, it goes on
installing from GitHub Packages.

**Which version an install gets.** On npmjs.org a pre-release is `latest` until the package has a stable version, and `next` after that. The first
upload made `0.8.0-beta.7` `latest`, and later betas moved only `next`. `next` stays at `0.8.0-beta.13`: a publish sets one tag, and moving
another needs the permission "Allow npm dist-tag" on each trusted publisher. On GitHub Packages a pre-release stays `next`.

**Provenance** is asked for with `--provenance`. npm should add it by itself with trusted publishing, but `0.8.0-beta.8` to `0.8.0-beta.13` have none, and
the log does not say why. With the flag a publish without it fails.

- **[verified]** npm 10.9.9 and 11.21.3 send a package whose `publishConfig` names another registry to the one in the flag.
- **[verified]** `0.8.0-beta.8`: npm accepted the seven packages and `@clorat/tarol` by trusted publishing, with no token.
- **[unverified]** That npm accepts the provenance: the first publish with the flag shows it.
- **[unverified]** The two days in step 3: they are from a web search, not from npm's page.
