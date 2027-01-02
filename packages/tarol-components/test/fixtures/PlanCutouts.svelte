<!-- A list of cameras, each with the piece of the sheet around it: `share` is one call of `sharePlanPictures`. -->
<script lang="ts">
  import { ThemeRoot } from '@clorat/tarol-design';
  import { PlanCutout, sharePlanPictures, type PlanCutoutProps } from '../../src/lib/plans/index.js';

  const { cutouts, share = true }: { cutouts: readonly PlanCutoutProps[]; share?: boolean } = $props();
  // svelte-ignore state_referenced_locally
  if (share) sharePlanPictures();
</script>

<ThemeRoot locale="en" motion="reduce">
  {#each cutouts as cutout (cutout.name)}<PlanCutout {...cutout} />{/each}
</ThemeRoot>
