<script lang="ts">
  import { AskBeforeLeaving } from '@clorat/tarol-components';
  import { Button, TextField } from '@clorat/tarol-design';

  // a form of the application's own, without changeForm
  let note = $state('');
  let saved = $state('');
</script>

<TextField label="Note" bind:value={note} />
<p>
  <Button onclick={() => (saved = note)}>Save note</Button>
</p>
<!-- type something, and then follow a link or go back -->
<AskBeforeLeaving when={() => note !== saved} />
