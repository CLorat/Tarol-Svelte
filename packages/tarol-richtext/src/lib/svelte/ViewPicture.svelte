<!-- A picture of a text, which opens as large as the window. -->
<script lang="ts">
  import type { Part } from '../form/types.js';
  import type { Picture } from '../pictures.js';
  import type { Drawing } from './drawing.js';
  import type { Say } from './say.js';

  let { part, say, look }: { part: Part; say: Say; look: Drawing } = $props();
  let picture = $state.raw<Picture | null | undefined>();
  let dialog = $state<HTMLDialogElement>();
  const id = $derived(part.image ?? '');
  const own = $derived(look.names['image']?.[id]);
  const name = $derived(part.alt ?? own ?? say('picture.name'));

  // another name or another style is no other picture: it isn't asked for again, and stays open as large as the window
  const ask = $derived(look.image);
  let asked: string | undefined;
  $effect(() => {
    let live = true;
    if (asked !== id) picture = undefined;
    asked = id;
    const load = ask?.(id);
    if (!load) picture = null;
    void load?.then(
      (p) => {
        if (live) picture = p;
      },
      () => {
        if (live) picture = null;
      },
    );
    return () => {
      live = false;
    };
  });
</script>

{#snippet img(p: Picture)}<img src={p.url} alt={name} width={p.width} height={p.height} />{/snippet}

<figure data-part={part.id} style:--width="{part.width ?? 100}%">
  {#if picture === null}
    <p class="t-missing">{say('picture.missing')}{part.alt ? ` (${part.alt})` : ''}</p>
  {:else if !picture}
    <div class="t-wait" role="img" aria-label={name}></div>
  {:else if look.enlarge}
    {const p = $derived(picture)}
    <button
      type="button"
      class="t-open"
      aria-label={say('picture.larger', { name })}
      onclick={() => dialog?.showModal()}
    >
      {@render img(p)}
    </button>
    <dialog bind:this={dialog} aria-label={name}>
      <!-- a tap anywhere closes it, and so does Escape; the fingers zoom as in every page -->
      <button type="button" aria-label={say('close')} onclick={() => dialog?.close()}>
        <img src={p.url} alt={name} />
      </button>
    </dialog>
  {:else}
    {@render img(picture)}
  {/if}
  {#if part.alt && picture !== null}<figcaption>{part.alt}</figcaption>{/if}
</figure>

<style>
  figure :global(img) {
    max-inline-size: 100%;
  }
  figure > :is(.t-open, .t-wait, :global(img)) {
    inline-size: var(--width);
  }
  .t-open {
    display: block;
    padding: 0;
    border: 0;
    border-radius: var(--t-radius-1);
    background: none;
    cursor: zoom-in;
  }
  .t-open :global(img) {
    inline-size: 100%;
  }
  .t-wait {
    aspect-ratio: 4 / 3;
    max-block-size: 20rem;
    border-radius: var(--t-radius-1);
    background: var(--t-color-bg-muted);
  }
  .t-missing {
    padding: var(--t-space-2) var(--t-space-3);
    border: 1px dashed var(--t-color-border-strong);
    border-radius: var(--t-radius-1);
    color: var(--t-color-fg-muted);
  }
  dialog {
    inline-size: 100vw;
    block-size: 100dvh;
    max-inline-size: none;
    max-block-size: none;
    padding: 0;
    border: 0;
    background: var(--t-color-bg);
    touch-action: pan-x pan-y pinch-zoom;
  }
  dialog button {
    display: grid;
    place-items: center;
    inline-size: 100%;
    block-size: 100%;
    padding: 0;
    border: 0;
    background: none;
    cursor: zoom-out;
  }
  dialog img {
    max-block-size: 100dvh;
    object-fit: contain;
  }
</style>
