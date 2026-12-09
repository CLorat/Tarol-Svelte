# Findings pushed to the page (ThermoSphere gap 48, Tarol-Language N-10)

ThermoSphere's alerts are findings (Tarol-Net's `GET /findings`, evaluated when read). ScreenApp's findings page and its
navigation count read them again on a timer (ThermoSphere passes about 15 s), so a new alert showed up to 15 s late. Tarol-Net
now pushes a UI event when a projection that a finding reads has written rows (`e.FindingsChanged()`, BC-34); this step lets
the page and the count read again when it arrives. Every public API or behaviour change is listed here. Labels as in the
[philosophy](../architecture/philosophy.md).

## Decisions of this step

* **The existing live query, no new client code.** `query(…, { live })` (tarol-svelte) already re-reads on a topic's
  messages, coalesces a burst into one read in flight and one after it, reads after the message's `position`
  (`Tarol-Read-After`) and again after every reconnect. `FindingsPage.live` and `Findings`' `live` pass the topic to it; no
  dependency, no subscription code of their own.
* **A topic, not a flag.** The option is the topic's name (or tarol-codegen's `topics.<name>`, a `LiveTopic`), as for any live
  query: the backend's application name is its prefix (`<app>.findings-changed`) and the app may rename it.
* **The timer stays.** A finding that only the clock changes (a sensor silent for an hour) has no write and so no message;
  `refresh` is the fallback and keeps its default (15 s). Without a push connection in `setTarol` the option does nothing,
  as `query(…, { live })` does; only the timer reads.
* **Read once.** The topic is taken when the page and the count are created, as a query's options are (`untrack`); a changed
  topic needs the component again.

## Contract with the other repositories

* **Tarol-Net** (BC-34, built in parallel: Tarol-Net `docs/migration/messaging.md` §34): `AddUiEvents(app, json, e =>
  e.FindingsChanged())` publishes on `<app>.findings-changed`, per tenant, an empty `data` (`{}`), `subject: null`, and
  `position` (the last projection batch's `Tarol-Position`); at most once a second per tenant, the first at once. The app adds
  a subscribe rule and maps the hub (`MapMessageHub`, the token from `?access_token=`).
* **Tarol-Language**: nothing yet; ThermoSphere passes the topic by hand (`findings={{ …, live: 'thermosphere.findings-changed' }}`).

## Changes (every public API and behaviour change)

* `@clorat/tarol-components`: **new** `FindingsPage.live?: string | LiveTopic` (ScreenApp's `findings`) and `Findings`' prop
  `live`. With it the count's query and the page's query subscribe to the topic (two subscriptions on one connection) and
  read again on each message, after its position, and after a reconnect. Without it nothing changes.
* The API report of tarol-components (`pnpm api:update`) and the docs app's `props.json` (generated) list the new member.

## What ThermoSphere changes

`ui/src/App.svelte`: `setTarol(client, connectPush({ url: '/api/tarol/messages', tokens }))` and `live:
'thermosphere.findings-changed'` in its `findings`; its `refresh` may stay at 15 s or grow, for silent sensors only. The host
(Tarol-Net side): `AddUiEvents("thermosphere", …, e => { e.FindingsChanged(); e.Rules.Subscribe("thermosphere.findings-changed"); })`
and `app.MapMessageHub()` with the hub path's `access_token`.

## Bundle sizes **[verified]**

Measured with tarol-components' `size` script (Vite + Svelte compiler, production, tarol-design and Svelte external),
2026-12-08, before and after on the same build of the other packages (deterministic: the same bytes on every run):

| Entry | Before | After | Budget |
| --- | --- | --- | --- |
| tarol-components `ScreenApp` | 25.92 kB gzip, 22.04 kB brotli | 25.96 kB gzip, 22.09 kB brotli | 26.5 / 22.5 kB (SV-43, unchanged) |

The 40 B are the option passed to two queries; the subscription is the existing live query's.

## Tests **[verified]**

* tarol-components, in Chromium with axe (`test/records.test.ts` over `fixtures/Trailers.svelte`, a push double):
  a message on the topic reads the count and the page again (2 → 3, three findings listed), both with `readAfter` at the
  message's position, and a reconnect reads both again; without `live` nothing subscribes and a message reads nothing.
  **Fails without the change** [verified]: with ScreenApp and Findings as before, the first test fails (no re-read). 165 passed
  (was 163).

## Skill evaluation checklist

| Skill | Task | Expected API | Mistake to avoid |
| --- | --- | --- | --- |
| tarol-screens | "Show a new alert in the menu's count at once" | `findings={{ …, live: '<app>.findings-changed' }}` and a push connection in `setTarol` | `refresh: 1000`; a `live()` handler that calls `refresh()` by hand |
| tarol-screens | "Drop the timer now that findings are pushed" | keep `refresh` | `refresh: 0`: a finding only the clock changes never shows |

## Verification

* **[verified]** `pnpm format:check`, `pnpm build`, `pnpm lint` (0 warnings), `pnpm typecheck` (every package and app: 0
  errors, 0 warnings), `pnpm size`, `pnpm check:packages`, `pnpm api:check` (after `pnpm api:update`), `pnpm eng:test` (20
  passed).
* `pnpm test` can't launch here (the lockfile's Playwright wants Chromium build 1255; the container has 1243): tarol-components'
  tests ran with a local config over the container's build (under `node_modules`, not committed), as in the steps before.
* **[unverified]** Against a running Tarol-Net hub: the contract above is Tarol-Net's test (`FindingsChangedTests`, a real hub
  and .NET clients); a browser against it is ThermoSphere's step after a release.
