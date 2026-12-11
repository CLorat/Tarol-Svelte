<!--
  @component
  The query bar of a list (suggestion 29): one field that reads `kind:database,file-share c:high erp` into the filters'
  `chosen` and the `search`, both bindable, so it sits in ListScreen's `query` snippet bound to the same state as the chips.
  A chip's change rewrites the text; typing changes the chips. It completes a filter's name and, after `name:`, its values
  (a combobox: arrows choose, Enter or Tab takes, Escape closes). What it can't read (an unknown filter or value, several
  values for a filter that takes one) is named under the field and changes nothing. The language is list-query.ts.
-->
<script module lang="ts">
  import type { ChosenValue } from './list-rows.js';
  import type { QueryFilter } from './list-query.js';

  /** The props of ListQuery. */
  export interface ListQueryProps {
    /** The filters it reads, with their choices (ListScreen's filters with `filterChoices(rows, f)` or `options`). */
    filters: readonly QueryFilter[];
    /** The chosen value per filter key, as ListScreen's `chosen` (bindable). */
    chosen?: Readonly<Record<string, ChosenValue>> | undefined;
    /** The search text: the words that are no `name:value` (bindable). */
    search?: string | null | undefined;
    /** The field's label (default `ui.query`). */
    label?: string | undefined;
    /** The placeholder, e.g. an example query. */
    placeholder?: string | undefined;
  }
</script>

<script lang="ts">
  import { getMessages } from '@clorat/tarol-design';
  import { completions, formatQuery, parseQuery } from './list-query.js';

  let { filters, chosen = $bindable({}), search = $bindable(''), label, placeholder }: ListQueryProps = $props();
  const t = getMessages();
  const id = $props.id();

  const written = $derived(formatQuery(filters, chosen, search));
  let text = $state('');
  let caret = $state(0);
  let open = $state(false);
  let active = $state(0);
  // the text as the bar last read it: a change of `chosen` or `search` from elsewhere (a chip) rewrites the text
  let read = '';
  $effect.pre(() => {
    if (written !== read) {
      text = written;
      read = written;
    }
  });
  const parsed = $derived(parseQuery(text, filters));
  const offer = $derived(open ? completions(text, caret, filters) : { from: 0, to: 0, items: [] });
  const shown = $derived(offer.items.slice(0, 12));

  function apply(): void {
    const p = parseQuery(text, filters);
    read = formatQuery(filters, p.chosen, p.search);
    chosen = p.chosen;
    search = p.search;
  }
  function edited(e: Event): void {
    const input = e.currentTarget as HTMLInputElement;
    text = input.value;
    caret = input.selectionStart ?? text.length;
    open = true;
    active = 0;
    apply();
  }
  function take(input: HTMLInputElement, insert: string): void {
    const tail = text.slice(offer.to);
    const gap = insert.endsWith(':') || tail.startsWith(' ') ? '' : ' ';
    text = text.slice(0, offer.from) + insert + gap + tail;
    caret = offer.from + insert.length + gap.length;
    input.value = text;
    input.setSelectionRange(caret, caret);
    open = insert.endsWith(':');
    active = 0;
    apply();
  }
  function key(e: KeyboardEvent): void {
    const input = e.currentTarget as HTMLInputElement;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!open) {
        open = true;
        caret = input.selectionStart ?? text.length;
      } else if (shown.length > 0) {
        active = (active + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length;
      }
      e.preventDefault();
    } else if ((e.key === 'Enter' || e.key === 'Tab') && open && shown[active] !== undefined) {
      take(input, shown[active]?.insert ?? '');
      e.preventDefault();
    } else if (e.key === 'Escape' && open) {
      open = false;
      e.preventDefault();
    }
  }
  const problemText = (p: { term: string; kind: 'filter' | 'value' | 'one' }): string =>
    t(p.kind === 'filter' ? 'ui.queryFilter' : p.kind === 'value' ? 'ui.queryValue' : 'ui.queryOne', { term: p.term });
</script>

<div class="t-query">
  <input
    class="t-query-input"
    type="search"
    role="combobox"
    autocomplete="off"
    spellcheck="false"
    aria-label={label ?? t('ui.query')}
    aria-expanded={shown.length > 0}
    aria-controls="{id}-list"
    aria-autocomplete="list"
    aria-activedescendant={shown.length > 0 ? `${id}-${String(active)}` : undefined}
    aria-describedby={parsed.problems.length > 0 ? `${id}-problems` : undefined}
    aria-invalid={parsed.problems.length > 0 ? true : undefined}
    {placeholder}
    value={text}
    oninput={edited}
    onkeydown={key}
    onclick={(e) => {
      caret = e.currentTarget.selectionStart ?? text.length;
    }}
    onblur={() => (open = false)}
  />
  <ul
    class="t-query-list"
    id="{id}-list"
    role="listbox"
    aria-label={label ?? t('ui.query')}
    hidden={shown.length === 0}
  >
    {#each shown as item, i (item.insert)}
      <li
        id="{id}-{i}"
        role="option"
        aria-selected={i === active}
        onpointerdown={(e) => {
          e.preventDefault();
          const input = e.currentTarget.closest('.t-query')?.querySelector('input');
          if (input) take(input, item.insert);
        }}
      >
        <span>{item.label}</span> <code>{item.insert}</code>
      </li>
    {/each}
  </ul>
  {#if parsed.problems.length > 0}
    <p class="t-query-problems" id="{id}-problems" role="status">
      {parsed.problems.map(problemText).join(' · ')}
    </p>
  {/if}
</div>

<style>
  .t-query {
    position: relative;
    flex: 1 1 16rem;
    max-inline-size: 32rem;
  }
  .t-query-input {
    box-sizing: border-box;
    inline-size: 100%;
    min-block-size: var(--t-control-height);
    padding: 0 var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    font: inherit;
  }
  .t-query-input:focus-visible {
    outline: 2px solid var(--t-color-focus);
    outline-offset: 1px;
  }
  .t-query-input[aria-invalid='true'] {
    border-color: var(--t-color-danger);
  }
  .t-query-list {
    position: absolute;
    z-index: 10;
    inset-inline: 0;
    inset-block-start: calc(100% + var(--t-space-1));
    margin: 0;
    padding: var(--t-space-1);
    list-style: none;
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    box-shadow: var(--t-shadow-3);
    max-block-size: 18rem;
    overflow-y: auto;
  }
  .t-query-list[hidden] {
    display: none;
  }
  .t-query-list li {
    display: flex;
    justify-content: space-between;
    gap: var(--t-space-3);
    padding: var(--t-space-1) var(--t-space-2);
    border-radius: var(--t-radius-1);
    cursor: pointer;
  }
  .t-query-list li[aria-selected='true'] {
    background: var(--t-color-bg-subtle);
    outline: 2px solid var(--t-color-focus);
    outline-offset: -2px;
  }
  .t-query-list code {
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
  }
  .t-query-problems {
    margin: var(--t-space-1) 0 0;
    color: var(--t-color-danger);
    font-size: var(--t-text-sm);
  }
</style>
