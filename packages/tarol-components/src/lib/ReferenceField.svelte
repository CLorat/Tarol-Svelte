<!--
  @component
  A form field holding a reference to another aggregate (an id, `x-tarol-id`), or with `multiple` a list of them: a
  `Combobox` over the aggregate's picker list (Tarol-Language's `pickers`: the list and the column naming a row); the text box
  shows the name of the value however it was set. The chosen references of a list are shown as removable entries below the
  box. Needs a ScreenApp around it. Where the model searches that list by the column naming its rows (`search` of the read),
  the server is asked for what is typed. Elsewhere it looks through the first page (200 rows) only, and Enter takes the
  exact name where the list goes on.
-->
<script lang="ts">
  import { Button, Combobox, getMessages, VisuallyHidden } from '@clorat/tarol-design';
  import { at, list, type Form, type ReadRequest, type Rule } from '@clorat/tarol-svelte';
  import FieldConflict from './FieldConflict.svelte';
  import { setAt } from './paths.js';
  import { getScreenContext } from './screen-context.js';

  type Row = Readonly<Record<string, unknown>>;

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
  // the server is asked for what is typed (`''`: nothing, or a list that isn't searched) once the typing pauses
  let typed = $state('');
  let asked = $state('');
  $effect(() => {
    const text = typed;
    // chosen or emptied: nothing is searched, and a read of the page's data again doesn't ask for it once more
    if (text === '') {
      asked = '';
      return;
    }
    const pause = setTimeout(() => (asked = text), 150);
    return () => {
      clearTimeout(pause);
    };
  });
  const rowsOf = (a: () => string | undefined, q: () => object = () => ({ limit: 200 })) =>
    list<Row>(() => requests[ctx.app.pickers[a() ?? '']?.list ?? '']?.(q()) ?? null);
  const rows = rowsOf(() => aggregate);
  const found = rowsOf(
    () => (asked ? aggregate : ''),
    () => ({ limit: 50, q: asked }),
  );
  // a label that is itself a reference (`labelRef`, S-19) is named through that aggregate's picker, one step deep
  const viaRows = rowsOf(() => picker?.labelRef);
  const nameOf = (r: Row): string => {
    const raw = String(r[picker?.label ?? 'id'] ?? r['id']);
    const label = ctx.app.pickers[picker?.labelRef ?? '']?.label;
    const named = label ? viaRows.items.find((v) => v['id'] === raw)?.[label] : undefined;
    return typeof named === 'string' && named !== '' ? named : raw;
  };
  // the rows chosen from an answer, the last one first: the first page may not have them
  let named = $state.raw<readonly Row[]>([]);
  const optionsOf = (r: readonly Row[]) => r.map((x) => ({ value: String(x['id']), label: nameOf(x) }));
  const known = $derived(
    optionsOf([...rows.items, ...named].filter((r, i, all) => all.findIndex((x) => x['id'] === r['id']) === i)),
  );
  const labelOf = (id: string): string => known.find((o) => o.value === id)?.label ?? id;
  // nothing is offered while the answer is on its way: an older one would change under the arrow. After `found`: once a
  // text is asked for, that one is loading before this looks
  let settled = $state('');
  $effect(() => {
    if (!found.loading) settled = asked;
  });
  const waiting = $derived(typed !== '' && typed !== settled);
  const failed = $derived(typed === '' ? undefined : found.violation);
  const answered = $derived(typed !== '' && !failed);
  const options = $derived(waiting ? [] : answered ? optionsOf(found.items) : known);
  const chosen = $derived(multiple ? ((at(form.values, path) as string[] | null | undefined) ?? []) : []);
  const code = $derived(form.error(path));
  const rule = $derived(rules.find((r) => r.code === code));
  const error = $derived(code === undefined ? undefined : t(code, { min: rule?.min, max: rule?.max }));
  $effect(() => form.register(path));

  function set(v: unknown): void {
    setAt(form.values, path, v);
    form.touch(path);
  }
</script>

<!-- left with another text in it, the box shows the choice again: its name is among the rows, not in the answer -->
<div class="t-reference" onfocusout={() => (typed = '')}>
  <!-- with `multiple` the box only adds: it is empty again after each choice -->
  <Combobox
    {label}
    {error}
    {required}
    loading={waiting || rows.loading}
    empty={failed && t(failed.kind === 'error' ? failed.code : 'error.generic')}
    more={(answered ? found : rows).hasMore}
    filter={answered ? false : undefined}
    options={options.filter((o) => !chosen.includes(o.value))}
    onquery={(text) => {
      typed = picker && ctx.app.reads[picker.list]?.search?.includes(picker.label) ? text.trim().slice(0, 100) : '';
    }}
    onchange={(v) => {
      named = [...found.items.filter((r) => r['id'] === v), ...named];
      typed = '';
    }}
    bind:value={
      () => (multiple ? null : ((at(form.values, path) as string | null | undefined) ?? null)),
      (v) => {
        if (!multiple) set(v);
        else if (v !== null) set([...chosen, v]);
      }
    }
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
