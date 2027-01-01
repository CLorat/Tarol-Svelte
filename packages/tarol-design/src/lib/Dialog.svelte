<!--
  @component
  A modal dialog on the native `<dialog>`: the browser traps focus, makes the page inert and closes it on Escape. It starts at
  the body's first input, of radio buttons at the chosen one (`autofocus` on another element wins; without an input, or with
  one only further down than the window, the browser says where). Focus returns to the element that opened it. A click
  on the backdrop closes it unless `dismissible` is false. It is 32rem wide at most, or `--t-dialog-width`.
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
    /** Backdrop click and Escape close it. Default `true`. */
    dismissible?: boolean | undefined;
    /** The body. */
    children: Snippet;
    /** Actions at the bottom (buttons). */
    footer?: Snippet | undefined;
    /** Called after it closed, however it closed; not when it was opened again at once. */
    onclose?: (() => void) | undefined;
  }

  let { open = $bindable(false), title, describedby, dismissible = true, children, footer, onclose }: Props = $props();
  const t = getMessages();
  const id = $props.id();
  let dialog = $state<HTMLDialogElement>();
  let opener: HTMLElement | null | undefined;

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

  function closed(): void {
    if (dialog?.open) return; // the browser says it a moment late: opened again meanwhile, this is about the time before
    open = false;
    opener?.focus();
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
    if (!dismissible) e.preventDefault();
  }}
  onclick={(e) => {
    if (dismissible && e.target === dialog) dialog.close();
  }}
>
  <div class="t-dialog-panel">
    <header>
      <h2 id="{id}-title">{title}</h2>
      {#if dismissible}
        <button type="button" class="t-dialog-close" aria-label={t('ui.close')} onclick={() => dialog?.close()}>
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
