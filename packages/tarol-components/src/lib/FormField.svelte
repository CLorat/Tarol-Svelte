<!--
  @component
  One field of a `changeForm(...)`, bound by its backend field path (`reserve`, `lines[1].quantity`). The error shown is
  the client rule's or the server's code, as a message from the catalogue with the bounds of the server's detail
  (`errorDetails`, `1..1000000`), else of the client rule. A select that is not `required` can go back to nothing. When the
  form has the option `from`, a value that changes on the server while the user edits the field shows a polite notice with
  "Use the new value" / "Keep mine"; the input and the focus stay as they are.
-->
<script lang="ts">
  import {
    Button,
    Checkbox,
    DateField,
    getMessages,
    NumberField,
    RadioGroup,
    Select,
    TextField,
  } from '@clorat/tarol-design';
  import { at, type Form, type Rule } from '@clorat/tarol-svelte';
  import { setAt } from './paths.js';

  interface Props {
    /** The form from `changeForm(...)`. */
    form: Form<object, unknown>;
    /** The backend field path. */
    path: string;
    /** The visible label (the app's own text). */
    label: string;
    /**
     * `text` (default), `number`, `email`, `password`, `tel`, `url`; `checkbox` (a boolean member, e.g. a consent);
     * `select` or `radio` (one of `options`, `null` until chosen); `date` (`YYYY-MM-DD`) or `time` (`HH:mm`), `null` when
     * empty; `datetime` (an ISO 8601 instant, edited in local time, `null` when empty); `textarea` (a long text). A select,
     * a radio group and a box are touched on the change.
     */
    type?:
      | 'text'
      | 'number'
      | 'email'
      | 'password'
      | 'tel'
      | 'url'
      | 'checkbox'
      | 'select'
      | 'radio'
      | 'date'
      | 'time'
      | 'datetime'
      | 'textarea'
      | undefined;
    /** The choices of a `select` or `radio` field: the backend's value (an enum member) and its text. */
    options?:
      readonly { readonly value: string; readonly label: string; readonly hint?: string | undefined }[] | undefined;
    /** The empty first entry of a `select` (e.g. "Choose …"); it can be chosen again (`null`) unless the field is `required`. */
    placeholder?: string | undefined;
    /** The field's rules: their bounds fill the message (`Enter between {min} and {max} characters.`). */
    rules?: readonly Rule[] | undefined;
    /** Help text. */
    hint?: string | undefined;
    /** Marks the field as required. */
    required?: boolean | undefined;
  }

  let {
    form,
    path,
    label,
    type = 'text',
    rules = [],
    hint,
    required = false,
    options = [],
    placeholder,
  }: Props = $props();
  const t = getMessages();
  const code = $derived(form.error(path));
  const rule = $derived(rules.find((r) => r.code === code));
  // the backend writes bounds as `<min>..<max>`, `<min>..` or `..<max>` (a paging check writes words: no bounds then); they
  // win over the client rule's, which may be older than the server's
  const bounds = $derived(/^(-?\d+(?:\.\d+)?)?\.\.(-?\d+(?:\.\d+)?)?$/.exec(form.detail(path) ?? ''));
  const error = $derived(
    code === undefined
      ? undefined
      : bounds
        ? t(code, { min: bounds[1], max: bounds[2] })
        : t(code, { min: rule?.min, max: rule?.max }),
  );
  // the field binds a text or a number input, so the server's value is a string, a number or null
  const conflict = $derived(form.conflict(path));
  // this field shows `path`: a client error on it is not the form's (TS-12)
  $effect(() => form.register(path));
  // `datetime`: the instant as the browser's local `YYYY-MM-DDTHH:mm`, and back to ISO 8601 (UTC) for the backend
  const local = (iso: unknown): string => {
    const d = new Date(typeof iso === 'string' ? iso : NaN);
    return isNaN(d.getTime()) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  };
</script>

<!-- one block: the form's gap stays between fields, and the empty live region below the field takes no room -->
<div class="t-form-field">
  {#if type === 'checkbox'}
    <!-- a box changes at once: it is touched on the change, not on the blur (TS-4) -->
    <Checkbox
      {label}
      {hint}
      {error}
      {required}
      bind:checked={
        () => at(form.values, path) === true,
        (v) => {
          setAt(form.values, path, v);
          form.touch(path);
        }
      }
    />
  {:else if type === 'select' || type === 'radio'}
    {const Choice = $derived(type === 'select' ? Select : RadioGroup)}
    <Choice
      {label}
      {hint}
      {error}
      {required}
      {options}
      {...type === 'radio' ? {} : required ? { placeholder } : { anyLabel: placeholder ?? '' }}
      bind:value={
        () => (at(form.values, path) as string | null | undefined) ?? null,
        (v) => {
          setAt(form.values, path, v);
          form.touch(path);
        }
      }
    />
  {:else if type === 'date'}
    <DateField
      {label}
      {hint}
      {error}
      {required}
      bind:value={
        () => (at(form.values, path) as string | null | undefined) ?? null,
        (v) => {
          setAt(form.values, path, v);
          if (code !== undefined) form.touch(path);
        }
      }
      onblur={() => {
        form.touch(path);
      }}
    />
  {:else if type === 'number'}
    <NumberField
      {label}
      {hint}
      {error}
      {required}
      bind:value={
        () => at(form.values, path) as number | null,
        (v) => {
          setAt(form.values, path, v);
          // once a field shows an error it is checked while typing, so the error is gone before the blur: otherwise the
          // blur of a click on submit removes the message, the button moves up and the click is lost
          if (code !== undefined) form.touch(path);
        }
      }
      onblur={() => {
        form.touch(path);
      }}
    />
  {:else}
    <TextField
      {label}
      {hint}
      {error}
      {required}
      type={type === 'datetime' ? 'datetime-local' : type === 'textarea' ? 'text' : type}
      multiline={type === 'textarea'}
      bind:value={
        () => (type === 'datetime' ? local(at(form.values, path)) : ((at(form.values, path) as string | null) ?? '')),
        (v) => {
          // an empty time is null, as an empty date (the backend's TimeOnly? / Option<TimeOnly>)
          setAt(
            form.values,
            path,
            (type === 'time' || type === 'datetime') && v === ''
              ? null
              : type === 'datetime'
                ? new Date(v).toISOString()
                : v,
          );
          // once a field shows an error it is checked while typing, so the error is gone before the blur: otherwise the
          // blur of a click on submit removes the message, the button moves up and the click is lost
          if (code !== undefined) form.touch(path);
        }
      }
      onblur={() => {
        form.touch(path);
      }}
    />
  {/if}
  <!-- the value changed on the server while the user edits it (SV-26): keep the input, say so politely, let them choose -->
  <div role="status" class="t-field-changed">
    {#if conflict}
      <span>{t('ui.changed', { theirs: (conflict.theirs ?? '') as string | number })}</span>
      <Button
        variant="secondary"
        onclick={() => {
          form.resolve(path, 'theirs');
        }}
      >
        {t('ui.takeTheirs')}
      </Button>
      <Button
        variant="secondary"
        onclick={() => {
          form.resolve(path, 'mine');
        }}
      >
        {t('ui.keepMine')}
      </Button>
    {/if}
  </div>
</div>

<style>
  /* one line of small text with the two buttons inline: the content below moves by as little as possible (CLS) */
  .t-field-changed {
    font-size: var(--t-text-sm);
  }

  .t-field-changed :global(button) {
    margin-inline-start: var(--t-space-2);
  }
</style>
