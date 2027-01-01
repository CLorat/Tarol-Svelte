<!--
  @component
  A detail field holding records: a list of records as a table (one row per entry, one column per member), one record as
  the same table with one row. Columns are labelled with the model's texts (`field.<Record>.<member>`), values formatted by
  their shape (`formatValue`), a reference by its record's name and linked to its detail, as a list's column is. An empty
  list is `—`. `action` adds a last column with what a row offers (a detail's commands on the row). Needs a ScreenApp.
-->
<script lang="ts">
  import { getMessages } from '@clorat/tarol-design';
  import type { Snippet } from 'svelte';
  import { getScreenContext } from './screen-context.js';
  import { formatValue, memberLabel, targetOf, type FieldShape } from './screens.js';

  interface Props {
    /** The field's value: a record, or a list of them. */
    value: unknown;
    /** The field's shape: a `record`, or a `list` of them. */
    shape: FieldShape;
    /** The field's label, the table's caption for assistive technology. */
    label: string;
    /** The names of referenced records (`referenceNames`). */
    names?: ((aggregate: string, id: string) => string | undefined) | undefined;
    /** What a row offers, in a last column headed "Actions" (the row and its position). */
    action?: Snippet<[Readonly<Record<string, unknown>>, number]> | undefined;
  }

  let { value, shape, label, names = () => undefined, action }: Props = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  const record = $derived((shape.type === 'list' ? shape.of : shape) ?? { type: 'record' });
  // an entity's own id says nothing to a person, as in a list
  const members = $derived(Object.entries(record.fields ?? {}).filter(([m, s]) => m !== 'id' || s.type !== 'uuid'));
  const rows = $derived(
    (Array.isArray(value) ? value : value === null || value === undefined ? [] : [value]).filter(
      (r): r is Readonly<Record<string, unknown>> => r !== null && typeof r === 'object',
    ),
  );
</script>

{#if rows.length === 0}
  —
{:else}
  <div class="t-record-table">
    <table>
      <caption class="t-record-caption">{label}</caption>
      <thead>
        <tr>
          {#each members as [m] (m)}<th scope="col">{memberLabel(record, m, ctx.texts)}</th>{/each}
          {#if action}<th scope="col">{t('ui.actions')}</th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each rows as row, i (i)}
          <tr>
            {#each members as [m, s] (m)}
              {const v = $derived(row[m])}
              {const at = $derived(targetOf(v, s))}
              {const to = $derived(at && ctx.href(at.aggregate, at.id))}
              <td>
                {#if to}<a href={to}>{formatValue(v, s, ctx.texts, t, names, ctx.format)}</a>{:else}{formatValue(
                    v,
                    s,
                    ctx.texts,
                    t,
                    names,
                    ctx.format,
                  )}{/if}
              </td>
            {/each}
            {#if action}<td><div class="t-record-action">{@render action(row, i)}</div></td>{/if}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<style>
  a {
    color: var(--t-color-accent);
  }
  .t-record-table {
    overflow-x: auto;
  }
  table {
    border-collapse: collapse;
    font-size: var(--t-text-sm);
  }
  th,
  td {
    padding: var(--t-space-1) var(--t-space-3) var(--t-space-1) 0;
    text-align: start;
    vertical-align: top;
    /* whole words: the table scrolls before a word breaks (a detail's value may break anywhere) */
    overflow-wrap: normal;
    word-break: normal;
  }
  .t-record-action {
    display: flex;
    flex-wrap: wrap;
    gap: var(--t-space-1);
  }
  th {
    color: var(--t-color-fg-muted);
    font-weight: var(--t-weight-medium);
    border-bottom: 1px solid var(--t-color-border);
  }
  .t-record-caption {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
