<!-- A row of drawings, of which the last stands far below; with `share` they have their pictures together. -->
<script lang="ts">
  import { ThemeRoot } from '@clorat/tarol-design';
  import { PlanThumbnail, PlanView, sharePlanPictures, type PlanSheet } from '../../src/lib/plans/index.js';

  let {
    sheets,
    plan,
    way = 'href',
    onopen,
    view = false,
    share = false,
    locale = 'en',
    theme = 'light',
  }: {
    sheets: readonly PlanSheet[];
    plan?: string;
    way?: 'href' | 'onopen' | 'none';
    onopen?: (id: string) => void;
    /** The plan itself stands above them. */
    view?: boolean;
    share?: boolean;
    locale?: string;
    theme?: 'light' | 'dark';
  } = $props();
  // svelte-ignore state_referenced_locally
  if (share) sharePlanPictures();
</script>

<ThemeRoot {locale} {theme} motion="reduce">
  {#if view}<PlanView label="Building 2" {sheets} />{/if}
  {#each sheets as sheet, i (i)}
    <div style:margin-block-start={i === sheets.length - 1 ? '300vh' : undefined}>
      <PlanThumbnail
        {sheet}
        {plan}
        href={way === 'href' ? `#${sheet.id}` : undefined}
        onopen={way === 'onopen' ? () => onopen?.(sheet.id) : undefined}
      />
    </div>
  {/each}
</ThemeRoot>
