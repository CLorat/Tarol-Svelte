<!-- The sign of a tone: a cross, an exclamation mark, a dot, a tick. It says the state where a colour isn't seen. -->
<script module lang="ts">
  const signs = {
    danger: 'M2.5 2.5l5 5m0-5l-5 5',
    warning: 'M5 1.5v4.2M5 8.2v.1',
    accent: 'M5 4.9v.2M4.9 5h.2',
    success: 'M2 5.3l2.2 2.2L8.2 3',
    muted: undefined,
  } as const;
</script>

<script lang="ts">
  import type { PlanTone } from './plan.js';

  let { tone = 'muted' }: { tone?: PlanTone | undefined } = $props();
  const path = $derived(signs[tone]);
</script>

{#if path}
  <svg class="t-plan-sign" data-tone={tone} viewBox="0 0 10 10" aria-hidden="true">
    <path d={path} stroke-width={tone === 'accent' ? 4 : 1.8} />
  </svg>
{/if}

<style>
  .t-plan-sign {
    flex: none;
    inline-size: 0.875rem;
    block-size: 0.875rem;
    padding: 2px;
    border-radius: 50%;
    background: var(--tone);
    color: var(--t-color-bg);
    fill: none;
    stroke: currentcolor;
    stroke-linecap: round;
    stroke-linejoin: round;
    forced-color-adjust: none;
    print-color-adjust: exact;
  }
  [data-tone='danger'] {
    --tone: var(--t-color-danger);
  }
  [data-tone='warning'] {
    --tone: var(--t-color-warning);
  }
  [data-tone='success'] {
    --tone: var(--t-color-success);
  }
  [data-tone='accent'] {
    --tone: var(--t-color-accent);
  }
</style>
