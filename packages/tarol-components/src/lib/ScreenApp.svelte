<!--
  @component
  An app from the model with no screen-specific code: an AppShell with the navigation the caller's roles may open
  (`navigation(roles)`, grouped by the model's navigation groups, each headed by its text `nav.<group>`), and a hash router (`#/rentals/<id>`): a route per screen,
  per further list of a screen, and per view (`/rentals/:id`), the app's own `routes` first, and a not-found page. Each list
  read gets the default list page, each view the default detail with the screen's actions; every level can be replaced
  through the overrides (a screen, a page, a cell, a detail field, an aside, a form input). It needs a ThemeRoot (texts) and
  `setTarol` (the client) above it.

  A screen the model puts under another one (`navigation.under`) is a tab of that screen's page: one entry in the
  navigation, a row of links above each of the pages. A screen the app writes (`code`) is rendered by the app's `routes` or
  `screens`. With `navFold` each group folds, and the one of the page shown is open.

  With `windows={PageWindows}` any page can go into a browser window of its own (tarol-design's `Undock`), e.g. a list or a diagram on a
  second screen: it stays there while the app goes on, and a link followed in it opens in the app's window. A link with
  `data-t-stay` changes the page of the window it is in instead (the other sites of a diagram).

  Hash routing needs no server configuration (any static host serves `index.html` for every link), keeps no history entry
  per filter, and needs no dependency.
-->
<script module lang="ts">
  import type { LiveTopic } from '@clorat/tarol-svelte';
  import type { Component, Snippet } from 'svelte';
  import type { PageWindowsProps } from './PageWindows.svelte';
  import type { ScreenRichText } from './formatted.js';
  import type { ScreenPlans } from './plans/screen-plans.js';
  import type { UserResolver } from './users.js';
  import type { ScreenOverrides } from './screen-context.js';
  import type { Finding, Notation, ScreenApi, ScreenAppModel, ScreenModel } from './screens.js';

  /** ScreenApp's findings page (`Findings`) and its navigation entry, which counts the findings that need someone now. */
  export interface FindingsPage {
    /** Its route (`/findings`). */
    readonly route: string;
    /** Its title, in the navigation and as the page's heading. */
    readonly title: string;
    /** What the page lists (the read's query). Default: the first 200 findings. */
    readonly filter?: Readonly<Record<string, unknown>> | undefined;
    /** What the navigation counts: a findings filter (`{ code: ['annotation-due'] }`); the backend answers the total. Default: the errors. */
    readonly count?: Readonly<Record<string, unknown>> | undefined;
    /** The text when nothing needs attention. */
    readonly empty?: string | undefined;
    /**
     * How often the page and the count are read again, in milliseconds. Default: 15 000. With `live` it is the fallback for
     * findings that only the clock changes (a sensor silent for an hour), which no message tells.
     */
    readonly refresh?: number | undefined;
    /**
     * The push topic that says the findings changed (Tarol-Net's `e.FindingsChanged()`: `<app>.findings-changed`, or
     * tarol-codegen's `topics.findingsChanged`): the page and the count are read again on each message (after its
     * `position`) and after a reconnect. Needs a push connection in `setTarol`; without one only `refresh` reads. Read once.
     */
    readonly live?: string | LiveTopic | undefined;
    /** The link of a finding whose aggregate no screen shows. */
    readonly fallback?: ((finding: Finding) => string | undefined) | undefined;
    /** Findings the app computes, of the backend's shape: on the page in the backend's order, and counted by `count`. */
    readonly extra?: readonly Finding[] | undefined;
    /** The navigation entry's icon, as a screen's in `icons` (S-14). */
    readonly icon?: Snippet | undefined;
  }

  /** The props of ScreenApp. */
  export interface ScreenAppProps extends ScreenOverrides {
    /** Tarol-Language's `app` (screens.ts): screens, reads, pickers, hints, errorFields, `navigation`, `actions`. */
    app: ScreenAppModel;
    /** tarol-codegen's `requests`, `rules` and `shapes` (`{ requests, rules, shapes }` from the generated module). */
    api: ScreenApi;
    /** The caller's roles, to show and hide screens and actions (the server decides). */
    roles: readonly string[];
    /** The model's texts for the current language (Tarol-Language's `messages.ts`), for labels. */
    texts: Readonly<Record<string, string>>;
    /** The app's name in the header. */
    title: string;
    /** The navigation's accessible name. */
    navLabel: string;
    /** Extra routes (`/map`, `/systems/:id/history`), matched before the generated ones: the route's parameters. */
    routes?: Readonly<Record<string, Snippet<[params: Readonly<Record<string, string>>]>>> | undefined;
    /** Extra navigation entries (`<li>` elements), before the screens. */
    nav?: Snippet | undefined;
    /**
     * Extra navigation entries in a group (`<li>` elements), by the model's group name (`{ Landscape: snippet }`): after
     * the group's screens; a group the roles see no screen of shows them alone, after the model's groups.
     */
    navGroups?: Readonly<Record<string, Snippet>> | undefined;
    /**
     * An icon per screen (by its name: `SystemsScreen`), before its title in the navigation, e.g. an inline `<svg>`
     * (AppShell sizes it to 1.25em). Decorative: hidden from assistive technology, the title names the link.
     */
    icons?: Readonly<Record<string, Snippet>> | undefined;
    /**
     * The icon of a screen whose model names one (`icon "server"`, Tarol-Language D-60: the manifest's `screens[].icon`),
     * rendered with that name, so one snippet serves every screen. Decorative, like `icons`, whose entry for a screen wins.
     */
    icon?: Snippet<[name: string]> | undefined;
    /** Header actions (sign-out, reload). */
    actions?: Snippet | undefined;
    /** The route of `#/` and of an empty hash. Default: the first screen the caller may open. */
    home?: string | undefined;
    /**
     * The hash path the app lives below (`/admin`: `#/admin/rentals/1`), when it is part of a page with a router of its
     * own. Default: none, the app owns the whole hash.
     */
    base?: string | undefined;
    /** A findings page (`Findings`) at its route, with a navigation entry and the count of what needs someone now. */
    findings?: FindingsPage | undefined;
    /**
     * The locale values are written in (`Intl`), e.g. `en-GB` for English texts with British dates. Default: ThemeRoot's
     * `locale` (S-13).
     */
    locale?: string | undefined;
    /** How dates, instants and durations are written (`Intl` options, the style of durations). Default: the locale's. */
    notation?: Notation | undefined;
    /**
     * Names the users that members typed `User` hold (`ReadModel.users`, S-15), e.g. `usersFrom(client)`; called once per
     * page with its ids. Without it a user is shown by its id.
     */
    users?: UserResolver | undefined;
    /**
     * What formatted texts need of the app: the search for `@`, the names of what a text leads to, its pictures and own
     * kinds. The editor and the reading view are loaded only where a text is shown.
     */
    richtext?: ScreenRichText | undefined;
    /**
     * What the plans of forms and details need of the app: where their files are, how one is stored, and on whose plans a
     * place may be. What shows and changes them is loaded only where a view or a form has one.
     */
    plans?: ScreenPlans | undefined;
    /**
     * Whether the form of a command (`startRental`) asks before somebody leaves it with something that isn't saved. Default:
     * each does.
     */
    ask?: ((command: string) => boolean) | undefined;
    /** The menu's head, above its entries (the app's badge); `closed` is the menu's state. */
    navHead?: Snippet<[closed: boolean]> | undefined;
    /** The menu's foot, below its entries (the user, sign-out); `closed` is the menu's state. */
    navFoot?: Snippet<[closed: boolean]> | undefined;
    /**
     * The menu closed to its icons (bindable; AppShell's `navClosed`): set it, `true` or `false`, to offer the closed
     * state and its toggle. Default: none, the menu is always open.
     */
    navClosed?: boolean | undefined;
    /**
     * Whether the navigation's groups fold, for a long menu: each heading is a button, the group of the page shown is open,
     * the others until they are opened. Default: false, every group is open. Closed to its icons, the menu shows them all.
     */
    navFold?: boolean | undefined;
    /**
     * Where the menu is on a screen narrower than 40rem (AppShell's `navPosition`): `side` above the page (default),
     * `bottom` as a one-row bar at the thumb, for an app used on phones.
     */
    navPosition?: 'side' | 'bottom' | undefined;
    /**
     * `PageWindows`: any page can go into a browser window of its own (a button in the page's corner). Default: none, and an
     * app that doesn't pass it doesn't load it.
     */
    windows?: Component<PageWindowsProps> | undefined;
  }

  export type { ScreenModel };
</script>

<script lang="ts">
  import { getMessages } from '@clorat/tarol-design';
  import type { Page } from '@clorat/tarol-client';
  import { query, type ReadRequest } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import AppShell from './AppShell.svelte';
  import Findings from './Findings.svelte';
  import { setScreenContext } from './screen-context.js';
  import ScreenDetail from './ScreenDetail.svelte';
  import ScreenList from './ScreenList.svelte';
  import { userNames } from './users.js';
  import {
    detailRoute,
    findingPasses,
    hashPath,
    hashQuery,
    humanize,
    matchRoute,
    menuOf,
    routesOf,
    screenAt,
    text,
    type MenuEntry,
  } from './screens.js';
  import Figures from './Figures.svelte';

  let {
    app,
    api,
    roles,
    texts,
    title,
    navLabel,
    routes = {},
    nav: navExtra,
    navGroups = {},
    icons,
    icon,
    actions,
    home,
    base = '',
    findings,
    locale,
    notation,
    users,
    richtext,
    plans,
    ask,
    navHead,
    navFoot,
    navClosed = $bindable(),
    navFold = false,
    navPosition,
    windows: Windows,
    screens,
    pages,
    cells,
    values,
    asides,
    inputs,
    rules,
  }: ScreenAppProps = $props();
  const t = getMessages();
  const uid = $props.id();
  const open = $derived(app.navigation(roles));
  // svelte-ignore state_referenced_locally
  let path = $state(typeof location === 'undefined' ? '/' : hashPath(location.hash, base));
  // the route's tab (`#/sites?tab=open`, Tarol Atlas 48): a figure or a link opens a list on it
  let tab = $state(typeof location === 'undefined' ? undefined : (hashQuery(location.hash).get('tab') ?? undefined));
  const hashOf = (route: string): string => `#${base}${route}`;
  // the users' names of the whole app, asked for per page (S-15)
  // svelte-ignore state_referenced_locally
  const named = users ? userNames(users) : undefined;
  $effect(() => () => named?.stop());
  const format = $derived({ locale: locale ?? t.locale, notation, user: named?.name });

  setScreenContext({
    get app() {
      return app;
    },
    get api() {
      return api;
    },
    get roles() {
      return roles;
    },
    get texts() {
      return texts;
    },
    get open() {
      return open;
    },
    get overrides() {
      return { screens, pages, cells, values, asides, inputs, rules };
    },
    get richtext() {
      return richtext;
    },
    get plans() {
      return plans;
    },
    get ask() {
      return ask;
    },
    href(aggregate, id) {
      const r = detailRoute(app, open, aggregate, id);
      return r === undefined ? undefined : hashOf(r);
    },
    link: hashOf,
    go(to) {
      location.hash = to;
    },
    get format() {
      return format;
    },
    wantUsers: named?.want,
  });

  $effect(() => {
    const changed = (): void => {
      path = hashPath(location.hash, base);
      tab = hashQuery(location.hash).get('tab') ?? undefined;
    };
    addEventListener('hashchange', changed);
    return () => {
      removeEventListener('hashchange', changed);
    };
  });

  const generated = $derived(routesOf(app.screens));
  const start = $derived(home ?? open[0]?.route ?? '/');
  const current = $derived(path === '/' ? start : path);
  // what stands at a route: the app's own route or the generated page, the screen it belongs to, and the screen whose figures
  // are there (a start page of figures alone, or above the list it shows there)
  const pageAt = (route: string) => {
    const at = (pattern: string) => matchRoute(pattern, route);
    const match = generated.map((r) => ({ ...r, params: at(r.pattern) })).find((r) => r.params);
    const shown = match?.screen ?? screenAt(app.screens, route);
    return {
      extra: Object.entries(routes)
        .map(([pattern, render]) => ({ render, params: at(pattern) }))
        .find((r) => r.params),
      match,
      shown,
      code: shown?.code ? screens?.[shown.name] : undefined,
      figured: app.screens.find((s) => s.figures?.length && at(s.route)),
      findings: findings && at(findings.route),
    };
  };
  const here = $derived(pageAt(current));
  // the entries in the navigation: those without a group, then each group under its name, in the model's order
  const entries = $derived(menuOf(open));
  const groups = $derived.by(() => {
    const out: { group: string | undefined; entries: MenuEntry[] }[] = [];
    for (const e of entries) {
      const g = e.screen.navigation.group;
      const found = out.find((x) => x.group === g);
      if (found) found.entries.push(e);
      else out.push({ group: g, entries: [e] });
    }
    // a group of the app's own entries only: after the model's groups
    for (const g of Object.keys(navGroups)) if (!out.some((x) => x.group === g)) out.push({ group: g, entries: [] });
    return out.sort((a, b) => (a.group === undefined ? -1 : b.group === undefined ? 1 : 0));
  });
  // the screen the page belongs to, its entry, and the tabs above it: on the screen's own page, a list of it, and every page
  // of a screen the app writes; not on one record's page
  const shown = $derived(here.shown);
  const entry = $derived(shown && entries.find((e) => e.tabs.some((s) => s.name === shown.name)));
  const tabbed = $derived(
    shown !== undefined &&
      (entry?.tabs.length ?? 0) > 1 &&
      (shown.code === true ||
        matchRoute(shown.route, current) !== undefined ||
        (!here.extra && here.match?.read.kind === 'list')),
  );
  // the groups the caller folded or opened (`navFold`); any other is open when the page shown is in it
  const group = $derived(entry?.screen.navigation.group);
  let folds = $state<Record<string, boolean | undefined>>({});
  const opened = (g: string): boolean => folds[g] ?? g === group;
  $effect(() => {
    // going to a page of a folded group opens it
    const g = group;
    if (g !== undefined) folds[g] = undefined;
  });
  const titleOf = (s: ScreenModel): string => text(texts, [s.title], humanize(s.name.replace(/Screen$/, '')));
  const countFilter = $derived(findings?.count ?? { severity: ['Error'] });
  // the findings' count in the navigation, read again as the page is (findings that read the clock change by themselves),
  // and on the push topic that says they changed (read once, as a query's options are)
  const findingsLive = untrack(() => findings?.live);
  const counted = query<Page<unknown>>(
    () => {
      const read = (api.requests as Readonly<Record<string, ((q: object) => ReadRequest) | undefined>>)[
        'tarolFindings'
      ];
      // the backend counts them (`count=true` answers `total`); one row is enough to read
      return findings && read ? read({ ...countFilter, count: true, limit: 1 }) : null;
    },
    findingsLive ? { live: findingsLive } : {},
  );
  $effect(() => {
    const every = findings?.refresh ?? 15_000;
    if (!findings || every <= 0) return;
    const timer = setInterval(() => void counted.refresh(), every);
    return () => {
      clearInterval(timer);
    };
  });
  // the backend's total and the app's own findings that pass the count's filter
  const findingsCount = $derived(
    (counted.value?.total ?? counted.value?.items.length ?? 0) +
      (findings?.extra ?? []).filter((f) => findingPasses(f, countFilter)).length,
  );
</script>

{#snippet link({ screen: s }: MenuEntry)}
  <a
    href={hashOf(s.route)}
    aria-current={shown?.name === s.name ? 'page' : entry?.screen.name === s.name ? 'true' : undefined}
  >
    {#if icons?.[s.name]}<span class="t-nav-icon" aria-hidden="true">
        {@render icons[s.name]?.()}
      </span>{:else if icon && s.icon}<span class="t-nav-icon" aria-hidden="true">
        {@render icon(s.icon)}
      </span>{/if}<span class="t-nav-label">
      {titleOf(s)}
    </span>
  </a>
{/snippet}

{#snippet page(route: string, tab: string | undefined)}
  {const at = $derived(pageAt(route))}
  {#key `${route}?${tab ?? ''}`}
    {#if at.extra?.params}
      {@render at.extra.render(at.extra.params)}
    {:else if findings && at.findings}
      <Findings {...findings} />
    {:else if at.shown && at.code}
      {@render at.code(at.shown)}
    {:else if at.figured && at.match?.screen !== at.figured}
      <h1>{titleOf(at.figured)}</h1>
      {@render figures(at.figured)}
    {:else if at.match?.params}
      {const { screen, read } = $derived(at.match)}
      {const params = $derived(at.match.params)}
      {const own = $derived(pages?.[read.request])}
      {const first = $derived(read.route === screen.route)}
      {const whole = $derived(first ? screens?.[screen.name] : undefined)}
      {#if first && at.figured}{@render figures(at.figured)}{/if}
      {#if whole}
        {@render whole(screen)}
      {:else if own}
        {@render own(params)}
      {:else if read.kind === 'list'}
        {const lists = $derived(screen.reads.filter((r) => r.kind === 'list'))}
        {#if lists.length > 1}
          <nav class="t-screen-lists" aria-label={titleOf(screen)}>
            {#each lists as l (l.request)}
              <a href={hashOf(l.route)} aria-current={l === read ? 'page' : undefined}>
                {text(texts, [`read.${l.request.charAt(0).toUpperCase()}${l.request.slice(1)}`], humanize(l.request))}
              </a>
            {/each}
          </nav>
        {/if}
        <ScreenList {screen} {read} {tab} />
      {:else}
        <ScreenDetail {screen} {read} id={params['id']} />
      {/if}
    {:else}
      <h1>{t('ui.notFound')}</h1>
      <p><a href={hashOf(start)}>{t('ui.home')}</a></p>
    {/if}
  {/key}
{/snippet}

{#snippet figures(s: ScreenModel)}<Figures figures={s.figures ?? []} label={titleOf(s)} />{/snippet}

<AppShell {title} {navLabel} {actions} {navHead} {navFoot} {navPosition} bind:navClosed>
  {#snippet nav()}
    <ul class="t-screen-nav">
      {@render navExtra?.()}
      {#if findings}
        <li>
          <a href={hashOf(findings.route)} aria-current={here.findings ? 'page' : undefined}>
            {#if findings.icon}<span class="t-nav-icon" aria-hidden="true">{@render findings.icon()}</span>{/if}<span
              class="t-nav-label"
            >
              {findings.title}
            </span>{#if findingsCount > 0}
              <span class="t-nav-count" role="status">{findingsCount}</span>{/if}
          </a>
        </li>
      {/if}
      {#each groups as g, gi (g.group ?? '')}
        {#if g.group === undefined}
          {#each g.entries as e (e.screen.name)}<li>{@render link(e)}</li>{/each}
        {:else}
          {const name = $derived(g.group)}
          {const heading = $derived(text(texts, [`nav.${name}`], name))}
          <li class="t-nav-group">
            {#if navFold}
              <button
                type="button"
                class="t-nav-fold"
                id="{uid}-g{gi}"
                aria-expanded={opened(name)}
                aria-controls="{uid}-l{gi}"
                data-current={name === group ? '' : undefined}
                onclick={() => (folds[name] = !opened(name))}
              >
                {heading}
              </button>
            {:else}
              <span class="t-nav-heading" id="{uid}-g{gi}">{heading}</span>
            {/if}
            <ul id="{uid}-l{gi}" aria-labelledby="{uid}-g{gi}" class={{ 't-nav-folded': navFold && !opened(name) }}>
              {#each g.entries as e (e.screen.name)}<li>{@render link(e)}</li>{/each}
              {@render navGroups[name]?.()}
            </ul>
          </li>
        {/if}
      {/each}
    </ul>
  {/snippet}
  {#if tabbed && entry}
    <nav class="t-screen-tabs" aria-label={titleOf(entry.screen)}>
      {#each entry.tabs as s (s.name)}
        <a href={hashOf(s.route)} aria-current={shown?.name === s.name ? 'page' : undefined}>{titleOf(s)}</a>
      {/each}
    </nav>
  {/if}
  {#if Windows}
    <Windows
      route={current}
      {tab}
      {page}
      found={!!(here.extra ?? here.match ?? here.code ?? here.figured ?? here.findings)}
    />
  {:else}
    {@render page(current, tab)}
  {/if}
</AppShell>

<style>
  .t-nav-icon {
    display: inline-flex;
  }
  /* links in the accent colour (ThermoSphere S-8); AppShell draws the rows, the hover and the current page */
  .t-screen-nav {
    --t-shell-nav-link: var(--t-color-accent);
  }
  .t-nav-count {
    display: inline-block;
    min-width: 1.4em;
    margin-inline-start: var(--t-space-1);
    padding: 0 var(--t-space-1);
    border-radius: 999px;
    background: var(--t-color-danger);
    color: var(--t-color-danger-fg);
    font-size: var(--t-text-xs);
    font-weight: var(--t-weight-medium);
    text-align: center;
  }
  .t-nav-group {
    margin-top: var(--t-space-3);
  }
  /* closed to icons (AppShell's navClosed): a group is a line, the count sits on its icon */
  :global(.t-shell[data-closed]) .t-nav-group {
    padding-top: var(--t-space-3);
    border-top: 1px solid var(--t-color-border);
  }
  :global(.t-shell[data-closed]) a:has(.t-nav-icon) .t-nav-count {
    position: absolute;
    top: 0;
    inset-inline-end: 2px;
    margin: 0;
  }
  .t-nav-group > span {
    display: block;
    padding: 0 var(--t-space-3) var(--t-space-1);
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-xs);
  }
  /* navFold: the heading is a button with a chevron; the page's group stands out while it is folded */
  .t-nav-fold {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: 2.25rem;
    padding: var(--t-space-1) var(--t-space-3);
    border: 0;
    border-radius: var(--t-radius-2);
    background: transparent;
    color: var(--t-color-fg-muted);
    font: inherit;
    font-size: var(--t-text-sm);
    text-align: start;
    cursor: pointer;
  }
  .t-nav-fold:hover {
    background: var(--t-color-bg-subtle);
  }
  .t-nav-fold:focus-visible {
    outline: 2px solid var(--t-color-focus);
    outline-offset: 2px;
  }
  .t-nav-fold[data-current] {
    color: var(--t-color-fg);
    font-weight: var(--t-weight-medium);
  }
  .t-nav-fold::after {
    content: '';
    flex: none;
    width: 0.4em;
    height: 0.4em;
    border: solid currentColor;
    border-width: 0 2px 2px 0;
    transform: rotate(-45deg);
  }
  .t-nav-fold[aria-expanded='true']::after {
    transform: rotate(45deg);
  }
  .t-nav-group:has(> .t-nav-fold) {
    margin-top: 0;
  }
  :global(.t-shell-menu) .t-nav-fold {
    min-height: 2.75rem;
  }
  :global(.t-shell:not([data-closed])) .t-nav-group > .t-nav-folded,
  :global(.t-shell[data-closed]) .t-nav-fold {
    display: none;
  }
  .t-screen-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--t-space-4);
    margin-bottom: var(--t-space-4);
    border-bottom: 1px solid var(--t-color-border);
  }
  .t-screen-tabs a {
    padding: var(--t-space-2) 0;
    border-bottom: 2px solid transparent;
    color: var(--t-color-fg-muted);
    text-decoration: none;
  }
  .t-screen-tabs a:hover {
    color: var(--t-color-fg);
  }
  .t-screen-tabs a[aria-current='page'] {
    border-bottom-color: var(--t-color-accent);
    color: var(--t-color-fg);
    font-weight: var(--t-weight-medium);
  }
  @media print {
    .t-screen-tabs {
      display: none;
    }
  }
  .t-screen-lists {
    display: flex;
    gap: var(--t-space-4);
    margin-bottom: var(--t-space-4);
  }
  .t-screen-lists a[aria-current='page'] {
    font-weight: var(--t-weight-bold);
  }
</style>
