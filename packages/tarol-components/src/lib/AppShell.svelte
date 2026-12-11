<!--
  @component
  The page frame: a skip link, a header with the app's name and actions, an optional navigation and the main landmark.
  Below 40rem the navigation is stacked above the page (`navPosition="side"`, the default) or a one-row bar at the bottom
  of the viewport, in thumb reach (`navPosition="bottom"`: its list items share the row, each target at least 44 px high;
  the shell is then exactly the viewport's height and the page scrolls in the main landmark, never under the bar).
  The menu has a head (`navHead`, the app's badge) and a foot (`navFoot`, the user), and with `navClosed` set a closed state
  that a toggle in its head switches: closed to its icons beside the page (`--t-shell-nav-closed-width`), a link with an
  icon (`.t-nav-icon`) shows only it, its `.t-nav-label` visually hidden but still its name, a link without one keeps its
  label, a group's heading (`.t-nav-heading`) is visually hidden too; below 40rem the closed side menu is only its head, a
  drawer that opens over the page's top. Its open width is `--t-shell-nav-width`. Below 40rem the header's `actions` (an
  app's own search) take a line of their own and shrink to the screen, so the page is never wider than the screen.
-->
<script lang="ts">
  import { Button, getMessages } from '@clorat/tarol-design';
  import type { Snippet } from 'svelte';

  interface Props {
    /** The app's name in the header. */
    title: string;
    /** The navigation's accessible name (the app's own text); the nav is rendered when `nav` is set. */
    navLabel?: string | undefined;
    /** Navigation links (a `<ul>` of links, or links). */
    nav?: Snippet | undefined;
    /** Where the navigation goes below 40rem: stacked above the page (`side`, default) or a bar at the bottom (`bottom`). */
    navPosition?: 'side' | 'bottom' | undefined;
    /** Header actions (user menu, sign-out). */
    actions?: Snippet | undefined;
    /** The menu's head, above its entries (the app's badge); `closed` is the menu's state. */
    navHead?: Snippet<[closed: boolean]> | undefined;
    /** The menu's foot, at its bottom (the user, sign-out); `closed` is the menu's state. */
    navFoot?: Snippet<[closed: boolean]> | undefined;
    /**
     * The menu closed to its icons (bindable). Set it, `true` or `false`, to offer the closed state: a toggle at the menu's
     * head switches it. Default: none, the menu is always open and has no toggle.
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
  const closed = $derived(navClosed === true);
</script>

<a class="t-skip" href="#t-main">{t('ui.skip')}</a>
<div class="t-shell" data-nav={nav ? navPosition : undefined} data-closed={nav && closed ? '' : undefined}>
  <header class="t-shell-header">
    <span class="t-shell-title">{title}</span>
    {#if actions}<div class="t-shell-actions">{@render actions()}</div>{/if}
  </header>
  {#if nav}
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
  <main id="t-main" class="t-shell-main" tabindex={nav && navPosition === 'bottom' ? 0 : -1}>{@render children()}</main>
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
    page (aria-current) on a muted background with an accent bar, a hover background and a focus ring; no underline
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
  .t-shell-nav :global(a[aria-current='page']) {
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
  @media (max-width: 40rem) {
    .t-shell-header {
      flex-wrap: wrap;
    }
    .t-shell-actions {
      flex: 1 1 100%;
      min-inline-size: 0;
    }
    .t-shell-actions :global(input) {
      min-inline-size: 0;
      inline-size: 100%;
    }
    .t-shell[data-nav],
    .t-shell[data-nav][data-closed] {
      grid-template-columns: 1fr;
    }
    .t-shell-nav {
      border-inline-end: 0;
      border-bottom: 1px solid var(--t-color-border);
    }
    .t-shell[data-nav='side'][data-closed] .t-shell-nav-head {
      flex-direction: row;
    }
    .t-shell[data-nav='side'][data-closed] .t-shell-nav-body,
    .t-shell[data-nav='side'][data-closed] .t-shell-nav-foot {
      display: none;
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
    .t-shell[data-nav='bottom'] .t-shell-nav :global(a[aria-current='page']) {
      box-shadow: inset 0 3px 0 var(--t-color-accent);
    }
  }
</style>
