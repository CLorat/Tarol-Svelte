<!-- A picture of the toolbar, for the eye alone: its button says the name. -->
<script lang="ts">
  let { path, size = 20 }: { path: string; size?: number | undefined } = $props();
  // it grows with the text of the browser
  const side = $derived(`${String(size / 16)}rem`);
</script>

<svg viewBox="0 0 24 24" width={side} height={side} aria-hidden="true"><path d={path} /></svg>

<style>
  svg {
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.75;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
