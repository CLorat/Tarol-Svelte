# A screen's icon from the model

Asked by the owner on Dec 15, 2026, for Tarol Atlas, whose `App.svelte` writes about thirty snippets only to map each screen to
its picture (`icons={{ SitesScreen: sitesIcon, … }}`). Tarol-Language's D-60 lets a screen name its icon, `icon "server"`,
written into the manifest as `screens[].icon`; ScreenApp renders it through one snippet.

## Changes (every public API and behaviour change)

### `@clorat/tarol-components`

* `ScreenApp` takes **`icon?: Snippet<[name: string]>`**: for a screen whose model names an icon, it renders the snippet with
  that name in the navigation entry, decorative like `icons` (`aria-hidden`, sized by AppShell). An `icons` entry for the
  screen wins, so an app that passes `icons` today renders the same.
* `ScreenModel` has **`icon?: string`** (the manifest's `screens[].icon`).
* Without `icon`, or for a model without icons, nothing changes.

## Tests and proof that each check fails when broken

| Check | Where | Broken on purpose | Result |
|---|---|---|---|
| The model's icon renders through the snippet with its name, hidden from assistive technology; an `icons` entry wins; axe 0 | `tarol-components/test/screen-app.test.ts` | the snippet's branch never taken | 1 failed **[verified]** |

The rentals files in `apps/screens` are an older copy of Tarol-Language's output; the test's fixture gives `InvoicesScreen`
the icon `invoice` (its manifest entry and `navigation(roles)`), as a regenerated `screens.ts` would.

The component tests ran with Chromium at `/opt/pw-browsers/chromium` through a local, uncommitted `launchOptions` (the
cloud container has another Playwright browser build than the lockfile's).

## Bundle sizes

`ScreenApp` 29.48 KB gzip (was 29.44 KB, limit 29.5 KB), 24.82 KB brotli (limit 25 KB) **[verified]** (`pnpm size`).

## Skill evaluation checklist (`tarol-screens`)

* Task: "show the model's screen icons in the menu" → the agent passes `icon={snippet}` taking the name, and maps names to
  pictures in that one snippet; it does not write one snippet per screen in `icons`.
* Mistake to avoid: expecting a built-in icon set (there is none; the app owns its pictures), or expecting `icon` to win over
  an `icons` entry.
