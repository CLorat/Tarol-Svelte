<!--
  @component
  A form field holding a reference to another aggregate (an id, `x-tarol-id`), or with `multiple` a list of them: a
  `Combobox` over the aggregate's picker list (Tarol-Language's `pickers`: the list and the column naming a row), filtering
  the rows it loaded as the user types; the text box shows the name of the value however it was set. The chosen
  references of a list are shown as removable entries below the box. Needs a ScreenApp
  around it. The list has no text query (Tarol-Svelte docs/backend/changes.md BC-30), so it searches the first page (200
  rows); where the list goes on, Enter takes the exact name only.
-->
<script lang="ts">
  import { Button, Combobox, getMessages, VisuallyHidden } from '@clorat/tarol-design';
  import { at, list, type Form, type ReadRequest, type Rule } from '@clorat/tarol-svelte';
  import FieldConflict from './FieldConflict.svelte';
  import { setAt } from './paths.js';
  import { getScreenContext } from './screen-context.js';

  interface Props {
    /** The form. */
    form: Form<object, unknown>;
    /** The field's path. */
    path: string;
    /** The label. */
    label: string;
    /** The aggregate the id belongs to. */
    aggregate: string;
    /** A list of references (a multi-select). */
    multiple?: boolean | undefined;
    /** Marks the field as required. */
    required?: boolean | undefined;
    /** The field's client rules (their bounds fill the message). */
    rules?: readonly Rule[] | undefined;
  }

  let { form, path, label, aggregate, multiple = false, required = false, rules = [] }: Props = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  const picker = $derived(ctx.app.pickers[aggregate]);
  const requests = ctx.api.requests as Readonly<Record<string, ((q: object) => ReadRequest) | undefined>>;
  const rowsOf = (a: () => string | undefined) =>
    list<Readonly<Record<string, unknown>>>(() => {
      const p = ctx.app.pickers[a() ?? ''];
      return p ? (requests[p.list]?.({ limit: 200 }) ?? null) : null;
    });
  const rows = rowsOf(() => aggregate);
  // a label that is itself a reference (`labelRef`, S-19) is named through that aggregate's picker, one step deep
  const viaRows = rowsOf(() => picker?.labelRef);
  const nameOf = (r: Readonly<Record<string, unknown>>): string => {
    const raw = String(r[picker?.label ?? 'id'] ?? r['id']);
    const label = ctx.app.pickers[picker?.labelRef ?? '']?.label;
    const named = label ? viaRows.items.find((v) => v['id'] === raw)?.[label] : undefined;
    return typeof named === 'string' && named !== '' ? named : raw;
  };
  const options = $derived(rows.items.map((r) => ({ value: String(r['id']), label: nameOf(r) })));
  const labelOf = (id: string): string => options.find((o) => o.value === id)?.label ?? id;
  const chosen = $derived(multiple ? ((at(form.values, path) as string[] | null | undefined) ?? []) : []);
  const code = $derived(form.error(path));
  const rule = $derived(rules.find((r) => r.code === code));
  const error = $derived(code === undefined ? undefined : t(code, { min: rule?.min, max: rule?.max }));
  // the box's own value while adding to a list: it is emptied after each choice
  let adding = $state<string | null>(null);
  $effect(() => form.register(path));

  function set(v: unknown): void {
    setAt(form.values, path, v);
    form.touch(path);
  }
</script>

<div class="t-reference">
  {#if multiple}
    <Combobox
      {label}
      {error}
      {required}
      loading={rows.loading}
      more={rows.hasMore}
      options={options.filter((o) => !chosen.includes(o.value))}
      bind:value={adding}
      onchange={(v) => {
        if (v !== null && !chosen.includes(v)) set([...chosen, v]);
        adding = null;
      }}
    />
    <!-- after the field: its label comes first -->
    {#if chosen.length > 0}
      <ul class="t-chosen" aria-label={label}>
        {#each chosen as id (id)}
          <li>
            {labelOf(id)}
            <Button
              variant="ghost"
              onclick={() => {
                set(chosen.filter((x) => x !== id));
              }}
            >
              <span aria-hidden="true">×</span><VisuallyHidden>{t('ui.remove', { name: labelOf(id) })}</VisuallyHidden>
            </Button>
          </li>
        {/each}
      </ul>
    {/if}
  {:else}
    <Combobox
      {label}
      {error}
      {required}
      loading={rows.loading}
      more={rows.hasMore}
      {options}
      bind:value={() => (at(form.values, path) as string | null | undefined) ?? null, set}
    />
  {/if}
  <FieldConflict {form} {path} text={(theirs: string | string[]) => [theirs].flat().map(labelOf).join(', ')} />
</div>

<style>
  .t-chosen {
    display: flex;
    flex-wrap: wrap;
    gap: var(--t-space-2);
    margin: var(--t-space-1) 0 0;
    padding: 0;
    list-style: none;
  }
  .t-chosen li {
    display: inline-flex;
    align-items: center;
    gap: var(--t-space-1);
    padding-inline-start: var(--t-space-2);
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-2);
    font-size: var(--t-text-sm);
  }
</style>
