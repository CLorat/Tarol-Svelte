<script lang="ts">
  import { ChangeForm } from '@clorat/tarol-components';
  import { PlanSheetsField, type PlanSheets } from '@clorat/tarol-components/plans';
  import { changeForm } from '@clorat/tarol-svelte';
  import { building, files, items } from '../plans-demo.js';

  const form = changeForm(({ plan }: { plan: PlanSheets }) => ({ method: 'PUT' as const, path: '/buildings/2/plan', body: { plan } }), {
    plan: building,
  });
  let busy = $state(false);

  // an application stores the picture and gives its id
  const upload = (picture: Blob): Promise<string> => {
    const id = crypto.randomUUID();
    files[id] = URL.createObjectURL(picture);
    return Promise.resolve(id);
  };
  const [ground, first] = building.sheets;
  const ids: Record<string, string | undefined> = { ground: ground?.id, first: first?.id };
  // what stands on the sheets: said before one goes, and shown on a new drawing
  const standing = items.map((i) => ({ ...i, place: i.place && { ...i.place, sheet: ids[i.place.sheet] ?? '' } }));
</script>

<ChangeForm {form} submitLabel="Save plan" {busy}>
  <PlanSheetsField
    {form}
    path="plan"
    label="Plan of Building 2"
    stored={() => building}
    items={standing}
    picture={(id) => files[id] ?? ''}
    {upload}
    bind:busy
  />
</ChangeForm>
