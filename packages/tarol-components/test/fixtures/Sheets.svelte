<!-- A building with a plan, as an application changes it: `server` is what is saved, and who saves. -->
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { ThemeRoot, type Catalogue } from '@clorat/tarol-design';
  import { changeForm, setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import ChangeForm from '../../src/lib/ChangeForm.svelte';
  import { PlanSheetsField, type PlanSheets, type PlanSheetsFieldProps } from '../../src/lib/plans/index.js';

  interface Given extends Omit<PlanSheetsFieldProps, 'form' | 'path' | 'label' | 'busy'> {
    client: TarolClient;
    server: { v: { plan: PlanSheets | null }; version: number };
    locale?: string;
    theme?: 'light' | 'dark';
    words: Catalogue;
    shown?: boolean;
  }
  const { client, server, locale = 'en', theme = 'light', words, shown = true, ...field }: Given = $props();
  setTarol(untrack(() => client));
  const form = changeForm<{ plan: PlanSheets | null }>(
    (i) => ({ method: 'PUT', path: '/plan', body: i }),
    { plan: null },
    { from: () => server.v, expectedVersion: () => server.version },
  );
  let busy = $state(false);
  /** What the form would send. */
  export const held = (): PlanSheets | null => $state.snapshot(form.values.plan);
  /** The form itself. */
  export const theForm = (): typeof form => form;
</script>

<ThemeRoot {locale} {theme} motion="reduce" messages={words}>
  <ChangeForm {form} submitLabel="Save" {busy}>
    {#if shown}<PlanSheetsField {...field} {form} path="plan" label="Plan" bind:busy />{/if}
  </ChangeForm>
</ThemeRoot>
