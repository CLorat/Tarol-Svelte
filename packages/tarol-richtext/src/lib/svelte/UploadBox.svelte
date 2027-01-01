<!-- A picture on its way, in the room that it will have. -->
<script lang="ts">
  import { Button } from '@clorat/tarol-design';
  import type { Upload } from '../pictures.js';
  import { sayNotSent } from './problems.js';
  import type { Say } from './say.js';

  interface Props {
    first: Upload;
    say: Say;
    problem?: ((code: string) => string | undefined) | undefined;
    /** Lets somebody choose a file for it. */
    onfile: () => void;
  }

  let { first, say, problem, onfile }: Props = $props();
  /** The same file again helps if the way was bad, not if the file is. */
  const bad = ['File.Missing', 'File.TypeNotAllowed', 'File.TooLarge', 'File.Empty'];
  // svelte-ignore state_referenced_locally
  let upload = $state.raw(first);
  let box = $state<HTMLDivElement>();
  const part = $derived(upload.state === 'sending' ? upload.progress : undefined);
  const name = $derived(say('sending.of', { name: upload.name || say('picture') }));

  /** Something about it changed. */
  export function update(now: Upload): void {
    upload = now;
  }
  /** Puts the focus on its first button. */
  export function focus(): void {
    box?.querySelector('button')?.focus();
  }
</script>

<div bind:this={box} class={['t-up', { 't-failed': upload.state === 'failed' }]}>
  {#if upload.preview}<img src={upload.preview.url} alt="" />{/if}
  <div class="t-over">
    {#if upload.state === 'failed'}
      <p>{upload.code === 'File.Missing' ? say('missing') : sayNotSent(say, upload.code, problem)}</p>
      <Button
        variant="secondary"
        onclick={() => {
          if (bad.includes(upload.code ?? '')) onfile();
          else upload.retry();
        }}
      >
        {say(bad.includes(upload.code ?? '') ? 'file' : 'retry')}
      </Button>
      <Button
        variant="secondary"
        onclick={() => {
          upload.cancel();
        }}
      >
        {say('remove')}
      </Button>
    {:else}
      <progress aria-label={name} value={part} max="1"></progress>
      <span class="t-part">{part === undefined ? say('sending.wait') : `${String(Math.round(part * 100))} %`}</span>
      <Button
        variant="secondary"
        onclick={() => {
          upload.cancel();
        }}
      >
        {say('sending.cancel')}
      </Button>
    {/if}
  </div>
</div>

<style>
  /* the engine gives it the size of the picture: a small one has no room for words and buttons */
  :global([data-richtext] [data-upload]:has(> .t-up)) {
    display: grid;
    min-inline-size: min(100%, 20rem);
    min-block-size: auto;
    overflow: visible;
  }
  .t-up {
    position: relative;
    display: grid;
    align-items: end;
    box-sizing: border-box;
    min-block-size: 5rem;
    overflow: hidden;
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-1);
    background: var(--t-color-bg-muted);
    white-space: normal;
  }
  .t-failed {
    border: 2px solid var(--t-color-danger);
  }
  img {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    object-fit: contain;
    opacity: 0.4;
  }
  .t-over {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--t-space-2);
    padding: var(--t-space-2);
    background: var(--t-color-bg);
    font-size: var(--t-text-sm);
  }
  p {
    flex: 1 1 12rem;
    margin: 0;
    color: var(--t-color-danger);
  }
  progress {
    flex: 1;
    min-inline-size: 4rem;
    accent-color: var(--t-color-accent);
  }
  .t-part {
    min-inline-size: 3.5em;
    font-variant-numeric: tabular-nums;
  }
</style>
