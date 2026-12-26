# Step 9: docs app and component catalogue

Decided by SV-11: an own Svelte + Vite app in `apps/docs`, static, deployed to GitHub Pages later.

* A page per component: live examples (real `.svelte` files, shown with their source), props table generated from the
  component's types, token list, keyboard table, a11y notes.
* Guides: first screen in minutes (shell + list + create form against the sample), forms and validation, push, theming,
  auth with Zitadel.
* Every page is visited by the e2e suite: axe (0 violations), CLS ≤ 0.01, screenshots (SV-12).
* No Storybook or Histoire dependency.

## Built (step 9)

**What exists** in `apps/docs` (`@clorat/tarol-docs`, private), next to the ArtFlow example screens of step 8:
* **A page per component**: 21 pages (every `.svelte` export of tarol-design and tarol-components, `FormField` shares the
  `ChangeForm` example): the `@component` doc, a **live example** (a real `.svelte` file under
  `src/catalogue/examples/`) with **its source** (`?raw`), the **props table** and a **keyboard table**.
* **Props from the types**: `scripts/props.mjs` reads each component's `Props` (or `<Name>Props`) interface with the
  TypeScript compiler: name, type, optional, bindable, the default from the `$props()` destructuring, the JSDoc. It writes
  `src/catalogue/props.json` on every `build`; `check:package` fails when the committed file is stale [verified with an
  edit]. The keyboard tables are written from the implementations and their tests (`src/catalogue/pages.ts`).
* **Tokens**: the 45 light defaults read from the shipped `tokens.css` itself (every `:where(.t-root)` block), with colour
  swatches. **Guides**: a first screen in minutes, forms and validation, push, theming, auth with Zitadel.
* The catalogue runs **without a backend**: its pages get an in-memory `TarolClient` (`src/catalogue/demo.ts`: 240
  auctions with keyset pages and sort, a view, a search, changes that refuse a bid below 100 with `amount: Range`), so it
  can be served statically (GitHub Pages later; no deploy in this PR).
* Theme and density switches in the header; `?theme=dark&density=compact` selects the initial look.

**Checks** (Playwright projects in `playwright.config.ts`; `artflow` now depends on a `sample` setup project, so the
catalogue needs no backend):
* `catalogue`: every component page and every other page (guides, tokens, home) in the light and the dark theme: it
  renders, its demo reads settle, **axe 0 violations**, **CLS ≤ 0.01** and INP ≤ 100 ms (the step 8 fixture); plus the props
  table of `Combobox` against its types and the `MenuButton` example driven by the keys of its table. **58 tests**, 3 runs
  in a row green, 26.6–27.5 s [verified].
* `visual` (SV-12): one screenshot per component × theme × density (**84**), `animations: 'disabled'`. It is skipped unless
  `TAROL_VISUAL=1`; the CI job `visual` runs it in `mcr.microsoft.com/playwright:v1.66.0-noble` in Playwright's default
  snapshot mode (a missing baseline is written and its test fails) and uploads new baselines and differences as the artifact `visual`. **No baselines are
  committed yet**: they must come from that container, and no job of this repository gets a runner (foundation.md). The
  spec was proven locally with throw-away images: unchanged 84 passed, with `--t-color-accent` changed 10 failed; the
  images were deleted [verified].

**Found by the checks and fixed**
* **CLS 0.028 / 0.014** on the `DataTable` and `DetailLayout` pages: the loading skeletons are shorter (table) or taller
  (detail) than the loaded content, so the page below moved. The examples reserve the loaded height; the components skill
  says to (a mistake row). The components themselves are unchanged (their skeletons cannot know the app's content).
* **axe `scrollable-region-focusable`** on code blocks; Svelte's a11y lint in turn refuses `tabindex` on a `<pre>`. Code
  blocks now wrap (`pre-wrap`) and never scroll, which satisfies both without a suppression.
* `import props from './props.json'` next to `$props()` made Svelte read `$props` as a store subscription of `props`
  (`e.subscribe is not a function` at start): renamed.
* A closing script tag inside a template literal in markup ends the component's script for the Svelte tooling: the
  guide's code lives in `src/guides/first-screen.ts`.
* The artflow paged-list scenario failed once in a combined run and did not repeat in 5 further runs (2 combined, 3
  alone); recorded here, not retried away.

**Size**: the docs app is 173.85 KB / 58.83 KB gzip JS and 16.06 KB / 3.22 KB CSS (every package, every example, the demo
client). It is not a package and has no budget.

## New components: their first visual baselines (2026-11-21)

Since 2026-12-06 the job no longer passes `--update-snapshots=missing`: Playwright 1.65 passes a test whose baseline it
had to write in that mode, and 8 components (32 images) had gone uncompared since the upgrade; their baselines are
committed now.

A new component page adds 4 screenshots (light/dark × comfortable/compact). The CI job `visual` runs in Playwright's
default snapshot mode, which writes a missing baseline and **fails its test**, so the first CI run of a pull request with a new component is red until its 4 images
are committed. They must come from the CI container (`mcr.microsoft.com/playwright:v1.66.0-noble`): images rendered
anywhere else differ in font rasterisation. The owner chose to keep this a manual step (SV-22: no workflow that writes to
the repository).

**Procedure** (once per new component):

1. Push the pull request; `visual` fails on exactly the new component's 4 tests and uploads the artifact `visual`
   (`apps/docs/e2e/__screenshots__` with the existing and the new images, plus `apps/docs/test-results`).
2. Download it: in the browser, the run's page → **Artifacts** → `visual`. From a session, list the run's artifacts
   (GitHub API `GET /repos/{owner}/{repo}/actions/runs/{run_id}/artifacts`), then fetch the archive URL of
   `download_workflow_run_artifact`: it redirects to Azure blob storage. The Tarol cloud environment allows
   `productionresultssa12.blob.core.windows.net`; GitHub may hand out another `productionresultssa*` host, which is then
   refused by the network policy and has to be added to the environment (exact host, no wildcard).
3. Unzip it into an empty directory outside the repository and copy **only the missing files**, so no existing baseline
   is replaced by accident:
   `cp -n <dir>/apps/docs/e2e/__screenshots__/<Component>-*.png apps/docs/e2e/__screenshots__/`.
   `git status` must show exactly 4 new files and no modified ones.
4. Look at each of the 4 images (theme, density, no cut-off content, no spinner left), commit them with the component
   (`docs: visual baselines for <Component>`), push. The next run of `visual` passes.

A changed component works the same way, but its images are **modified** files: the run fails with a diff
(`*-diff.png` in `test-results`); replace the old images only after reviewing the diff, and say why in the commit.

## GitHub Pages (SV-21, 2026-11-21)

The owner chose **the catalogue only**, deployed from `main` (SV-21). `.github/workflows/pages.yml`:

* `build` (every push to `main`, `workflow_dispatch`, and pull requests that change `apps/docs/**` or the workflow):
  installs, builds the packages, then runs Playwright's projects `pages` and `catalogue` against the **Pages build**
  (`VITE_TAROL_PAGES=1`; the Playwright `webServer` builds with the job's environment and serves it with `vite preview`).
  On `main` it uploads `apps/docs/dist` with `actions/upload-pages-artifact` v5.0.0 (`fc324d3…`, composite on
  `upload-artifact` v7.0.0).
* `deploy` (on `main` only): `actions/deploy-pages` v5.0.1 (`368f825…`, `node24`) to the environment `github-pages`,
  with `pages: write` and `id-token: write` for that job alone; everything else has `contents: read`.

**The Pages build** (`VITE_TAROL_PAGES=1`): `main.ts` neither signs in nor connects the push hub; the nav leaves out the
ArtFlow and admin example links, and `#/auctions…` and `#/admin` show "Needs the sample" with how to run them locally
instead of calling a backend (the search box of the ArtFlow screens is left out too). The `AdminApp` component page stays:
like every component page it runs on the in-memory demo client. Vite's `base` is `./`, so the assets load under the
project URL `https://clorat.github.io/Tarol-Svelte/` (the hash router needs nothing else). Without the variable the
build is unchanged.

**Checks**: `e2e/pages.spec.ts` (skipped unless `VITE_TAROL_PAGES=1`): the home page has no ArtFlow/admin link and a
component link, a `DataTable` page renders grid cells, `#/auctions` and `#/admin` show the note, **no request leaves the
site's origin**, and every script and stylesheet path is relative. `pages` 2 + `catalogue` 60 = **62 passed** (29.8 s)
locally [verified]. Deliberate violations: the two links shown again → `Expected: 0, Received: 2`; `base: '/'` → the
relative-path test fails [verified].

**Size** of the Pages build: JS 200,155 B (66,205 B gzip -9 / 58,026 B brotli), CSS 17,353 B (3,445 / 3,070); 3 files,
228 KB on disk [verified, Node zlib]. It still contains the ArtFlow and admin screens' code (imported statically, behind a
run-time branch); not worth a second entry for a docs site.

**What the owner does once**: Settings → Pages → Build and deployment → Source = **GitHub Actions**. Until then
`deploy` fails with "Get Pages site failed" [unverified: GitHub's documented behaviour, not seen here]; `build` and its
checks pass regardless.

## Test site (SV-56, 2026-12-26)

<https://svelte.dev.lorat.eu> shows the same catalogue on the development VM, behind the development sites' password.
`pages.yml` builds one image (`apps/docs/Dockerfile`: Caddy serving `apps/docs/dist` on `:8080`) from the build it has just
checked, checks that the image gets healthy and serves the page's script unchanged, and on `main` pushes it to
`ghcr.io/clorat/tarol-svelte-docs` as `sha-<commit>` and `main`. The private repository **CLorat/tarol-deploy** (stack
`stacks/svelte`) takes a new `main` within the hour, or at once with its Deploy workflow run by hand (stack `svelte`); the same
workflow with a tag `sha-<commit>` rolls back.

**What the owner does once**: after the first push to `main`, let tarol-deploy read the package `tarol-svelte-docs`
(package settings: public, or *Manage Actions access* with the repository `tarol-deploy`, role Read).
