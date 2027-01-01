<!--
  @component
  The sheets of a plan in a form (`changeForm(...)`, CommandForm's or your own), bound by the field's path: upload pictures as
  sheets, name them, put them in order, take one out and put it back, and give one a new drawing, with the question whether
  the entries still fit. What does it is loaded only where this is shown. Two people who change one plan at the same time get
  the usual conflict. Pictures are sent at once, by `upload`; the plan is saved with the form.
-->
<script lang="ts">
  import { Button, getMessages } from '@clorat/tarol-design';
  import { at } from '@clorat/tarol-svelte';
  import type { PlanSheetsFieldProps } from './props.js';
  import type { PlanSheets } from './stored.js';
  import { words } from './words.js';

  let { busy = $bindable(false), ...given }: PlanSheetsFieldProps = $props();
  const say = words();
  const sheets = $derived((at(given.form.values, given.path) as PlanSheets | null | undefined)?.sheets ?? []);
  const t = getMessages();
  const load = () => import('./PlanSheetsEditor.svelte');
  let loading = $state.raw(load());
</script>

{#await loading}
  <!-- as much room as it takes, so that nothing below it jumps -->
  <div class="t-sheets-wait" aria-busy="true">
    <strong>{given.label}</strong>
    {#each sheets as s (s.id)}
      <div class="t-sheets-row"><span>{s.name}</span></div>
    {/each}
    <div class="t-sheets-end"></div>
  </div>
{:then { default: Editor }}
  <Editor {...given} bind:busy />
{:catch}
  <p role="alert">{given.label}: {say('plan.failed')}</p>
  <Button variant="secondary" onclick={() => (loading = load())}>{t('ui.retry')}</Button>
{/await}

<style>
  .t-sheets-wait {
    container-type: inline-size;
    inline-size: 100%;
    font-size: var(--t-text-sm);
  }
  strong {
    display: block;
    margin-block-end: var(--t-space-1);
    font-weight: var(--t-weight-medium);
  }
  .t-sheets-row {
    display: flex;
    align-items: center;
    box-sizing: content-box;
    min-block-size: 5.5rem;
    border-block-end: 1px solid var(--t-color-border);
  }
  .t-sheets-end {
    block-size: 3rem;
  }
  /* the buttons stand below the name, and on a phone in two rows */
  @container (max-width: 38rem) {
    .t-sheets-row {
      min-block-size: 8.5rem;
    }
  }
  @container (max-width: 21rem) {
    .t-sheets-row {
      min-block-size: 11.25rem;
    }
    .t-sheets-end {
      block-size: 7rem;
    }
  }
</style>
