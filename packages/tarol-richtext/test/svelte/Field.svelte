<!-- A field in a page of a theme and a language, with what the page holds. -->
<script lang="ts">
  import { de, en, ThemeRoot, type Catalogue } from '@clorat/tarol-design';
  import type { Editor, FormattedText } from '../../src/lib/editor.js';
  import { FormattedTextEditor, type FormattedTextEditorProps } from '../../src/lib/svelte/index.js';

  interface Props {
    first: FormattedTextEditorProps;
    lang: 'de' | 'en';
    dark: boolean;
    words: Catalogue;
    onvalue: (value: FormattedText) => void;
  }

  let { first, lang, dark, words, onvalue }: Props = $props();
  // svelte-ignore state_referenced_locally
  let given = $state.raw(first);
  // svelte-ignore state_referenced_locally
  let value = $state(first.value);
  let busy = $state(false);
  let field = $state<{ engine: () => Editor | undefined }>();
  $effect(() => {
    onvalue(value);
  });

  /** The engine within. */
  export const engine = (): Editor | undefined => field?.engine();
  /** Other props. */
  export function set(now: Partial<FormattedTextEditorProps>): void {
    given = { ...given, ...now };
    if (now.value) value = now.value;
  }
  /** Whether a picture is on its way, as the page knows it. */
  export const isBusy = (): boolean => busy;
</script>

<ThemeRoot theme={dark ? 'dark' : 'light'} motion="reduce" locale={lang} messages={[words, lang === 'de' ? de : en]}>
  <input aria-label="Before" />
  <FormattedTextEditor {...given} bind:value bind:busy bind:this={field} />
  <input aria-label="After" />
</ThemeRoot>
