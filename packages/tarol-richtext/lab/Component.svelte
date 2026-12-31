<!-- The real component around the lab's text. `lab/component.ts` drives it. -->
<script lang="ts">
  import { de, en, ThemeRoot } from '@clorat/tarol-design';
  import type { Editor, FormattedText } from '../src/lib/editor.js';
  import { FormattedTextEditor, type FormattedTextEditorProps } from '../src/lib/svelte/index.js';
  import { uses } from '../src/lib/svelte/measured.js';

  interface Props {
    first: FormattedTextEditorProps;
    lang: string;
    dark: boolean;
    testId: string;
  }

  let { first, lang, dark, testId }: Props = $props();
  // svelte-ignore state_referenced_locally
  let given = $state.raw(first);
  // svelte-ignore state_referenced_locally
  let value = $state.raw(first.value);
  let round = $state(0);
  let field = $state<{ engine: () => Editor | undefined }>();

  /** The engine within. */
  export const engine = (): Editor | undefined => field?.engine();
  /** What the form around it holds. */
  export const held = (): FormattedText => value;
  /** Other props; with `anew` another component, as for another text of a page. */
  export function set(now: Partial<FormattedTextEditorProps>, anew = false): void {
    given = { ...given, ...now };
    if (now.value) value = now.value;
    if (anew) round++;
  }
  $effect(() => {
    uses(round);
    // the text is there only when the engine is loaded
    const wait = setInterval(() => {
      const element = field?.engine()?.element;
      if (!element) return;
      element.setAttribute('data-testid', testId);
      clearInterval(wait);
    });
    return () => {
      clearInterval(wait);
    };
  });
</script>

<ThemeRoot theme={dark ? 'dark' : 'light'} locale={lang} messages={lang === 'de' ? de : en}>
  <main>
    <label>Before <input data-testid="before" /></label>
    {#key round}<FormattedTextEditor {...given} bind:value bind:this={field} />{/key}
    <label>After <input data-testid="after" /></label>
  </main>
</ThemeRoot>
