<!-- What PlanSheetsField loads: the sheets of a plan, to be changed. -->
<script lang="ts">
  import { Button, TextField } from '@clorat/tarol-design';
  import { at } from '@clorat/tarol-svelte';
  import { cleanText } from '@clorat/tarol-richtext/check';
  import { tick, untrack } from 'svelte';
  import FieldConflict from '../FieldConflict.svelte';
  import { setAt } from '../paths.js';
  import { forget, freeName, limits, look, nameOf, prepare, Refused, sameName, type Drawing } from './drawing.js';
  import PlanFits from './PlanFits.svelte';
  import type { PlanSheetsFieldProps } from './props.js';
  import {
    readPlan,
    sameProportions,
    type PlanSheets,
    type PlanSize,
    type StoredPlanPicture,
    type StoredPlanSheet,
  } from './stored.js';
  import { sheetsDe, sheetsEn } from './words-sheets.js';
  import { words } from './words.js';

  let {
    form,
    path,
    label,
    picture,
    upload,
    stored,
    items = [],
    removed = [],
    max = limits.sheets,
    nullable = false,
    required = false,
    busy = $bindable(false),
  }: PlanSheetsFieldProps = $props();
  const say = words({ en: sheetsEn, de: sheetsDe });
  const id = $props.id();
  let root = $state<HTMLFieldSetElement>();
  let chooser = $state<HTMLInputElement>();
  /** What has just become of a sheet, for who doesn't see it. */
  let said = $state('');

  // ---- the plan in the form ----
  const plan = $derived(readPlan(at(form.values, path)) ?? { sheets: [] });
  const saved = $derived(readPlan(stored?.()) ?? { sheets: [] });
  const most = $derived(Math.min(max, limits.sheets));
  const below = $derived(Object.keys(form.errors).filter((p) => p === path || p.startsWith(`${path}.`)));
  $effect(() => {
    const ends = [form.register(path), form.register(`${path}.*`)];
    return () => {
      for (const end of ends) end();
    };
  });
  function put(sheets: readonly StoredPlanSheet[]): void {
    setAt(form.values, path, nullable && sheets.length === 0 ? null : { sheets });
    // what the server said is about the plan as it was
    untrack(() => {
      for (const p of [path, ...below]) form.touch(p);
    });
  }
  const change = (key: string, to: Partial<StoredPlanSheet>): void => {
    put(plan.sheets.map((s) => (s.id === key ? { ...s, ...to } : s)));
  };
  /** What the server said about the whole plan, and about sheets that aren't here. */
  const errors = $derived(
    below.flatMap((p) => {
      const of = p.slice(path.length + 1);
      return plan.sheets.some((s) => s.id === of) ? [] : (form.errors[p] ?? []);
    }),
  );

  // ---- names ----
  /** A name as it is typed, while it is the one in the plan but for the blanks around it. */
  let typed = $state.raw<Readonly<Record<string, string>>>({});
  const nameIn = (s: StoredPlanSheet): string => {
    const now = typed[s.id];
    return now?.trim() === s.name ? now : s.name;
  };
  function rename(s: StoredPlanSheet, text: string): void {
    const clean = cleanText(text, false);
    typed = { ...typed, [s.id]: clean };
    change(s.id, { name: clean.trim() });
  }
  function errorOf(s: StoredPlanSheet): string | undefined {
    const code = form.errors[`${path}.${s.id}`]?.[0];
    if (code !== undefined) return say.code(code);
    if (s.name === '') return say('Plan.NameEmpty');
    if (s.name.length > limits.name) return say('Plan.NameTooLong');
    const twice = plan.sheets.filter((o) => sameName(o.name) === sameName(s.name)).length > 1;
    // the one that was there first keeps it: the other is told
    return twice && saved.sheets.find((o) => o.id === s.id)?.name !== s.name ? say('Plan.NameTwice') : undefined;
  }

  // ---- order, out and back ----
  const button = (key: string, what: string): HTMLButtonElement | null | undefined =>
    root?.querySelector<HTMLButtonElement>(`[data-sheet="${key}"] [data-do="${what}"]`);
  const adds = (): HTMLButtonElement | null | undefined =>
    root?.querySelector<HTMLButtonElement>('.t-sheets-add button');
  async function move(s: StoredPlanSheet, by: -1 | 1): Promise<void> {
    const from = plan.sheets.indexOf(s);
    const to = from + by;
    if (to < 0 || to >= plan.sheets.length) return;
    const next = plan.sheets.filter((o) => o !== s);
    next.splice(to, 0, s);
    put(next);
    said = say('plan.isNow', { name: s.name, n: to + 1, total: next.length });
    await tick();
    // the row was moved in the page, and its button lost the focus
    button(s.id, by < 0 ? 'up' : 'down')?.focus();
  }
  /** What was taken out here. */
  let out = $state.raw<readonly StoredPlanSheet[]>([]);
  const gone = $derived(
    [...out, ...saved.sheets, ...removed].filter(
      (s, i, all) => !plan.sheets.some((o) => o.id === s.id) && all.findIndex((o) => o.id === s.id) === i,
    ),
  );
  const onSheet = (key: string): typeof items => items.filter((i) => i.place?.sheet === key && !i.gone);
  async function remove(s: StoredPlanSheet): Promise<void> {
    const next = plan.sheets[plan.sheets.indexOf(s) + 1] ?? plan.sheets[plan.sheets.indexOf(s) - 1];
    out = [...out.filter((o) => o.id !== s.id), s];
    if (asked?.sheet.id === s.id) answer('cancel');
    drop(s.id);
    put(plan.sheets.filter((o) => o !== s));
    said = say('plan.isRemoved', { name: s.name });
    await tick();
    (next ? button(next.id, 'remove') : adds())?.focus();
  }
  async function putBack(s: StoredPlanSheet): Promise<void> {
    if (full()) return;
    // where it was: before the first one that was saved after it
    const was = (o: StoredPlanSheet): number => saved.sheets.findIndex((x) => x.id === o.id);
    const before = was(s) < 0 ? -1 : plan.sheets.findIndex((o) => was(o) > was(s));
    const next = [...plan.sheets];
    next.splice(before < 0 ? next.length : before, 0, s);
    put(next);
    said = say('plan.isPutBack', { name: s.name });
    await tick();
    button(s.id, 'remove')?.focus();
  }

  // ---- pictures on their way ----
  interface Coming {
    readonly key: string;
    readonly name: string;
    readonly file: File;
    /** The sheet whose drawing it will be; without it, it will be a new one. */
    readonly to?: string | undefined;
    readonly state: 'waiting' | 'preparing' | 'sending' | 'failed';
    readonly progress?: number | undefined;
    readonly code?: string | undefined;
    readonly abort: AbortController;
  }
  let coming = $state.raw<readonly Coming[]>([]);
  /** Why something can't be done: the code, and what it needs in words. */
  let notice = $state.raw<string>();
  $effect.pre(() => {
    busy = coming.some((c) => c.state !== 'failed');
  });
  const set = (key: string, to: Partial<Coming>): void => {
    coming = coming.map((c) => (c.key === key ? { ...c, ...to } : c));
  };
  /** Where pictures are that were chosen here. They needn't be asked for. */
  const here: Record<string, string> = {};
  const addresses: Record<string, string | Promise<string>> = {};
  /** Where a picture is. Asked for once: an address is often signed, and another one each time. */
  function addressOf(p: StoredPlanPicture): string | Promise<string> {
    const file = p.small ?? p.id;
    const known = here[p.id] ?? addresses[file];
    if (known !== undefined) return known;
    const made = picture(file);
    addresses[file] = made;
    return made;
  }
  function full(): boolean {
    const n = plan.sheets.length + coming.filter((c) => c.to === undefined).length;
    notice = n >= most ? say('Plan.TooManySheets', { max: most }) : undefined;
    return n >= most;
  }

  let line = Promise.resolve();
  function send(file: File, to?: string): void {
    if (to === undefined && full()) return;
    const c: Coming = {
      key: crypto.randomUUID(),
      name: nameOf(file.name),
      file,
      to,
      state: 'waiting',
      abort: new AbortController(),
    };
    // a drawing that was still on its way for this sheet isn't wanted any more
    if (to !== undefined) drop(to);
    coming = [...coming, c];
    queue(c);
  }
  /** One after the other: a phone has room for one unpacked drawing, and a small server for one that is sent. */
  function queue(c: Coming): void {
    line = line.then(() => bring(c));
  }
  async function bring({ key, file, to, abort, name }: Coming): Promise<void> {
    const { signal } = abort;
    const isWanted = (): boolean => !signal.aborted && coming.some((c) => c.key === key);
    if (!isWanted()) return;
    let drawing: Drawing | undefined;
    try {
      set(key, { state: 'preparing' });
      const ready = await made(async () => {
        drawing = await look(file, root?.ownerDocument ?? document);
        return prepare(drawing);
      });
      if (!isWanted()) return;
      set(key, { state: 'sending' });
      const share = ready.small ? 0.9 : 1;
      const sent = async (blob: Blob, from: number, part: number): Promise<string> =>
        upload(blob, {
          name: file.name,
          signal,
          progress: (p) => {
            set(key, { progress: from + p * part });
          },
        });
      const main = await sent(ready.picture, 0, share);
      const small = ready.small && isWanted() ? await sent(ready.small, share, 1 - share) : undefined;
      if (!isWanted()) return;
      here[main] = URL.createObjectURL(ready.small ?? ready.picture);
      coming = coming.filter((c) => c.key !== key);
      const own = {
        id: main,
        width: ready.width,
        height: ready.height,
        ...(small === undefined ? {} : { small }),
      };
      const sheet = plan.sheets.find((s) => s.id === to);
      if (sheet) {
        change(sheet.id, { picture: own });
        said = say('plan.isReplaced', { name: sheet.name });
      } else if (to === undefined) {
        const free = freeName(
          cleanText(name, false).trim() || label,
          plan.sheets.map((s) => s.name),
        );
        // an id of its own, always: the places of another sheet would be on this one
        put([...plan.sheets, { id: crypto.randomUUID(), name: free, picture: own }]);
        said = say('plan.isAdded', { name: free });
      }
    } catch (e) {
      const code = (e as { code?: unknown } | undefined)?.code;
      if (isWanted())
        set(key, { state: 'failed', code: typeof code === 'string' ? code : 'Network', progress: undefined });
    } finally {
      if (drawing) forget(drawing);
    }
  }
  /** What the browser does itself: if that fails without a reason, it can't read the picture. */
  async function made<T>(make: () => Promise<T>): Promise<T> {
    try {
      return await make();
    } catch (e) {
      throw e instanceof Refused ? e : new Refused('plan.broken');
    }
  }
  /** Gives up what is on its way for a sheet, or by its own key. */
  function drop(key: string): void {
    for (const c of coming) if (c.key === key || c.to === key) c.abort.abort();
    coming = coming.filter((c) => c.key !== key && c.to !== key);
  }
  function again(c: Coming): void {
    const next: Coming = { ...c, state: 'waiting', code: undefined, abort: new AbortController() };
    coming = coming.map((o) => (o.key === c.key ? next : o));
    queue(next);
  }
  $effect(() => () => {
    for (const c of untrack(() => coming)) c.abort.abort();
    const open = untrack(() => asked);
    if (open) forget(open.drawing);
    for (const url of Object.values(here)) URL.revokeObjectURL(url);
  });

  // ---- a new drawing for a sheet ----
  interface Asked {
    readonly sheet: StoredPlanSheet;
    /** The picture as it is saved. */
    readonly was: StoredPlanPicture;
    readonly old: PlanSize;
    readonly drawing: Drawing;
    /** Its proportions are others: there is nothing to ask. */
    readonly other: boolean;
  }
  let asked = $state.raw<Asked>();
  let target: string | undefined;
  /** The saved pictures, where the application doesn't give them. */
  const first: Record<string, StoredPlanPicture | undefined> = {};
  /** What can't be the drawing of a sheet, by the sheet. */
  let wrong = $state.raw<Readonly<Record<string, string | undefined>>>({});
  async function replace(key: string, file: File): Promise<void> {
    if (asked) answer('cancel');
    const now = plan.sheets.find((s) => s.id === key)?.picture;
    // without `stored`, what wasn't sent from here is saved
    if (now && here[now.id] === undefined) first[key] = now;
    const was = stored ? saved.sheets.find((s) => s.id === key)?.picture : first[key];
    wrong = { ...wrong, [key]: undefined };
    // nothing can stand on a sheet that was never saved
    if (!was) {
      send(file, key);
      return;
    }
    let drawing: Drawing;
    try {
      drawing = await made(() => look(file, root?.ownerDocument ?? document));
    } catch (e) {
      wrong = { ...wrong, [key]: (e as Refused).code };
      return;
    }
    const sheet = plan.sheets.find((s) => s.id === key);
    const { width = 0, height = 0 } = was;
    if (!sheet || asked) {
      forget(drawing);
      return;
    }
    const old = width > 0 ? { width, height } : drawing;
    asked = { sheet, was, old, drawing, other: !sameProportions(drawing, old) };
  }
  function answer(a: 'yes' | 'no' | 'cancel'): void {
    if (!asked) return;
    const { sheet, drawing } = asked;
    asked = undefined;
    forget(drawing);
    if (a !== 'cancel') send(drawing.file, a === 'yes' ? sheet.id : undefined);
    void tick().then(() => button(sheet.id, 'new')?.focus());
  }
  const size = (s: PlanSize): string => `${say.number(s.width)} × ${say.number(s.height)}`;

  function choose(to?: string): void {
    if (!chooser || (to === undefined && full())) return;
    target = to;
    chooser.multiple = to === undefined;
    chooser.click();
  }
  function chosen(files: readonly File[]): void {
    notice = undefined;
    const [first] = files;
    if (target === undefined) for (const f of files) send(f);
    else if (first) void replace(target, first);
  }
  const inWords = (theirs: PlanSheets | null): string =>
    (readPlan(theirs) ?? { sheets: [] }).sheets
      .map(({ id: key, name, picture: p }) => {
        const mine = plan.sheets.find((s) => s.id === key)?.picture.id;
        return mine === undefined || mine === p.id ? name : say('plan.another', { name });
      })
      .join(', ');
  const on = $derived(!form.pending);
</script>

{#snippet way(c: Coming)}
  <div class="t-sheets-coming">
    <span role={c.state === 'failed' ? 'alert' : undefined}>
      {c.to === undefined ? `${c.name}: ` : ''}{c.state === 'failed'
        ? say.code(c.code, { max: '10 MB' })
        : say(`plan.${c.state}`)}
    </span>
    {#if c.state === 'sending'}
      <progress value={c.progress} max="1" aria-label={c.name}></progress>
    {/if}
    {#if c.state === 'failed'}
      <Button
        variant="secondary"
        onclick={() => {
          again(c);
        }}
      >
        {say('plan.again')}
      </Button>
    {/if}
    <Button
      variant="secondary"
      onclick={() => {
        drop(c.key);
        (c.to === undefined ? adds() : button(c.to, 'new'))?.focus();
      }}
    >
      {say(c.state === 'failed' ? 'plan.leave' : 'plan.cancel')}
    </Button>
  </div>
{/snippet}

{#snippet act(s: StoredPlanSheet, what: string, says: string, name: string, onclick: () => void, off = false)}
  <!-- one that can't be used keeps the focus: it may be what somebody has just pressed -->
  <Button
    variant="secondary"
    data-do={what}
    aria-label={say(name, { name: s.name })}
    aria-disabled={off || !on}
    onclick={() => {
      if (!off && on) onclick();
    }}
  >
    {say(says)}
  </Button>
{/snippet}

<!-- a PDF can be chosen too: then it is said what to do with it -->
<input
  bind:this={chooser}
  type="file"
  hidden
  accept="image/jpeg,image/png,image/webp,application/pdf"
  onchange={(e) => {
    const files = [...(e.currentTarget.files ?? [])];
    // the same file again is a choice too
    e.currentTarget.value = '';
    chosen(files);
  }}
/>
<div>
  <fieldset bind:this={root} class="t-sheets" aria-describedby="{id}-hint">
    <legend>
      {label}{#if required}<span class="t-sheets-hint">&nbsp;({say('ui.required')})</span>{/if}
    </legend>
    {#if plan.sheets.length > 0}
      <ol>
        {#each plan.sheets as s, i (s.id)}
          {const error = $derived(errorOf(s))}
          <li data-sheet={s.id}>
            <span class="t-sheets-picture">
              {#key s.picture.id}{#await addressOf(s.picture) then src}<img
                    {src}
                    alt=""
                    decoding="async"
                  />{/await}{/key}
            </span>
            <div class="t-sheets-name">
              <TextField
                label={say('plan.name')}
                maxlength={limits.name}
                readonly={!on}
                {error}
                bind:value={
                  () => nameIn(s),
                  (v) => {
                    rename(s, v);
                  }
                }
              />
            </div>
            <div class="t-sheets-actions">
              {@render act(s, 'new', 'plan.newDrawing', 'plan.newDrawingFor', () => {
                choose(s.id);
              })}
              {@render act(s, 'up', 'plan.up', 'plan.upNamed', () => void move(s, -1), i === 0)}
              {@render act(
                s,
                'down',
                'plan.down',
                'plan.downNamed',
                () => void move(s, 1),
                i === plan.sheets.length - 1,
              )}
              {@render act(s, 'remove', 'plan.remove', 'plan.removeNamed', () => void remove(s))}
            </div>
            {#if wrong[s.id] !== undefined}<p class="t-sheets-error" role="alert">{say.code(wrong[s.id])}</p>{/if}
            {#each coming.filter((c) => c.to === s.id) as c (c.key)}{@render way(c)}{/each}
            {#if asked?.sheet.id === s.id}
              {const { was, old, drawing, other } = $derived(asked)}
              <div class="t-sheets-asked">
                {#if other}
                  <p class="t-sheets-error" role="alert">
                    {say('plan.otherForm', { now: size(drawing), before: size(old) })}
                  </p>
                  <div class="t-sheets-actions">
                    <Button
                      onclick={() => {
                        answer('no');
                      }}
                    >
                      {say('plan.asNew')}
                    </Button>
                    <Button
                      variant="secondary"
                      onclick={() => {
                        answer('cancel');
                      }}
                    >
                      {say('plan.cancel')}
                    </Button>
                  </div>
                {:else}
                  <PlanFits
                    name={s.name}
                    before={picture(was.id)}
                    {old}
                    {drawing}
                    items={onSheet(s.id)}
                    {say}
                    onanswer={answer}
                  />
                {/if}
              </div>
            {/if}
          </li>
        {/each}
      </ol>
    {:else if coming.length === 0}<p class="t-sheets-hint">{say('plan.noSheets')}</p>{/if}
    {#each coming.filter((c) => c.to === undefined) as c (c.key)}{@render way(c)}{/each}

    <div class="t-sheets-add">
      <Button
        variant="secondary"
        aria-disabled={!on}
        onclick={() => {
          if (on) choose();
        }}
      >
        {say('plan.add')}
      </Button>
      <span id="{id}-hint" class="t-sheets-hint">{say('plan.addHint')}</span>
    </div>
    {#if notice !== undefined}<p class="t-sheets-error" role="alert">{notice}</p>{/if}
    {#each errors as code, i (i)}<p class="t-sheets-error" role="alert">{say.code(code, { max: most })}</p>{/each}

    {#if gone.length > 0}
      <div class="t-sheets-gone" role="group" aria-label={say('plan.removed')}>
        <strong>{say('plan.removed')}</strong>
        <ul>
          {#each gone as s (s.id)}
            {const n = $derived(onSheet(s.id).length)}
            <li data-sheet={s.id}>
              <span class="t-sheets-name">
                {s.name}
                {#if n > 0}<small>{say('plan.stood', { n })}</small>{/if}
              </span>
              {@render act(s, 'back', 'plan.putBack', 'plan.putBackNamed', () => void putBack(s))}
            </li>
          {/each}
        </ul>
      </div>
    {/if}
    <span class="t-sheets-hidden" role="status">{said}</span>
  </fieldset>
  <FieldConflict {form} {path} text={inWords} />
</div>

<style>
  .t-sheets {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-3);
    inline-size: 100%;
    min-inline-size: 0;
    margin: 0;
    padding: 0;
    border: 0;
    font-size: var(--t-text-sm);
    overflow-wrap: anywhere;
  }
  legend {
    margin-block-end: var(--t-space-1);
    padding: 0;
    font-weight: var(--t-weight-medium);
  }
  p {
    margin: 0;
  }
  ol,
  ul {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: var(--t-space-2) var(--t-space-3);
    align-items: center;
    padding-block: var(--t-space-3);
    border-block-end: 1px solid var(--t-color-border);
  }
  .t-sheets-picture {
    flex: none;
    inline-size: 6rem;
    block-size: 4rem;
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-1);
    background: #fff;
    overflow: hidden;
  }
  img {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: contain;
  }
  .t-sheets-name {
    flex: 1 1 10rem;
    min-inline-size: 0;
  }
  small {
    display: block;
    color: var(--t-color-fg-muted);
  }
  .t-sheets-actions,
  .t-sheets-coming {
    display: flex;
    flex-wrap: wrap;
    gap: var(--t-space-2);
    align-items: center;
  }
  .t-sheets-coming,
  .t-sheets-asked,
  li > .t-sheets-error {
    flex: 1 1 100%;
    min-inline-size: 0;
  }
  .t-sheets-asked {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-2);
    padding: var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
  }
  .t-sheets-actions :global([aria-disabled='true']) {
    opacity: 0.55;
    cursor: not-allowed;
  }
  progress {
    inline-size: 8rem;
    accent-color: var(--t-color-accent);
  }
  .t-sheets-add {
    display: flex;
    flex-wrap: wrap;
    gap: var(--t-space-2) var(--t-space-3);
    align-items: center;
  }
  .t-sheets-hint {
    color: var(--t-color-fg-muted);
    font-weight: normal;
  }
  .t-sheets-add .t-sheets-hint {
    flex: 1 1 14rem;
  }
  .t-sheets-error {
    color: var(--t-color-danger);
  }
  .t-sheets-hidden {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  @media (pointer: coarse) {
    .t-sheets {
      --t-control-height: 2.75rem;
    }
  }
</style>
