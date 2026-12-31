<!--
  @component
  An editor for a formatted text, as a field of a form: a toolbar (on a phone above the keyboard), "@" for what the text leads
  to, pictures and tables within the steps of a list. It offers only what `rules` allow. `value` is set whenever the text
  changes, in the form it is stored in; what would keep it from being saved is told below the text. The engine is loaded when
  the component is mounted, until then the text can be read. `busy` says that a picture is still on its way: wait with saving.
-->
<script module lang="ts">
  import type { Picture, PictureLimits, SendPicture } from '../pictures.js';
  import type { Extension } from '../extension.js';
  import type { TextError, TextRules } from '../form/check.js';
  import type { FormattedText, Names, Run } from '../form/types.js';
  import type { Styles } from '../view/style.js';
  import type { Search } from './found.svelte.js';

  /** The props of FormattedTextEditor. */
  export interface FormattedTextEditorProps {
    /** The text (bindable). It is set only when the text changes, in normal form. */
    value: FormattedText;
    /** What the field allows. */
    rules: TextRules;
    /** The visible label, already translated. */
    label: string;
    /** The text as it is saved: what it has may stay, although the rules no longer allow it. Missing: `value` as it was first. */
    stored?: FormattedText | undefined;
    /** What targets are called, and as `image` the pictures without a description. */
    names?: Names | undefined;
    /** Own kinds, commands and buttons of the application. They are read once. */
    kinds?: readonly Extension[] | undefined;
    /** What the styles look like, by their key. */
    styles?: Styles | undefined;
    /** The language of the text, for the spelling. */
    lang?: string | undefined;
    /** Where the ids of pictures count: a picture isn't pasted into an editor of another scope. */
    scope?: string | undefined;
    /** It can only be read now, for example while it is saved. */
    readOnly?: boolean | undefined;
    /** The same, and it looks so. */
    disabled?: boolean | undefined;
    /** Marks the field as required. */
    required?: boolean | undefined;
    /** Help text under the field. */
    description?: string | undefined;
    /** The error text, already translated. */
    error?: string | undefined;
    /** What the server refused in this text: it stands among the things to do, each leading to its place. */
    refused?: readonly TextError[] | undefined;
    /** Looks for what `@` can lead to. Without it there is no list and no button. */
    search?: Search | undefined;
    /** Where a picture is. */
    image?: ((id: string) => Promise<Picture>) | undefined;
    /** Stores a picture and gives its id. Without it no picture can come in. */
    upload?: SendPicture | undefined;
    /** How large a picture may be when it is sent. */
    pictures?: PictureLimits | undefined;
    /** The picture itself of an id from another `scope`, to be stored here anew. */
    pictureOf?: ((id: string, scope: string) => Promise<Blob>) | undefined;
    /** Words for the codes of the application, such as those of its `upload`. */
    problem?: ((code: string) => string | undefined) | undefined;
    /** Whether a picture is on its way (bindable). */
    busy?: boolean | undefined;
    /** Ctrl+click on a target or a link. Without it a link opens in a new tab. */
    onfollow?: ((run: Run) => void) | undefined;
  }
</script>

<script lang="ts">
  import { getMessages } from '@clorat/tarol-design';
  import { onMount } from 'svelte';
  import type { Editor } from '../editor.js';
  import FormattedTextView from './FormattedTextView.svelte';
  import { wordsOf } from './say.js';
  import { fieldWords } from './words-field.js';

  let { value = $bindable(), busy = $bindable(false), ...given }: FormattedTextEditorProps = $props();
  const { label, required = false, description, error, names, kinds, styles, image, lang } = $derived(given);
  const say = wordsOf(fieldWords);
  const t = getMessages();
  const id = $props.id();
  type Field = (typeof import('./EditorField.svelte'))['default'];
  let Field = $state.raw<Field>();
  let field = $state<ReturnType<Field>>();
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
    <p class={failed ? 't-error' : 't-wait'}>{failed ? say('loading.failed') : ''}</p>
  {/if}
  {#if description}<p id="{id}-hint" class="t-hint">{description}</p>{/if}
  {#if error}<p id="{id}-error" class="t-error">{error}</p>{/if}
</div>

<style>
  .t-richtext {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-1);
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
