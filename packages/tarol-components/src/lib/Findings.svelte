<!--
  @component
  What needs attention: the model's findings (Tarol-Net's `GET /findings`, tarol-codegen's `requests.tarolFindings`) as a
  list, errors first as the backend sorts them. Each shows its severity (`ui.severityError` …) and its message from the
  model's texts (`finding.<code>`, Tarol-Language's messages.ts) with its `{values}` filled in: an instant in the app's
  locale and notation, any other value as the backend wrote it. Each links to its item's detail (`href`), or to `fallback`. The list is
  read again every `refresh` milliseconds, as a finding that reads the clock (a silent sensor) changes without an event, and
  on each message of the `live` push topic (Tarol-Net's findings-changed), which tells a change a write caused at once.
  Findings the app computes itself (`extra`, those the model can't say yet) join the list in the backend's order when they
  pass `filter`. Needs a ScreenApp.
-->
<script lang="ts">
  import type { Page } from '@clorat/tarol-client';
  import { getMessages } from '@clorat/tarol-design';
  import { query, type LiveTopic, type ReadRequest } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import QueryState from './QueryState.svelte';
  import { getScreenContext } from './screen-context.js';
  import { findingText, mergeFindings, type Finding } from './screens.js';

  interface Props {
    /** The page's heading. */
    title: string;
    /** The filter (`{ code: ['annotation-due'] }`, `aggregate`, `severity`, `limit`). Default: the first 200 findings. */
    filter?: Readonly<Record<string, unknown>> | undefined;
    /** The text when nothing needs attention. Default: `ui.empty`. */
    empty?: string | undefined;
    /** How often the list is read again, in milliseconds; 0: only on focus and after the user's own changes. */
    refresh?: number | undefined;
    /**
     * The push topic that says the findings changed (Tarol-Net's `e.FindingsChanged()`: `<app>.findings-changed`): the list
     * is read again on each message, after its `position`, and after a reconnect; `refresh` stays the fallback for findings
     * that only the clock changes. Needs a push connection in `setTarol`. Read once.
     */
    live?: string | LiveTopic | undefined;
    /** The findings read's request name. Default: `tarolFindings`. */
    request?: string | undefined;
    /** The link of a finding whose aggregate no screen shows (`#/live`). Default: none, the finding is plain text. */
    fallback?: ((finding: Finding) => string | undefined) | undefined;
    /** Findings the app computes, of the backend's shape: merged into the list in its order when they pass `filter`. */
    extra?: readonly Finding[] | undefined;
  }

  let {
    title,
    filter = { limit: 200 },
    empty,
    refresh = 15_000,
    live,
    request = 'tarolFindings',
    fallback,
    extra = [],
  }: Props = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  // svelte-ignore state_referenced_locally
  const build = (ctx.api.requests as Readonly<Record<string, ((q: object) => ReadRequest) | undefined>>)[request];
  // the topic is read once, as a query's options are
  const topic = untrack(() => live);
  const read = query<Page<Finding>>(() => build?.(filter) ?? null, topic ? { live: topic } : {});
  $effect(() => {
    if (refresh <= 0) return;
    const timer = setInterval(() => void read.refresh(), refresh);
    return () => {
      clearInterval(timer);
    };
  });
  const items = $derived(read.value ? mergeFindings(read.value.items, extra, filter) : []);
  const severity = (f: Finding): string => t(`ui.severity${f.severity}`);
  const link = (f: Finding): string | undefined => ctx.href(f.aggregate, f.id) ?? fallback?.(f);
  // an instant in the app's locale and notation (S-13)
  const message = (f: Finding): string =>
    findingText(f, ctx.texts, ctx.format?.locale ?? t.locale, ctx.format?.notation?.dateTime);
</script>

<section class="t-findings">
  <h1>{title}</h1>
  <QueryState state={read}>
    {#if read.value && items.length === 0}
      <p class="t-findings-empty">{empty ?? t('ui.empty')}</p>
    {:else if read.value}
      <ul>
        {#each items as f (`${f.code}/${f.aggregate}/${f.id}`)}
          {const to = $derived(link(f))}
          <li data-severity={f.severity}>
            <span class="t-severity">{severity(f)}</span>
            {#if to}<a href={to}>{message(f)}</a>{:else}<span>{message(f)}</span>{/if}
          </li>
        {/each}
      </ul>
    {/if}
  </QueryState>
</section>

<style>
  a {
    color: var(--t-color-accent);
  }
  .t-findings ul {
    display: grid;
    gap: var(--t-space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .t-findings li {
    display: flex;
    gap: var(--t-space-3);
    align-items: baseline;
    padding: var(--t-space-3);
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-2);
  }
  .t-severity {
    flex: none;
    padding: 0 var(--t-space-2);
    border-radius: var(--t-radius-2);
    font-size: var(--t-text-xs);
    font-weight: var(--t-weight-medium);
    background: var(--t-color-bg-subtle);
    color: var(--t-color-fg);
  }
  [data-severity='Error'] .t-severity {
    background: var(--t-color-danger);
    color: var(--t-color-danger-fg);
  }
  .t-findings-empty {
    color: var(--t-color-fg-muted);
  }
</style>
