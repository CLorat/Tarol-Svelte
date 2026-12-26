<!-- A page of the app's own with parts that go into windows, and something that is lost when the page is made anew. -->
<script lang="ts">
  import { Button, UndockTabs } from '@clorat/tarol-design';

  let counted = $state(0);
</script>

<h1>Parts</h1>
<Button onclick={() => counted++}>Count {counted}</Button>
<UndockTabs
  label="Parts"
  tabs={[
    { id: 'bikes', label: 'Bikes' },
    { id: 'notes', label: 'Notes' },
  ]}
>
  {#snippet children(id: string)}<p data-part={id}><a href="#/admin/settings">{id} settings</a></p>{/snippet}
</UndockTabs>
