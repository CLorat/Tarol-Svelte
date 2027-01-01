<!--
  @component
  A text input for a code that is typed or scanned. Typing always works, and so does a hardware scanner in keyboard mode
  (Zebra DataWedge, a USB or Bluetooth scanner): it types the code and ends it with Enter, which here moves to the next
  field instead of sending the form half filled. "Scan" opens the camera in a dialog and fills the field with the first code
  it sees. The button is offered only where the browser has `BarcodeDetector` for one of `formats` and a camera, and by
  default only on a touch device (`camera` overrides that), so on Windows and Linux desktops the field is typed only.
-->
<script module lang="ts">
  /** A barcode as `BarcodeDetector.detect` answers it. */
  interface Detected {
    readonly rawValue: string;
  }
  interface Detector {
    detect(source: HTMLVideoElement): Promise<readonly Detected[]>;
  }
  interface DetectorClass {
    new (options?: { formats?: string[] }): Detector;
    getSupportedFormats(): Promise<string[]>;
  }

  /**
   * The formats this browser can scan, of the wanted ones (all it has when `wanted` is empty): an empty list when it has no
   * `BarcodeDetector` or no camera access, so "Scan" is not offered.
   */
  async function scannable(wanted: readonly string[]): Promise<string[]> {
    const D = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
    const media = navigator.mediaDevices as MediaDevices | undefined; // undefined outside a secure context
    if (!D || typeof media?.getUserMedia !== 'function') return [];
    try {
      const has = await D.getSupportedFormats();
      return wanted.length === 0 ? has : wanted.filter((f) => has.includes(f));
    } catch {
      return [];
    }
  }
</script>

<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import Button from './Button.svelte';
  import Dialog from './Dialog.svelte';
  import Field from './Field.svelte';
  import { getMessages } from './messages.js';

  interface Props extends Omit<HTMLInputAttributes, 'value' | 'type'> {
    /** The visible label (the app's own, already translated text); also names the camera dialog. */
    label: string;
    /** Hides the label visually (a card whose heading is the question); it stays the input's and the dialog's name. */
    labelHidden?: boolean | undefined;
    /** The code (bindable). */
    value?: string | null | undefined;
    /** The barcode formats the camera looks for (`qr_code`, `ean_13`, the Barcode Detection API's names); empty: every one. */
    formats?: readonly string[] | undefined;
    /** Help text under the input. */
    hint?: string | undefined;
    /** The error text, already translated. */
    error?: string | undefined;
    /** Marks the field as required. */
    required?: boolean | undefined;
    /** Offers "Scan" where the browser can scan. Default: on a touch device (`pointer: coarse`). */
    camera?: boolean | undefined;
    /**
     * Called with the code when an entry is complete (the field is filled already): the camera read it, or Enter ended it,
     * a keyboard scanner's or a typed one. After Enter moved the focus, so the callback may move it elsewhere.
     */
    onscan?: ((code: string) => void) | undefined;
  }

  let {
    label,
    labelHidden = false,
    value = $bindable(''),
    formats = [],
    hint,
    error,
    required = false,
    camera,
    onscan,
    disabled,
    ...rest
  }: Props = $props();
  const t = getMessages();
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  let usable = $state<string[]>([]);
  $effect(() => {
    const wanted = [...formats];
    let live = true;
    void scannable(wanted).then((f) => {
      if (live) usable = f;
    });
    return () => {
      live = false;
    };
  });
  const offered = $derived((camera ?? touch) && usable.length > 0);

  let open = $state(false);
  let failed = $state(false);
  let video = $state<HTMLVideoElement>();

  // while the dialog is open: the back camera's stream in the video, a frame looked at every 200 ms; everything stops when
  // the dialog closes or the field goes away
  $effect(() => {
    const v = video;
    if (!open || !v) return;
    const D = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    const run = { live: true };
    failed = false;
    void (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!run.live || !D) {
          for (const track of s.getTracks()) track.stop();
          return;
        }
        stream = s;
        v.srcObject = s;
        // not awaited: play() waits for the first frame, and a frame not ready yet is only a detect() that fails
        v.play().catch(() => undefined);
        const detector = new D({ formats: usable });
        let busy = false;
        timer = setInterval(() => {
          if (busy || !run.live) return;
          busy = true;
          detector
            .detect(v)
            .then((codes) => {
              const code = codes[0]?.rawValue;
              if (run.live && code) found(code);
            })
            .catch(() => undefined)
            .finally(() => {
              busy = false;
            });
        }, 200);
      } catch {
        if (run.live) failed = true; // no permission, no camera, or it is in use
      }
    })();
    return () => {
      run.live = false;
      clearInterval(timer);
      for (const track of stream?.getTracks() ?? []) track.stop();
      v.srcObject = null;
    };
  });

  function found(code: string): void {
    value = code;
    open = false;
    onscan?.(code);
  }

  // a scanner in keyboard mode ends its code with Enter: go on to the next field rather than send the form
  function keydown(e: KeyboardEvent & { currentTarget: HTMLInputElement }): void {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    const input = e.currentTarget;
    const next = [...(input.form?.elements ?? [])].find(
      (el, i, all) =>
        i > all.indexOf(input) &&
        el instanceof HTMLElement &&
        el.tabIndex >= 0 &&
        !(el as HTMLInputElement).disabled &&
        (el as HTMLInputElement).type !== 'hidden',
    );
    if (next instanceof HTMLElement) next.focus();
    else input.blur();
    if (input.value !== '') onscan?.(input.value);
  }
</script>

<div class={['t-scan-field', { 't-scan-unlabelled': labelHidden }]}>
  <Field {label} {hint} {error} {required}>
    {#snippet control(c)}
      <div class="t-scan">
        <input
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          {...rest}
          {...c}
          type="text"
          {required}
          {disabled}
          class="t-input"
          bind:value
          onkeydown={keydown}
        />
        {#if offered}
          <Button
            variant="secondary"
            {disabled}
            onclick={() => {
              open = true;
            }}
          >
            {t('ui.scan')}
          </Button>
        {/if}
      </div>
    {/snippet}
  </Field>
</div>
{#if offered}
  <Dialog bind:open title={label} closeOnBackdrop>
    <!-- the camera's picture: no audio, no controls; the status below says what to do -->
    <video bind:this={video} class="t-scan-video" muted playsinline></video>
    <p class="t-scan-status" role="status">{failed ? t('ui.scanFailed') : t('ui.scanning')}</p>
    {#snippet footer()}
      <Button
        variant="secondary"
        onclick={() => {
          open = false;
        }}
      >
        {t('ui.cancel')}
      </Button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .t-scan-field {
    display: contents;
  }
  /* visually hidden, as VisuallyHidden does; `Field` keeps it as the input's name */
  .t-scan-unlabelled :global(label) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .t-scan {
    display: flex;
    gap: var(--t-space-2);
  }
  .t-input {
    flex: 1;
    min-width: 0;
    min-height: var(--t-control-height);
    padding: 0 var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    font: inherit;
  }
  .t-input[aria-invalid='true'] {
    border-color: var(--t-color-danger);
  }
  .t-scan-video {
    display: block;
    inline-size: min(100%, 28rem);
    aspect-ratio: 4 / 3;
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg-muted);
    object-fit: cover;
  }
  .t-scan-status {
    margin: var(--t-space-2) 0 0;
    font-size: var(--t-text-sm);
    color: var(--t-color-fg-muted);
  }
</style>
