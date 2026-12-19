<script lang="ts">
  import PhotoInput from '../../src/lib/PhotoInput.svelte';
  import ThemeRoot from '../../src/lib/ThemeRoot.svelte';

  const props: { camera?: boolean; required?: boolean; current?: string } = $props();
  let value: Blob | null = $state(null);
  let changes = $state(0);
</script>

<ThemeRoot>
  <main>
    <PhotoInput
      label="Photo"
      hint="A side view"
      camera={props.camera}
      required={props.required}
      current={props.current}
      bind:value
      onchange={() => changes++}
    />
    <output data-testid="state">{value ? value.size : 'none'} {changes}</output>
  </main>
</ThemeRoot>
