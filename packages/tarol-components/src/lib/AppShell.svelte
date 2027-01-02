<!--
  @component
  The page frame: a skip link, a header with the app's name and actions, an optional navigation and the main landmark.
  Beside the page the navigation stays in view while the page scrolls, and scrolls by itself when it is higher than the window.
  Below 40rem (`navPosition="side"`, the default) the header is one row that stays at the top, with a menu button beside the
  app's name; it opens the site menu over the whole screen: the header's `actions` (an app's own search, sign-out), which stay
  in view, then every navigation entry as a row of at least 44 px, scrolled to the current page's, and the foot. It is a modal `<dialog>`: the page behind is inert, Escape and
  the phone's back gesture close it, and so does going to a page. While it is closed, a count in the navigation
  (`.t-nav-count`) shows as a dot on the menu button. `navPosition="bottom"` is a one-row bar at the bottom of the viewport
  instead, in thumb reach (its list items share the row, each target at least 44 px high; the shell is then exactly the
  viewport's height and the page scrolls in the main landmark, never under the bar).
  The menu has a head (`navHead`, the app's badge) and a foot (`navFoot`, the user), and with `navClosed` set a closed state
  that a toggle in its head switches: closed to its icons beside the page (`--t-shell-nav-closed-width`), a link with an
  icon (`.t-nav-icon`) shows only it, its `.t-nav-label` visually hidden but still its name, a link without one keeps its
  label, a group's heading (`.t-nav-heading`) is visually hidden too. On a phone the site menu is never closed to icons.
  Its open width is `--t-shell-nav-width`.
-->
<!--
  The navigation beside the page is as high as the window less what it shows of the header (`--t-shell-head`), so it always ends at the
  window's end. No scroll-driven animation: a test that waits for the animations of a page would wait for ever. The margin takes back what rounding
  the header's height could add to a page that just fits.
-->
<script lang="ts">
  import { Button, getMessages } from '@clorat/tarol-design';
  import type { Snippet } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { scrollY } from 'svelte/reactivity/window';

  interface Props {
    /** The app's name in the header. */
    title: string;
    /** The navigation's accessible name (the app's own text); the nav is rendered when `nav` is set. */
    navLabel?: string | undefined;
    /** Navigation links (a `<ul>` of links, or links). */
    nav?: Snippet | undefined;
    /** Where the navigation goes below 40rem: a full-screen menu behind the header's menu button (`side`, default) or a bar at the bottom (`bottom`). */
    navPosition?: 'side' | 'bottom' | undefined;
    /** Header actions (user menu, sign-out); below 40rem with a side navigation they are in the site menu. */
    actions?: Snippet | undefined;
    /** The menu's head, above its entries (the app's badge); `closed` is the menu's state. */
    navHead?: Snippet<[closed: boolean]> | undefined;
    /** The menu's foot, at its bottom (the user, sign-out); `closed` is the menu's state. */
    navFoot?: Snippet<[closed: boolean]> | undefined;
    /**
     * The menu closed to its icons (bindable). Set it, `true` or `false`, to offer the closed state: a toggle at the menu's
     * head switches it. Default: none, the menu is always open and has no toggle. The phone's site menu ignores it.
     */
    navClosed?: boolean | undefined;
    /** The page. */
    children: Snippet;
  }

  let {
    title,
    navLabel,
    nav,
    navPosition = 'side',
    actions,
    navHead,
    navFoot,
    navClosed = $bindable(),
    children,
  }: Props = $props();
  const t = getMessages();
  const uid = $props.id();
  const narrow = new MediaQuery('(max-width: 40rem)', false);
  const phone = $derived(nav !== undefined && navPosition === 'side' && narrow.current);
  const closed = $derived(!phone && navClosed === true);
  let menu = $state<HTMLDialogElement>();
  let main = $state<HTMLElement>();
  let menuOpen = $state(false);
  let headHeight = $state(0);
  const headShown = $derived(Math.max(0, headHeight - (scrollY.current ?? 0)));

  // the styles' two rules on `html`: what gets the focus is scrolled to below the sticky header, never under it, and the page
  // stays put behind the open menu
  const openMenu = (): void => {
    menu?.showModal();
    // a long menu opens at the current page's entry
    menu?.querySelector('nav [aria-current]')?.scrollIntoView({ block: 'center' });
    menuOpen = true;
  };
  const closeMenu = (): void => menu?.close();
  // a link to a page closes the menu, also to the page already shown (no hashchange); one opened in a new tab does not
  const followed = (e: MouseEvent): void => {
    if (e.target instanceof Element && e.target.closest('a[href]') && !(e.ctrlKey || e.metaKey || e.shiftKey))
      closeMenu();
  };
</script>

<svelte:window onhashchange={closeMenu} onpopstate={closeMenu} />

{#snippet bars(d: string)}
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
    <path {d} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
  </svg>
{/snippet}

<!-- the address stays: where the hash is the route, another one is another page, and what was typed on this one is gone -->
<a
  class="t-skip"
  href="#t-main"
  onclick={(e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    main?.focus();
  }}
>
  {t('ui.skip')}
</a>
<div
  class="t-shell"
  data-nav={phone ? 'menu' : nav ? navPosition : undefined}
  data-closed={nav && closed ? '' : undefined}
  style:--t-shell-head="{headShown}px"
>
  <header class="t-shell-header" bind:offsetHeight={headHeight}>
    {#if phone}
      <button
        type="button"
        class="t-shell-menu-button"
        aria-label={t('ui.menu')}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        onclick={openMenu}
      >
        {@render bars('M4 6h16M4 12h16M4 18h16')}
      </button>
    {/if}
    <span class="t-shell-title">{title}</span>
    {#if actions && !phone}<div class="t-shell-actions">{@render actions()}</div>{/if}
  </header>
  {#if nav && phone}
    <dialog
      bind:this={menu}
      class="t-shell-menu"
      aria-label={navLabel ?? t('ui.menu')}
      onclick={followed}
      onclose={() => (menuOpen = false)}
    >
      <div class="t-shell-menu-head">
        <button type="button" class="t-shell-menu-button" aria-label={t('ui.close')} onclick={closeMenu}>
          {@render bars('M6 6l12 12M18 6L6 18')}
        </button>
        {#if navHead}{@render navHead(false)}{:else}<span class="t-shell-title">{title}</span>{/if}
      </div>
      {#if actions}<div class="t-shell-actions">{@render actions()}</div>{/if}
      <div class="t-shell-menu-body">
        <nav class="t-shell-nav" aria-label={navLabel}>{@render nav()}</nav>
        {#if navFoot}<div class="t-shell-nav-foot">{@render navFoot(false)}</div>{/if}
      </div>
    </dialog>
  {:else if nav}
    <nav class="t-shell-nav" aria-label={navLabel}>
      {#if navHead !== undefined || navClosed !== undefined}
        <div class="t-shell-nav-head">
          {@render navHead?.(closed)}
          {#if navClosed !== undefined}
            <Button
              variant="ghost"
              aria-expanded={!closed}
              aria-controls="{uid}-menu"
              aria-label={t('ui.menu')}
              onclick={() => (navClosed = !closed)}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor" stroke-width="2" />
              </svg>
            </Button>
          {/if}
        </div>
      {/if}
      <div class="t-shell-nav-body" id="{uid}-menu">{@render nav()}</div>
      {#if navFoot}<div class="t-shell-nav-foot">{@render navFoot(closed)}</div>{/if}
    </nav>
  {/if}
  <!-- with the bottom bar the page is its own scroll area, so it is a tab stop: the arrow keys scroll it (WCAG 2.1.1) -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (a scroll area must be focusable, axe scrollable-region-focusable; tatalu-feedback-2.md TS-19) -->
  <main bind:this={main} id="t-main" class="t-shell-main" tabindex={nav && navPosition === 'bottom' ? 0 : -1}>
    {@render children()}
  </main>
</div>

<style>
  .t-skip {
    position: absolute;
    inset-inline-start: var(--t-space-2);
    inset-block-start: -10rem;
    z-index: var(--t-z-toast);
    padding: var(--t-space-2) var(--t-space-3);
    border-radius: var(--t-radius-2);
    background: var(--t-color-accent);
    color: var(--t-color-accent-fg);
  }
  .t-skip:focus {
    inset-block-start: var(--t-space-2);
  }
  .t-shell {
    display: grid;
    grid-template-rows: auto 1fr;
    min-height: 100dvh;
  }
  .t-shell[data-nav] {
    grid-template-columns: var(--t-shell-nav-width, minmax(10rem, 14rem)) minmax(0, 1fr);
  }
  .t-shell[data-nav][data-closed] {
    grid-template-columns: var(--t-shell-nav-closed-width, 4rem) minmax(0, 1fr);
  }
  .t-shell-header {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--t-space-4);
    padding: var(--t-space-3) var(--t-space-6);
    border-bottom: 1px solid var(--t-color-border);
  }
  .t-shell-title {
    font-weight: var(--t-weight-bold);
  }
  .t-shell-nav {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-4);
    padding: var(--t-space-4);
    border-inline-end: 1px solid var(--t-color-border);
  }
  @media (width > 40rem) {
    .t-shell-nav {
      position: sticky;
      top: 0;
      align-self: start;
      box-sizing: border-box;
      height: 100%;
      max-height: calc(100dvh - var(--t-shell-head));
      margin-bottom: -1px;
      overflow-y: auto;
      overflow-wrap: anywhere;
    }
  }
  .t-shell-nav-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--t-space-2);
  }
  .t-shell-nav-foot {
    margin-top: auto;
  }
  [data-closed] .t-shell-nav {
    padding-inline: var(--t-space-2);
  }
  [data-closed] .t-shell-nav-head {
    flex-direction: column;
  }
  [data-closed] .t-shell-nav :global(a:has(.t-nav-icon)) {
    position: relative;
    justify-content: center;
    padding-inline: 0;
  }
  [data-closed] .t-shell-nav :global(a:has(.t-nav-icon) .t-nav-label),
  [data-closed] .t-shell-nav :global(.t-nav-heading) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  /*
    the navigation's links, the app's own and ScreenApp's: a list without bullets, each link a padded row (an icon before its text lines up), the current
    page (aria-current: the page, or `true` for the entry whose tab it is) on a muted background with an accent bar, a hover background and a focus ring; no underline
  */
  .t-shell-nav :global(ul) {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .t-shell-nav :global(a) {
    display: flex;
    align-items: center;
    gap: var(--t-space-2);
    padding: var(--t-space-2) var(--t-space-3);
    border-radius: var(--t-radius-2);
    /* a content (ScreenApp) sets the links' colour through --t-shell-nav-link, whatever order the styles load in */
    color: var(--t-shell-nav-link, var(--t-color-fg));
    text-decoration: none;
  }
  .t-shell-nav :global(a svg) {
    flex: none;
    width: 1.25em;
    height: 1.25em;
  }
  .t-shell-nav :global(a:hover) {
    background: var(--t-color-bg-subtle);
  }
  .t-shell-nav :global(a[aria-current]) {
    background: var(--t-color-bg-muted);
    box-shadow: inset 3px 0 0 var(--t-color-accent);
    font-weight: var(--t-weight-medium);
  }
  .t-shell-nav :global(a:focus-visible) {
    outline: 2px solid var(--t-color-focus);
    outline-offset: 2px;
  }
  .t-shell-main {
    padding: var(--t-space-6);
    min-width: 0;
  }
  .t-shell-main:focus {
    outline: none;
  }
  .t-shell-menu-button {
    position: relative;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
    border: 0;
    border-radius: var(--t-radius-2);
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .t-shell-menu-button:focus-visible {
    outline: 2px solid var(--t-color-focus);
    outline-offset: -2px;
  }
  .t-shell:has(.t-shell-menu :global(.t-nav-count)) .t-shell-header .t-shell-menu-button::after {
    content: '';
    position: absolute;
    top: 0.5rem;
    inset-inline-end: 0.4rem;
    width: 0.625rem;
    height: 0.625rem;
    border: 2px solid var(--t-color-bg);
    border-radius: 50%;
    background: var(--t-color-danger);
  }
  .t-shell[data-nav='menu'] {
    grid-template-columns: minmax(0, 1fr);
  }
  .t-shell[data-nav='menu'] .t-shell-header,
  .t-shell-menu-head {
    display: flex;
    align-items: center;
    justify-content: start;
    gap: var(--t-space-1);
    min-height: 3.5rem;
    box-sizing: border-box;
    padding: env(safe-area-inset-top) var(--t-space-4) 0 var(--t-space-1);
    border-bottom: 1px solid var(--t-color-border);
    background: var(--t-color-bg);
  }
  .t-shell[data-nav='menu'] .t-shell-header {
    position: sticky;
    top: 0;
    z-index: 10;
  }
  .t-shell[data-nav='menu'] .t-shell-title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  :global(html:has(.t-shell[data-nav='menu'])) {
    scroll-padding-top: 4rem;
  }
  :global(html:has(.t-shell-menu[open])) {
    overflow: hidden;
  }
  .t-shell-menu {
    width: 100%;
    max-width: none;
    height: 100dvh;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: var(--t-color-bg);
    color: var(--t-color-fg);
  }
  .t-shell-menu[open] {
    display: flex;
    flex-direction: column;
    animation: t-shell-menu-in var(--t-duration-fast) var(--t-ease);
  }
  @keyframes t-shell-menu-in {
    from {
      opacity: 0;
    }
  }
  .t-shell-menu-head {
    flex: none;
  }
  .t-shell-menu-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--t-space-4);
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: var(--t-space-4) var(--t-space-4) calc(var(--t-space-4) + env(safe-area-inset-bottom));
  }
  .t-shell-menu .t-shell-nav {
    padding: 0;
    border: 0;
  }
  .t-shell-menu .t-shell-nav :global(ul) {
    gap: 0;
  }
  .t-shell-menu .t-shell-nav :global(a) {
    min-height: 2.75rem;
    box-sizing: border-box;
    gap: var(--t-space-3);
  }
  .t-shell-menu .t-shell-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--t-space-2);
    padding: var(--t-space-3) var(--t-space-4);
    border-bottom: 1px solid var(--t-color-border);
  }
  @media (max-width: 40rem) {
    .t-shell[data-nav='menu'] .t-shell-main {
      padding: var(--t-space-4);
    }
    .t-shell-header {
      flex-wrap: wrap;
    }
    .t-shell[data-nav='menu'] .t-shell-header {
      flex-wrap: nowrap;
    }
    .t-shell-actions {
      flex: 1 1 100%;
      min-inline-size: 0;
    }
    .t-shell-menu .t-shell-actions {
      flex: none;
    }
    .t-shell-actions :global(input) {
      min-inline-size: 0;
      inline-size: 100%;
    }
    .t-shell[data-nav],
    .t-shell[data-nav][data-closed] {
      grid-template-columns: minmax(0, 1fr);
    }
    /*
      bottom: the shell is exactly the viewport; the page scrolls in its own area between the header and the bar, so
      nothing of it is ever under the bar and the document never scrolls, not even by the bar's height (TS-19)
    */
    .t-shell[data-nav='bottom'] {
      grid-template-rows: auto minmax(0, 1fr) auto;
      height: 100dvh;
      min-height: 0;
    }
    .t-shell[data-nav='bottom'] .t-shell-main {
      grid-row: 2;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    .t-shell[data-nav='bottom'] .t-shell-main:focus-visible {
      outline: 2px solid var(--t-color-focus);
      outline-offset: -2px;
    }
    .t-shell[data-nav='bottom'] .t-shell-nav {
      grid-row: 3;
      padding: 0 0 env(safe-area-inset-bottom);
      border-bottom: 0;
      border-top: 1px solid var(--t-color-border);
      background: var(--t-color-bg);
    }
    .t-shell[data-nav='bottom'] .t-shell-nav :global(ul) {
      flex-direction: row;
      gap: 0;
    }
    .t-shell[data-nav='bottom'] .t-shell-nav :global(li) {
      flex: 1 1 0;
      min-width: 0;
    }
    .t-shell[data-nav='bottom'] .t-shell-nav :global(a) {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 2.75rem;
      padding-block: 0;
      padding-inline: var(--t-space-1);
      text-align: center;
      overflow-wrap: anywhere;
      border-radius: 0;
    }
    .t-shell[data-nav='bottom'] .t-shell-nav :global(a[aria-current]) {
      box-shadow: inset 0 3px 0 var(--t-color-accent);
    }
  }
</style>
