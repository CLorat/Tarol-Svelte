<script lang="ts">
  import { PlanView, type PlanFilter, type PlanItem, type PlanPlace, type SavePlace } from '@clorat/tarol-components/plans';
  import { getTarol } from '@clorat/tarol-svelte';
  import { fetchedSheets, items as entries, kinds, states } from '../plans-demo.js';

  // an application keeps these three in the address, so a plan can be sent
  let filter = $state.raw<PlanFilter>({});
  let sheet = $state<string>();
  let at = $state<string>();
  let spot = $state.raw<PlanPlace>();

  // only who may place an entry gets `onplace`
  const { client } = getTarol();
  let items = $state.raw<readonly PlanItem[]>(entries);
  const save: SavePlace = async ({ key }, place) => {
    const path = `/entries/${key}/place`;
    // taking something off is a request of its own
    const r = await client.change(place ? { method: 'PUT', path, body: { place } } : { method: 'DELETE', path });
    if (r.ok) items = items.map((i) => (i.key === key ? { ...i, place, above: undefined, placed: undefined } : i));
    return r;
  };
</script>

<PlanView
  label="Building 2"
  sheets={fetchedSheets}
  {items}
  {kinds}
  {states}
  bind:filter
  bind:sheet
  bind:at
  note="Shows what you may see."
  onspot={(place) => (spot = place)}
  onplace={save}
/>
<!-- an application opens its form here, with the sheet and the spot filled in -->
<p aria-live="polite">{spot ? `New on ${spot.sheet} at ${String(spot.x)}, ${String(spot.y)}` : 'Tap an empty spot.'}</p>
