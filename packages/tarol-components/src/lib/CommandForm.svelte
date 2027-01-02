<!--
  @component
  The form of one command, built from its request body's shape (tarol-codegen's `shapes`) through `changeForm` and
  `ChangeForm`: text with the backend's length and pattern checks (`rules`), numbers, dates, date-times and times, enum
  selects with the model's labels, boxes, a field typed or scanned for an input the model scans (`ScanField`), a reference picker (`Combobox` over the aggregate's picker list), several for a
  list of references, boxes for a list of enum values, one line per entry for a list of texts, one input per member for a
  record and a row of them per entry for a list of records (`RecordFields`), the editor for a formatted text
  (`FormattedField`), a plan's sheets and a place on a plan (with ScreenApp's `plans`). An optional field may be left empty. A field
  the default can't edit is refused clearly: the app provides it (`inputs` of ScreenApp), else the form says so at it. On a detail it takes the aggregate's id (`ids`) and starts from the view's values where the names match
  (`from`); a server error lands on its field (a 400's path, or the input a coded refusal belongs to: `errorFields`), the
  rest above the button. A command on a row of a detail's records takes the inputs the row fills (`fixed`, not shown) and
  offers the row's values as an input's only choice (`choices`, radio buttons; one is chosen already when it is the only one).
  After success the reads revalidate before `onsuccess` (read-after-write). Needs a ScreenApp.
-->
<script lang="ts">
  import type { Created, Result } from '@clorat/tarol-client';
  import type { FormattedText, TextRules } from '@clorat/tarol-richtext/editor';
  import { Checkbox, getMessages, RadioGroup, TextField } from '@clorat/tarol-design';
  import { at, changeForm, type Form } from '@clorat/tarol-svelte';
  import type { Snippet } from 'svelte';
  import ChangeForm from './ChangeForm.svelte';
  import FieldConflict from './FieldConflict.svelte';
  import FormattedField from './FormattedField.svelte';
  import FormField from './FormField.svelte';
  import PhotoField from './PhotoField.svelte';
  import RecordFields from './RecordFields.svelte';
  import ScanField from './ScanField.svelte';
  import ReferenceField from './ReferenceField.svelte';
  import { overrideOf, getScreenContext } from './screen-context.js';
  import { setAt } from './paths.js';
  import { cleanInput, enumValues, fieldKind, humanize, initialInput, text, type FieldShape } from './screens.js';
  import { words } from './words.js';
  import type { ChangeRequest, FileLink } from '@clorat/tarol-client';

  interface Props {
    /** The command's request name (`startRental`), as tarol-codegen's `requests`. */
    command: string;
    /** The path values (the aggregate's id: `{ rental: id }`). */
    ids?: Readonly<Record<string, string>> | undefined;
    /** The view the form starts from and follows while untouched (a change on a detail). */
    from?: (() => Readonly<Record<string, unknown>> | undefined) | undefined;
    /** The version the edit starts from (the view's), sent as `If-Match`. */
    version?: (() => number | undefined) | undefined;
    /** Called after a successful change, once the reads have revalidated; a creation passes its id. */
    onsuccess?: ((created: Created | undefined) => void) | undefined;
    /** More buttons next to submit (cancel). */
    actions?: Snippet | undefined;
    /** Inputs given by the place the form opens from (a row's values): sent as they are, not shown. */
    fixed?: Readonly<Record<string, unknown>> | undefined;
    /** Inputs whose only values are these (a row's values): a radio button each. */
    choices?: Readonly<Record<string, readonly { readonly value: unknown; readonly label: string }[]>> | undefined;
    /**
     * The photos stored already, by the name of the photo input that edits them (a change on a detail: the view's photo
     * of the same name): shown until another is chosen, and kept when the input is optional and none is.
     */
    photos?: Readonly<Record<string, string | (() => Promise<Result<FileLink>>) | undefined>> | undefined;
    /** Ask before somebody leaves with something unsaved (ChangeForm's `ask`). Default: what ScreenApp's `ask` says, else `true`. */
    ask?: boolean | undefined;
  }

  let {
    command,
    ids = {},
    from,
    version,
    onsuccess,
    actions,
    fixed = {},
    choices = {},
    photos = {},
    ask,
  }: Props = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  const Name = $derived(command.charAt(0).toUpperCase() + command.slice(1));
  // the command never changes for one form: these are read once
  // svelte-ignore state_referenced_locally
  const shape = ctx.api.shapes.changes[command] ?? { kind: 'change', params: {}, fields: {} };
  // svelte-ignore state_referenced_locally
  const build = (ctx.api.requests as Readonly<Record<string, (input: object) => ChangeRequest<unknown>>>)[command];
  // svelte-ignore state_referenced_locally
  const rules = ctx.api.rules[command] ?? {};
  // svelte-ignore state_referenced_locally
  const hints = ctx.app.hints[command] ?? {};
  // svelte-ignore state_referenced_locally
  const start = {
    ...initialInput(shape, from?.()),
    ...Object.fromEntries(Object.entries(choices).map(([name, o]) => [name, o.length === 1 ? o[0]?.value : null])),
    ...fixed,
  };
  // svelte-ignore state_referenced_locally
  const follow = from ? { from } : {};
  // svelte-ignore state_referenced_locally
  const expected = version ? { expectedVersion: version } : {};
  const form = changeForm<Record<string, unknown>, unknown>(
    (input) => {
      if (!build) throw new Error(`requests.${command} is not in the generated client`);
      return build({ ...ids, ...cleanInput(shape, input) });
    },
    start,
    {
      rules,
      // svelte-ignore state_referenced_locally
      errorFields: ctx.app.errorFields[command] ?? {},
      awaitRevalidation: true,
      ...follow,
      ...expected,
      onSuccess: (r: Extract<Result<unknown>, { ok: true }>) => {
        onsuccess?.(r.value as Created | undefined);
      },
    },
  );
  const anyForm = form as unknown as Form<object, unknown>;

  const label = (name: string): string => text(ctx.texts, [`field.${Name}.${name}`], humanize(name));
  // a list's Required asks only for the member, which an empty list is: it needs entries when it has a minimum count
  const required = (name: string): boolean =>
    (rules[name] ?? []).some((r) =>
      shape.fields[name]?.type === 'list'
        ? r.rule === 'NotEmpty' || (r.rule === 'Count' && (r.min ?? 0) > 0)
        : r.rule === 'Required' || r.rule === 'NotEmpty',
    );
  const options = (s: FieldShape): { value: string; label: string }[] =>
    enumValues(s, ctx.api.shapes).map((v) => ({
      value: String(v),
      label: s.enum ? text(ctx.texts, [`enum.${s.enum}.${String(v)}`], String(v)) : String(v),
    }));
  const picker = (s: FieldShape): boolean => ctx.app.pickers[s.id ?? s.of?.id ?? ''] !== undefined;
  const fields = Object.entries(shape.fields).filter(([name]) => !(name in fixed));
  // a change's files: a photo field for images; another file (a PDF) has no input yet
  const files = Object.entries(shape.files ?? {});
  /** What a formatted text allows: the model says it, or the app where the model leaves it to code. */
  const textRules = (name: string): TextRules | undefined => {
    const said = ctx.app.texts?.[command]?.[name];
    return said === 'code' ? overrideOf(ctx.overrides.rules, command, name) : said;
  };
  // pictures on their way, by field
  let busy = $state<Record<string, boolean>>({});
  // a list of texts as typed: read back from the entries, a new line or a space at the end would be gone at once
  let typed = $state<Record<string, string>>({});
  const entries = (text: string): string[] =>
    text
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
  const lines = (name: string): string => {
    const now = ((at(form.values, name) as string[] | null) ?? []).join('\n');
    const text = typed[name] ?? '';
    // the entries changed otherwise (the server's newer value): those
    return entries(text).join('\n') === now ? text : now;
  };
  // a radio button's value is the choice's position: the values themselves may be dates or ids
  const chosen = (name: string): string | null => {
    const i = (choices[name] ?? []).findIndex((o) => o.value === at(form.values, name));
    return i < 0 ? null : String(i);
  };
</script>

<ChangeForm
  form={anyForm}
  submitLabel={text(ctx.texts, [`command.${Name}`], humanize(Name))}
  {actions}
  ask={ask ?? ctx.ask?.(command)}
  busy={Object.values(busy).some(Boolean)}
>
  {#each fields as [name, s] (name)}
    {const custom = $derived(overrideOf(ctx.overrides.inputs, command, name))}
    {const kind = $derived(fieldKind(s, hints[name], picker(s)))}
    {const own = $derived(choices[name])}
    {#if custom}
      {@render custom(form, name, label(name))}
    {:else if own ?? (kind === 'choices' || kind === 'texts')}
      <div>
        {#if own}
          <RadioGroup
            label={label(name)}
            options={own.map((o, i) => ({ value: String(i), label: o.label }))}
            required
            error={form.error(name) === undefined ? undefined : t(form.error(name) ?? '')}
            bind:value={
              () => chosen(name),
              (v) => {
                setAt(form.values, name, v === null ? null : own[Number(v)]?.value);
                form.touch(name);
              }
            }
          />
        {:else if kind === 'choices'}
          <fieldset class="t-choices">
            <legend>{label(name)}</legend>
            {#each options(s.of ?? s) as o (o.value)}
              <Checkbox
                label={o.label}
                bind:checked={
                  () => ((at(form.values, name) as string[] | null) ?? []).includes(o.value),
                  (on) => {
                    const now = ((at(form.values, name) as string[] | null) ?? []).filter((x) => x !== o.value);
                    // in the order of the boxes: unticked and ticked again it is as it was
                    const all = options(s.of ?? s).map((x) => x.value);
                    setAt(
                      form.values,
                      name,
                      on ? [...now, o.value].sort((a, b) => all.indexOf(a) - all.indexOf(b)) : now,
                    );
                    form.touch(name);
                  }
                }
              />
            {/each}
            {#if form.error(name)}<p class="t-choices-error">{t(form.error(name) ?? '')}</p>{/if}
          </fieldset>
        {:else}
          <!-- a list of texts: one entry per line -->
          <TextField
            label={label(name)}
            multiline
            hint={t('ui.onePerLine')}
            error={form.error(name) === undefined ? undefined : t(form.error(name) ?? '')}
            bind:value={
              () => lines(name),
              (v) => {
                typed[name] = v;
                setAt(form.values, name, entries(v));
              }
            }
            onblur={() => {
              form.touch(name);
            }}
          />
        {/if}
        <FieldConflict
          {form}
          path={name}
          text={(theirs) =>
            [theirs]
              .flat()
              .map((v) => words(v, '', own ?? options(s.of ?? s), t))
              .join(', ')}
        />
      </div>
    {:else if kind === 'reference' || kind === 'references'}
      <ReferenceField
        form={anyForm}
        path={name}
        label={label(name)}
        aggregate={s.id ?? s.of?.id ?? ''}
        multiple={kind === 'references'}
        required={required(name)}
        rules={rules[name]}
      />
    {:else if kind === 'record' || kind === 'records'}
      <RecordFields form={anyForm} path={name} label={label(name)} shape={s} multiple={kind === 'records'} {rules} />
    {:else if kind === 'scan'}
      <ScanField
        form={anyForm}
        path={name}
        label={label(name)}
        formats={ctx.app.scans?.[command]?.[name]?.formats}
        rules={rules[name]}
        required={required(name)}
      />
    {:else if kind === 'formatted'}
      <FormattedField
        form={anyForm}
        path={name}
        label={label(name)}
        rules={textRules(name)}
        stored={from ? () => (from()?.[name] ?? undefined) as FormattedText | undefined : undefined}
        nullable={s.nullable === true}
        required={required(name)}
        bind:busy={() => busy[name] ?? false, (v) => (busy[name] = v)}
      />
    {:else if kind === 'plan' || kind === 'place'}
      <!-- loaded only for who changes one -->
      {#await import('./plans/ScreenPlanField.svelte') then { default: ScreenPlanField }}
        <ScreenPlanField
          form={anyForm}
          path={name}
          label={label(name)}
          place={kind === 'place'}
          field={{ request: command, field: name, id: Object.values(ids)[0] }}
          plans={ctx.plans}
          record={from}
          nullable={s.nullable === true}
          required={required(name)}
          bind:busy={() => busy[name] ?? false, (v) => (busy[name] = v)}
        />
      {:catch}
        <p role="alert">{label(name)}: {t('error.generic')}</p>
      {/await}
    {:else if kind === 'unsupported'}
      <p class="t-unsupported" role="note">
        {t('ui.inputMissing', { name: label(name) })}
        {#if form.error(name)}<span class="t-choices-error">{t(form.error(name) ?? '')}</span>{/if}
      </p>
    {:else}
      <FormField
        form={anyForm}
        path={name}
        label={label(name)}
        type={kind}
        options={options(s)}
        placeholder={kind === 'select' ? t('ui.choose') : undefined}
        rules={rules[name]}
        required={kind !== 'checkbox' && required(name)}
      />
    {/if}
  {/each}
  {#each files as [name, f] (name)}
    {const custom = $derived(overrideOf(ctx.overrides.inputs, command, name))}
    {#if custom}
      {@render custom(form, name, label(name))}
    {:else if f.types.every((type) => type.startsWith('image/'))}
      <PhotoField
        form={anyForm}
        path={name}
        label={label(name)}
        rules={rules[name]}
        required={!f.optional}
        current={photos[name]}
      />
    {:else}
      <p class="t-unsupported" role="note">{t('ui.inputMissing', { name: label(name) })}</p>
    {/if}
  {/each}
</ChangeForm>

<style>
  .t-choices {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-1);
    margin: 0;
    padding: 0;
    border: 0;
    font-size: var(--t-text-sm);
  }
  .t-choices legend {
    padding: 0;
    margin-bottom: var(--t-space-1);
    font-weight: var(--t-weight-medium);
  }
  .t-choices-error {
    margin: 0;
    color: var(--t-color-danger);
    font-size: var(--t-text-xs);
  }
  .t-unsupported {
    margin: 0;
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
  }
</style>
