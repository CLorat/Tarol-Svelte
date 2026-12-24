<!--
  @component
  Takes or picks one photo: a preview, "Take photo" (the camera, on a touch device), "Choose photo" (the file picker),
  and "Remove" for a photo chosen here. `value` is the chosen file (`null` until one is chosen); `current` is the URL of
  the photo stored already (a signed link), shown while nothing new is chosen. An optional field with a stored photo says
  that it is kept (an edit sends no file then); "Remove" takes back a photo chosen here and shows the stored one again. With `maxSide` a larger image is scaled
  down in the browser and sent as a JPEG, so a 12-megapixel camera photo does not hit the server's size limit.
-->
<script lang="ts">
  import Button from './Button.svelte';
  import { getMessages } from './messages.js';

  interface Props {
    /** The visible label (the app's own, already translated text); also the preview's alternative text. */
    label: string;
    /** Help text under the buttons. */
    hint?: string | undefined;
    /** The error text (already translated); shown and announced when set. */
    error?: string | undefined;
    /** Marks the field as required; a required photo has no "Remove". */
    required?: boolean | undefined;
    /** The chosen photo, `null` while none is chosen. */
    value?: Blob | null;
    /** The URL of the photo stored already, shown until another one is chosen; an optional field keeps it then. */
    current?: string | undefined;
    /** The content types the picker offers. Default JPEG, PNG and WebP. */
    accept?: readonly string[] | undefined;
    /** Shows "Take photo". Default: on a touch device (`pointer: coarse`), where the camera opens directly. */
    camera?: boolean | undefined;
    /** Scales an image larger than this many pixels on its longer side down to it, as a JPEG (quality 0.85). */
    maxSide?: number | undefined;
    /** Shows the preview only once there is a photo, without the empty box (a list of photos on a phone). */
    compact?: boolean | undefined;
    /** Disables the buttons. */
    disabled?: boolean | undefined;
    /** Called after a photo was chosen or removed, with the new value (e.g. to touch the form field). */
    onchange?: ((value: Blob | null) => void) | undefined;
  }

  let {
    label,
    hint,
    error,
    required = false,
    value = $bindable(null),
    current,
    accept = ['image/jpeg', 'image/png', 'image/webp'],
    camera,
    maxSide,
    compact = false,
    disabled = false,
    onchange,
  }: Props = $props();
  const t = getMessages();
  const id = $props.id();
  let pick: HTMLInputElement | undefined = $state();
  let shoot: HTMLInputElement | undefined = $state();
  let working = $state(false);
  // the camera only where it opens directly; a desktop browser ignores `capture` and would show the picker twice
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const withCamera = $derived(camera ?? touch);
  // an optional photo stored already stays when nothing new is chosen (the edit sends no file); a required one is sent anew
  const kept = $derived(current !== undefined && !value && !required);
  const describedBy = $derived(
    [kept ? `${id}-kept` : '', hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') ||
      undefined,
  );
  // the chosen photo's preview: an object URL, released when the value changes or the field goes away
  const preview = $derived(value ? URL.createObjectURL(value) : undefined);
  $effect(() => {
    const url = preview;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  });
  const src = $derived(preview ?? current);

  async function chosen(input: HTMLInputElement | undefined) {
    const file = input?.files?.[0];
    if (!input || !file) return;
    input.value = ''; // the same file again is a change too
    working = true;
    try {
      value = maxSide ? await shrink(file, maxSide) : file;
    } finally {
      working = false;
    }
    onchange?.(value);
  }

  function remove() {
    value = null;
    onchange?.(null);
  }

  /** The image scaled to `side` pixels on its longer side, as a JPEG; the file itself when it is smaller or no image. */
  async function shrink(file: File, side: number): Promise<Blob> {
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file); // the photo's EXIF orientation applied
    } catch {
      return file; // not an image the browser decodes (e.g. HEIC): the rules and the server decide
    }
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    if (scale === 1) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.85);
    });
    return blob ?? file;
  }
</script>

<fieldset class="t-photo" {disabled}>
  <legend>
    {label}{#if required}<span class="t-required">&nbsp;({t('ui.required')})</span>{/if}
  </legend>
  {#if !compact || src}
    <div class="t-photo-preview">
      {#if src}
        <img {src} alt={label} />
      {:else}
        <span>{t('ui.photoNone')}</span>
      {/if}
    </div>
  {/if}
  <div class="t-photo-actions">
    {#if withCamera}
      <Button
        variant="secondary"
        loading={working}
        aria-describedby={describedBy}
        aria-invalid={error ? 'true' : undefined}
        onclick={() => shoot?.click()}
      >
        {t('ui.takePhoto')}
      </Button>
    {/if}
    <Button
      variant="secondary"
      loading={working}
      aria-describedby={describedBy}
      aria-invalid={error ? 'true' : undefined}
      onclick={() => pick?.click()}
    >
      {t('ui.choosePhoto')}
    </Button>
    {#if value && !required}
      <Button variant="ghost" onclick={remove}>{t('ui.removePhoto')}</Button>
    {/if}
  </div>
  <!-- the file inputs stay out of the tab order: the buttons open them -->
  <input
    bind:this={shoot}
    class="t-photo-file"
    type="file"
    accept={accept.join(',')}
    capture="environment"
    tabindex="-1"
    aria-hidden="true"
    onchange={() => chosen(shoot)}
  />
  <input
    bind:this={pick}
    class="t-photo-file"
    type="file"
    accept={accept.join(',')}
    tabindex="-1"
    aria-hidden="true"
    onchange={() => chosen(pick)}
  />
  {#if kept}<p id="{id}-kept" class="t-hint">{t('ui.photoKept')}</p>{/if}
  {#if hint}<p id="{id}-hint" class="t-hint">{hint}</p>{/if}
  {#if error}<p id="{id}-error" class="t-error">{error}</p>{/if}
</fieldset>

<style>
  .t-photo {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-2);
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
    font-size: var(--t-text-sm);
  }
  legend {
    padding: 0;
    margin-bottom: var(--t-space-1);
    font-weight: var(--t-weight-medium);
  }
  .t-required {
    font-weight: normal;
    color: var(--t-color-fg-muted);
  }
  /* a fixed box: choosing a photo does not shift the layout */
  .t-photo-preview {
    display: flex;
    align-items: center;
    justify-content: center;
    width: min(100%, 16rem);
    aspect-ratio: 4 / 3;
    border: 1px dashed var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg-subtle);
    color: var(--t-color-fg-muted);
    overflow: hidden;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  .t-photo-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--t-space-2);
  }
  .t-photo-file {
    display: none;
  }
  .t-hint,
  .t-error {
    margin: 0;
    font-size: var(--t-text-xs);
  }
  .t-hint {
    color: var(--t-color-fg-muted);
  }
  .t-error {
    color: var(--t-color-danger);
  }
</style>
