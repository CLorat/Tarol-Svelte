<!--
  @component
  The model's commands of a read, for a page of one's own as ScreenList and ScreenDetail offer them on theirs: on a list
  read the screen's creating commands as buttons, on a view read its changing commands on the aggregate as an "Actions"
  menu (without those the model puts on a record's rows, or on a plan). The caller's roles decide which are offered, on a view read also
  the record's `state` (a member of `view`'s value; without one, or without the action's `states`, any is offered). Each
  opens its form (`CommandForm`) in a Dialog, under the model's help for it (the text `<label>.help`): a change with the view's id (`id`) and values, sending the version the edit starts
  from (`view`; with a row's values the version it had when the form opened, as they do not follow it); after a creation the
  app opens the new record's detail. `start` opens a command's form from elsewhere (a button on a row) with values it fixes
  or offers. Needs a ScreenApp.
-->
<script module lang="ts">
  /** Values a form opened by ScreenActions' `start` takes (a row's): inputs sent as given and inputs offered as a choice. */
  export interface ScreenActionPreset {
    /** Inputs sent as given, not shown. */
    readonly fixed?: Readonly<Record<string, unknown>>;
    /** Inputs whose only values are these: a radio button each. */
    readonly choices?: Readonly<Record<string, readonly { readonly value: unknown; readonly label: string }[]>>;
  }
</script>

<script lang="ts">
  import type { Created } from '@clorat/tarol-client';
  import { Button, Dialog, getMessages, MenuButton } from '@clorat/tarol-design';
  import { tick } from 'svelte';
  import CommandForm from './CommandForm.svelte';
  import { getScreenContext } from './screen-context.js';
  import {
    changeActions,
    createActions,
    fieldKind,
    humanize,
    idParam,
    text,
    type ScreenActionModel,
    type ScreenModel,
  } from './screens.js';

  interface Props {
    /** The read of the page as the model's screens name it (`systems`, `systemDetails`). */
    read: string;
    /** The screen the read belongs to. Default: the first screen that shows it. */
    screen?: ScreenModel | undefined;
    /** A view's id: its commands change this record. */
    id?: string | undefined;
    /** The view (a `query`): a change's form starts from its value and sends its version. */
    view?: { readonly value: unknown; readonly version: number | undefined } | undefined;
    /** The view's stored photos by field (signed links): a change's photo input of the same name shows its photo. */
    photos?: Readonly<Record<string, string | undefined>> | undefined;
  }

  let { read, screen, id, view, photos }: Props = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  const own = $derived(screen ?? ctx.app.screens.find((s) => s.reads.some((r) => r.request === read)));
  const model = $derived(own?.reads.find((r) => r.request === read));
  const allowed = $derived.by((): ScreenActionModel[] => {
    if (!own || !model) return [];
    const may = ctx.app.actions(own, ctx.roles);
    return model.kind === 'list'
      ? createActions(own, model, may)
      : changeActions(model, may, (view?.value as { readonly state?: unknown } | undefined)?.state);
  });
  // a command on the rows of a view's records is offered on its rows, one that places a record on the plan: not in the menu,
  // where somebody would have to type an id
  const elsewhere = $derived.by(() => {
    const { rowActions, entries } = ctx.app.reads[read] ?? {};
    return [
      ...(rowActions ?? []).map((r) => r.request),
      ...(entries ?? []).flatMap(({ plan }) => (plan.entry === undefined ? [] : [plan.put, plan.takeOff])),
    ];
  });
  const menu = $derived(allowed.filter((a) => !elsewhere.includes(a.request)));
  let running = $state<ScreenActionModel | undefined>();
  let preset = $state<ScreenActionPreset>({});
  // the version the row's values are of: the view may read a newer one while the form is open
  let noted = $state<number | undefined>();
  let open = $state(false);
  let place = $state<HTMLElement>();
  const uid = $props.id();
  const label = (a: ScreenActionModel): string => text(ctx.texts, [a.label], humanize(a.request));
  const ids = (a: ScreenActionModel): Record<string, string> => {
    const s = ctx.api.shapes.changes[a.request];
    const p = s ? idParam(s, a.aggregate) : undefined;
    return p && id !== undefined ? { [p]: id } : {};
  };

  // a button or an entry that the record's state takes away takes the focus with it: on with what is left there
  function keep(): void {
    const page = place?.ownerDocument;
    if (page?.activeElement === page?.body) (place?.querySelector('button') ?? place)?.focus();
  }
  let offered: readonly ScreenActionModel[] = [];
  $effect.pre(() => {
    // somebody else's change may take away what has the focus
    if (offered.some((a) => !menu.includes(a)) && place?.contains(place.ownerDocument.activeElement))
      void tick().then(keep);
    offered = menu;
  });

  /** Opens a command's form (one the roles may run), with the values a row fixes or offers. */
  export function start(request: string, values: ScreenActionPreset = {}): void {
    preset = values;
    noted = view?.version;
    running = allowed.find((a) => a.request === request);
    open = running !== undefined;
  }

  function done(a: ScreenActionModel, c: Created | undefined): void {
    open = false;
    if (a.kind !== 'create' || !c?.id) return;
    // the new record on this screen's view of it, else on any screen's
    const detail = own?.reads.find((r) => r.kind === 'view' && r.aggregate === a.aggregate && r.route.includes(':id'));
    const to = detail ? ctx.link(detail.route.replace(':id', encodeURIComponent(c.id))) : ctx.href(a.aggregate, c.id);
    if (to) ctx.go(to);
  }
</script>

{#if model?.kind === 'list'}
  {#if menu.length > 0}
    <div class="t-screen-actions">
      {#each menu as a (a.request)}
        <Button
          onclick={() => {
            start(a.request);
          }}
        >
          {label(a)}
        </Button>
      {/each}
    </div>
  {/if}
{:else if menu.length > 0 || (running ?? place)}
  <!-- once there it stays, for the place of the keyboard when a state leaves no command: the button is gone then -->
  <div class="t-screen-menu" tabindex="-1" bind:this={place}>
    {#if menu.length > 0}
      <MenuButton
        items={menu.map((a) => ({ id: a.request, label: label(a) }))}
        onselect={(request) => {
          start(request);
        }}
      >
        {t('ui.actions')}
      </MenuButton>
    {/if}
  </div>
{/if}
{#if running}
  {const a = $derived(running)}
  {const given = $derived(Object.keys(preset.fixed ?? {}).length + Object.keys(preset.choices ?? {}).length > 0)}
  {const help = $derived(text(ctx.texts, [`${a.label}.help`], ''))}
  {const writes = $derived(
    Object.entries(ctx.api.shapes.changes[a.request]?.fields ?? {}).some(([name, s]) =>
      ['formatted', 'plan', 'place'].includes(fieldKind(s, ctx.app.hints[a.request]?.[name])),
    ),
  )}
  <!-- a text and a plan need room, and a click beside them must not lose what was done -->
  <div class={{ 't-writes': writes }}>
    <Dialog
      bind:open
      dismissible={!writes}
      title={label(a)}
      describedby={help ? `${uid}-help` : undefined}
      onclose={keep}
    >
      {#if open}
        {#if help}<p id="{uid}-help" class="t-screen-help">{help}</p>{/if}
        <!-- a row's form follows nothing, but its `from` makes the page read the newer row after a refusal -->
        <CommandForm
          command={a.request}
          ids={ids(a)}
          from={given
            ? () => ({})
            : view
              ? () => view.value as Readonly<Record<string, unknown>> | undefined
              : undefined}
          version={given ? () => noted : view ? () => view.version : undefined}
          fixed={preset.fixed}
          choices={preset.choices}
          photos={view && !given ? photos : undefined}
          onsuccess={(c: Created | undefined) => {
            done(a, c);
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
  </div>
{/if}

<style>
  .t-screen-actions {
    display: flex;
    justify-content: end;
    gap: var(--t-space-2);
    margin-bottom: var(--t-space-2);
  }
  .t-screen-menu {
    display: flex;
    outline: none;
  }
  .t-writes {
    --t-dialog-width: 60rem;
  }
  .t-screen-help {
    margin: 0 0 var(--t-space-4);
  }
</style>
