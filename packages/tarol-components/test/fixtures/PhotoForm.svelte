<script lang="ts">
  import type { FileLink, Result, TarolClient } from '@clorat/tarol-client';
  import { ThemeRoot } from '@clorat/tarol-design';
  import { allowNull, changeForm, type Rule } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { ChangeForm, PhotoField } from '../../src/lib/index.js';

  // what tarol-codegen writes for RegisterBike (Tarol-Net FI-B): the name as JSON, the photo as a file part
  const props: {
    client: TarolClient;
    current?: string | (() => Promise<Result<FileLink>>);
    maxSide?: number;
    camera?: boolean;
  } = $props();
  const rules: readonly Rule[] = [
    { rule: 'Required', code: 'Required' },
    { rule: 'FileSize', code: 'File.Empty', min: 1 },
    { rule: 'FileSize', code: 'File.TooLarge', max: 4096 },
    { rule: 'FileType', code: 'File.TypeNotAllowed', types: ['image/jpeg', 'image/png'] },
  ];
  const form = changeForm(
    allowNull(({ photo, ...body }: { name: string; photo: Blob }) => ({
      method: 'POST' as const,
      path: '/bikes',
      body,
      files: { photo },
    })),
    { name: 'Bolt', photo: null },
    { client: untrack(() => props.client), rules: { photo: rules } },
  );
</script>

<ThemeRoot>
  <main>
    <ChangeForm {form} submitLabel="Register">
      <PhotoField
        {form}
        path="photo"
        label="Photo of the bike"
        {rules}
        current={props.current}
        maxSide={props.maxSide}
        camera={props.camera}
      />
    </ChangeForm>
  </main>
</ThemeRoot>
