<script lang="ts">
  import { getMessages, getToasts } from '../../src/lib/index.js';

  // reads what ThemeRoot put into the context: it has to be there in the other window too
  const t = getMessages();
  const toasts = getToasts();
</script>

<p data-testid="text">{t('ui.close')}</p>
<button
  type="button"
  onclick={() => {
    toasts.show('Saved');
  }}
>
  Save
</button>
