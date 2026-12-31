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
  import type { TextRules } from '../form/check.js';
  import type { FormattedText, Names, Part, Run } from '../form/types.js';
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
  import { getMessages, VisuallyHidden } from '@clorat/tarol-design';
  import { mount, unmount, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { isAddress, limits, type TextError } from '../form/check.js';
  import { normal, partJson, toJson } from '../form/normal.js';
  import { usageOf, type TextUsage } from '../form/usage.js';
  import type { AskedKey, CellPlace, Editor } from '../editor.js';
  import AskDialog from './AskDialog.svelte';
  import AskedList from './AskedList.svelte';
  import FormattedTextView from './FormattedTextView.svelte';
  import { Asking, type Found } from './found.svelte.js';
  import Icon from './Icon.svelte';
  import { icons } from './icons.js';
  import KeysDialog from './KeysDialog.svelte';
  import LinkDialog from './LinkDialog.svelte';
  import PictureBar from './PictureBar.svelte';
  import { linkHere, type LinkHere } from './place.js';
  import { sayLost, sayProblem } from './problems.js';
  import { wordsOf } from './say.js';
  import TableGrips from './TableGrips.svelte';
  import TablePicker from './TablePicker.svelte';
  import TextLook from './TextLook.svelte';
  import Toolbar from './Toolbar.svelte';
  import { tableHere, toolsOf } from './tools.js';
  import UploadBox from './UploadBox.svelte';
  import { editorWords } from './words-editor.js';

  let {
    value = $bindable(),
    rules,
    label,
    stored,
    names = {},
    kinds = [],
    styles = {},
    lang,
    scope,
    readOnly = false,
    disabled = false,
    required = false,
    description,
    error,
    search,
    image,
    upload,
    pictures,
    pictureOf,
    problem,
    busy = $bindable(false),
    onfollow,
  }: FormattedTextEditorProps = $props();
  const say = wordsOf(editorWords);
  const t = getMessages();
  const id = $props.id();

  let root = $state<HTMLDivElement>();
  let host = $state<HTMLDivElement>();
  let head = $state<HTMLDivElement>();
  let files = $state<HTMLInputElement>();
  let toolbar = $state<Toolbar>();
  let editor = $state.raw<Editor>();
  let failed = $state(false);
  let width = $state(0);
  let barWidth = $state(0);
  /** Counts the changes of the text or of what is selected, once per frame: what is on is read again. */
  let tick = $state(0);
  /** The same for what only stands beside the text: it was scrolled, or drawn. */
  let moved = $state(0);
  let dialog = $state<'link' | 'table' | 'start' | 'keys' | 'describe'>();
  let link = $state.raw<LinkHere>({ address: '' });
  let toDos = $state.raw<readonly TextError[]>([]);
  let listed = $state(false);
  let usage = $state.raw<TextUsage>();
  let lost = $state.raw<ReturnType<typeof sayLost>>();
  let said = $state('');
  let notSent = $state(0);
  /** What was chosen here: its name is known before the application gives it. */
  let chosen = $state.raw<Names>({});
  let replacing: string | undefined;

  const phone = new MediaQuery('(pointer: coarse) and (width < 40rem)');
  const compact = $derived(phone.current || (width > 0 && width < 640));
  const still = $derived(readOnly || disabled);
  const asking = new Asking(() => search);
  const newer = $derived(value.v !== 1);

  /**
   * The engine, once it is loaded: for a command of the application that comes from beside the toolbar, such as an own block
   * whose dialog was just closed.
   */
  export function engine(): Editor | undefined {
    return editor;
  }

  // --- the text

  /** What the editor holds, to know what comes from outside. */
  let last: FormattedText | undefined;
  const same = (a: FormattedText, b: FormattedText): boolean =>
    (a.v === b.v && Object.is(a.parts, b.parts)) || toJson(normal(a)) === toJson(normal(b));
  function changed(): void {
    if (!editor) return;
    const now = editor.stored();
    // a paragraph more at the end is no change of what is stored, nor is a part that was only made anew
    const before = last?.parts;
    const other = (p: Part, i: number): boolean =>
      p !== before?.[i] && (!before?.[i] || partJson(p) !== partJson(before[i]));
    if (now.parts.length !== before?.length || now.parts.some(other)) value = last = now;
    look();
    refresh();
  }
  $effect(() => {
    const to = value;
    if (!editor || (last && same(to, last))) return;
    untrack(() => {
      editor?.load(to);
      last = editor?.stored();
      lost = undefined;
      look();
      refresh();
    });
  });
  $effect(() => {
    if (stored) editor?.saved(stored);
  });
  $effect(() => {
    if (editor) editor.readOnly = still;
    refresh();
  });
  $effect(() => {
    if (editor && JSON.stringify(editor.rules) !== JSON.stringify(rules)) editor.rules = rules;
  });
  $effect(() => {
    const all = Object.fromEntries(
      [...new Set([...Object.keys(names), ...Object.keys(chosen)])].map((kind) => [
        kind,
        { ...chosen[kind], ...names[kind] },
      ]),
    );
    if (editor && JSON.stringify(editor.names) !== JSON.stringify(all)) editor.names = all;
  });

  // --- once per frame

  let frame = 0;
  let what: 'tick' | 'moved' | undefined;
  function soon(which: 'tick' | 'moved'): void {
    if (which === 'tick' || !what) what = which;
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      if (what === 'tick') tick++;
      moved++;
      what = undefined;
    });
  }
  const refresh = (): void => {
    soon('tick');
  };

  let looking: ReturnType<typeof setTimeout> | undefined;
  /** What is to do and how near the limit is, when nobody types for a moment: it goes through the whole text. */
  function look(): void {
    clearTimeout(looking);
    looking = setTimeout(() => {
      if (!editor) return;
      toDos = editor.toDos();
      if (toDos.length === 0) listed = false;
      usage = usageOf(editor.rules, editor.stored());
    }, 400);
  }

  // --- the engine

  $effect(() => {
    const at = host;
    if (!at || newer) return;
    let live = true;
    let end: (() => void) | undefined;
    untrack(() => {
      void import('../editor.js').then(
        ({ createEditor }) => {
          if (live) end = begin(at, createEditor);
        },
        (e: unknown) => {
          failed = live;
          reportError(e);
        },
      );
    });
    return () => {
      live = false;
      end?.();
    };
  });

  let fade: ReturnType<typeof setTimeout> | undefined;
  function begin(at: HTMLElement, create: typeof import('../editor.js').createEditor): () => void {
    let images = 0;
    let onWay = 0;
    const made = create({
      text: value,
      rules,
      label,
      names,
      extensions: kinds,
      styles,
      ...(lang === undefined ? {} : { lang }),
      ...(scope === undefined ? {} : { scope }),
      ...(image ? { image } : {}),
      ...(upload ? { upload } : {}),
      ...(pictures ? { pictures } : {}),
      ...(pictureOf ? { pictureOf } : {}),
      ...(onfollow ? { onFollow: onfollow } : {}),
      readOnly: still,
      onChange: changed,
      onSelect: refresh,
      onDrawn() {
        soon('moved');
      },
      onObject(event, part) {
        const sort = part.kind === 'image' || part.kind === 'table' ? part.kind : 'other';
        said = say(`${event}.${sort}`, { what: part.alt ?? say.own('kind', part.kind) });
      },
      onLost(now) {
        const { images: allowed } = editor?.rules ?? rules;
        const full = made.parts().filter((p) => p.kind === 'image').length + made.uploads.length >= limits.images;
        lost = sayLost(say, now, { pictures: !allowed || !upload ? 'no' : full ? 'full' : 'yes', most: limits.images });
        if (lost.words.length === 0) lost = undefined;
        clearTimeout(fade);
        if (lost?.quiet) fade = setTimeout(() => (lost = undefined), 6000);
      },
      onError: reportError,
      onUploads() {
        const there = made.parts().filter((p) => p.kind === 'image').length;
        if (made.uploads.length < onWay && there > images) said = say('sent');
        [images, onWay] = [there, made.uploads.length];
        busy = made.busy;
        notSent = made.uploads.filter((u) => u.state === 'failed').length;
        refresh();
      },
      drawUpload(target, first) {
        const box = mount(UploadBox, { target, props: { first, say, problem } });
        return {
          update: box.update,
          focus: box.focus,
          destroy() {
            void unmount(box);
          },
        };
      },
      onAsked(asked) {
        if (!search) return;
        // a blank directly behind the sign: it was meant as a sign
        if (asked?.words.startsWith(' ')) made.closeAsked();
        else asking.ask(asked?.words ?? null, asked?.target.split(','));
      },
      onAskedKey,
      onOpen(asked) {
        if (asked === 'toolbar') toolbar?.focus();
        else if (asked === 'link') openDialog('link');
        else if (asked === 'table') toolbar?.open('table');
        else if (!still) openDialog('describe');
      },
      covered() {
        const bar = head?.offsetHeight ?? 0;
        const by = (name: string): number =>
          root ? parseFloat(getComputedStyle(root).getPropertyValue(name)) || 0 : 0;
        return phone.current
          ? { above: 0, below: bar + by('--keyboard') }
          : { above: bar + by('--t-richtext-top'), below: 0 };
      },
    });
    made.mount(at);
    editor = made;
    last = made.stored();
    look();
    return () => {
      made.destroy();
      editor = undefined;
      last = undefined;
      clearTimeout(looking);
      clearTimeout(fade);
      asking.ask(null);
    };
  }

  // --- what stands beside the text

  $effect(() => {
    if (!editor) return;
    const move = (): void => {
      soon('moved');
    };
    // whatever scrolls, a frame around a table too
    addEventListener('scroll', move, { capture: true, passive: true });
    addEventListener('resize', move);
    return () => {
      removeEventListener('scroll', move, { capture: true });
      removeEventListener('resize', move);
    };
  });
  $effect(() => {
    const at = visualViewport;
    if (!phone.current || !at || !root) return;
    const to = root;
    const place = (): void => {
      // zoomed by fingers the window is small as well, without a keyboard
      const keyboard = at.scale > 1 ? 0 : Math.max(0, innerHeight - at.height - at.offsetTop);
      to.style.setProperty('--keyboard', `${String(Math.round(keyboard))}px`);
    };
    place();
    at.addEventListener('resize', place);
    at.addEventListener('scroll', place);
    return () => {
      at.removeEventListener('resize', place);
      at.removeEventListener('scroll', place);
    };
  });
  $effect(() => {
    const at = editor?.element;
    if (!at) return;
    const set = (name: string, to: string | undefined): void => {
      if (to === undefined || to === '') at.removeAttribute(name);
      else at.setAttribute(name, to);
    };
    const open = asking.words !== null;
    set('aria-describedby', [description ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' '));
    set('aria-invalid', error ? 'true' : undefined);
    set('aria-required', required ? 'true' : undefined);
    set('aria-autocomplete', search ? 'list' : undefined);
    set('aria-controls', open && asking.found.length > 0 ? `${id}-asked` : undefined);
    set('aria-activedescendant', open && asking.found.length > 0 ? `${id}-asked-${String(asking.active)}` : undefined);
  });
  $effect(() => {
    if (asking.words !== null && asking.state === 'found') said = say('asked.found', { n: asking.found.length });
  });

  const tools = $derived.by(() => {
    void tick;
    return editor
      ? toolsOf({
          editor,
          rules,
          say,
          kinds,
          search: !!search,
          upload: !!upload,
          compact,
          still,
          choose,
          open(which) {
            if (which === 'picture') pick();
            else openDialog(which);
          },
        })
      : { tools: [], more: [] };
  });
  /** What is selected, for the bar of a picture, the grips of a table and the line about a link. */
  const here = $derived.by(() => {
    void tick;
    if (!editor || still) return {};
    const selection = editor.selection();
    const part = selection.kind === 'part' ? editor.parts().find((p) => p.id === selection.part) : undefined;
    const table = tableHere(editor);
    const end = selection.kind === 'part' ? undefined : selection.head;
    const cell: CellPlace | undefined =
      table?.inside && end?.row !== undefined && end.column !== undefined
        ? { row: end.row, column: end.column }
        : undefined;
    const to = editor.on('link') === true ? linkHere(editor.parts(), selection).address : '';
    return { picture: part?.kind === 'image' ? part : undefined, table: cell && table?.part.id, cell, address: to };
  });
  /** Where something is in the element with the text. */
  const boxes = $derived.by(() => {
    void moved;
    const at = host?.getBoundingClientRect();
    if (!editor || !at || !head) return {};
    const { picture, table, cell } = here;
    const bar = phone.current ? 0 : head.getBoundingClientRect().bottom - at.top;
    const box = picture && editor.box({ part: picture.id });
    const [whole, row, column] =
      cell && table
        ? [
            editor.box({ part: table }),
            editor.box({ part: table, row: cell.row }),
            editor.box({ part: table, column: cell.column }),
          ]
        : [];
    return {
      // above the picture, but never under the toolbar and never below the picture
      picture: box && {
        x: Math.max(0, Math.min(box.left - at.left, at.width - barWidth)),
        y: Math.min(Math.max(box.top - at.top, bar + 48), box.bottom - at.top),
      },
      row: whole && row && { x: Math.max(18, whole.left - at.left), y: row.top - at.top, size: row.height },
      column:
        whole && column && column.right > whole.left && column.left < whole.right
          ? {
              x: Math.max(whole.left, column.left) - at.left,
              y: whole.top - at.top,
              size: Math.min(whole.right, column.right) - Math.max(whole.left, column.left),
            }
          : undefined,
    };
  });
  const asked = $derived.by(() => {
    void moved;
    return asking.words === null ? undefined : editor?.box('asked');
  });

  // --- what somebody does

  function choose(name: string, arg?: unknown): void {
    editor?.run(name, arg);
    editor?.focus();
  }
  function onAskedKey(key: AskedKey): boolean {
    const found = asking.words === null ? undefined : asking.found[asking.active];
    if (!found || key === 'Escape') return false;
    if (key === 'ArrowDown') asking.move(1);
    else if (key === 'ArrowUp') asking.move(-1);
    else take(found);
    return true;
  }
  function take({ target, id: to, name }: Found): void {
    chosen = { ...chosen, [target]: { ...chosen[target], [to]: name } };
    // the name stands in the text at once, not only when the props come back
    if (editor) editor.names = { ...editor.names, [target]: { ...editor.names[target], [to]: name } };
    choose('insertTarget', { target, id: to });
  }
  function openDialog(which: typeof dialog): void {
    if (!editor || still) {
      if (which === 'keys') dialog = which;
      return;
    }
    if (which === 'link') {
      if (!rules.webLinks) return;
      link = linkHere(editor.parts(), editor.selection());
    }
    if (which === 'describe' && !here.picture) return;
    dialog = which;
  }
  function closeDialog(): void {
    dialog = undefined;
    editor?.focus();
  }
  function pick(replace?: string): void {
    replacing = replace;
    if (files) files.multiple = replace === undefined;
    files?.click();
  }
  function picked(): void {
    const all = [...(files?.files ?? [])];
    if (files) files.value = ''; // the same file again is a choice too
    if (all.length > 0) editor?.upload(all, replacing === undefined ? undefined : { replace: replacing });
    editor?.focus();
  }
  const startOf = (): number => {
    const selection = editor?.selection();
    const at = selection?.kind === 'text' ? selection.head.part : selection?.part;
    return editor?.parts().find((p) => p.id === at)?.start ?? 1;
  };
</script>

{#snippet linkLine()}
  {#if here.address}
    <span class="t-address">{here.address}</span>
    {#if isAddress(here.address)}
      <a href={here.address} target="_blank" rel="noopener noreferrer">{say('link.open')}</a>
    {/if}
    {#if rules.webLinks}
      <button
        type="button"
        onclick={() => {
          openDialog('link');
        }}
      >
        {say('link.change')}
      </button>
    {/if}
  {/if}
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={root}
  bind:clientWidth={width}
  class={['t-richtext', { 't-phone': phone.current, 't-disabled': disabled }]}
  aria-busy={!editor && !newer && !failed ? 'true' : undefined}
  onfocusout={(e) => {
    if (!(e.relatedTarget instanceof Node && root?.contains(e.relatedTarget))) editor?.closeAsked();
  }}
>
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <span
    class="t-label"
    onclick={() => {
      editor?.focus();
    }}
  >
    {label}{#if required}<span class="t-required">&nbsp;({t('ui.required')})</span>{/if}
  </span>
  {#if newer}
    <p class="t-line">{say('newerText.write')}</p>
  {:else}
    <div class={['t-field', { 't-invalid': !!error }]}>
      <div bind:this={head} class="t-head">
        {#if asking.words !== null && phone.current}
          <AskedList id="{id}-asked" {asking} {say} strip at={undefined} onchoose={take} />
        {/if}
        {#if phone.current && here.address}<div class="t-line t-link">{@render linkLine()}</div>{/if}
        <Toolbar
          bind:this={toolbar}
          {...tools}
          {say}
          {compact}
          below={phone.current}
          look={editor?.element?.dataset['richtext']}
          onescape={() => editor?.focus()}
        />
      </div>
      {#if lost}
        <div class="t-lost">
          <div>
            {#each lost.words as words (words)}<p>{words}</p>{/each}
          </div>
          <button
            type="button"
            aria-label={say('close')}
            onclick={() => {
              lost = undefined;
              editor?.focus();
            }}
          >
            <Icon path={icons.close} size={18} />
          </button>
        </div>
      {/if}
      <div class="t-text">
        {#if !editor}
          <div class="t-before">
            <FormattedTextView text={value} {names} {kinds} {styles} {image} {lang} enlarge={false} />
          </div>
        {/if}
        <TextLook bind:element={host} />
        {#if editor && here.picture && boxes.picture}
          {const picture = $derived(here.picture)}
          <div
            class="t-over"
            bind:offsetWidth={barWidth}
            style:left="{boxes.picture.x}px"
            style:top="{boxes.picture.y}px"
          >
            {#key tick}
              <PictureBar
                {say}
                {editor}
                part={picture}
                upload={!!upload}
                {choose}
                ondescribe={() => {
                  openDialog('describe');
                }}
                onreplace={() => {
                  pick(picture.id);
                }}
              />
            {/key}
          </div>
        {/if}
        {#if editor && here.table && here.cell && boxes.row && boxes.column}
          <TableGrips
            {say}
            {editor}
            part={here.table}
            at={here.cell}
            row={boxes.row}
            column={boxes.column}
            {tick}
            {choose}
          />
        {/if}
      </div>
    </div>
    {#if failed}<p class="t-error">{say('loading.failed')}</p>{/if}
    {#if asking.words !== null && !phone.current}
      <AskedList id="{id}-asked" {asking} {say} strip={false} at={asked} onchoose={take} />
    {/if}
    <!-- it has its place before there is something to say: what stands below doesn't jump -->
    <div class="t-line">
      {#if !phone.current}{@render linkLine()}{/if}
      {#if toDos.length > 0}
        <button
          type="button"
          aria-expanded={listed}
          aria-controls="{id}-todos"
          onclick={() => {
            listed = !listed;
          }}
        >
          {say(toDos.length >= limits.errors ? 'toDos.many' : 'toDos', { n: toDos.length })}
        </button>
      {/if}
      {#if usage && usage.part >= 0.8}
        <span class={{ 't-error': usage.part > 1 }}>
          {say(`usage.${usage.of}`, {
            percent: Math.floor(usage.part * 100),
            n: Math.round(usage.part * limits.images),
            most: limits.images,
          })}
        </span>
      {/if}
      {#if busy}<span>{say('sending')}</span>{/if}
      {#if notSent > 0}<span class="t-error">{say('sending.failed', { n: notSent })}</span>{/if}
    </div>
    {#if listed}
      <ul id="{id}-todos" class="t-todos">
        {#each toDos as toDo, i (i)}
          <li>
            {#if toDo.path}
              <button
                type="button"
                onclick={() => {
                  editor?.goTo(toDo.path);
                }}
              >
                {sayProblem(say, toDo)}
              </button>
            {:else}{sayProblem(say, toDo)}{/if}
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
  {#if description}<p id="{id}-hint" class="t-hint">{description}</p>{/if}
  {#if error}<p id="{id}-error" class="t-error">{error}</p>{/if}
  <div role="status"><VisuallyHidden>{said}{lost ? ` ${lost.words.join(' ')}` : ''}</VisuallyHidden></div>
  <input bind:this={files} type="file" accept="image/*" hidden onchange={picked} />
</div>

{#if editor && dialog === 'link'}
  <LinkDialog {say} here={link} onapply={(to) => !!editor?.run('link', to)} onclose={closeDialog} />
{:else if editor && dialog === 'describe' && here.picture}
  <AskDialog
    {say}
    ask="description"
    value={here.picture.alt ?? ''}
    onapply={(alt) => {
      editor?.run('image', { alt: alt || null });
    }}
    onclose={closeDialog}
  />
{:else if editor && dialog === 'start'}
  <AskDialog
    {say}
    ask="start"
    value={startOf()}
    onapply={(at) => {
      editor?.run('start', { at });
    }}
    onclose={closeDialog}
  />
{:else if dialog === 'keys'}
  <KeysDialog {say} {rules} onclose={closeDialog} />
{:else if editor && dialog === 'table'}
  <TablePicker
    {say}
    beside={toolbar?.placeOf('table')}
    numbers={phone.current}
    onclose={closeDialog}
    onpick={(size) => {
      choose('insertTable', size);
    }}
  />
{/if}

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
  .t-field {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
  }
  .t-field:has(:global([role='textbox']:focus)) {
    border-color: var(--t-color-focus);
    outline: 1px solid var(--t-color-focus);
  }
  .t-invalid {
    border-color: var(--t-color-danger);
  }
  .t-head {
    position: sticky;
    inset-block-start: var(--t-richtext-top, 0);
    z-index: 2;
    border-block-end: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-2) var(--t-radius-2) 0 0;
    background: var(--t-color-bg-subtle);
    overflow: clip;
  }
  .t-phone .t-head {
    inset-block: auto var(--keyboard, 0);
    order: 2;
    border-block: 1px solid var(--t-color-border) 0;
    border-radius: 0 0 var(--t-radius-2) var(--t-radius-2);
  }
  .t-text {
    position: relative;
    display: flex;
    flex-direction: column;
    font-size: var(--t-text-md);
  }
  /* what is written begins where what was read stood */
  .t-text > :global(.t-rich) {
    display: flex;
    flex-direction: column;
  }
  .t-before,
  .t-text > :global(.t-rich > [data-richtext]) {
    flex: 1;
    min-block-size: 8rem;
    padding: var(--t-space-3) var(--t-space-6);
    outline: none;
  }
  .t-phone :is(.t-before, .t-text > :global(.t-rich > [data-richtext])) {
    padding-inline: var(--t-space-4);
  }
  .t-disabled .t-text {
    color: var(--t-color-fg-muted);
    background: var(--t-color-bg-subtle);
  }
  .t-over {
    position: absolute;
    z-index: 1;
    inline-size: max-content;
    max-inline-size: 100%;
    translate: 0 calc(-100% - 4px);
  }
  .t-lost {
    display: flex;
    align-items: start;
    justify-content: space-between;
    gap: var(--t-space-2);
    padding: var(--t-space-2) var(--t-space-3);
    border-block-end: 1px solid var(--t-color-border);
    background: var(--t-color-bg-muted);
  }
  .t-lost p {
    margin: 0;
  }
  .t-lost button {
    display: grid;
    place-items: center;
    min-inline-size: 1.75rem;
    min-block-size: 1.75rem;
    padding: 0;
    border: 0;
    border-radius: var(--t-radius-1);
    background: none;
    color: inherit;
    cursor: pointer;
  }
  .t-line {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 var(--t-space-4);
    min-block-size: 1.5rem;
    margin: 0;
    color: var(--t-color-fg-muted);
  }
  .t-head .t-line {
    flex-wrap: nowrap;
    align-items: center;
    padding: var(--t-space-2) var(--t-space-3);
  }
  .t-address {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .t-line :is(a, button) {
    display: inline-flex;
    align-items: center;
  }
  .t-line :is(a, button),
  .t-todos button {
    min-block-size: 1.5rem;
    padding: 0;
    border: 0;
    background: none;
    color: var(--t-color-accent);
    font: inherit;
    text-align: start;
    text-decoration: underline;
    text-underline-offset: 0.15em;
    cursor: pointer;
  }
  .t-line button[aria-expanded]::after {
    content: '';
    display: inline-block;
    inline-size: 0.4em;
    block-size: 0.4em;
    margin-inline-start: 0.5em;
    border: solid currentColor;
    border-width: 0 1.5px 1.5px 0;
    vertical-align: 0.2em;
    rotate: 45deg;
  }
  .t-line button[aria-expanded='true']::after {
    vertical-align: 0;
    rotate: 225deg;
  }
  .t-todos {
    margin: 0;
    padding-inline-start: 1.25rem;
  }
  .t-hint {
    margin: 0;
    font-size: var(--t-text-xs);
    color: var(--t-color-fg-muted);
  }
  .t-error {
    margin: 0;
    color: var(--t-color-danger);
  }
  p.t-error {
    font-size: var(--t-text-xs);
  }
</style>
