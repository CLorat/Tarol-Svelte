<!-- FormattedField in a form that the test holds. -->
<script lang="ts">
  import { en, ThemeRoot } from '@clorat/tarol-design';
  import type { FormattedText } from '@clorat/tarol-richtext';
  import type { Form } from '@clorat/tarol-svelte';
  import FormattedField from '../../src/lib/FormattedField.svelte';
  import { setScreenContext, type ScreenContext } from '../../src/lib/screen-context.js';

  const { text, register }: { text: FormattedText; register: (path: string) => () => void } = $props();
  setScreenContext({} as ScreenContext);
  // svelte-ignore state_referenced_locally
  const values = $state<{ text: FormattedText | null }>({ text });
  let pending = $state(false);
  // svelte-ignore state_referenced_locally
  const form = {
    values,
    errors: {},
    conflict: () => undefined,
    error: () => undefined,
    detail: () => undefined,
    touch: () => undefined,
    register,
    get pending() {
      return pending;
    },
  } as unknown as Form<{ text: FormattedText | null }, unknown>;

  /** What the form would send. */
  export const held = (): FormattedText | null => values.text;
  /** The form is being sent, or not any more. */
  export function send(now: boolean): void {
    pending = now;
  }
</script>

<ThemeRoot theme="light" motion="reduce" locale="en" messages={[en]}>
  <FormattedField {form} path="text" label="Steps" rules={{ bold: true }} nullable />
</ThemeRoot>
