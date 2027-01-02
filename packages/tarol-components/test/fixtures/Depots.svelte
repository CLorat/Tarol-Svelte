<!--
  ScreenApp over a small hand-written model whose commands know the states they can be called in: a depot that is open or
  closed, with a value of every kind a generated form edits.
-->
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { en as ui, ThemeRoot } from '@clorat/tarol-design';
  import { setTarol, type Form } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import {
    CommandForm,
    FormField,
    PageWindows,
    ScreenApp,
    ScreenList,
    type FieldShape,
    type ScreenAppModel,
    type ScreenModel,
    type UserResolver,
  } from '../../src/lib/index.js';

  const props: {
    client: TarolClient;
    /** Changes the model, as an older or a newer generator would write it. */
    change?: ((app: ScreenAppModel) => ScreenAppModel) | undefined;
    /** Names the users of a page. */
    users?: UserResolver | undefined;
    /** An app's own inputs: the kind as radio buttons, and beside the depot a form that offers the first and the last person only. */
    own?: boolean | undefined;
    /** Pages can go into windows of their own. */
    windows?: boolean | undefined;
    /** The address says too whether there is light: a box in a record. */
    lit?: boolean | undefined;
    /** ScreenApp's `ask`. */
    ask?: ((command: string) => boolean) | undefined;
  } = $props();
  setTarol(untrack(() => props.client));

  const person: FieldShape = { type: 'id', id: 'Person' };
  const dock: FieldShape = {
    type: 'record',
    record: 'Dock',
    fields: { label: { type: 'text' }, free: { type: 'boolean' }, keeper: { ...person, nullable: true } },
  };
  const fields: Record<string, FieldShape> = {
    name: { type: 'text' },
    size: { type: 'integer', nullable: true },
    heated: { type: 'boolean' },
    kind: { type: 'enum', enum: 'DepotKind', nullable: true },
    opened: { type: 'date', nullable: true },
    code: { type: 'text' },
    manager: { ...person, nullable: true },
    partners: { type: 'list', of: person },
    address: {
      type: 'record',
      record: 'Address',
      fields: {
        street: { type: 'text' },
        city: { type: 'text' },
        floor: { type: 'integer', nullable: true },
        ...untrack(() => (props.lit ? { lit: { type: 'boolean' } } : {})),
        // no input for these two: a form says so
        gates: { type: 'list', of: { type: 'text' } },
        position: { type: 'record', record: 'Position', fields: { x: { type: 'number' }, since: { type: 'date' } } },
      },
    },
    docks: { type: 'list', of: dock },
    days: { type: 'list', of: { type: 'enum', enum: 'Day' } },
    notes: { type: 'list', of: { type: 'text' } },
  };
  const params = { depot: { type: 'id', id: 'Depot' } };
  const id: FieldShape = { type: 'uuid' };
  const state: FieldShape = { type: 'enum', enum: 'DepotState' };
  const shapes = {
    enums: { DepotKind: ['Cold', 'Dry'], Day: ['Monday', 'Tuesday'], DepotState: ['Open', 'Closed'] },
    changes: {
      changeDepot: { kind: 'change', params, fields },
      closeDepot: { kind: 'change', params, fields: {} },
      reopenDepot: { kind: 'change', params, fields: {} },
      freeDock: { kind: 'change', params, fields: { dock: { type: 'text' } } },
      openDepot: { kind: 'creation', params: {}, fields: { name: { type: 'text' } } },
    },
    reads: {
      depots: { kind: 'list', params: {}, fields: { id, name: { type: 'text' }, manager: person, state } },
      depotDetails: { kind: 'view', params, fields: { id, state, ...fields } },
      people: { kind: 'list', params: {}, fields: { id, name: { type: 'text' } } },
    },
  };
  const post =
    (what: string) =>
    ({ depot, ...body }: { depot: string }) => ({ method: 'POST', path: `/depots/${depot}/${what}`, body });
  const requests = {
    openDepot: (body: object) => ({ method: 'POST', path: '/depots', body }),
    changeDepot: post('change'),
    closeDepot: post('close'),
    reopenDepot: post('reopen'),
    freeDock: post('free'),
    depots: (query: object = {}) => ({ path: '/depots', query }),
    depotDetails: ({ depot }: { depot: string }) => ({ path: `/depots/${depot}` }),
    people: (query: object = {}) => ({ path: '/people', query }),
  };
  const action = (request: string, states?: readonly string[]): ScreenModel['actions'][number] => ({
    request,
    label: `command.${request.charAt(0).toUpperCase()}${request.slice(1)}`,
    aggregate: 'Depot',
    kind: 'change',
    ...(states ? { states } : {}),
  });
  const screens: ScreenModel[] = [
    {
      name: 'DepotsScreen',
      route: '/depots',
      title: 'screen.DepotsScreen',
      reads: [
        { kind: 'list', request: 'depots', aggregate: 'Depot', route: '/depots' },
        { kind: 'view', request: 'depotDetails', aggregate: 'Depot', route: '/depots/:id' },
      ],
      actions: [
        { ...action('openDepot'), kind: 'create' },
        action('changeDepot'),
        action('closeDepot', ['Open']),
        action('reopenDepot', ['Closed']),
        action('freeDock', ['Open']),
      ],
      navigation: { hidden: false },
    },
  ];
  const model: ScreenAppModel = {
    screens,
    reads: {
      depots: {
        kind: 'list',
        aggregate: 'Depot',
        columns: ['name', { name: 'manager', hidden: true }, 'state'],
        references: { manager: 'Person' },
      },
      depotDetails: {
        kind: 'view',
        aggregate: 'Depot',
        rowActions: [{ field: 'docks', request: 'freeDock', fill: { dock: 'label' } }],
      },
      people: { kind: 'list', aggregate: 'Person', columns: ['name'] },
    },
    pickers: { Person: { list: 'people', label: 'name' } },
    hints: { changeDepot: { code: 'scan' } },
    errorFields: {},
    navigation: () => screens,
    actions: (s) => s.actions,
  };
  const app = untrack(() => props.change?.(model) ?? model);
  const texts: Readonly<Record<string, string>> = {
    'screen.DepotsScreen': 'Depots',
    'command.OpenDepot': 'Open a depot',
    'command.OpenDepot.help': 'It gets no address yet.',
    'command.ChangeDepot': 'Change',
    'command.CloseDepot': 'Close',
    'command.CloseDepot.help': 'Nothing can be delivered to a closed depot. It can be opened again.',
    'command.ReopenDepot': 'Open again',
    'command.FreeDock': 'Free',
    'enum.DepotKind.Cold': 'Cold store',
    'enum.DepotKind.Dry': 'Dry store',
    'enum.Day.Monday': 'Mondays',
    'enum.Day.Tuesday': 'Tuesdays',
  };
</script>

{#snippet kind(form: Form<Record<string, unknown>, unknown>, path: string, label: string)}
  <FormField
    {form}
    {path}
    {label}
    type="radio"
    options={['Cold', 'Dry'].map((value) => ({ value, label: texts[`enum.DepotKind.${value}`] ?? value }))}
  />
{/snippet}
{#snippet beside(depot: Readonly<Record<string, unknown>>)}
  <CommandForm
    command="changeDepot"
    ids={{ depot: 'd1' }}
    from={() => depot}
    choices={{
      manager: [
        { value: 'p1', label: 'Ada, days' },
        { value: 'p3', label: 'Cleo, nights' },
        { value: null, label: 'Nobody' },
      ],
    }}
  />
{/snippet}
{#snippet inside()}
  {#each screens as screen (screen.name)}
    {#each screen.reads.filter((r) => r.kind === 'list') as read (read.request)}
      <ScreenList {screen} {read} fixed={{}} />
    {/each}
  {/each}
{/snippet}

<ThemeRoot messages={[texts, ui]}>
  <ScreenApp
    {app}
    api={{ requests, rules: {}, shapes }}
    roles={['clerk']}
    {texts}
    users={props.users}
    inputs={props.own ? { 'changeDepot.kind': kind } : undefined}
    asides={props.own ? { depotDetails: beside } : undefined}
    routes={{ '/inside': inside }}
    windows={props.windows ? PageWindows : undefined}
    ask={props.ask}
    title="Fleet"
    navLabel="Screens"
  />
</ThemeRoot>
