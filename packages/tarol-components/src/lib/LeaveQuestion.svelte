<!-- The question before somebody leaves what isn't saved (leaving.ts). -->
<script lang="ts">
  import { Button, Dialog, getMessages } from '@clorat/tarol-design';

  interface Props {
    /** Whether there is still something that would be lost. */
    isNeeded: () => boolean;
    /** The answer, once the question is gone. */
    onanswer: (leaves: boolean) => void;
  }
  const { isNeeded, onanswer }: Props = $props();
  const t = getMessages();
  const id = $props.id();
  let open = $state(true);
  let leaves = false;

  /** It was saved meanwhile, or is gone: there is nothing to ask. */
  export function look(): void {
    if (!isNeeded()) open = false;
  }
  /** Whether another way may still take the place of this one: somebody is being asked, or has said "leave" just now. */
  export const stands = (): boolean => open || leaves;
  $effect(look);
</script>

<Dialog
  bind:open
  title={t('ui.leaveTitle')}
  describedby="{id}-why"
  onclose={() => {
    onanswer(leaves);
  }}
>
  <p id="{id}-why">{t('ui.leaveWhy')}</p>
  {#snippet footer()}
    <Button
      variant="secondary"
      onclick={() => {
        leaves = true;
        open = false;
      }}
    >
      {t('ui.leave')}
    </Button>
    <Button autofocus onclick={() => (open = false)}>{t('ui.stay')}</Button>
  {/snippet}
</Dialog>

<style>
  p {
    margin: 0;
  }
</style>
