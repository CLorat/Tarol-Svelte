<script lang="ts">
  import { PlanPlacing, type PlanItem, type SavePlace } from '@clorat/tarol-components/plans';
  import { Button } from '@clorat/tarol-design';
  import { getTarol } from '@clorat/tarol-svelte';
  import { items as entries, kinds, sheets } from '../plans-demo.js';

  const { client } = getTarol();
  let items = $state.raw<readonly PlanItem[]>(entries);
  let item = $state('d4');
  let open = $state(true);

  // what the server refuses, and a lost connection, keeps the spot and is said
  const save: SavePlace = async ({ key }, place) => {
    const r = await client.change({ method: 'PUT', path: `/entries/${key}/place`, body: { place: place ?? null } });
    if (r.ok) items = items.map((i) => (i.key === key ? { ...i, place, above: undefined, placed: undefined } : i));
    return r;
  };
</script>

{#if open}
  <PlanPlacing {sheets} {items} {kinds} bind:item onplace={save} onclose={() => (open = false)} />
{:else}
  <Button onclick={() => (open = true)}>Move {items.find((i) => i.key === item)?.name}</Button>
{/if}
