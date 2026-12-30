<!-- A Dialog with the content a test asks for: where the keyboard starts. -->
<script lang="ts">
  import {
    Button,
    Checkbox,
    Combobox,
    Dialog,
    PhotoInput,
    RadioGroup,
    TextField,
    ThemeRoot,
  } from '../../src/lib/index.js';

  type Body = 'inputs' | 'picker' | 'autofocus' | 'photo' | 'text' | 'long' | 'radios' | 'chosen radio';
  let { body }: { body: Body } = $props();
  let open = $state(false);
</script>

<ThemeRoot>
  <main>
    <Button onclick={() => (open = true)}>Open</Button>
    <Dialog bind:open title="Rename">
      <p>What it is called. <a href="#/help">Help</a></p>
      {#if body === 'inputs'}
        <input type="hidden" value="1" />
        <input aria-label="Key" disabled />
        <TextField label="Name" value="PT-100" />
        <Checkbox label="Tell the others" />
      {:else if body === 'picker'}
        <Combobox label="Kind" options={[{ value: 'a', label: 'Asset' }]} />
      {:else if body === 'autofocus'}
        <TextField label="Name" value="PT-100" />
        <!-- svelte-ignore a11y_autofocus (what the test is about) -->
        <input aria-label="Reason" autofocus />
      {:else if body === 'photo'}
        <PhotoInput label="Photo" camera={false} />
        <TextField label="Name" value="PT-100" />
      {:else if body === 'long'}
        {#each { length: 60 } as _, i (i)}<p>Rule {i + 1}</p>{/each}
        <Checkbox label="I have read it" />
      {:else if body === 'radios' || body === 'chosen radio'}
        <RadioGroup
          label="Artist"
          options={['Ada', 'Bob', 'Cyd'].map((a) => ({ value: a, label: a }))}
          value={body === 'radios' ? null : 'Cyd'}
        />
        <RadioGroup label="Room" options={[{ value: 'hall', label: 'Hall' }]} value="hall" />
      {/if}
      {#snippet footer()}<Button>Go on</Button>{/snippet}
    </Dialog>
  </main>
</ThemeRoot>
