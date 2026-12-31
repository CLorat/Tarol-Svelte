<!--
  @component
  A formatted text of a `changeForm(...)`, bound by its field path: the editor of `@clorat/tarol-richtext` with what the
  model allows (the manifest's `texts`), loaded only where such a field is shown. What the server refuses in the text stands
  among its things to do. Without rules the text can only be read, and the form says so. Needs a ScreenApp, whose `richtext`
  gives the search for what a text leads to, the pictures and the names.
-->
<script lang="ts">
  import type { FormattedText, TextRules } from '@clorat/tarol-richtext/editor';
  import { getMessages } from '@clorat/tarol-design';
  import { at, type Form } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import FieldConflict from './FieldConflict.svelte';
  import { namesFor, noText } from './formatted.js';
  import { setAt } from './paths.js';
  import { getScreenContext } from './screen-context.js';

  interface Props {
    /** The form from `changeForm(...)`. */
    form: Form<object, unknown>;
    /** The backend field path. */
    path: string;
    /** The visible label. */
    label: string;
    /** What the text allows; without it the text can only be read. */
    rules: TextRules | undefined;
    /** The text as it is saved: what it has may stay although the rules don't allow it. */
    stored?: (() => FormattedText | undefined) | undefined;
    /** Whether no text is `null`. */
    nullable?: boolean | undefined;
    /** Marks the field as required. */
    required?: boolean | undefined;
    /** Whether a picture is still on its way (bindable): the form waits with sending. */
    busy?: boolean | undefined;
  }

  let {
    form,
    path,
    label,
    rules,
    stored,
    nullable = false,
    required = false,
    busy = $bindable(false),
  }: Props = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  const own = $derived(ctx.richtext ?? {});
  const value = $derived((at(form.values, path) as FormattedText | null | undefined) ?? noText);
  const loading = import('@clorat/tarol-richtext/svelte');
  // the server names a place of the text behind the field's path (`text.<part>`)
  const below = $derived(Object.keys(form.errors).filter((p) => p === path || p.startsWith(`${path}.`)));
  const isText = (code: string): boolean => code.startsWith('Text.');
  const refused = $derived(
    below.flatMap((p) =>
      (form.errors[p] ?? [])
        .filter(isText)
        .map((code) => ({ path: p.slice(path.length + 1), code, ...detailOf(p, code) })),
    ),
  );
  const detailOf = (p: string, code: string): { detail?: string } => {
    const detail = form.error(p) === code ? form.detail(p) : undefined;
    return detail === undefined ? {} : { detail };
  };
  const error = $derived.by(() => {
    const code = form.error(path);
    return code === undefined || isText(code) ? undefined : t(code);
  });
  $effect(() => {
    const ends = [form.register(path), form.register(`${path}.*`)];
    return () => {
      for (const end of ends) end();
    };
  });

  const ask = $derived(own.wantNames && namesFor(own.wantNames));
  $effect(() => {
    ask?.(value);
  });
  $effect(() => {
    // eslint-disable-next-line no-console -- for whoever builds the app: the reader is told below the field
    if (!rules) console.error(`${path}: a formatted text needs its rules (the manifest's texts, or ScreenApp's rules)`);
  });

  function changed(text: FormattedText): void {
    setAt(form.values, path, nullable && text.parts.length === 0 ? null : text);
    // what the server said is about the text as it was
    untrack(() => {
      for (const p of [path, ...below]) form.touch(p);
    });
  }
</script>

<div>
  {#await loading then { FormattedTextEditor }}
    <FormattedTextEditor
      {label}
      {required}
      {error}
      {refused}
      rules={rules ?? {}}
      readOnly={!rules || form.pending}
      stored={stored?.()}
      names={own.names}
      kinds={own.kinds}
      styles={own.styles}
      search={own.search}
      image={own.image}
      upload={own.upload}
      pictures={own.pictures}
      problem={own.problem}
      bind:busy
      bind:value={() => value, changed}
    />
  {:catch}
    <p role="alert">{t('error.generic')}</p>
  {/await}
  {#if !rules}<p class="t-missing" role="note">{t('ui.inputMissing', { name: label })}</p>{/if}
  {#await import('@clorat/tarol-richtext') then { plain }}
    <FieldConflict
      {form}
      {path}
      text={(theirs) => {
        const words = theirs ? plain(theirs as FormattedText, own.names ?? {}).replace(/\s+/g, ' ') : '';
        return words.length > 80 ? `${words.slice(0, 80)} …` : words;
      }}
    />
  {/await}
</div>

<style>
  p {
    margin: 0;
    font-size: var(--t-text-sm);
  }
  .t-missing {
    color: var(--t-color-fg-muted);
  }
</style>
