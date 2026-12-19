<!--
  @component
  A photo member of a `changeForm(...)` (Tarol-Net `[File] FileRef`), bound by its field path (`photo`): take a picture
  with the camera or pick one, see it before sending, and see the stored photo through a signed link (`current`, e.g.
  `() => api.files.bikePhoto({ bike })`). The generated rules check the file before it is sent (`File.TooLarge` with the
  size in words, `File.TypeNotAllowed`, `File.Empty`); the server's refusals land here by the same path.
-->
<script lang="ts">
  import type { FileLink, Result } from '@clorat/tarol-client';
  import { getMessages, PhotoInput } from '@clorat/tarol-design';
  import { at, type Form, type Rule } from '@clorat/tarol-svelte';
  import { setAt } from './paths.js';

  interface Props {
    /** The form from `changeForm(...)`. */
    form: Form<object, unknown>;
    /** The file member's field path (its JSON name). */
    path: string;
    /** The visible label (the app's own text). */
    label: string;
    /** The member's generated rules (`rules.registerBike.photo`): the accepted types and the size bound come from them. */
    rules?: readonly Rule[] | undefined;
    /** Help text. */
    hint?: string | undefined;
    /** Marks the field as required (the generated `Required` rule marks it too). */
    required?: boolean | undefined;
    /**
     * The photo stored already: a URL, or a call that signs a link to it (a generated `api.files.<view>(…)`). A view
     * without a photo (404 `File.NotFound`) shows the empty preview.
     */
    current?: string | (() => Promise<Result<FileLink>>) | undefined;
    /** Scales a larger image down to this many pixels on its longer side before sending, as a JPEG. */
    maxSide?: number | undefined;
    /** Shows "Take photo"; default on a touch device. */
    camera?: boolean | undefined;
  }

  let { form, path, label, rules = [], hint, required, current, maxSide, camera }: Props = $props();
  const t = getMessages();
  const code = $derived(form.error(path));
  const rule = $derived(rules.find((r) => r.code === code));
  const error = $derived(
    code === undefined
      ? undefined
      : t(code, { min: rule?.min, max: rule?.max === undefined ? undefined : size(rule.max) }),
  );
  const accept = $derived(rules.find((r) => r.rule === 'FileType')?.types);
  const isRequired = $derived(required ?? rules.some((r) => r.rule === 'Required'));
  $effect(() => form.register(path));

  // the stored photo: a signed link, asked for again when `current` changes (a link lives a few minutes; an image the
  // browser loaded stays shown)
  let link = $state<string | undefined>();
  $effect(() => {
    const source = current;
    let live = true;
    if (typeof source !== 'function') link = source;
    else
      void source().then((r) => {
        if (live) link = r.ok ? r.value.url : undefined;
      });
    return () => {
      live = false;
    };
  });

  /** Bytes in words, as the message shows the bound: 4 MB, 512 KB. */
  function size(bytes: number): string {
    const [n, unit] =
      bytes >= 1 << 20 ? [bytes / (1 << 20), 'MB'] : bytes >= 1 << 10 ? [bytes / (1 << 10), 'KB'] : [bytes, 'B'];
    return `${String(Math.round(n * 10) / 10)} ${unit}`;
  }
</script>

<div class="t-form-field">
  <PhotoInput
    {label}
    {hint}
    {error}
    {maxSide}
    {camera}
    required={isRequired}
    current={link}
    {...accept ? { accept } : {}}
    bind:value={
      () => {
        const value = at(form.values, path);
        return value instanceof Blob ? value : null;
      },
      (v) => {
        setAt(form.values, path, v);
      }
    }
    onchange={() => {
      form.touch(path);
    }}
  />
</div>
