<!-- The two grips of a table, at the row and at the column with the caret: they select all of it and open its menu. -->
<script lang="ts">
  import { MenuButton } from '@clorat/tarol-design';
  import type { CellPlace, Editor } from '../editor.js';
  import Icon from './Icon.svelte';
  import { icons } from './icons.js';
  import { uses } from './measured.js';
  import type { Say } from './say.js';
  import { lineItems, type ToolItem } from './tools.js';

  interface Props {
    say: Say;
    editor: Editor;
    /** The table's id. */
    part: string;
    /** The cell with the caret. */
    at: CellPlace;
    /** Where the row and the column are, in the element around. */
    row: { readonly x: number; readonly y: number; readonly size: number };
    column: { readonly x: number; readonly y: number; readonly size: number };
    /** Another state of the text: the menus are read anew. */
    tick: number;
    choose: (name: string, arg?: unknown) => void;
  }

  let { say, editor, part, at, row, column, tick, choose }: Props = $props();
  const items = $derived.by(() => {
    uses(tick);
    return { row: lineItems({ editor, say, choose }, 'row'), column: lineItems({ editor, say, choose }, 'column') };
  });

  /** All of the row or the column, unless what is selected goes over more of them already. */
  function selectLine(of: 'row' | 'column'): void {
    const { rows = [], columns = [] } = editor.parts().find((p) => p.id === part) ?? {};
    const selection = editor.selection();
    const several = selection.kind === 'cells' && (selection.anchor[of] !== at[of] || selection.head[of] !== at[of]);
    const [anchor, head] = several ? [selection.anchor, selection.head] : [at, at];
    const [first, last] = of === 'row' ? [columns[0], columns.at(-1)] : [rows[0], rows.at(-1)];
    if (!first || !last) return;
    const other = of === 'row' ? 'column' : 'row';
    editor.run('select', {
      kind: 'cells',
      part,
      anchor: { ...anchor, [other]: first.id },
      head: { ...head, [other]: last.id },
    });
  }
  const run = (list: readonly ToolItem[], id: string): void => list.find((x) => x.id === id)?.run();
</script>

{#each [{ of: 'row' as const, box: row }, { of: 'column' as const, box: column }] as { of, box } (of)}
  <span class="t-grip t-grip-{of}" style:left="{box.x}px" style:top="{box.y}px" style:--size="{box.size}px">
    <MenuButton
      items={items[of]}
      variant="ghost"
      keepFocus
      tabindex={-1}
      aria-label={say(of)}
      title={say(of)}
      onclick={() => {
        selectLine(of);
      }}
      onselect={(id) => {
        run(items[of], id);
      }}
    >
      <Icon path={of === 'row' ? icons.row : icons.more} size={16} />
    </MenuButton>
  </span>
{/each}

<style>
  /* its own box stays over the first cell, beside the button: a press there is for the text */
  .t-grip {
    position: absolute;
    z-index: 1;
    pointer-events: none;
  }
  .t-grip > :global(*) {
    pointer-events: auto;
  }
  .t-grip > :global(button) {
    display: grid;
    place-items: center;
    min-block-size: 0;
    padding: 0;
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-1);
    background: var(--t-color-bg-subtle);
    color: var(--t-color-fg-muted);
  }
  /* small and on the table's edge, so that no line above is covered */
  .t-grip-row > :global(button) {
    inline-size: 1.125rem;
    block-size: min(var(--size), 2rem);
    margin-block-start: calc((var(--size) - min(var(--size), 2rem)) / 2);
    translate: -100% 0;
  }
  .t-grip-column > :global(button) {
    inline-size: 2rem;
    block-size: 0.875rem;
    margin-inline-start: calc((var(--size) - 2rem) / 2);
    translate: 0 -65%;
  }
  .t-grip > :global(button:is(:hover, [aria-expanded='true'])) {
    border-color: var(--t-color-accent);
    color: var(--t-color-accent);
  }
  /* a finger hits more than what is seen */
  @media (pointer: coarse) {
    .t-grip > :global(button::after) {
      content: '';
      position: absolute;
      inset: -0.8rem;
    }
  }
</style>
