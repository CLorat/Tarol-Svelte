<!--
  ScreenApp over a small hand-written model with records (S-6, S-7, S-12) and findings (S-10): a trailer with a list of
  sensor policies, each with an enum, two numbers and a reference to a probe type; compartments, whose outdated rows offer a
  command (S-12's command on a row); findings about trailers, re-read on a push topic when `live` names one (N-10).
-->
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import type { PushClient } from '@clorat/tarol-client/push';
  import { en as ui, ThemeRoot } from '@clorat/tarol-design';
  import { query, setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import {
    ScreenActions,
    ScreenApp,
    type FieldShape,
    type Finding,
    type ScreenAppModel,
    type ScreenModel,
  } from '../../src/lib/index.js';

  const props: {
    client: TarolClient;
    findings?: boolean;
    navGroups?: boolean;
    extra?: Finding[] | undefined;
    push?: PushClient | undefined;
    live?: string | undefined;
    labelRef?: boolean;
  } = $props();
  setTarol(
    untrack(() => props.client),
    untrack(() => props.push),
  );

  const policy: FieldShape = {
    type: 'record',
    record: 'Policy',
    fields: {
      kind: { type: 'enum', enum: 'SensorKind' },
      minimum: { type: 'integer' },
      probe: { type: 'id', id: 'ProbeType' },
    },
  };
  const compartment: FieldShape = {
    type: 'record',
    record: 'Compartment',
    fields: {
      probe: { type: 'id', id: 'ProbeType' },
      minimum: { type: 'integer' },
      suggested: { type: 'integer', nullable: true },
      outdated: { type: 'boolean' },
      labels: { type: 'list', of: { type: 'text' } },
    },
  };
  const shapes = {
    enums: { SensorKind: ['Air', 'Door'], DoorKind: ['Roller', 'Swing'] },
    changes: {
      defineTrailer: {
        kind: 'creation',
        params: {},
        fields: {
          name: { type: 'text' },
          policies: { type: 'list', of: policy },
          spares: { type: 'list', of: { type: 'id', id: 'ProbeType' } },
          cooled: { type: 'boolean' },
        },
      },
      renameTrailer: {
        kind: 'change',
        params: { trailer: { type: 'id', id: 'Trailer' } },
        fields: {
          name: { type: 'text' },
          probe: { type: 'id', id: 'ProbeType' },
          door: { type: 'enum', enum: 'DoorKind', nullable: true as const },
          notes: { type: 'list', of: { type: 'text' } },
        },
      },
      adjustCompartment: {
        kind: 'change',
        params: { trailer: { type: 'id', id: 'Trailer' } },
        fields: {
          probe: { type: 'id', id: 'ProbeType' },
          minimum: { type: 'integer' },
          labels: { type: 'list', of: { type: 'text' } },
        },
      },
    },
    reads: {
      trailers: {
        kind: 'list',
        params: {},
        fields: { id: { type: 'uuid' }, name: { type: 'text' }, policies: { type: 'list', of: policy } },
      },
      trailerDetails: {
        kind: 'view',
        params: { trailer: { type: 'id', id: 'Trailer' } },
        fields: {
          id: { type: 'uuid' },
          name: { type: 'text' },
          probe: { type: 'id', id: 'ProbeType' },
          door: { type: 'enum', enum: 'DoorKind', nullable: true as const },
          notes: { type: 'list', of: { type: 'text' } },
          policies: { type: 'list', of: policy },
          compartments: { type: 'list', of: compartment },
        },
      },
      probeTypes: { kind: 'list', params: {}, fields: { id: { type: 'uuid' }, name: { type: 'text' } } },
      probes: {
        kind: 'list',
        params: {},
        fields: {
          id: { type: 'uuid' },
          serial: { type: 'text' },
          trailer: { type: 'id', id: 'Trailer' },
          home: { type: 'id', id: 'Trailer' },
          spare: { type: 'boolean' },
        },
        filters: {
          trailer: { type: 'list', of: { type: 'uuid' } },
          home: { type: 'list', of: { type: 'uuid' } },
          spare: { type: 'boolean' },
        },
      },
      probeTypeDetails: {
        kind: 'view',
        params: { probeType: { type: 'id', id: 'ProbeType' } },
        fields: { id: { type: 'uuid' }, name: { type: 'text' } },
      },
    },
  };
  const requests = {
    defineTrailer: (body: object) => ({ method: 'POST', path: '/trailers', body }),
    renameTrailer: ({ trailer, ...body }: { trailer: string }) => ({
      method: 'POST',
      path: `/trailers/${trailer}/name`,
      body,
    }),
    adjustCompartment: ({ trailer, ...body }: { trailer: string }) => ({
      method: 'POST',
      path: `/trailers/${trailer}/compartments`,
      body,
    }),
    trailers: (query: object = {}) => ({ path: '/trailers', query }),
    trailerDetails: ({ trailer }: { trailer: string }) => ({ path: `/trailers/${trailer}` }),
    probeTypes: (query: object = {}) => ({ path: '/probe-types', query }),
    probes: (query: object = {}) => ({ path: '/probes', query }),
    probeTypeDetails: ({ probeType }: { probeType: string }) => ({ path: `/probe-types/${probeType}` }),
    tarolFindings: (query: object = {}) => ({ path: '/findings', query }),
  };
  const screen = (
    name: string,
    route: string,
    reads: ScreenModel['reads'],
    actions: ScreenModel['actions'],
    group?: string,
  ): ScreenModel => ({
    name,
    route,
    title: `screen.${name}`,
    reads,
    actions,
    navigation: { hidden: false, ...(group ? { group } : {}) },
  });
  const screens: ScreenModel[] = [
    screen(
      'TrailersScreen',
      '/trailers',
      [
        { kind: 'list', request: 'trailers', aggregate: 'Trailer', route: '/trailers' },
        { kind: 'view', request: 'trailerDetails', aggregate: 'Trailer', route: '/trailers/:id' },
      ],
      [
        { request: 'defineTrailer', label: 'command.DefineTrailer', aggregate: 'Trailer', kind: 'create' },
        { request: 'renameTrailer', label: 'command.RenameTrailer', aggregate: 'Trailer', kind: 'change' },
        { request: 'adjustCompartment', label: 'command.AdjustCompartment', aggregate: 'Trailer', kind: 'change' },
      ],
      'Assets',
    ),
    // a list below another screen's route: only the screen shown is the current one in the navigation
    screen(
      'TrailerKindsScreen',
      '/trailers/kinds',
      [{ kind: 'list', request: 'probeTypes', aggregate: 'ProbeType', route: '/trailers/kinds' }],
      [],
      'Assets',
    ),
    // a list with a tab of fixed filters (S-11)
    {
      ...screen('ProbesScreen', '/probes', [], []),
      reads: [
        {
          kind: 'list',
          request: 'probes',
          aggregate: 'Probe',
          route: '/probes',
          tabs: [{ key: 'spare', label: 'tab.ProbesScreen.spare', query: { spare: true } }],
        },
      ],
    },
    screen(
      'ProbeTypesScreen',
      '/probe-types',
      [
        { kind: 'list', request: 'probeTypes', aggregate: 'ProbeType', route: '/probe-types' },
        { kind: 'view', request: 'probeTypeDetails', aggregate: 'ProbeType', route: '/probe-types/:id' },
      ],
      [],
      'Assets',
    ),
  ];
  const app: ScreenAppModel = {
    screens,
    reads: {
      trailers: { kind: 'list', aggregate: 'Trailer', columns: ['name', 'policies'] },
      trailerDetails: {
        kind: 'view',
        aggregate: 'Trailer',
        rowActions: [
          {
            field: 'compartments',
            request: 'adjustCompartment',
            when: 'outdated',
            fill: { probe: 'probe', labels: 'labels' },
            choose: { minimum: ['minimum', 'suggested'] },
          },
        ],
        // the trailer's probes (S-11), twice: by the trailer they are on and by their home trailer (Tarol Atlas 15);
        // the audits are a list the clerk may not read
        related: [
          { request: 'probes', column: 'trailer', label: 'related.TrailerDetails.Probes' },
          { request: 'probes', column: 'home', label: 'related.TrailerDetails.Probes.home' },
          { request: 'audits', column: 'trailer', label: 'related.TrailerDetails.Audits' },
        ],
      },
      probes: { kind: 'list', aggregate: 'Probe', columns: ['serial', 'trailer', 'home', 'spare'] },
      probeTypes: { kind: 'list', aggregate: 'ProbeType', columns: ['name'] },
      probeTypeDetails: { kind: 'view', aggregate: 'ProbeType' },
    },
    // with `labelRef` a probe type is named by its trailer, itself a reference (S-19)
    pickers: untrack(() =>
      props.labelRef
        ? {
            Trailer: { list: 'trailers', label: 'name' },
            ProbeType: { list: 'probeTypes', label: 'trailer', labelRef: 'Trailer' },
          }
        : { Trailer: { list: 'trailers', label: 'name' }, ProbeType: { list: 'probeTypes', label: 'name' } },
    ),
    hints: {},
    errorFields: {},
    navigation: () => screens,
    actions: (s) => s.actions,
    may: (request) => request !== 'audits',
  };
  const texts: Readonly<Record<string, string>> = {
    'screen.TrailersScreen': 'Trailers',
    'screen.ProbeTypesScreen': 'Probe types',
    'screen.TrailerKindsScreen': 'Trailer kinds',
    'screen.ProbesScreen': 'Probes',
    'tab.ProbesScreen.spare': 'Spare probes',
    'related.TrailerDetails.Probes': 'Probes on this trailer',
    'related.TrailerDetails.Audits': 'Audits',
    'related.TrailerDetails.Probes.home': 'Probes based here',
    'field.Probe.serial': 'Serial',
    'field.Probe.spare': 'Spare',
    'field.Probe.trailer': 'On trailer',
    'field.Probe.home': 'Home',
    'nav.Assets': 'Fleet assets',
    'command.DefineTrailer': 'Define trailer',
    'command.AdjustCompartment': 'Adjust',
    'command.RenameTrailer': 'Rename',
    'field.Compartment.minimum': 'Lowest',
    'field.Compartment.suggested': 'Suggested',
    'field.AdjustCompartment.minimum': 'New lowest',
    'field.Policy.kind': 'Sensor type',
    'field.Policy.minimum': 'Lowest',
    'field.Policy.probe': 'Probe',
    'enum.SensorKind.Air': 'Air temperature',
    'enum.SensorKind.Door': 'Door',
    'finding.trailer-open': '{name}: the door is open since {since}.',
    'finding.certificate-expired': 'The certificate {name} expired.',
  };
  // the view a page of one's own shows (`#/own/t1`)
  const trailer = query(() =>
    location.hash.startsWith('#/own/') ? requests.trailerDetails({ trailer: location.hash.slice(6) }) : null,
  );
  const api = {
    requests,
    rules: {
      defineTrailer: {
        'policies[].minimum': [{ rule: 'Range' as const, code: 'Range', min: 0, max: 50 }],
        // a required list may be empty: Required only asks for the member (as tarol-codegen writes it)
        spares: [{ rule: 'Required' as const, code: 'Required' }],
        // a yes/no is answered from the start: the box is off, not empty
        cooled: [{ rule: 'Required' as const, code: 'Required' }],
      },
    },
    shapes,
  };
</script>

<!-- a page of one's own with the model's commands (Tarol Atlas 8) -->
{#snippet own(params: Readonly<Record<string, string>>)}
  <h1>Yard</h1>
  <ScreenActions read="trailers" />
  {const id = $derived(params['id'] ?? '')}
  <ScreenActions read="trailerDetails" {id} view={trailer} />
{/snippet}
{#snippet depots()}<li><a href="#/depots">Depots</a></li>{/snippet}
{#snippet reports()}<li><a href="#/reports">Monthly report</a></li>{/snippet}

<ThemeRoot messages={[texts, ui]}>
  <ScreenApp
    {app}
    {api}
    roles={['clerk']}
    {texts}
    title="Fleet"
    navLabel="Screens"
    findings={props.findings
      ? {
          route: '/attention',
          title: 'Needs attention',
          count: { severity: ['Error', 'Warning'] },
          refresh: 0,
          live: props.live,
          extra: props.extra,
        }
      : undefined}
    navGroups={props.navGroups ? { Assets: depots, Reports: reports } : undefined}
    routes={{ '/own/:id': own }}
  />
</ThemeRoot>
