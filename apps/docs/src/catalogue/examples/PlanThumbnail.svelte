<script lang="ts">
  import { PlanThumbnail, PlanView } from '@clorat/tarol-components/plans';
  import { sheets } from '../plans-demo.js';

  let sheet = $state('ground');
</script>

<!-- the drawings of a building, each of which opens: to look at, nothing stands on them -->
<div class="row">
  {#each sheets as s (s.id)}
    <PlanThumbnail sheet={s} onopen={() => (sheet = s.id)} />
  {/each}
</div>
<PlanView label="Building 2" {sheets} bind:sheet note="As built in 2024." />

<style>
  .row {
    display: grid;
    inline-size: 100%;
    grid-template-columns: repeat(auto-fill, minmax(9rem, 12rem));
    gap: var(--t-space-3);
    margin-block-end: var(--t-space-4);
  }
</style>
