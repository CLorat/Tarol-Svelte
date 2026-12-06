<!--
  @component
  A labelled text input (`type` text, email, password, search, tel, url, time: `HH:mm`, or datetime-local:
  `YYYY-MM-DDTHH:mm`, the browser's pickers), or with `multiline` a text area for a long text (it grows with the text up
  to 12 lines, then scrolls).
-->
<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import Field from './Field.svelte';

  interface Props extends Omit<HTMLInputAttributes, 'value' | 'type'> {
    /** The visible label. */
    label: string;
    /** The value (bindable). */
    value?: string | null | undefined;
    /** The input type. Default `text`. */
    type?: 'text' | 'email' | 'password' | 'search' | 'tel' | 'url' | 'time' | 'datetime-local' | undefined;
    /** A text area for a long text (`type` is ignored). */
    multiline?: boolean | undefined;
    /** Help text under the input. */
    hint?: string | undefined;
    /** The error text, already translated. */
    error?: string | undefined;
    /** Marks the field as required. */
    required?: boolean | undefined;
  }

  let {
    label,
    value = $bindable(''),
    type = 'text',
    multiline = false,
    hint,
    error,
    required = false,
    ...rest
  }: Props = $props();
</script>

<Field {label} {hint} {error} {required}>
  {#snippet control(c)}
    {#if multiline}
      <!-- the input's attributes that a text area has too (name, placeholder, maxlength, autocomplete …) -->
      <textarea {...rest as Record<string, unknown>} {...c} {required} class="t-input t-area" rows="3" bind:value
      ></textarea>
    {:else}
      <input {...rest} {...c} {type} {required} class="t-input" bind:value />
    {/if}
  {/snippet}
</Field>

<style>
  .t-input {
    min-height: var(--t-control-height);
    padding: 0 var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    font: inherit;
  }
  .t-area {
    padding-block: var(--t-space-2);
    field-sizing: content;
    max-height: 12lh;
    resize: vertical;
  }
  .t-input[aria-invalid='true'] {
    border-color: var(--t-color-danger);
  }
</style>
