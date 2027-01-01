# Dependencies

Every dependency is decided here with its version, licence (compatible with AGPL-3.0-only, SV-1), size and maintenance.
Runtime dependencies are rare and enforced by `eng/check-deps.mjs`; dev dependencies are added by the PR that needs them.

## Runtime

| Package | Used by | Version | Licence | Size (gzip) | Maintenance | Decision |
|---|---|---|---|---|---|---|
| `svelte` | peer of `tarol-svelte`, `tarol-design`, `tarol-components`, `tarol-admin`; also their dev dependency in the exact version, else Dependabot raises only the root and the apps and two versions are installed | ^5.58.0 | MIT | app baseline 15.8 KB | Svelte core team, weekly releases | SV-3 |
| `oauth4webapi` | `tarol-oidc` | 3.8.8 | MIT | 6.9 KB | single maintainer (panva), certified OpenID implementation, zero dependencies | SV-7 |

The editor for formatted text (`@clorat/tarol-richtext`) has no dependency from outside this repository: it takes the place of an editor library
(the plan counted 68 kB brotli for one) with 61 kB of our own ([richtext.md](richtext.md)).

## Development only (not shipped)

| Package | Version | Licence | Why |
|---|---|---|---|
| `axe-core` | 4.14.1 | MPL-2.0 | accessibility rules in every component test (P6); test-only, never bundled into a package |
| `@sveltejs/package` | 3.0.3 | MIT | builds the Svelte component packages (`svelte-package`); keeps `.svelte` sources for the app's compiler |
| `@size-limit/file` | 14.3.0 | MIT | measures the compiled bundles that `eng/bundle-svelte.mjs` writes |
| `@playwright/test` | 1.66.0 | Apache-2.0 | the e2e runner of `apps/docs` (SV-12); always the same version as `playwright` (one Dependabot group) |
| `web-vitals` | 6.2.3 | Apache-2.0 | INP and CLS in the e2e suite (P1); injected into the test page only, never a dependency of a package or the app |
| `testcontainers` | 12.2.2 | MIT | starts the Entra ID-shaped identity provider (navikt/mock-oauth2-server 2.1.10) for `tarol-oidc`'s container test, as Tarol-Net's integration tests do; test-only. Its optional `ssh2`/`cpu-features` install scripts do not run (SV-13): not needed for a local Docker socket [verified, the test passes without them] |

The rest of the toolchain (TypeScript, ESLint, Prettier, Vitest, Playwright, size-limit, publint, attw, API Extractor,
Vite, svelte-check) is listed with versions in `docs/migration/foundation.md`; all MIT or Apache-2.0.

## Updates (SV-57)

`dependabot-merge.yml` runs every 30 minutes and merges at most one Dependabot pull request: the oldest whose checks are all green, and
only while `ci.yml` is green on `main`'s head. It then starts `ci.yml`, `codeql.yml` and `pages.yml` on `main`, so each merge is proved
before the next. `eng/dependabot-merge.mjs` decides, and the run's summary says why a pull request was not taken.

| Merged without a person | Left to a person |
|---|---|
| npm minor and patch updates, with `build`, `e2e`, `visual` and `codeql` green | majors, pre-releases |
| minor, patch and digest updates of the images in `eng/images/Dockerfile`, with the jobs that run them green as well | an image's major |
| | updates of actions: workflows hold the rights to publish, and `GITHUB_TOKEN` may not change them |
| | a pull request that is not exactly one commit signed as Dependabot's, or changes more than manifests, the lockfile or that list |

- Dependabot looks every working day and proposes a release one day after it came out (`cooldown`; unset, it would be 3); security updates do not wait. No dependency runs an install
  script (SV-13).
- `pages.yml` puts each merge on the component catalogue and its test site (SV-56). A merge reaches no app by itself: a release still needs a tag, and runs the whole CI again.
- Each pull request was tested against `main` as it was then. Two that are green alone and red together turn `main` red, and nothing
  more is merged until a person has fixed it.
- `caddy`, under the component catalogue's image, is in `eng/images/Dockerfile` too; the job `pages` runs it.
- The image of the `visual` job follows `playwright` in `package.json`. When a new browser draws a component differently, the job stays red
  until a person has looked at the new screenshots.
- To stop it: Actions → Dependabot merge → Disable workflow. Started by hand, it is a dry run by default.
- **[unverified]** until its first merge: that `GITHUB_TOKEN` may merge and start the workflows here.

## Measured and rejected

| Package | Version | Licence | Size (gzip) | Why not |
|---|---|---|---|---|
| `@microsoft/signalr` | 11.0.0 | MIT | 19.9 KB | own client ≈ 1 KB (SV-8) |
| `oidc-client-ts` | 3.5.0 | Apache-2.0 | 21.9 KB | 3× `oauth4webapi`, iframe renew (SV-7) |
| `openapi-fetch` | 0.17.0 | MIT | 3.6 KB | own runtime 0.4 KB with Tarol semantics (SV-4) |
| `bits-ui` | 2.21.0 | MIT | +25.5 KB per dialog | own primitives +2.2 KB (SV-10) |
| `@melt-ui/svelte` | 0.86.6 | MIT | +16.9 KB per dialog | same (SV-10) |
| `tailwindcss` | 4.3.5 | MIT | 3.4 KB CSS (with global preflight) | plain CSS tokens 0.8 KB, nothing global (SV-9) |
