<!-- One part of a text without the list around it. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { builtin, isOwn } from '../form/lists.js';
  import type { Part } from '../form/types.js';
  import { drawOf, drawOwn, type Drawing } from './drawing.js';
  import type { Say } from './say.js';
  import ViewCell from './ViewCell.svelte';
  import ViewPicture from './ViewPicture.svelte';
  import ViewRuns from './ViewRuns.svelte';

  interface Props {
    part: Part;
    say: Say;
    look: Drawing;
    /** What stands in the line, in the place of its pieces: a comparison marks them. */
    line?: Snippet | undefined;
  }

  let { part, say, look, line }: Props = $props();
  const runs = $derived(part.runs ?? []);
  const level = $derived(Math.min(3, Math.max(1, part.level ?? 1)));
  const draw = $derived(isOwn(part.kind) ? drawOf(look.kinds, part.kind) : undefined);
  const of = $derived({ data: part.data ?? {}, alt: part.alt ?? '', part: part.id });
</script>

{#snippet words()}{#if line}{@render line()}{:else}<ViewRuns {runs} part={part.id} {say} {look} />{/if}{/snippet}

{#if part.kind === 'heading'}
  <svelte:element
    this={`h${String(Math.min(6, look.rank + level - 1))}`}
    data-part={part.id}
    data-level={level}
    dir="auto"
  >
    {@render words()}
  </svelte:element>
{:else if part.kind === 'image'}
  <ViewPicture {part} {say} {look} />
{:else if part.rows && part.columns}
  {const [first, ...others] = $derived(part.rows)}
  <!-- a wide table moves in its own frame, which the keys reach -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    class="t-table"
    data-part={part.id}
    role="region"
    tabindex="0"
    aria-label={say('table.name', { columns: part.columns.length })}
  >
    <table>
      {#if part.head && first}
        <thead>
          <tr>
            {#each first.cells as c, i (i)}<th scope="col">
                <ViewCell lines={c.lines} part={part.id} {say} {look} />
              </th>{/each}
          </tr>
        </thead>
      {/if}
      <tbody>
        {#each part.head ? others : part.rows as row (row.id)}
          <tr>
            {#each row.cells as c, i (i)}<td><ViewCell lines={c.lines} part={part.id} {say} {look} /></td>{/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else if isOwn(part.kind) && part.runs}
  <div data-part={part.id} data-kind={part.kind}>
    {#if draw}<span data-host {@attach drawOwn(draw, of)}></span>{:else if part.alt}<span data-host>
        {part.alt}
      </span>{/if}
    <p dir="auto">{@render words()}</p>
  </div>
{:else if isOwn(part.kind)}
  {#if draw}
    <div data-part={part.id} data-kind={part.kind} {@attach drawOwn(draw, of)}></div>
  {:else}
    <div data-part={part.id} data-kind={part.kind} data-newer>{part.alt ?? part.kind}</div>
  {/if}
{:else if !builtin.includes(part.kind)}
  <div data-part={part.id} data-newer>
    {say('newer')}
    {#if part.alt}<span>{part.alt}</span>{/if}
    {#if runs.length > 0}<p dir="auto">{@render words()}</p>{/if}
  </div>
{:else}
  <p data-part={part.id} data-style={part.style} dir="auto">{@render words()}</p>
{/if}

<style>
  .t-table {
    max-inline-size: 100%;
    inline-size: fit-content;
    overflow-x: auto;
    /* a shadow at the side where more is: the covers move with the table, the shadows stay with the frame */
    background:
      linear-gradient(to right, var(--t-color-bg) 40%, transparent) left / 2.5rem 100% no-repeat local,
      linear-gradient(to left, var(--t-color-bg) 40%, transparent) right / 2.5rem 100% no-repeat local,
      linear-gradient(to right, rgb(0 0 0 / 0.2), transparent) left / 0.75rem 100% no-repeat scroll,
      linear-gradient(to left, rgb(0 0 0 / 0.2), transparent) right / 0.75rem 100% no-repeat scroll;
  }
  .t-table:focus-visible {
    outline: 2px solid var(--t-color-focus);
    outline-offset: 2px;
  }
  @media print {
    .t-table {
      overflow: visible;
    }
  }
</style>
