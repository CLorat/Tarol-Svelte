<script lang="ts">
  import { PhotoInput } from '@clorat/tarol-design';
  let photo: Blob | null = $state(null);
</script>

<PhotoInput label="Photo of the bike" hint="A side view, in daylight" bind:value={photo} maxSide={1600} />
