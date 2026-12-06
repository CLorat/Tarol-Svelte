<!--
  @component
  The default page of a view read: a DetailLayout over the view by its id (none for a per-tenant aggregate's one record),
  each field by its schema with the model's label, a reference linked to its detail with the referenced record's name, a
  record or a list of records as a table (`RecordTable`).
  The screen's changing actions on the aggregate that the caller's roles allow form a menu; each opens its form in a Dialog,
  with the id and the view's values, and the version the edit starts from. Needs a ScreenApp.
-->
<script lang="ts">
  import { Button, Dialog, getMessages, MenuButton } from '@clorat/tarol-design';
  import { query, type ReadRequest } from '@clorat/tarol-svelte';
  import CommandForm from './CommandForm.svelte';
  import DetailLayout from './DetailLayout.svelte';
  import RecordTable from './RecordTable.svelte';
  import { referenceNames } from './names.svelte.js';
  import { getScreenContext, overrideOf } from './screen-context.js';
  import {
    changeActions,
    formatValue,
    humanize,
    idParam,
    referencedAggregates,
    text,
    withReference,
    type ScreenActionModel,
    type ScreenModel,
    type ScreenReadModel,
  } from './screens.js';

  interface Props {
    /** The screen. */
    screen: ScreenModel;
    /** The view read of the screen. */
    read: ScreenReadModel;
    /** The aggregate's id; none for a per-tenant aggregate. */
    id?: string | undefined;
  }

  type View = Readonly<Record<string, unknown>>;

  let { screen, read, id }: Props = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  // one page per record: the props never change while it lives (ScreenApp keys it by route)
  // svelte-ignore state_referenced_locally
  const shape = ctx.api.shapes.reads[read.request] ?? { kind: 'view', params: {}, fields: {} };
  // svelte-ignore state_referenced_locally
  const model = ctx.app.reads[read.request];
  // svelte-ignore state_referenced_locally
  const build = (ctx.api.requests as Readonly<Record<string, ((p: object) => ReadRequest) | undefined>>)[read.request];
  // svelte-ignore state_referenced_locally
  const param = idParam(shape, read.aggregate);
  const references = model?.references ?? {};
  const view = query<View>(() => build?.(param && id !== undefined ? { [param]: id } : {}) ?? null);
  const names = referenceNames(ctx, referencedAggregates(shape.fields, references));
  // svelte-ignore state_referenced_locally
  const Agg = read.aggregate;
  const fields = Object.keys(shape.fields).filter((k) => k !== 'id');
  const label = (name: string): string => text(ctx.texts, [`field.${Agg}.${name}`], humanize(name));
  const shapeOf = (name: string) => withReference(shape.fields[name], references[name]);
  // the heading: the record's name as its picker list names it, else the screen's title (a view's first text may be a
  // code or a duration, which names nothing)
  const named = ctx.app.pickers[Agg]?.label;
  const heading = (v: View): string => {
    const value = named ? v[named] : undefined;
    return typeof value === 'string' && value !== '' ? value : text(ctx.texts, [screen.title], humanize(screen.name));
  };
  const changes = $derived(changeActions(read, ctx.app.actions(screen, ctx.roles)));
  let running = $state<ScreenActionModel | undefined>();
  let open = $state(false);
  const commandLabel = (a: ScreenActionModel): string => text(ctx.texts, [a.label], humanize(a.request));
  const idsOf = (a: ScreenActionModel): Record<string, string> => {
    const s = ctx.api.shapes.changes[a.request];
    const p = s ? idParam(s, a.aggregate) : undefined;
    return p && id !== undefined ? { [p]: id } : {};
  };
  // svelte-ignore state_referenced_locally
  const aside = ctx.overrides.asides?.[read.request];
</script>

<DetailLayout query={view} title={heading} aside={aside ? asideOf : undefined}>
  {#snippet children(v: View)}
    <dl class="t-fields">
      {#each fields as f (f)}
        {@const custom = overrideOf(ctx.overrides.values, read.request, f)}
        {@const s = shapeOf(f)}
        <div class="t-field-row">
          <dt>{label(f)}</dt>
          <dd>
            {#if custom}
              {@render custom(v[f], f, v)}
            {:else if s?.type === 'id' && s.id && typeof v[f] === 'string' && ctx.href(s.id, v[f])}
              <a href={ctx.href(s.id, v[f])}>{formatValue(v[f], s, ctx.texts, t, names)}</a>
            {:else if s && (s.type === 'record' || (s.type === 'list' && s.of?.type === 'record'))}
              <RecordTable value={v[f]} shape={s} label={label(f)} {names} />
            {:else if s?.type === 'list' && s.of?.type === 'id' && s.of.id && Array.isArray(v[f]) && v[f].length > 0}
              {@const of = s.of}
              <ul class="t-refs">
                {#each v[f] as item, i (i)}
                  {@const to = ctx.href(of.id ?? '', String(item))}
                  <li>
                    {#if to}<a href={to}>{formatValue(item, of, ctx.texts, t, names)}</a>{:else}{formatValue(
                        item,
                        of,
                        ctx.texts,
                        t,
                        names,
                      )}{/if}
                  </li>
                {/each}
              </ul>
            {:else}
              {formatValue(v[f], s, ctx.texts, t, names)}
            {/if}
          </dd>
        </div>
      {/each}
    </dl>
  {/snippet}
  {#snippet actions(v: View | undefined)}
    {#if changes.length > 0 && v}
      <MenuButton
        items={changes.map((a) => ({ id: a.request, label: commandLabel(a) }))}
        onselect={(request) => {
          running = changes.find((a) => a.request === request);
          open = running !== undefined;
        }}
      >
        {t('ui.actions')}
      </MenuButton>
    {/if}
  {/snippet}
</DetailLayout>
{#snippet asideOf(v: View)}{@render aside?.(v)}{/snippet}
{#if running}
  {@const a = running}
  <Dialog bind:open title={commandLabel(a)}>
    {#if open}
      <CommandForm
        command={a.request}
        ids={idsOf(a)}
        from={() => view.value}
        version={() => view.version}
        onsuccess={() => {
          open = false;
        }}
      >
        {#snippet actions()}
          <Button
            variant="secondary"
            onclick={() => {
              open = false;
            }}
          >
            {t('ui.cancel')}
          </Button>
        {/snippet}
      </CommandForm>
    {/if}
  </Dialog>
{/if}

<style>
  .t-fields {
    display: grid;
    grid-template-columns: minmax(8rem, max-content) 1fr;
    gap: var(--t-space-2) var(--t-space-4);
    margin: 0;
  }
  .t-field-row {
    display: contents;
  }
  dt {
    color: var(--t-color-fg-muted);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .t-refs {
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
