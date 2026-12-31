<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { ThemeRoot, en, type Catalogue } from '@clorat/tarol-design';
  import { changeHistory, setTarol, type Change, type HistoryQuery } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { ChangeHistory, type ChangeHistoryProps, type ChangeTexts } from '../../src/lib/index.js';

  interface Props {
    client: TarolClient;
    targets: string[];
    messages?: Catalogue;
    locale?: string;
    limit?: number;
    label?: ChangeHistoryProps['label'];
    enums?: Record<string, string>;
    showTarget?: boolean;
    custom?: boolean;
  }
  const props: Props = $props();
  setTarol(untrack(() => props.client));
  const read = (query: HistoryQuery) => ({ path: '/history', query });
  const history = changeHistory(read, () => props.targets, {
    revalidateOnFocus: false,
    ...untrack(() => (props.limit === undefined ? {} : { limit: props.limit })),
  });
</script>

{#snippet diff(c: Change, t: ChangeTexts)}
  <span data-testid="custom">{t.event}: {c.fields.length}{t.item === null ? '' : ` ${t.item}`}</span>
{/snippet}

<ThemeRoot locale={props.locale ?? 'en'} messages={props.messages ? [props.messages, en] : en}>
  <main>
    <h1>History</h1>
    <ChangeHistory
      {history}
      label={props.label}
      enums={props.enums}
      locale={props.locale ?? 'en'}
      showTarget={props.showTarget}
      change={props.custom ? diff : undefined}
    />
  </main>
</ThemeRoot>
