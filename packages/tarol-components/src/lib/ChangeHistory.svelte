<!--
  @component
  The change history of `changeHistory(...)` (`@clorat/tarol-svelte`): an ordered list, newest first, one entry per event
  with its time, actor (and on whose behalf), event and the fields it set, before → after. An event about an item of a list
  inside the object starts with that item (`height: Field relabelled`): its key, or its name for an id. Every label comes from the
  messages (`event.<Stream>.<Event>`, `field.<Owner>.<field>`, `enum.<Type>.<Value>`), falling back to a readable name; ids
  are named by `label`; dates and numbers follow `locale`; a value the server withheld is shown as withheld. Loading, empty
  and error states come from QueryState, older changes from "Load more".
-->
<script module lang="ts">
  // aliased: the component's declaration file declares the name ChangeHistory itself
  import type { Change, ChangedField, ChangeHistory as HistoryState } from '@clorat/tarol-svelte';
  import type { Snippet } from 'svelte';

  /** The texts of a change as ChangeHistory shows them, for a `change` snippet. */
  export interface ChangeTexts {
    /** The event's label (`Renamed`, or the readable `renamed`). */
    readonly event: string;
    /** The actor, with on whose behalf (`svc on behalf of Ada`). */
    readonly actor: string;
    /** The time in the locale. */
    readonly time: string;
    /** The target's name (`label`, else its id). */
    readonly target: string;
    /** The item of a list the event is about (its key; the name for an id), or `null` for the object itself. */
    readonly item: string | null;
    /** A field's label. */
    field(name: string): string;
  }

  /** Where a value is shown, for a `value` snippet. */
  export interface ChangeValue {
    /** The change. */
    readonly change: Change;
    /** The field. */
    readonly field: ChangedField;
    /** Which side. */
    readonly side: 'before' | 'after';
    /** The server withheld it (personal data the caller may not see). */
    readonly withheld: boolean;
  }

  /** The props of ChangeHistory. */
  export interface ChangeHistoryProps {
    /** The history, from `changeHistory(...)`. */
    history: HistoryState;
    /**
     * Names an id (a target, an item that is an id, a reference in a value, an actor): sync, async, or batched with
     * `batchLabels`. `undefined` shows the id itself. Each id is asked once.
     */
    label?: ((id: string) => string | null | undefined | Promise<string | null | undefined>) | undefined;
    /**
     * The enum type of a field, by `<Owner>.<field>` (`Item.kind` → `ItemKind`): its values are labelled `enum.<Type>.<Value>`.
     * Tarol-Language's generated `messages.ts` exports it as `fieldEnums`.
     */
    enums?: Readonly<Record<string, string>> | undefined;
    /** The locale of dates and numbers (`Intl`). Default: ThemeRoot's `locale`, else the browser's. */
    locale?: string | undefined;
    /** Starts each change with its target's name (`Webshop/shop-api: renamed`): for a history of several objects. */
    showTarget?: boolean | undefined;
    /** The list's accessible name. Default the `ui.history` message. */
    title?: string | undefined;
    /** Replaces the content of one change's item. */
    change?: Snippet<[Change, ChangeTexts]> | undefined;
    /** Replaces the rendering of one field value (e.g. a diff). */
    value?: Snippet<[unknown, ChangeValue]> | undefined;
    /** Replaces the empty text. */
    empty?: Snippet | undefined;
    /** Skeleton changes while the first read runs (each the height of a change with one field). Default 3. */
    rows?: number | undefined;
  }
</script>

<script lang="ts">
  import { Button, getMessages, Skeleton } from '@clorat/tarol-design';
  import { SvelteMap } from 'svelte/reactivity';
  import { placeWord } from './place-words.js';
  import { changeEventId, changeFieldId, changeOwner, readableEvent, readableName } from './history-text.js';
  import QueryState from './QueryState.svelte';

  let {
    history,
    label,
    enums = {},
    locale,
    showTarget = false,
    title,
    change: changeSnippet,
    value: valueSnippet,
    empty: emptySnippet,
    rows = 3,
  }: ChangeHistoryProps = $props();

  const t = getMessages();
  const known = (id: string): boolean => t.has?.(id) ?? t(id) !== id;
  const names = new SvelteMap<string, string>();
  // ids already asked (not reactive: the effect must not depend on it)
  const asked: Record<string, true | undefined> = {};
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const moment = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

  // every id the list shows, asked once: targets, actors, and UUIDs in the values
  const ids = (v: unknown, out: Record<string, true>): void => {
    if (typeof v === 'string' && uuid.test(v)) out[v] = true;
    else if (Array.isArray(v)) for (const x of v) ids(x, out);
    else if (v !== null && typeof v === 'object') for (const x of Object.values(v)) ids(x, out);
  };
  $effect(() => {
    const ask = label;
    if (!ask) return;
    const out: Record<string, true> = {};
    for (const c of history.items) {
      out[c.target] = true;
      out[c.actor.id] = true;
      if (c.actor.onBehalfOf) out[c.actor.onBehalfOf] = true;
      ids(c.item, out);
      for (const f of c.fields) {
        ids(f.before, out);
        ids(f.after, out);
      }
    }
    for (const id of Object.keys(out)) {
      if (asked[id]) continue;
      asked[id] = true;
      void Promise.resolve(ask(id)).then(
        (name) => {
          if (name) names.set(id, name);
        },
        () => (asked[id] = undefined),
      );
    }
  });

  const named = (id: string): string => names.get(id) ?? id;
  const time = $derived(new Intl.DateTimeFormat(locale ?? t.locale, { dateStyle: 'medium', timeStyle: 'short' }));
  const date = $derived(new Intl.DateTimeFormat(locale ?? t.locale, { dateStyle: 'medium', timeZone: 'UTC' }));
  const number = $derived(new Intl.NumberFormat(locale ?? t.locale));

  const eventText = (c: Change): string => {
    const id = changeEventId(c);
    return known(id) ? t(id) : readableEvent(c);
  };
  const fieldText = (c: Change, name: string): string => {
    const id = changeFieldId(c, name);
    return known(id) ? t(id) : readableName(name);
  };
  const actorText = (c: Change): string =>
    c.actor.onBehalfOf
      ? t('ui.historyOnBehalfOf', { actor: named(c.actor.id), user: named(c.actor.onBehalfOf) })
      : named(c.actor.id);
  const itemText = (c: Change): string | null => (c.item !== null && uuid.test(c.item) ? named(c.item) : c.item);
  const texts = (c: Change): ChangeTexts => ({
    event: eventText(c),
    actor: actorText(c),
    time: time.format(new Date(c.at)),
    target: named(c.target),
    item: itemText(c),
    field: (n) => fieldText(c, n),
  });

  /** A scalar as text: ids by name, dates in the locale, enum values from the messages. */
  const scalar = (v: unknown, enumType: string | undefined): string => {
    if (v === null || v === undefined) return t('ui.historyNone');
    if (typeof v === 'boolean') return t(v ? 'ui.historyTrue' : 'ui.historyFalse');
    if (typeof v === 'number') return number.format(v);
    if (typeof v !== 'string') return JSON.stringify(v);
    if (uuid.test(v)) return named(v);
    if (enumType && known(`enum.${enumType}.${v}`)) return t(`enum.${enumType}.${v}`);
    if (day.test(v)) return date.format(new Date(`${v}T00:00:00Z`));
    if (moment.test(v) && !Number.isNaN(Date.parse(v))) return time.format(new Date(v));
    return v;
  };
  // between a list's items, for reading and copying (the list itself carries them for assistive technology)
  const separator = ', ';
  const isRecord = (v: unknown): v is Readonly<Record<string, unknown>> =>
    v !== null && typeof v === 'object' && !Array.isArray(v);
  /** A place on a plan, and the sheets of one, in words: ids and numbers say nothing to a person. */
  const ofPlan = (v: unknown, before: unknown): string | undefined => {
    if (!isRecord(v)) return undefined;
    const { of, sheet, sheets } = v;
    if (of && sheet)
      return isRecord(before) && before['of'] === of && before['sheet'] === sheet
        ? placeWord(t, 'plan.otherSpot')
        : (names.get(of as string) ?? placeWord(t, 'plan.somewhere'));
    if (Array.isArray(sheets) && sheets.every((s: { picture?: unknown } | null) => s?.picture))
      return sheets.map((s: { name?: string }) => s.name).join(separator) || t('ui.historyNone');
    return undefined;
  };
</script>

{#snippet shown(v: unknown, enumType: string | undefined)}
  {#if Array.isArray(v) && v.length > 0}
    <ul class="t-history-items">
      {#each v as item, i (i)}<li>
          {#if i > 0}<span aria-hidden="true">{separator}</span>{/if}{@render shown(item, enumType)}
        </li>{/each}
    </ul>
  {:else if Array.isArray(v)}
    {t('ui.historyNone')}
  {:else if isRecord(v)}
    <dl class="t-history-record">
      {#each Object.entries(v) as [k, x] (k)}
        <div>
          <dt>{readableName(k)}</dt>
          <dd>{@render shown(x, undefined)}</dd>
        </div>
      {/each}
    </dl>
  {:else}
    {scalar(v, enumType)}
  {/if}
{/snippet}

{#snippet side(c: Change, f: ChangedField, which: 'before' | 'after')}
  {const withheld = $derived(which === 'before' ? f.beforeWithheld : f.afterWithheld)}
  {const v = $derived(which === 'before' ? f.before : f.after)}
  <span class="t-history-value">
    {#if valueSnippet}
      {@render valueSnippet(v, { change: c, field: f, side: which, withheld })}
    {:else if withheld}
      <em class="t-history-withheld">{t('ui.historyWithheld')}</em>
    {:else}
      {const words = $derived(ofPlan(v, which === 'after' ? f.before : undefined))}
      {#if words === undefined}{@render shown(v, enums[`${changeOwner(c)}.${f.field}`])}{:else}{words}{/if}
    {/if}
  </span>
{/snippet}

<QueryState state={history}>
  <ol class="t-history" aria-label={title ?? t('ui.history')}>
    {#each history.items as c (c.key)}
      <li class="t-history-change">
        {#if changeSnippet}
          {@render changeSnippet(c, texts(c))}
        {:else}
          <p class="t-history-when">
            <time datetime={c.at}>{time.format(new Date(c.at))}</time>
            <span class="t-history-actor">{actorText(c)}</span>
          </p>
          {const about = $derived(
            [showTarget ? named(c.target) : null, itemText(c)].filter((x) => x !== null).join(' · '),
          )}
          <p class="t-history-what">
            <strong>
              {about ? t('ui.historyTarget', { target: about, event: eventText(c) }) : eventText(c)}
            </strong>
            {#if c.created}<span class="t-history-tag">{t('ui.historyCreated')}</span>{/if}
            {#if c.removed}<span class="t-history-tag">{t('ui.historyRemoved')}</span>{/if}
          </p>
          {#if c.fields.length > 0}
            <ul class="t-history-fields">
              {#each c.fields as f (f.field)}
                <li>
                  <span class="t-history-field">{fieldText(c, f.field)}:</span>
                  {#if !c.created}{@render side(c, f, 'before')}
                    <span class="t-history-arrow" aria-hidden="true">→</span><span class="t-visually-hidden">
                      {` ${t('ui.historyTo')} `}
                    </span>
                  {/if}{@render side(c, f, 'after')}
                </li>
              {/each}
            </ul>
          {/if}
        {/if}
      </li>
    {/each}
  </ol>
  {#snippet loading()}
    <div class="t-history-loading">
      <span class="t-visually-hidden" role="status">{t('ui.loading')}</span>
      {#each { length: rows }, i (i)}<Skeleton height="4.5rem" />{/each}
    </div>
  {/snippet}
  {#snippet empty()}
    <!-- older pages may hold changes, or the change log is behind: nobody can say yet that there are none -->
    {#if history.hasMore || history.stale}{:else if emptySnippet}{@render emptySnippet()}{:else}
      <p class="t-history-empty">{t('ui.historyEmpty')}</p>
    {/if}
  {/snippet}
</QueryState>
<!-- outside: a page may hold only rows that are no changes, and the changes are behind it -->
{#if history.hasMore}
  <Button variant="secondary" loading={history.loading} onclick={() => history.more()}>{t('ui.more')}</Button>
{/if}

<style>
  .t-history {
    list-style: none;
    margin: 0 0 var(--t-space-3);
    padding: 0;
    display: grid;
    gap: var(--t-space-3);
  }
  .t-history-loading {
    display: grid;
    gap: var(--t-space-3);
  }
  .t-history-when,
  .t-history-what {
    margin: 0;
  }
  .t-history-what {
    overflow-wrap: anywhere; /* an item's key may be long */
  }
  .t-history-when,
  .t-history-empty,
  .t-history-tag {
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
  }
  .t-history-actor::before {
    content: '·';
    margin-inline: var(--t-space-1);
  }
  .t-history-tag {
    margin-inline-start: var(--t-space-1);
  }
  .t-history-fields {
    margin: var(--t-space-1) 0 0;
    padding-inline-start: var(--t-space-4);
  }
  .t-history-arrow {
    /* the text's space stands before it */
    margin-inline-end: var(--t-space-1);
    color: var(--t-color-fg-muted);
  }
  .t-history-withheld {
    color: var(--t-color-fg-muted);
  }
  .t-history-items {
    display: inline;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .t-history-items > li {
    display: inline;
  }
  .t-history-record {
    display: inline-grid;
    grid-template-columns: max-content auto;
    gap: 0 var(--t-space-2);
    margin: 0;
    vertical-align: top;
  }
  .t-history-record > div {
    display: contents;
  }
  .t-history-record dt {
    color: var(--t-color-fg-muted);
  }
  .t-history-record dd {
    margin: 0;
  }
  .t-visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
