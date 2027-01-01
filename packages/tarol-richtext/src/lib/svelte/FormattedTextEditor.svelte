<!--
  @component
  An editor for a formatted text, as a field of a form: a toolbar (on a phone above the keyboard), `@` for what the text
  leads to, pictures and tables within the steps of a list. It offers only what `rules` allow. `value` is set whenever the text
  changes, in the form it is stored in; what would keep it from being saved is told below the text. The engine is loaded when
  the component is mounted, until then the text can be read. `busy` says that a picture is still on its way: wait with saving.
-->
<script lang="ts">
  import type { FormattedTextEditorProps } from './props.js';
  import { getMessages } from '@clorat/tarol-design';
  import { onMount } from 'svelte';
  import type { Editor } from '../editor.js';
  import type EditorField from './EditorField.svelte';
  import FormattedTextView from './FormattedTextView.svelte';
  import { wordsOf } from './say.js';
  import { fieldWords } from './words-field.js';

  let { value = $bindable(), busy = $bindable(false), ...given }: FormattedTextEditorProps = $props();
  const { label, required = false, description, error, names, kinds, styles, image, lang } = $derived(given);
  const say = wordsOf(fieldWords);
  const t = getMessages();
  const id = $props.id();
  let Field = $state.raw<typeof EditorField>();
  let field = $state<{ engine: () => Editor | undefined }>();
  let failed = $state(false);
  const newer = $derived(value.v !== 1);

  /**
   * The engine, once it is loaded: for a command of the application that comes from beside the toolbar, such as an own block
   * whose dialog was just closed.
   */
  export function engine(): Editor | undefined {
    return field?.engine();
  }

  onMount(() => {
    // what writes is large, and who only reads never needs it
    import('./EditorField.svelte').then(
      (loaded) => (Field = loaded.default),
      (e: unknown) => {
        failed = true;
        reportError(e);
      },
    );
  });
</script>

<div class="t-richtext" aria-busy={!Field && !newer && !failed ? 'true' : undefined}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <span class="t-label" onclick={() => engine()?.focus()}>
    {label}{#if required}<span class="t-required">&nbsp;({t('ui.required')})</span>{/if}
  </span>
  {#if newer}
    <p class="t-hint">{say('newerText.write')}</p>
  {:else if Field}
    <Field {...given} {id} bind:value bind:busy bind:this={field} />
  {:else}
    <div class={['t-before', { 't-invalid': !!error }]}>
      <FormattedTextView text={value} {names} {kinds} {styles} {image} {lang} enlarge={false} />
    </div>
    <p class={failed ? 't-error' : 't-hint t-wait'}>{failed ? say('loading.failed') : description}</p>
  {/if}
  {#if error}<p id="{id}-error" class="t-error">{error}</p>{/if}
</div>

<style>
  .t-richtext {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-1);
    inline-size: 100%;
    min-inline-size: 0;
    font-size: var(--t-text-sm);
  }
  .t-label {
    font-weight: var(--t-weight-medium);
  }
  .t-required {
    font-weight: normal;
    color: var(--t-color-fg-muted);
  }
  /* as large as the field will be, with the room of its toolbar: what is written begins where what was read stood */
  .t-before {
    box-sizing: border-box;
    min-block-size: calc(10.75rem + 3px);
    padding: calc(var(--t-space-3) + 2.75rem + 1px) var(--t-space-6) var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    font-size: var(--t-text-md);
  }
  @media (pointer: coarse) and (width < 40rem) {
    .t-before {
      padding: var(--t-space-3) var(--t-space-4) calc(var(--t-space-3) + 3.5rem);
    }
  }
  .t-invalid {
    border-color: var(--t-color-danger);
  }
  .t-wait {
    min-block-size: 1.5rem;
  }
  p {
    margin: 0;
  }
  .t-hint,
  .t-error {
    font-size: var(--t-text-xs);
    color: var(--t-color-fg-muted);
  }
  .t-error {
    color: var(--t-color-danger);
  }
</style>
