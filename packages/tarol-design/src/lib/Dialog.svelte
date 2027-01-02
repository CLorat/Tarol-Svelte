<!--
  @component
  A modal dialog on the native `<dialog>`: the browser traps focus, makes the page inert and closes it on Escape. It starts at
  the body's first input, of radio buttons at the chosen one (`autofocus` on another element wins; without an input, or with
  one only further down than the window, the browser says where). Focus returns to the element that opened it. A click
  beside it does nothing, so that none loses what was typed; `closeOnBackdrop` lets it close, for a dialog that only shows
  something. Before Escape, the cross or a click beside it closes it, it asks what is in it by a `t-leave` event: a form of
  tarol-components with something unsaved asks the person first. It is 32rem wide at most, or `--t-dialog-width`.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { getMessages } from './messages.js';

  interface Props {
    /** Open state (bindable). */
    open?: boolean | undefined;
    /** The heading, the dialog's accessible name. */
    title: string;
    /** The id of the text in the body that says what it is about: read out with the title when it opens. */
    describedby?: string | undefined;
    /** Escape and the cross close it. Default `true`; with `false` only the app's own buttons do. */
    dismissible?: boolean | undefined;
    /** A click beside it closes it too. Default `false`: what was typed would be gone. Nothing without `dismissible`. */
    closeOnBackdrop?: boolean | undefined;
    /** The body. */
    children: Snippet;
    /** Actions at the bottom (buttons). */
    footer?: Snippet | undefined;
    /** Called after it closed, however it closed; not when it was opened again at once. */
    onclose?: (() => void) | undefined;
  }

  let {
    open = $bindable(false),
    title,
    describedby,
    dismissible = true,
    closeOnBackdrop = false,
    children,
    footer,
    onclose,
  }: Props = $props();
  const t = getMessages();
  const id = $props.id();
  let dialog = $state<HTMLDialogElement>();
  let opener: HTMLElement | null | undefined;
  /** The press began beside it. A text that is marked with the mouse often ends there, and that is a click on the dialog too. */
  let beside = false;

  $effect(() => {
    const d = dialog;
    if (!d) return;
    if (open && !d.open) {
      opener = d.ownerDocument.activeElement as HTMLElement | null; // the window the dialog is in (Undock)
      d.showModal();
      // the browser starts at the button that closes it; whoever came to type starts at the first input, of radio buttons at
      // the chosen one, as Tab does
      const start = d.querySelector<HTMLElement>(
        '.t-dialog-body :is(input, select, textarea):not(:disabled, [type=hidden], [tabindex="-1"], [role=radiogroup]:has(:checked) :not(:checked))',
      );
      // not at one further down: the heading and the text would be out of sight before anybody read them
      const bottom = (e: Element): number => e.getBoundingClientRect().bottom;
      if (start && !d.querySelector('[autofocus]') && bottom(start) <= bottom(d)) start.focus();
    } else if (!open && d.open) d.close();
  });

  /** Says at once that it is closed: whoever opens it again before the browser says so gets it. */
  function shut(): void {
    open = false;
    dialog?.close();
  }
  /**
   * Somebody wants to close it. What is in it may keep it (`preventDefault`), to ask whether what was typed may go; then that
   * calls `detail`, which closes it.
   */
  function leave(): void {
    if (dialog?.dispatchEvent(new CustomEvent('t-leave', { bubbles: true, cancelable: true, detail: shut }))) shut();
  }
  /** What had the focus when the browser closed it without letting anybody keep it. */
  let forced: HTMLElement | undefined;
  function closed(): void {
    if (dialog?.open) return; // the browser says it a moment late: opened again meanwhile, this is about the time before
    const at = forced;
    forced = undefined;
    if (dialog && at && open) {
      dialog.showModal();
      at.focus();
      if (dismissible) leave();
      return;
    }
    open = false;
    // the browser gave the focus back when it closed. Whoever has gone on by now is not taken back
    if (!dialog?.ownerDocument.querySelector(':focus')) opener?.focus();
    onclose?.();
  }
</script>

<dialog
  bind:this={dialog}
  class="t-dialog"
  aria-labelledby="{id}-title"
  aria-describedby={describedby}
  onclose={closed}
  oncancel={(e) => {
    if (e.target !== dialog) return; // a file dialog that was closed says it too
    // a second Escape without a click or a key between can't be stopped: it is opened again, and then asks
    if (!e.cancelable) forced = (dialog.ownerDocument.activeElement ?? undefined) as HTMLElement | undefined;
    e.preventDefault();
    if (e.cancelable && dismissible) leave();
  }}
  onpointerdown={(e) => {
    beside = e.target === dialog;
  }}
  onclick={(e) => {
    if (closeOnBackdrop && dismissible && beside && e.target === dialog) leave();
  }}
>
  <div class="t-dialog-panel">
    <header>
      <h2 id="{id}-title">{title}</h2>
      {#if dismissible}
        <button type="button" class="t-dialog-close" aria-label={t('ui.close')} onclick={leave}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.75" />
          </svg>
        </button>
      {/if}
    </header>
    <div class="t-dialog-body">{@render children()}</div>
    {#if footer}<footer>{@render footer()}</footer>{/if}
  </div>
</dialog>

<style>
  .t-dialog {
    max-width: min(var(--t-dialog-width, 32rem), 100vw - 2rem);
    width: 100%;
    padding: 0;
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-3);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    box-shadow: var(--t-shadow-3);
  }
  .t-dialog::backdrop {
    background: var(--t-color-backdrop);
  }
  .t-dialog-panel {
    padding: var(--t-space-6);
    display: flex;
    flex-direction: column;
    gap: var(--t-space-4);
  }
  header {
    display: flex;
    align-items: start;
    justify-content: space-between;
    gap: var(--t-space-4);
  }
  h2 {
    margin: 0;
    font-size: var(--t-text-lg);
    overflow-wrap: anywhere;
  }
  .t-dialog-close {
    display: inline-flex;
    padding: var(--t-space-1);
    border: 0;
    border-radius: var(--t-radius-1);
    background: transparent;
    color: var(--t-color-fg-muted);
    cursor: pointer;
  }
  footer {
    display: flex;
    justify-content: end;
    gap: var(--t-space-2);
  }
</style>
