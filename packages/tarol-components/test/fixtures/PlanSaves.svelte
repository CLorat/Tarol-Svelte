<!-- PlanView as the skill says: an entry is saved with its version by an action, which reads again after a conflict. -->
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { ThemeRoot, en } from '@clorat/tarol-design';
  import { action, query, setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import {
    PlanView,
    type PlanItem,
    type PlanPlace,
    type PlanSheet,
    type SavePlace,
  } from '../../src/lib/plans/index.js';

  interface Camera {
    id: string;
    name: string;
    version: number;
    place: PlanPlace | null;
  }
  const { client, sheets }: { client: TarolClient; sheets: PlanSheet[] } = $props();
  setTarol(untrack(() => client));
  const cameras = query<Camera[]>(() => ({ path: '/cameras' }));
  const items = $derived(
    (cameras.value ?? []).map((c): PlanItem => ({ key: c.id, name: c.name, place: c.place ?? undefined })),
  );
  const put = action(
    (i: { id: string; place: PlanPlace }) => ({
      method: 'PUT' as const,
      path: `/cameras/${i.id}/place`,
      body: { place: i.place },
    }),
    { awaitRevalidation: true },
  );
  const takeOff = action((i: { id: string }) => ({ method: 'DELETE' as const, path: `/cameras/${i.id}/place` }), {
    awaitRevalidation: true,
  });
  const save: SavePlace = ({ key: id }, place) => {
    const expects = { expectedVersion: cameras.value?.find((c) => c.id === id)?.version };
    return place ? put.run({ id, place }, expects) : takeOff.run({ id }, expects);
  };
</script>

<ThemeRoot motion="reduce" messages={en}>
  <PlanView label="Building 2" {sheets} {items} at="c1" onplace={save} />
</ThemeRoot>
