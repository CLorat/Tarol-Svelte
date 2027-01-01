<script lang="ts">
  import { PlanView, type PlanFilter, type PlanPlace } from '@clorat/tarol-components/plans';
  import { items, kinds, sheets, states } from '../plans-demo.js';

  // an application keeps these three in the address, so a plan can be sent
  let filter = $state.raw<PlanFilter>({});
  let sheet = $state<string>();
  let at = $state<string>();
  let spot = $state.raw<PlanPlace>();
</script>

<PlanView
  label="Building 2"
  {sheets}
  {items}
  {kinds}
  {states}
  bind:filter
  bind:sheet
  bind:at
  note="Shows what you may see."
  onspot={(place) => (spot = place)}
/>
<!-- an application opens its form here, with the sheet and the spot filled in -->
<p aria-live="polite">{spot ? `New on ${spot.sheet} at ${String(spot.x)}, ${String(spot.y)}` : 'Tap an empty spot.'}</p>
