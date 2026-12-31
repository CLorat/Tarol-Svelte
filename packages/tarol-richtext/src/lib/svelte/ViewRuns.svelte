<!-- The pieces of a line. In one line on purpose: a blank between two elements would be a blank in the text. -->
<script lang="ts">
  import { isAddress } from '../form/check.js';
  import type { Run } from '../form/types.js';
  import { nameOf } from '../form/words.js';
  import { drawOf, drawOwn, type Drawing } from './drawing.js';
  import type { Say } from './say.js';

  interface Props {
    runs: readonly Run[];
    part: string;
    say: Say;
    look: Drawing;
  }

  let { runs, part, say, look }: Props = $props();
  const nameFor = (r: Run): string => {
    const name = nameOf(look.names, r);
    return name === `[${r.target ?? ''}]` ? `[${say.own('target', r.target ?? '')}]` : name;
  };
</script>

{#snippet thing(r: Run)}{#if r.target !== undefined}{const to = $derived(look.href?.(r.target, r.id ?? ''))}{#if to}<a
        href={to}
        data-target="{r.target}:{r.id}"
      >
        {nameFor(r)}
      </a>{:else}<span data-target="{r.target}:{r.id}" title={say.own('target', r.target)}>
        {nameFor(r)}
      </span>{/if}{:else if r.inline !== undefined}{#if drawOf(look.kinds, r.inline)}<span
        data-inline={r.inline}
        {@attach drawOwn(drawOf(look.kinds, r.inline), { data: r.data ?? {}, alt: r.alt ?? '', part })}
      ></span>{:else}<span data-inline={r.inline}>{r.alt ?? r.inline}</span>{/if}{:else if r.text === undefined}<span
      title={say('newer')}
    >
      […]
    </span>{:else}{r.text}{/if}{/snippet}

{#snippet styled(r: Run)}{#if r.style !== undefined}<span data-style={r.style}>
      {@render thing(r)}
    </span>{:else}{@render thing(r)}{/if}{/snippet}

{#snippet italic(r: Run)}{#if r.italic}<em>{@render styled(r)}</em>{:else}{@render styled(r)}{/if}{/snippet}

{#snippet bold(r: Run)}{#if r.bold}<strong>{@render italic(r)}</strong>{:else}{@render italic(r)}{/if}{/snippet}

{#each runs as r, i (i)}{#if r.link !== undefined && isAddress(r.link)}<a
      href={r.link}
      target="_blank"
      rel="noopener noreferrer"
    >
      {@render bold(r)}
    </a>{:else if r.link !== undefined}<span data-link={r.link}>{@render bold(r)}</span>{:else}{@render bold(
      r,
    )}{/if}{/each}
