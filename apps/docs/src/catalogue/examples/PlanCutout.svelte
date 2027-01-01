<script lang="ts">
  import { PlanCutout } from '@clorat/tarol-components/plans';
  import { kinds, sheets } from '../plans-demo.js';
</script>

<!-- "Where is Camera 2?", on its own page -->
<PlanCutout
  name="Camera 2"
  plan="Building 2"
  sheet={sheets[0]}
  place={{ sheet: 'ground', x: 4300, y: 900 }}
  kind={kinds[0]}
  tone="danger"
  href="#/components/PlanView"
/>
