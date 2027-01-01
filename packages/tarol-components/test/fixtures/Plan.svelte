<!-- A plan as an application has it: `given` is its state, `words` its own texts. -->
<script lang="ts">
  import { ThemeRoot, type Catalogue } from '@clorat/tarol-design';
  import { PlanCutout, PlanView, type PlanCutoutProps, type PlanViewProps } from '../../src/lib/plans/index.js';

  let {
    given,
    cutout,
    locale = 'en',
    theme = 'light',
    dir = 'ltr',
    words = {},
    width,
  }: {
    given?: PlanViewProps;
    cutout?: PlanCutoutProps;
    locale?: string;
    theme?: 'light' | 'dark';
    dir?: 'ltr' | 'rtl';
    words?: Catalogue;
    width?: string;
  } = $props();
</script>

<ThemeRoot {locale} {theme} motion="reduce" messages={words}>
  <div {dir} style:width>
    <button type="button">before</button>
    {#if given}
      <PlanView {...given} bind:filter={given.filter} bind:sheet={given.sheet} bind:at={given.at} />
    {/if}
    {#if cutout}<PlanCutout {...cutout} />{/if}
    <button type="button">after</button>
  </div>
</ThemeRoot>
