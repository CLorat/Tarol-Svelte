<script lang="ts">
  import { ChangeForm, PhotoField } from '@clorat/tarol-components';
  import { allowNull, changeForm, type Rule } from '@clorat/tarol-svelte';

  // what tarol-codegen writes for a change with `[File(Types = [Jpeg, Png], MaxBytes = 4 MiB)] FileRef Photo`
  const rules: readonly Rule[] = [
    { rule: 'Required', code: 'Required' },
    { rule: 'FileSize', code: 'File.Empty', min: 1 },
    { rule: 'FileSize', code: 'File.TooLarge', max: 4 * 1024 * 1024 },
    { rule: 'FileType', code: 'File.TypeNotAllowed', types: ['image/jpeg', 'image/png'] },
  ];
  const form = changeForm(
    allowNull(({ bike, photo }: { bike: string; photo: Blob }) => ({
      method: 'PUT' as const,
      path: `/bikes/${bike}/photo`,
      files: { photo },
    })),
    { bike: 'demo', photo: null },
    { rules: { photo: rules } },
  );
</script>

<ChangeForm {form} submitLabel="Save photo">
  <PhotoField {form} path="photo" label="Photo of the bike" {rules} maxSide={1600} />
</ChangeForm>
