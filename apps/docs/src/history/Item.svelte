<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { ChangeHistory } from '@clorat/tarol-components';
  import { Button, defineMessages, en, TextField, ThemeRoot } from '@clorat/tarol-design';
  import { changeHistory, setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { limits, requests, tarol, type ItemId } from './api.js';

  const props: { client: TarolClient } = $props();
  setTarol(untrack(() => props.client));
  const api = tarol(untrack(() => props.client));

  // the app's texts: the model's labels (Tarol-Language generates them as messages.ts and fieldEnums)
  const messages = defineMessages(
    {
      'event.Item.Opened': 'Opened',
      'event.Item.Renamed': 'Renamed',
      'event.Item.WasRetired': 'Retired',
      'field.Item.name': 'Name',
      'field.Item.kind': 'Kind',
      'field.Item.tags': 'Tags',
      'enum.ItemKind.Light': 'Lamp',
      'enum.ItemKind.Furniture': 'Furniture',
    },
    en,
  );
  const fieldEnums = { 'Item.kind': 'ItemKind' };

  let id = $state<ItemId | null>(null);
  let name = $state('Lamp');
  let failure = $state<string | null>(null);
  // the server's bounds (maxItems of target, the page size's maximum) from the generated client
  const history = changeHistory(requests.tarolAudit, () => (id ? [id] : null), { limits: limits.tarolAudit });
  const label = (x: string): Promise<string | undefined> => Promise.resolve(x === id ? `Item ${name}` : undefined);

  async function open(): Promise<void> {
    const r = await api.changes.openItem({ name, kind: 'Light', tags: ['new', 'cheap'] });
    if (r.ok) id = r.value.id;
    else failure = r.violation.kind;
  }
  async function rename(): Promise<void> {
    if (id) await api.changes.renameItem({ item: id, name });
  }
  async function retire(): Promise<void> {
    if (id) await api.changes.retireItem({ item: id });
  }
</script>

<ThemeRoot locale="en" messages={messages}>
  <main class="page">
    <h1>An item and its history</h1>
    <TextField label="Name" bind:value={name} />
    <div class="actions">
      <Button onclick={open} disabled={id !== null}>Open item</Button>
      <Button variant="secondary" onclick={rename} disabled={id === null}>Rename</Button>
      <Button variant="secondary" onclick={retire} disabled={id === null}>Retire</Button>
    </div>
    {#if failure}<p role="alert">{failure}</p>{/if}
    {#if id}
      <h2>History</h2>
      <ChangeHistory {history} {label} enums={fieldEnums} locale="en" showTarget />
    {/if}
  </main>
</ThemeRoot>

<style>
  .page {
    max-width: 40rem;
    margin: var(--t-space-6) auto;
    display: grid;
    gap: var(--t-space-3);
  }
  .actions {
    display: flex;
    gap: var(--t-space-2);
  }
</style>
