<!--
  @component
  A part of a page that can stand in a browser window of its own, e.g. on a second screen. Set `undocked` in a click
  handler (a browser opens a window only for a click): the part is drawn there with the app's styles, theme, texts, contexts
  and state; closing the window, or setting `undocked` to false, brings it back. The app's page must stay open: leaving or
  reloading it closes the window (tarol-components' `PageWindows` keeps a page that is left while a part of it is out). The part is created anew in the other window, so keep state that must survive outside it.
  A link followed there opens in the app's window. Needs a ThemeRoot (texts, theme), or `away` and `onblocked`.
-->
<script module lang="ts">
  /** What the text in the part's place can do (the `away` snippet of Undock). */
  export interface UndockActions {
    /** Brings the other window to the front. */
    show(): void;
    /** Closes the other window; the part comes back. */
    dock(): void;
  }
</script>

<script lang="ts">
  import { getAllContexts, mount, onDestroy, tick, unmount, untrack, type Snippet } from 'svelte';
  import Button from './Button.svelte';
  import { getMessages } from './messages.js';
  import { copyAttributes, copyStyles, followLink } from './other-window.js';
  import UndockedPart from './UndockedPart.svelte';

  interface Props {
    /** The window's title (already translated). */
    title: string;
    /** Whether the part is in its own window (bindable). Set it to true in a click handler. Default false. */
    undocked?: boolean | undefined;
    /** The window's width in pixels when it opens. Default 960. */
    width?: number | undefined;
    /** The window's height in pixels when it opens. Default 720. */
    height?: number | undefined;
    /** The part; receives whether it is drawn in its own window. */
    children: Snippet<[boolean]>;
    /** What stands in the part's place meanwhile. Default: a text with "Show it" and "Bring it back". */
    away?: Snippet<[UndockActions]> | undefined;
    /** Called when the browser blocked the window (`undocked` is false again). Default: a text above the part says so. */
    onblocked?: (() => void) | undefined;
  }

  let { title, undocked = $bindable(false), width = 960, height = 720, children, away, onblocked }: Props = $props();
  const t = getMessages();
  const context = getAllContexts();
  let place = $state<HTMLDivElement>();
  let other = $state.raw<Window>();
  let blocked = $state(false);
  let part: Record<string, unknown> | undefined;
  let opener: Element | null = null;
  let stops: (() => void)[] = [];

  const actions: UndockActions = { show, dock };

  /** Brings the part's window to the front, e.g. from a list of the open windows elsewhere on the page (bind:this). */
  export function show(): void {
    other?.focus();
  }

  /** Tells what is around the part that it went out or came back: PageWindows keeps the page for it. */
  function tell(out: boolean): void {
    place?.dispatchEvent(new CustomEvent('t-undock', { bubbles: true, detail: out }));
  }

  $effect(() => {
    if (undocked) void untrack(open);
    else untrack(dock);
  });
  $effect(() => {
    if (other) other.document.title = title;
  });
  onDestroy(dock);

  async function open(): Promise<void> {
    if (other) return;
    // the window the part is in: it may be another part's own, and only the one that was clicked in may open one
    const here = place?.ownerDocument ?? document;
    const w = (here.defaultView ?? window).open('', '', `popup,width=${String(width)},height=${String(height)}`);
    blocked = !w;
    if (!w) {
      undocked = false;
      onblocked?.();
      return;
    }
    // an empty window is in quirks mode, and nothing but writing gives it a doctype
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- the only way to a standards-mode document here
    w.document.write('<!doctype html><title></title><body>');
    w.document.close();
    opener = here.activeElement;
    other = w;
    tell(true);
    const styles = copyStyles(w.document);
    stops = [styles.stop];
    w.document.addEventListener('click', (e) => {
      if (place) followLink(e, place);
    });
    w.addEventListener('pagehide', dock);
    // the part leaves this window before it is drawn in the other one, where it finds the styles it measures itself by
    await Promise.all([tick(), styles.ready]);
    if (other !== w) return;
    const root = place?.closest('.t-root');
    part = mount(UndockedPart, { target: w.document.body, props: { children, themed: !!root }, context });
    const drawn = w.document.body.firstElementChild;
    stops.push(
      copyAttributes([
        [document.documentElement, w.document.documentElement],
        ...(root && drawn ? [[root, drawn] as const] : []),
      ]),
    );
  }

  function dock(): void {
    const w = other;
    if (!w) return;
    other = undefined;
    undocked = false;
    tell(false);
    stops.forEach((stop) => {
      stop();
    });
    if (part) void unmount(part);
    part = undefined;
    w.removeEventListener('pagehide', dock);
    w.close();
    // "Bring it back" is gone now: its focus goes to what opened the window, or into the part. Focus elsewhere stays there
    const back = opener;
    if (!place?.contains(place.ownerDocument.activeElement)) return;
    void tick().then(() => {
      const first = 'button, a[href], input, select, textarea, [tabindex]';
      (back?.isConnected ? (back as HTMLElement) : place?.querySelector<HTMLElement>(first))?.focus();
    });
  }
</script>

<svelte:window onpagehide={dock} />

<div class="t-undock" bind:this={place}>
  {#if other}
    {#if away}
      {@render away(actions)}
    {:else}
      <div class="t-undock-away">
        <p>{t('ui.undocked')}</p>
        <Button
          variant="secondary"
          onclick={() => {
            actions.show();
          }}
        >
          {t('ui.undockShow')}
        </Button>
        <Button
          variant="secondary"
          onclick={() => {
            dock();
          }}
        >
          {t('ui.dock')}
        </Button>
      </div>
    {/if}
  {:else}
    {#if blocked && !onblocked}<p class="t-undock-blocked" role="alert">{t('ui.undockBlocked')}</p>{/if}
    {@render children(false)}
  {/if}
</div>

<style>
  .t-undock {
    display: contents;
  }
  .t-undock-away {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--t-space-2);
    padding: var(--t-space-4);
    border: 1px dashed var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    color: var(--t-color-fg-muted);
  }
  p {
    margin: 0;
  }
  .t-undock-away p {
    margin-inline-end: auto;
  }
  .t-undock-blocked {
    padding: var(--t-space-2) 0;
    color: var(--t-color-danger);
    font-size: var(--t-text-sm);
  }
</style>
