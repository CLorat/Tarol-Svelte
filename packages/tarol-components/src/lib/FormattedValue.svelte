<!-- A formatted text of a detail, to be read: what shows it is loaded only where there is one. -->
<script lang="ts">
  import type { FormattedText } from '@clorat/tarol-richtext/editor';
  import { getMessages } from '@clorat/tarol-design';
  import { namesFor } from './formatted.js';
  import { getScreenContext } from './screen-context.js';

  let { value }: { value: unknown } = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  const own = $derived(ctx.richtext ?? {});
  const text = $derived(value as FormattedText | null | undefined);
  const loading = import('@clorat/tarol-richtext/svelte');
  const ask = $derived(own.wantNames && namesFor(own.wantNames));
  $effect(() => {
    if (text) ask?.(text);
  });
</script>

{#if !text || (text.v === 1 && text.parts.length === 0)}
  —
{:else}
  {#await loading then { FormattedTextView }}
    <FormattedTextView
      {text}
      names={own.names}
      kinds={own.kinds}
      styles={own.styles}
      image={own.image}
      href={own.href}
    />
  {:catch}
    {t('error.generic')}
  {/await}
{/if}
