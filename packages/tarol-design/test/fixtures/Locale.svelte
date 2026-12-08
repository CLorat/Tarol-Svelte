<script lang="ts">
  import { getMessages } from '../../src/lib/index.js';
  const t = getMessages();
</script>

<p>{t.locale ?? 'none'}</p>
