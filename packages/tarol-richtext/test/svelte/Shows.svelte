<!-- A component in a page of a theme and a language. -->
<script lang="ts">
  import { de, en, ThemeRoot, type Catalogue } from '@clorat/tarol-design';
  import type { Component } from 'svelte';

  interface Props {
    what: Component;
    props: Record<string, unknown>;
    lang: 'de' | 'en';
    dark: boolean;
    words: Catalogue;
  }

  let { what: What, props, lang, dark, words }: Props = $props();
  // svelte-ignore state_referenced_locally
  let given = $state.raw(props);
  /** Other props. */
  export function set(now: Record<string, unknown>): void {
    given = { ...given, ...now };
  }
</script>

<ThemeRoot theme={dark ? 'dark' : 'light'} motion="reduce" locale={lang} messages={[words, lang === 'de' ? de : en]}>
  <What {...given} />
</ThemeRoot>
