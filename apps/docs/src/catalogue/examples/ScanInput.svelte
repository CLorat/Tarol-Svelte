<script lang="ts">
  import { ScanInput } from '@clorat/tarol-design';
  let code = $state('');
</script>

<ScanInput label="Bike" hint="The code on the sticker" formats={['qr_code', 'code_128']} bind:value={code} />
