<!--
  ScreenApp over a small hand-written model for ThermoSphere's requests S-8, S-13 to S-16 and S-19: deviations with an instant, a
  date, a duration, the users who raised and decided them and a quality event named by its goods (S-19); the view is headed by its reason (`title`); a findings
  entry with an icon; the menu's head, foot and closed state.
-->
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { de as uiDe, en as uiEn, ThemeRoot } from '@clorat/tarol-design';
  import { setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import {
    ScreenApp,
    type Notation,
    type ScreenAppModel,
    type ScreenModel,
    type UserResolver,
  } from '../../src/lib/index.js';

  let {
    client,
    theme = 'en',
    locale,
    notation,
    users,
    navClosed = $bindable(),
    menu = false,
  }: {
    client: TarolClient;
    theme?: string;
    locale?: string | undefined;
    notation?: Notation | undefined;
    users?: UserResolver | undefined;
    navClosed?: boolean | undefined;
    menu?: boolean;
  } = $props();
  setTarol(untrack(() => client));

  const fields = {
    id: { type: 'uuid' },
    reason: { type: 'text', nullable: true },
    raisedBy: { type: 'text' },
    raisedAt: { type: 'datetime' },
    decidedOn: { type: 'date', nullable: true },
    used: { type: 'duration' },
    reviewers: { type: 'list', of: { type: 'text' } },
    qualityEvent: { type: 'id', id: 'QualityEvent', nullable: true },
  } as const;
  const shapes = {
    enums: {},
    changes: {},
    reads: {
      deviations: { kind: 'list', params: {}, fields },
      deviationDetails: { kind: 'view', params: { deviation: { type: 'id', id: 'Deviation' } }, fields },
      qualityEvents: {
        kind: 'list',
        params: {},
        fields: {
          id: { type: 'uuid' },
          goods: { type: 'id', id: 'Goods' },
          actionTaken: { type: 'text', nullable: true },
        } as const,
      },
      goods: { kind: 'list', params: {}, fields: { id: { type: 'uuid' }, reference: { type: 'text' } } as const },
    },
  };
  const requests = {
    deviations: (query: object = {}) => ({ path: '/deviations', query }),
    deviationDetails: ({ deviation }: { deviation: string }) => ({ path: `/deviations/${deviation}` }),
    tarolFindings: (query: object = {}) => ({ path: '/findings', query }),
    qualityEvents: (query: object = {}) => ({ path: '/quality-events', query }),
    goods: (query: object = {}) => ({ path: '/goods', query }),
  };
  const screens: ScreenModel[] = [
    {
      name: 'DeviationsScreen',
      route: '/deviations',
      title: 'screen.DeviationsScreen',
      reads: [
        { kind: 'list', request: 'deviations', aggregate: 'Deviation', route: '/deviations' },
        { kind: 'view', request: 'deviationDetails', aggregate: 'Deviation', route: '/deviations/:id' },
      ],
      actions: [],
      navigation: { hidden: false, group: 'Quality' },
    },
  ];
  const app: ScreenAppModel = {
    screens,
    reads: {
      deviations: {
        kind: 'list',
        aggregate: 'Deviation',
        columns: ['reason', 'raisedBy', 'raisedAt', 'decidedOn', 'used', 'reviewers', 'qualityEvent'],
        users: ['raisedBy', 'reviewers'],
        references: { qualityEvent: 'QualityEvent' },
      },
      deviationDetails: {
        kind: 'view',
        aggregate: 'Deviation',
        users: ['raisedBy', 'reviewers'],
        title: 'reason',
        references: { qualityEvent: 'QualityEvent' },
      },
    },
    // S-19: a quality event is named by its goods, a reference named by the goods' picker
    pickers: {
      QualityEvent: { list: 'qualityEvents', label: 'goods', labelRef: 'Goods' },
      Goods: { list: 'goods', label: 'reference' },
    },
    hints: {},
    errorFields: {},
    navigation: () => screens,
    actions: () => [],
  };
  const texts: Readonly<Record<string, string>> = {
    'screen.DeviationsScreen': 'Deviations',
    'nav.Quality': 'Quality',
    'field.Deviation.raisedBy': 'Raised by',
    'field.Deviation.used': 'Budget used',
  };
</script>

{#snippet bell()}<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" /></svg>{/snippet}
{#snippet doc()}<svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="16" /></svg>{/snippet}
{#snippet head(closed: boolean)}<span data-testid="head">{closed ? 'TS' : 'ThermoSphere'}</span>{/snippet}
{#snippet foot(closed: boolean)}<span data-testid="foot">{closed ? 'QW' : 'Quinn Weber'}</span>{/snippet}

<ThemeRoot locale={theme} messages={theme === 'de' ? [texts, uiDe] : [texts, uiEn]}>
  <ScreenApp
    {app}
    api={{ requests, rules: {}, shapes }}
    roles={['qa']}
    {texts}
    title="ThermoSphere"
    navLabel="Portal"
    {locale}
    {notation}
    {users}
    icons={{ DeviationsScreen: doc }}
    findings={{ route: '/findings', title: 'Needs attention', refresh: 0, icon: bell }}
    navHead={menu ? head : undefined}
    navFoot={menu ? foot : undefined}
    bind:navClosed
  />
</ThemeRoot>
