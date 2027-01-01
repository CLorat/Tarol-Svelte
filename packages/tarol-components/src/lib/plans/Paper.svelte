<!--
  What is printed by a button: this alone, without the page around it. It stands at the end of the body while the browser
  prints, in the light colours, and the rest of the page is left out. Printing waits for the pictures.
-->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { getMessages } from '@clorat/tarol-design';

  let {
    title,
    lines,
    near,
    ondone,
    children,
  }: {
    title: string;
    /** Under the title: the date, the filter, who may see what. */
    lines: readonly string[];
    /** An element of the window that prints: it can be another than the one this code runs in (Undock). */
    near: HTMLElement;
    ondone: () => void;
    children: Snippet;
  } = $props();
  const t = getMessages();

  function print(paper: HTMLElement): () => void {
    const page = untrack(() => near.ownerDocument);
    const view = page.defaultView ?? window;
    const rest = [...page.body.children].filter((e) => !e.hasAttribute('data-t-unprinted'));
    for (const e of rest) e.setAttribute('data-t-unprinted', '');
    page.body.append(paper);
    let gone = false;
    const done = (): void => {
      if (!gone) ondone();
    };
    view.addEventListener('afterprint', done);
    // a picture that can't be had doesn't keep the list from being printed
    void Promise.allSettled([...paper.querySelectorAll('img')].map((i) => i.decode())).then(() => {
      if (!gone) view.print();
    });
    return () => {
      gone = true;
      view.removeEventListener('afterprint', done);
      for (const e of rest) e.removeAttribute('data-t-unprinted');
      paper.remove();
    };
  }
</script>

<div class="t-root t-paper" data-theme="light" lang={t.locale} {@attach print}>
  <h1>{title}</h1>
  {#each lines as line, i (i)}<p>{line}</p>{/each}
  {@render children()}
</div>

<style>
  .t-paper {
    font-size: var(--t-text-sm);
  }
  h1 {
    margin: 0 0 var(--t-space-1);
    font-size: var(--t-text-xl);
  }
  p {
    margin: 0;
  }
  @media screen {
    .t-paper {
      display: none;
    }
  }
  @media print {
    :global([data-t-unprinted]) {
      display: none !important;
    }
  }
</style>
