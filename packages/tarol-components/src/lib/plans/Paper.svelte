<!--
  What is printed by a button: this alone, without the page around it. It stands at the end of the body while the browser
  prints, in the light colours, and the rest of the page is left out. Printing waits for the pictures, but not for ever.
-->
<script lang="ts">
  import { tick, untrack, type Snippet } from 'svelte';
  import { getMessages } from '@clorat/tarol-design';

  let {
    title,
    line,
    near,
    ready,
    ondone,
    children,
  }: {
    title: string;
    /** Under the title: the date, the filter, who may see what. Both stand on every page, which may be filed alone. */
    line: string;
    /** An element of the window that prints: it can be another than the one this code runs in (Undock). */
    near: HTMLElement;
    /** When the pictures that are fetched are there. */
    ready: () => Promise<unknown>;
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
    const pictures = async (): Promise<void> => {
      await tick();
      const all = [...paper.querySelectorAll('img')];
      await ready();
      await Promise.allSettled(all.map((i) => i.decode()));
      // where the small one can't be had, which its `error` says in a moment, the large one comes in its place
      await new Promise((said) => view.setTimeout(said));
      if (!gone && paper.querySelectorAll('img').length > all.length) await pictures();
    };
    // a picture that can't be had, or doesn't come, doesn't keep the rest from being printed
    void Promise.race([pictures(), new Promise((late) => view.setTimeout(late, 5000))]).then(() => {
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
  <div class="head">
    <h1>{title}</h1>
    <p>{line}</p>
  </div>
  <div class="body">{@render children()}</div>
</div>

<style>
  /* the head of a table is what a browser prints again on every page */
  .t-paper {
    display: table;
    inline-size: 100%;
    font-size: var(--t-text-sm);
  }
  .head {
    display: table-header-group;
    break-inside: avoid;
  }
  .body {
    display: table-row-group;
  }
  h1 {
    margin: 0;
    font-size: var(--t-text-lg);
  }
  p {
    margin: 0 0 var(--t-space-2);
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
