<script lang="ts">
  import ScanInput from '../../src/lib/ScanInput.svelte';
  import ThemeRoot from '../../src/lib/ThemeRoot.svelte';

  const props: { camera?: boolean; formats?: readonly string[] } = $props();
  let value = $state('');
  let scanned = $state('');
  let sent = $state(0);
</script>

<ThemeRoot>
  <main>
    <form
      onsubmit={(e) => {
        e.preventDefault();
        sent++;
      }}
    >
      <ScanInput
        label="Bike"
        hint="The code on the sticker"
        camera={props.camera}
        formats={props.formats}
        bind:value
        onscan={(code) => (scanned = code)}
      />
      <label>Note <input name="note" /></label>
      <button type="submit">Send</button>
    </form>
    <output data-testid="state">{value}|{scanned}|{sent}</output>
  </main>
</ThemeRoot>
