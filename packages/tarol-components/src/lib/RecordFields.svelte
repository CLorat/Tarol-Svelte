<!--
  @component
  The input of a record field, or of a list of records (`multiple`): a fieldset with one input per member, labelled with
  the model's texts (`field.<Record>.<member>`), and for a list one row per entry, its Remove button below its members, and an Add button below the rows. A
  member is edited as a top-level field is (text, number, date, select, box, reference picker); a nested record or list
  says that the app has no input for it. Each member's path is `<field>[<i>].<member>` (`<field>.<member>` for one
  record), so the backend's errors and the client rules of `<field>[].<member>` land on it. Needs a ScreenApp.
-->
<script lang="ts">
  import { Button, getMessages } from '@clorat/tarol-design';
  import { at, type Form, type Rule } from '@clorat/tarol-svelte';
  import FormField from './FormField.svelte';
  import ReferenceField from './ReferenceField.svelte';
  import { setAt } from './paths.js';
  import { getScreenContext } from './screen-context.js';
  import { blankRecord, enumValues, fieldKind, memberLabel, text, type FieldShape } from './screens.js';

  interface Props {
    /** The form. */
    form: Form<object, unknown>;
    /** The field's path (`fixedChildren`). */
    path: string;
    /** The field's label. */
    label: string;
    /** The field's shape: a `record`, or a `list` of them with `multiple`. */
    shape: FieldShape;
    /** A list of records. */
    multiple?: boolean | undefined;
    /** The command's client rules by path (`fixedChildren[].count`). */
    rules?: Readonly<Record<string, readonly Rule[]>> | undefined;
  }

  let { form, path, label, shape, multiple = false, rules = {} }: Props = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  const record = $derived((multiple ? shape.of : shape) ?? { type: 'record', fields: {} });
  const members = $derived(Object.entries(record.fields ?? {}));
  const rows = $derived(multiple ? ((at(form.values, path) as unknown[] | null | undefined) ?? []) : [undefined]);
  const prefix = (i: number): string => (multiple ? `${path}[${String(i)}]` : path);
  const rulesOf = (m: string): readonly Rule[] => rules[`${path}${multiple ? '[]' : ''}.${m}`] ?? [];
  const options = (s: FieldShape): { value: string; label: string }[] =>
    enumValues(s, ctx.api.shapes).map((v) => ({
      value: String(v),
      label: s.enum ? text(ctx.texts, [`enum.${s.enum}.${String(v)}`], String(v)) : String(v),
    }));
  const picker = (s: FieldShape): boolean => ctx.app.pickers[s.id ?? s.of?.id ?? ''] !== undefined;

  function set(next: unknown[]): void {
    setAt(form.values, path, next);
    form.touch(path);
  }
  // one record starts with its members (null when empty), so each input has a place to write to
  $effect(() => {
    if (!multiple && (at(form.values, path) === null || at(form.values, path) === undefined))
      setAt(form.values, path, blankRecord(record));
  });
</script>

<fieldset class="t-record">
  <legend>{label}</legend>
  {#each rows, i}
    <div class="t-record-row" role="group" aria-label={multiple ? t('ui.entry', { n: i + 1 }) : undefined}>
      <div class="t-record-members">
        {#each members as [m, s] (m)}
          {const kind = $derived(fieldKind(s, undefined, picker(s)))}
          {const p = $derived(`${prefix(i)}.${m}`)}
          {#if kind === 'reference'}
            <ReferenceField
              {form}
              path={p}
              label={memberLabel(record, m, ctx.texts)}
              aggregate={s.id ?? ''}
              required={!s.nullable && !s.optional}
              rules={rulesOf(m)}
            />
          {:else if kind === 'text' || kind === 'number' || kind === 'date' || kind === 'datetime' || kind === 'time' || kind === 'checkbox' || kind === 'select'}
            <FormField
              {form}
              path={p}
              label={memberLabel(record, m, ctx.texts)}
              type={kind}
              options={options(s)}
              placeholder={kind === 'select' ? t('ui.choose') : undefined}
              rules={rulesOf(m)}
              required={!s.nullable && !s.optional && kind !== 'checkbox'}
            />
          {:else}
            <p class="t-record-missing" role="note">
              {t('ui.inputMissing', { name: memberLabel(record, m, ctx.texts) })}
            </p>
          {/if}
        {/each}
      </div>
      {#if multiple}
        <!-- below the members, so it never wraps in among them; the row's group names the entry -->
        <Button
          variant="secondary"
          onclick={() => {
            set(rows.filter((__, j) => j !== i));
          }}
        >
          {t('ui.removeEntry')}
        </Button>
      {/if}
    </div>
  {/each}
  {#if multiple}
    <Button
      variant="secondary"
      onclick={() => {
        set([...rows, blankRecord(record)]);
      }}
    >
      {t('ui.add')}
    </Button>
  {/if}
  {#if form.error(path)}<p class="t-record-error">{t(form.error(path) ?? '')}</p>{/if}
</fieldset>

<style>
  .t-record {
    display: grid;
    gap: var(--t-space-3);
    justify-items: start;
    margin: 0;
    padding: var(--t-space-3);
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-2);
  }
  .t-record legend {
    padding: 0 var(--t-space-1);
    font-weight: var(--t-weight-medium);
  }
  .t-record-row {
    display: grid;
    gap: var(--t-space-2);
    justify-items: start;
  }
  .t-record-row + .t-record-row {
    padding-top: var(--t-space-3);
    border-top: 1px solid var(--t-color-border);
  }
  .t-record-members {
    display: flex;
    flex-wrap: wrap;
    gap: var(--t-space-3);
    align-items: end;
  }
  .t-record-missing {
    margin: 0;
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
  }
  .t-record-error {
    margin: 0;
    color: var(--t-color-danger);
    font-size: var(--t-text-xs);
  }
</style>
