<script lang="ts">
  import { ChangeForm, ScanField } from '@clorat/tarol-components';
  import { changeForm, type Rule } from '@clorat/tarol-svelte';

  // what Tarol-Language writes for `value BikeCode: String (length 1..20) scan "qr_code", "code_128"`
  const rules: readonly Rule[] = [
    { rule: 'Required', code: 'Required' },
    { rule: 'Length', code: 'Length', min: 1, max: 20 },
  ];
  const form = changeForm(
    ({ bike }: { bike: string }) => ({ method: 'POST' as const, path: '/rides', body: { bike } }),
    { bike: '' },
    { rules: { bike: rules } },
  );
</script>

<ChangeForm {form} submitLabel="Count ride">
  <ScanField {form} path="bike" label="Bike" formats={['qr_code', 'code_128']} {rules} />
</ChangeForm>
