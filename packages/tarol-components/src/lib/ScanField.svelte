<!--
  @component
  A text member of a `changeForm(...)` that is typed or scanned (Tarol-Language `scan`, D-68), bound by its field path:
  `ScanInput` with the form's value, rules and errors. A scanner in keyboard mode (Zebra DataWedge) types into it and its
  Enter moves on to the next field; "Scan" reads the code with the camera where the browser can (Android Chrome and Edge),
  only the formats the model names (`formats`). The value is checked like a text field's, here and on the server.
-->
<script lang="ts">
  import { getMessages, ScanInput } from '@clorat/tarol-design';
  import { at, type Form, type Rule } from '@clorat/tarol-svelte';
  import FieldConflict from './FieldConflict.svelte';
  import { setAt } from './paths.js';

  interface Props {
    /** The form from `changeForm(...)`. */
    form: Form<object, unknown>;
    /** The member's field path (its JSON name). */
    path: string;
    /** The visible label (the app's own text). */
    label: string;
    /** The barcode formats the camera looks for (the manifest's `scans`); empty: every format. */
    formats?: readonly string[] | undefined;
    /** The member's generated rules: their bounds fill the message. */
    rules?: readonly Rule[] | undefined;
    /** Help text. */
    hint?: string | undefined;
    /** Marks the field as required (the generated `Required` rule marks it too). */
    required?: boolean | undefined;
    /** Offers "Scan" where the browser can scan; default on a touch device. */
    camera?: boolean | undefined;
  }

  let { form, path, label, formats = [], rules = [], hint, required, camera }: Props = $props();
  const t = getMessages();
  const code = $derived(form.error(path));
  const rule = $derived(rules.find((r) => r.code === code));
  const error = $derived(code === undefined ? undefined : t(code, { min: rule?.min, max: rule?.max }));
  const isRequired = $derived(required ?? rules.some((r) => r.rule === 'Required'));
  $effect(() => form.register(path));
</script>

<div class="t-form-field">
  <ScanInput
    {label}
    {hint}
    {error}
    required={isRequired}
    {formats}
    {camera}
    bind:value={
      () => (at(form.values, path) as string | null) ?? '',
      (v) => {
        setAt(form.values, path, v);
        // checked while typing once it shows an error, as a text field is (the error goes before the blur)
        if (code !== undefined) form.touch(path);
      }
    }
    onblur={() => {
      form.touch(path);
    }}
    onscan={() => {
      form.touch(path);
    }}
  />
  <FieldConflict {form} {path} text={(theirs: string | null) => theirs ?? ''} />
</div>
