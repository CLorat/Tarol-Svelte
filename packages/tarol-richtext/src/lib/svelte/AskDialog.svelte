<!-- One question with one field: the description of a picture, or the number that a list begins with. -->
<script lang="ts">
  import { Button, Dialog, NumberField, TextField } from '@clorat/tarol-design';
  import { limits } from '../form/check.js';
  import type { Say } from './say.js';

  type Props = { say: Say; onclose: () => void } & (
    | { ask: 'description'; value: string; onapply: (value: string) => void }
    | { ask: 'start'; value: number; onapply: (value: number) => void }
  );

  let props: Props = $props();
  const { say } = $derived(props);
  let open = $state(true);
  let form = $state<HTMLFormElement>();
  // svelte-ignore state_referenced_locally
  let words = $state(props.ask === 'description' ? props.value : '');
  // svelte-ignore state_referenced_locally
  let number = $state<number | null>(props.ask === 'start' ? props.value : null);

  function apply(e: SubmitEvent): void {
    e.preventDefault();
    e.stopPropagation();
    if (props.ask === 'description') props.onapply(words.trim());
    else if (number !== null && Number.isInteger(number) && number >= 1 && number <= limits.start)
      props.onapply(number);
    else return;
    open = false;
  }
  /** Long words need more than one line, but what is asked is one sentence. */
  function key(e: KeyboardEvent): void {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    form?.requestSubmit();
  }
</script>

<Dialog bind:open title={say(props.ask === 'start' ? 'startAt' : 'picture')} onclose={props.onclose}>
  <form bind:this={form} onsubmit={apply}>
    {#if props.ask === 'description'}
      <TextField
        label={say('description')}
        hint={say('description.hint')}
        multiline
        maxlength={limits.alt}
        onkeydown={key}
        bind:value={words}
      />
    {:else}
      <NumberField label={say('start.first')} min={1} max={limits.start} step={1} bind:value={number} />
    {/if}
    <Button type="submit">{say('apply')}</Button>
  </form>
</Dialog>

<style>
  form {
    display: grid;
    justify-items: end;
    gap: var(--t-space-4);
  }
  form > :global(:first-child) {
    justify-self: stretch;
  }
</style>
