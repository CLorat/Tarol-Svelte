<!-- A table that was changed, as one: with the rows and columns that went, and those that came. -->
<script lang="ts">
  import type { TextCellChange, TextPartChange, TextRowChange } from '../form/comparison.js';
  import type { Line, Part } from '../form/types.js';
  import ComparedRuns from './ComparedRuns.svelte';
  import type { Drawing } from './drawing.js';
  import type { Say } from './say.js';
  import ViewCell from './ViewCell.svelte';

  let { change, say, look }: { change: TextPartChange; say: Say; look: Drawing } = $props();
  const columns = $derived(change.columns ?? []);
  const rows = $derived(change.rows ?? []);
  const id = $derived(change.after?.id ?? '');
  const lineWords = $derived(rows.some((r) => wordOf(r) !== undefined));

  const cellOf = (part: Part | null | undefined, row: string, column: string): readonly Line[] | undefined =>
    part?.rows?.find((r) => r.id === row)?.cells[part.columns?.findIndex((c) => c.id === column) ?? -1]?.lines;
  /** What stands in a cell: as it is now, or as it was if its row or its column went. */
  const linesOf = (row: TextRowChange, at: number): readonly Line[] => {
    const column = columns[at];
    if (!column) return [];
    const now = cellOf(change.after, row.id, column.id);
    return now ?? cellOf(change.before, row.was ?? row.id, column.was ?? column.id) ?? [];
  };
  const wordOf = (r: TextRowChange): string | undefined =>
    r.op === 'added' || r.op === 'removed'
      ? say(`compare.row.${r.op}`)
      : r.moved
        ? say('compare.row.moved')
        : undefined;
</script>

{#snippet inside(row: TextRowChange, cell: TextCellChange, at: number)}
  {#if cell.words}<p class="t-lines"><ComparedRuns words={cell.words} part={id} {say} {look} /></p>
  {:else}<ViewCell lines={linesOf(row, at)} part={id} {say} {look} />{/if}
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="t-frame" role="region" tabindex="0" aria-label={say('table.name', { columns: columns.length })}>
  <table>
    {#if columns.some((c) => c.op !== 'same')}
      <thead>
        <tr>
          {#if lineWords}<td class="t-word"></td>{/if}
          {#each columns as column (column.id)}
            <th scope="col" class="t-word">
              {column.op === 'same' || column.op === 'changed' || column.op === 'look'
                ? ''
                : say(`compare.column.${column.op}`)}
            </th>
          {/each}
        </tr>
      </thead>
    {/if}
    <tbody>
      {#each rows as row, r (`${row.op}:${row.id}`)}
        <tr>
          {#if lineWords}<th scope="row" class="t-word">{wordOf(row) ?? ''}</th>{/if}
          {#each row.cells as cell, at (at)}
            <td class={{ 't-headcell': r === 0 && change.after?.head }}>
              {#if cell.op === 'added'}<ins>{@render inside(row, cell, at)}</ins>
              {:else if cell.op === 'removed'}<del>{@render inside(row, cell, at)}</del>
              {:else}{@render inside(row, cell, at)}{/if}
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .t-frame {
    max-inline-size: 100%;
    overflow-x: auto;
  }
  .t-frame:focus-visible {
    outline: 2px solid var(--t-color-focus);
  }
  .t-lines {
    white-space: pre-wrap;
  }
  .t-word {
    border: 0;
    background: none;
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-xs);
    font-weight: var(--t-weight-medium);
    white-space: nowrap;
  }
  .t-headcell {
    background: var(--t-color-bg-subtle);
    font-weight: var(--t-weight-bold);
  }
  :is(ins, del) {
    display: block;
  }
</style>
