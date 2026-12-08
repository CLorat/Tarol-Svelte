<!--
  @component
  The default page of a view read: a DetailLayout over the view by its id (none for a per-tenant aggregate's one record),
  each field by its schema with the model's label, a reference linked to its detail with the referenced record's name, a
  record or a list of records as a table (`RecordTable`).
  The screen's changing actions on the aggregate that the caller's roles allow form a menu; each opens its form in a Dialog,
  with the id and the view's values, and the version the edit starts from. A command the model puts on the rows of a list
  of records (`rowActions`) leaves the menu: a button on each row that offers it opens its form with the row's values
  (filled, or offered as the only choice). Below the fields, each related list (`related`) the roles may read: the rows of
  another list whose reference column holds this record (`ScreenList` with that value fixed). Needs a ScreenApp.
-->
<script lang="ts">
  import { Button, Dialog, getMessages, MenuButton } from '@clorat/tarol-design';
  import { query, type ReadRequest } from '@clorat/tarol-svelte';
  import CommandForm from './CommandForm.svelte';
  import DetailLayout from './DetailLayout.svelte';
  import RecordTable from './RecordTable.svelte';
  import ScreenList from './ScreenList.svelte';
  import { referenceNames } from './names.svelte.js';
  import { getScreenContext, overrideOf } from './screen-context.js';
  import {
    changeActions,
    formatValue,
    humanize,
    idParam,
    memberLabel,
    referencedAggregates,
    text,
    withReference,
    type FieldShape,
    type RowActionModel,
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
  const allowed = $derived(changeActions(read, ctx.app.actions(screen, ctx.roles)));
  // a command on rows is offered on its rows only, where the caller may run it
  const onRows = $derived(
    (model?.rowActions ?? []).flatMap((r) => {
      const a = allowed.find((x) => x.request === r.request);
      return a ? [{ ...r, action: a }] : [];
    }),
  );
  const changes = $derived(allowed.filter((a) => !onRows.some((r) => r.request === a.request)));
  let running = $state<ScreenActionModel | undefined>();
  let preset = $state<{ fixed: Record<string, unknown>; choices: Record<string, { value: unknown; label: string }[]> }>(
    {
      fixed: {},
      choices: {},
    },
  );
  type Row = Readonly<Record<string, unknown>>;
  const recordOf = (s: FieldShape): FieldShape => (s.type === 'list' ? s.of : s) ?? { type: 'record' };
  const offers = (r: RowActionModel, row: Row): boolean => r.when === undefined || row[r.when] === true;
  const runOnRow = (r: RowActionModel & { action: ScreenActionModel }, row: Row, s: FieldShape): void => {
    const record = recordOf(s);
    preset = {
      fixed: Object.fromEntries(Object.entries(r.fill ?? {}).map(([input, m]) => [input, row[m]])),
      choices: Object.fromEntries(
        Object.entries(r.choose ?? {}).map(([input, members]) => [
          input,
          members
            .filter((m) => row[m] !== null && row[m] !== undefined)
            .map((m) => ({
              value: row[m],
              label: `${memberLabel(record, m, ctx.texts)}: ${formatValue(row[m], record.fields?.[m], ctx.texts, t, names)}`,
            })),
        ]),
      ),
    };
    running = r.action;
    open = true;
  };
  let open = $state(false);
  const commandLabel = (a: ScreenActionModel): string => text(ctx.texts, [a.label], humanize(a.request));
  const idsOf = (a: ScreenActionModel): Record<string, string> => {
    const s = ctx.api.shapes.changes[a.request];
    const p = s ? idParam(s, a.aggregate) : undefined;
    return p && id !== undefined ? { [p]: id } : {};
  };
  // svelte-ignore state_referenced_locally
  const aside = ctx.overrides.asides?.[read.request];
  const related = (model?.related ?? []).filter((r) => ctx.app.may?.(r.request, ctx.roles) ?? true);
  const relatedTitle = (r: { request: string; label: string }): string =>
    text(ctx.texts, [r.label, `read.${r.request.charAt(0).toUpperCase()}${r.request.slice(1)}`], humanize(r.request));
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
              {@const here = onRows.filter((r) => r.field === f)}
              {#snippet buttons(row: Row)}
                {#each here.filter((r) => offers(r, row)) as r (r.request)}
                  <Button
                    variant="secondary"
                    onclick={() => {
                      runOnRow(r, row, s);
                    }}
                  >
                    {commandLabel(r.action)}
                  </Button>
                {/each}
              {/snippet}
              <RecordTable
                value={v[f]}
                shape={s}
                label={label(f)}
                {names}
                action={here.length > 0 ? buttons : undefined}
              />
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
    <!-- one list may be related twice, by two columns (Tarol Atlas 15) -->
    {#each related as r (`${r.request}/${r.column}`)}
      {@const own = typeof v['id'] === 'string' ? v['id'] : (id ?? '')}
      <div class="t-related">
        <ScreenList
          {screen}
          read={{ kind: 'list', request: r.request, aggregate: ctx.app.reads[r.request]?.aggregate ?? '', route: '' }}
          fixed={{ [r.column]: own }}
          title={relatedTitle(r)}
        />
      </div>
    {/each}
  {/snippet}
  {#snippet actions(v: View | undefined)}
    {#if changes.length > 0 && v}
      <MenuButton
        items={changes.map((a) => ({ id: a.request, label: commandLabel(a) }))}
        onselect={(request) => {
          preset = { fixed: {}, choices: {} };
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
        from={Object.keys(preset.fixed).length > 0 || Object.keys(preset.choices).length > 0
          ? undefined
          : () => view.value}
        version={() => view.version}
        fixed={preset.fixed}
        choices={preset.choices}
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
  .t-related {
    margin-top: var(--t-space-6);
  }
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
