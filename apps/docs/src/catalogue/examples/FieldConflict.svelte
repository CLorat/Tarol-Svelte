<script lang="ts">
  import { ChangeForm, FieldConflict } from '@clorat/tarol-components';
  import { TextField } from '@clorat/tarol-design';
  import { at, changeForm } from '@clorat/tarol-svelte';
  import { onMount } from 'svelte';

  // what the server has: a clerk is changing the tags when somebody else saves others
  let saved = $state({ tags: ['vase'] });
  const form = changeForm(
    (i: { tags: string[] }) => ({ method: 'POST', path: '/lots/1/tags', body: i }),
    { tags: [] as string[] },
    { from: () => saved },
  );
  onMount(() => {
    form.values.tags = ['vase', 'blue'];
    saved = { tags: ['vase', 'glass'] };
  });
</script>

<ChangeForm {form} submitLabel="Save tags">
  <!-- an input of your own and its notice, in one element -->
  <div>
    <TextField
      label="Tags"
      bind:value={
        () => (at(form.values, 'tags') as string[]).join(', '),
        (v) => (form.values.tags = v.split(',').map((x) => x.trim()))
      }
    />
    <FieldConflict {form} path="tags" text={(theirs: string[]) => theirs.join(', ')} />
  </div>
</ChangeForm>
