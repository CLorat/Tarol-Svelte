<!--
  @component
  What somebody else saved in a field that is being changed here, with "Use the new value" and "Keep mine": the notice of a
  `changeForm(..., { from })` for one path, said politely. The form's own inputs have it; an input of your own puts it beside
  its control, in one element that holds both. While a field waits for the choice every save is refused
  (`Stream.VersionConflict`), so an input without it leaves no way out. After the choice the focus is in the control.
-->
<script module lang="ts">
  import type { Form } from '@clorat/tarol-svelte';

  /** The props of FieldConflict. */
  export interface FieldConflictProps<V> {
    /** The form from `changeForm(...)`. */
    form: Pick<Form<object, unknown>, 'conflict' | 'resolve'>;
    /** The member the form holds (a record's or a list's own name: a conflict is about the whole of it). */
    path: string;
    /** The other one's value in words, as the control shows it (a name, not an id); `''` reads as nothing (—). */
    text: (theirs: V) => string;
  }
</script>

<script lang="ts" generics="V">
  import { Button, getMessages } from '@clorat/tarol-design';
  import { tick } from 'svelte';

  let { form, path, text }: FieldConflictProps<V> = $props();
  const t = getMessages();
  const conflict = $derived(form.conflict(path) as { readonly theirs: V } | undefined);
  let here = $state<HTMLElement>();

  async function decide(choice: 'theirs' | 'mine'): Promise<void> {
    const field = here?.parentElement;
    form.resolve(path, choice);
    await tick(); // the buttons are gone, and with them the focus: on with the control
    const find = (s: string): HTMLElement | null | undefined => field?.querySelector<HTMLElement>(s);
    (
      find('[type=radio]:checked') ??
      find('[role=textbox]') ??
      find('input, select, textarea') ??
      find('button')
    )?.focus();
  }
</script>

<!-- one line of small text with the buttons in it: the content below moves by as little as possible (CLS) -->
<div role="status" class="t-field-changed" bind:this={here}>
  {#if conflict}
    <span>{t('ui.changed', { theirs: text(conflict.theirs) || t('ui.historyNone') })}</span>
    <Button variant="secondary" onclick={() => decide('theirs')}>{t('ui.takeTheirs')}</Button>
    <Button variant="secondary" onclick={() => decide('mine')}>{t('ui.keepMine')}</Button>
  {/if}
</div>

<style>
  .t-field-changed {
    font-size: var(--t-text-sm);
  }

  .t-field-changed :global(button) {
    margin-inline-start: var(--t-space-2);
  }
</style>
