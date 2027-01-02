<!--
  @component
  Any page of a ScreenApp in a browser window of its own (`<ScreenApp windows={PageWindows} … />`), e.g. a list or a diagram
  on a second screen: a button in the page's corner opens it (tarol-design's `Undock`), and it stays there while the app goes
  on. A link followed in it opens in the app's window; a link with `data-t-stay` changes the page of the window it is in
  instead (the other sites of a diagram). Where the page stood, a text says so and brings it back; closing the window does
  too. The page is created anew in its window and when it comes back, so what was typed on it and not sent is lost, as it is
  with a link that changes the window's page: who has something there is asked first. The button is hidden on touch
  screens, which show one window at a time, and in a narrow window. A page with a part in a window (`Undock`, `UndockTabs`)
  is kept, hidden, when the app goes on, so the part's window stays too.
-->
<script module lang="ts">
  import type { Snippet } from 'svelte';

  /** What ScreenApp gives PageWindows. */
  export interface PageWindowsProps {
    /** The route shown in the app's window. */
    route: string;
    /** The route's tab (`?tab=`). */
    tab?: string | undefined;
    /** Whether there is a page at the route. */
    found: boolean;
    /** Renders the page at a route. */
    page: Snippet<[route: string, tab: string | undefined]>;
  }
</script>

<script lang="ts">
  import { Button, getMessages, Undock } from '@clorat/tarol-design';
  import { tick, untrack } from 'svelte';
  import { getScreenContext } from './screen-context.js';
  import { hashPath, hashQuery } from './screens.js';

  const { route, tab, found, page }: PageWindowsProps = $props();
  const t = getMessages();
  const ctx = getScreenContext();

  // the pages in windows of their own: each keeps its route while the app's window goes on
  interface PageWindow {
    readonly id: number;
    readonly title: string;
    /** The page the window was opened from. */
    readonly from: string;
    /** The page it shows now (`data-t-stay`). */
    path: string;
    tab: string | undefined;
  }
  const windows = $state<PageWindow[]>([]);
  const parts = $state<Record<number, { show: () => void } | undefined>>({});
  let nextWindow = 0;
  /** The page whose window the browser blocked. */
  let blocked = $state<string>();
  let corner = $state<HTMLButtonElement>();
  // the page shown here is in a window: a text stands in its place
  const away = $derived(windows.find((w) => (w.from === route || w.path === route) && (w.tab ?? '') === (tab ?? '')));
  /** Goes on at once, or once somebody has said that what isn't saved on this page may be lost (leaving.ts). */
  function unlessUnsaved(page: Element | null | undefined, go: () => void): boolean {
    const goes =
      page?.dispatchEvent(new CustomEvent('t-leave', { bubbles: true, cancelable: true, detail: go })) ?? true;
    if (goes) go();
    return goes;
  }
  function toWindow(e: MouseEvent & { currentTarget: HTMLElement }): void {
    const main = e.currentTarget.closest('main');
    unlessUnsaved(main?.querySelector('.t-page:not([hidden])'), () => {
      const heading = main?.querySelector('h1:not(:empty)')?.textContent.trim();
      blocked = undefined;
      windows.push({ id: nextWindow++, title: heading ?? document.title, from: route, path: route, tab });
    });
  }
  /** What is drawn in each window. */
  const drawn: Record<number, HTMLElement> = {};
  function bringBack({ id }: PageWindow): void {
    const goes = unlessUnsaved(drawn[id], () => {
      closed(id);
      void back();
    });
    // the question stands where the form is
    if (!goes) parts[id]?.show();
  }
  /** Undock says it a second time as it goes away, while the list is redrawn: a write then would go unseen. */
  const closed = (id: number): void => {
    const i = windows.findIndex((w) => w.id === id);
    if (i >= 0) windows.splice(i, 1);
  };
  // the pages of the app's window: the one shown, and those that were left while a part of them is in a window
  interface AppPage {
    readonly key: string;
    readonly route: string;
    readonly tab: string | undefined;
    /** How many parts of it are in windows. */
    parts: number;
  }
  let kept = $state.raw<readonly AppPage[]>([]);
  // the same object as long as the address is the same: another one would draw the page again
  const here = $derived.by((): AppPage => {
    const page = { key: `${route}?${tab ?? ''}`, route, tab, parts: 0 };
    return untrack(() => kept).find((p) => p.key === page.key) ?? page;
  });
  const pages = $derived([...(away ? [] : [here]), ...kept.filter((p) => p !== here)]);
  const keep = (p: AppPage) => (node: HTMLElement) => {
    // never taken off: a page that goes hears its last parts come back
    node.addEventListener('t-undock', (e) => {
      p.parts += (e as CustomEvent<boolean>).detail ? 1 : -1;
      kept = p.parts > 0 ? [...kept.filter((x) => x !== p), p] : kept.filter((x) => x !== p);
    });
  };
  /** The page is here again, and focus on the button that opens its window. */
  const back = async (): Promise<void> => {
    await tick();
    corner?.focus();
  };
  /** A link with `data-t-stay` changes the window's own page; any other one is Undock's, which leads the app's window. */
  const stays = (w: PageWindow) => (node: HTMLElement) => {
    drawn[w.id] = node;
    const click = (e: MouseEvent): void => {
      const link = (e.target as Element).closest<HTMLAnchorElement>('a[data-t-stay]');
      if (!link || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const { hash } = link;
      unlessUnsaved(node, () => {
        w.path = hashPath(hash, ctx.link('').slice(1));
        w.tab = hashQuery(hash).get('tab') ?? undefined;
      });
    };
    node.addEventListener('click', click);
    return () => {
      node.removeEventListener('click', click);
    };
  };
</script>

{#if found && !away}
  <div class="t-page-corner">
    <button
      type="button"
      bind:this={corner}
      aria-label={t('ui.undockPage')}
      title={t('ui.undockPage')}
      onclick={toWindow}
    >
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path
          d="M9 3h4v4M13 3L7.5 8.5M7 4H3v9h9V9"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>
  </div>
{/if}
{#if blocked === route}<p class="t-page-blocked" role="alert">{t('ui.undockBlocked')}</p>{/if}
{#if away}
  <h1>{away.title}</h1>
  <div class="t-page-away">
    <p>{t('ui.undockedPage')}</p>
    <Button variant="secondary" onclick={() => parts[away.id]?.show()}>{t('ui.undockShow')}</Button>
    <Button
      variant="secondary"
      onclick={() => {
        bringBack(away);
      }}
    >
      {t('ui.dock')}
    </Button>
  </div>
{/if}
{#each pages as p (p.key)}
  <div class="t-page" hidden={p !== here} {@attach keep(p)}>{@render page(p.route, p.tab)}</div>
{/each}
{#each windows as w (w.id)}
  <Undock
    bind:this={parts[w.id]}
    title={w.title}
    bind:undocked={
      () => true,
      (out) => {
        if (!out) closed(w.id);
      }
    }
    onblocked={() => {
      blocked = w.from;
      void back();
    }}
  >
    {#snippet children(out: boolean)}
      {#if out}<main {@attach stays(w)}>{@render page(w.path, w.tab)}</main>{/if}
    {/snippet}
    {#snippet away()}{/snippet}
  </Undock>
{/each}

<style>
  .t-page:not([hidden]) {
    display: contents;
  }
  /* above the page's end, in the corner its padding leaves (AppShell): it takes no room from the page and never covers it */
  .t-page-corner {
    position: relative;
  }
  .t-page-corner button {
    position: absolute;
    bottom: 0;
    inset-inline-end: calc(-1 * var(--t-space-6));
    display: grid;
    place-items: center;
    width: var(--t-space-6);
    height: var(--t-space-6);
    min-width: 24px;
    min-height: 24px;
    padding: 0;
    border: 0;
    border-radius: var(--t-radius-1);
    background: none;
    color: var(--t-color-fg-muted);
    cursor: pointer;
  }
  .t-page-corner button:hover {
    color: var(--t-color-fg);
  }
  .t-page-corner button:focus-visible {
    outline: 2px solid var(--t-color-focus);
    outline-offset: -2px;
  }
  @media print, (max-width: 40rem), (hover: none) and (pointer: coarse) {
    .t-page-corner {
      display: none;
    }
  }
  .t-page-away {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--t-space-2);
    padding: var(--t-space-4);
    border: 1px dashed var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    color: var(--t-color-fg-muted);
  }
  .t-page-away p {
    margin: 0;
    margin-inline-end: auto;
  }
  .t-page-blocked {
    color: var(--t-color-danger);
  }
</style>
