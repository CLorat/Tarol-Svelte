<script lang="ts">
  import { PlanPlacing, type PlanItem, type SavePlace } from '@clorat/tarol-components/plans';
  import { Button } from '@clorat/tarol-design';
  import { getTarol } from '@clorat/tarol-svelte';
  import { items as entries, kinds, sheets } from '../plans-demo.js';

  const { client } = getTarol();
  let items = $state.raw<readonly PlanItem[]>(entries);
  let item = $state('d4');
  let open = $state(true);
  let unsaved = $state<string>();

  // what the server refuses, and a lost connection, keeps the spot and is said
  const save: SavePlace = async ({ key }, place) => {
    const path = `/entries/${key}/place`;
    // taking something off is a request of its own
    const r = await client.change(place ? { method: 'PUT', path, body: { place } } : { method: 'DELETE', path });
    if (r.ok) items = items.map((i) => (i.key === key ? { ...i, place, above: undefined, placed: undefined } : i));
    return r;
  };
  // who didn't wait is told later if it wasn't saved
  const leave = (later?: Promise<string | undefined>): void => {
    open = false;
    void later?.then((why) => (unsaved = why));
  };
</script>

{#if open}
  <PlanPlacing {sheets} {items} {kinds} bind:item onplace={save} onclose={leave} />
{:else}
  <p role="status">{unsaved}</p>
  <Button onclick={() => (open = true)}>Move {items.find((i) => i.key === item)?.name}</Button>
{/if}
