<!-- A form whose submit button loads while `busy`, counting what reaches the button, the form and the element around it. -->
<script lang="ts">
  import { on } from 'svelte/events';
  import { Button, TextField, ThemeRoot } from '../../src/lib/index.js';

  let { busy = $bindable(false), locked }: { busy?: boolean; locked?: boolean } = $props();
  let name = $state('');
  const calls = $state({ capture: 0, button: 0, attached: 0, around: 0, submit: 0 });
</script>

<ThemeRoot>
  <main>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (it only counts) -->
    <div onclick={() => calls.around++}>
      <form
        onsubmit={(e) => {
          e.preventDefault();
          calls.submit++;
          busy = true;
        }}
      >
        <TextField label="Name" bind:value={name} />
        <Button
          type="submit"
          loading={busy}
          aria-disabled={locked}
          onclickcapture={() => calls.capture++}
          onclick={() => calls.button++}
          {@attach (node: HTMLElement) => on(node, 'click', () => calls.attached++)}
        >
          Save
        </Button>
      </form>
    </div>
    <button type="button" onclick={() => (busy = false)}>Answer</button>
    <output data-testid="calls">{JSON.stringify(calls)}</output>
  </main>
</ThemeRoot>
