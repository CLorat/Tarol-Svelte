<!-- The field of FormattedTextEditor with the engine and all around it: loaded only where somebody writes. -->
<script lang="ts">
  import { VisuallyHidden } from '@clorat/tarol-design';
  import { flushSync, mount, onMount, unmount, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { isAddress, limits, type TextError } from '../form/check.js';
  import { normal, partJson, toJson } from '../form/normal.js';
  import { usageOf, type TextUsage } from '../form/usage.js';
  import { createEditor, type AskedKey, type CellPlace, type CommandArgs, type Editor } from '../editor.js';
  import type { FormattedText, Names, Part } from '../form/types.js';
  import type { UploadDrawing } from '../pictures.js';
  import AskDialog from './AskDialog.svelte';
  import AskedList from './AskedList.svelte';
  import type { FormattedTextEditorProps } from './props.js';
  import { Asking, type Found } from './found.svelte.js';
  import Icon from './Icon.svelte';
  import { icons } from './icons.js';
  import KeysDialog from './KeysDialog.svelte';
  import LinkDialog from './LinkDialog.svelte';
  import PictureBar from './PictureBar.svelte';
  import { measured, uses } from './measured.js';
  import { linkHere, type LinkHere } from './place.js';
  import { sayLost, sayProblem } from './problems.js';
  import { wordsOf } from './say.js';
  import TableGrips from './TableGrips.svelte';
  import TablePicker from './TablePicker.svelte';
  import TextLook from './TextLook.svelte';
  import Toolbar from './Toolbar.svelte';
  import { tableHere, toolsOf, type ToolbarHandle } from './tools.js';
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
    refused = [],
    id,
    search,
    image,
    upload,
    pictures,
    pictureOf,
    problem,
    busy = $bindable(false),
    onfollow,
  }: FormattedTextEditorProps & {
    /** Its label has it behind; the hint and the error have it with `-hint` and `-error`. */
    id: string;
  } = $props();
  const say = wordsOf(editorWords);

  let root = $state<HTMLDivElement>();
  let host = $state<HTMLDivElement>();
  let head = $state<HTMLDivElement>();
  let files = $state<HTMLInputElement>();
  let toolbar = $state<ToolbarHandle>();
  let editor = $state.raw<Editor>();
  let width = $state(0);
  let barWidth = $state(0);
  let barHeight = $state(0);
  let linkWidth = $state(0);
  /** Counts the changes of the text or of what is selected, once per frame: what is on is read again. */
  let tick = $state(0);
  /** The same for what only stands beside the text: it was scrolled, or drawn. */
  let moved = $state(0);
  let dialog = $state<'link' | 'table' | 'start' | 'keys' | 'describe'>();
  let link = $state.raw<LinkHere>({ address: '' });
  let found = $state.raw<readonly TextError[]>([]);
  /** What the server refused comes first; what is known here already isn't said twice. */
  const toDos = $derived([
    ...refused,
    ...found.filter((x) => !refused.some((r) => r.path === x.path && r.code === x.code)),
  ]);
  let listed = $state(false);
  let usage = $state.raw<TextUsage>();
  let lost = $state.raw<ReturnType<typeof sayLost>>();
  let said = $state('');
  let notSent = $state(0);
  /** Places of pictures that didn't come along with a paste. */
  let missing = $state(0);
  /** What was chosen here: its name is known before the application gives it. */
  let chosen = $state.raw<Names>({});
  let replacing: string | undefined;

  const phone = new MediaQuery('(pointer: coarse) and (width < 40rem)');
  const compact = $derived(phone.current || (width > 0 && width < 640));
  const still = $derived(readOnly || disabled);
  /** Tab stays in the text then. */
  const indents = $derived(!still && (!!rules.lists || !!rules.tables));
  const asking = new Asking(() => search);

  /** The engine. */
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
    if (editor && JSON.stringify(editor.styles) !== JSON.stringify(styles)) editor.styles = styles;
  });
  $effect(() => {
    const all = Object.fromEntries(
      [...new Set([...(rules.targets ?? []), ...Object.keys(names), ...Object.keys(chosen)])].map((kind) => [
        kind,
        // in the words of the reading view, where a name is missing
        { '': `[${say.own('target', kind)}]`, ...chosen[kind], ...names[kind] },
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
      found = editor.toDos();
      usage = usageOf(editor.rules, editor.stored());
    }, 400);
  }

  // what was refused is to be seen without looking for it
  $effect(() => {
    if (refused.length > 0) listed = true;
  });

  // --- the engine

  onMount(() => (host ? begin(host) : undefined));

  let fade: ReturnType<typeof setTimeout> | undefined;
  function begin(at: HTMLElement): () => void {
    let images = 0;
    let onWay = 0;
    const made = createEditor({
      text: value,
      rules,
      label,
      names,
      extensions: kinds,
      styles,
      lang,
      // asked each time: an application may give another one later
      get scope() {
        return scope;
      },
      get image() {
        return image;
      },
      get upload() {
        return upload;
      },
      get pictures() {
        return pictures;
      },
      get pictureOf() {
        return pictureOf;
      },
      get onFollow() {
        return onfollow;
      },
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
        const failed = made.uploads.filter((u) => u.state === 'failed');
        missing = failed.filter((u) => u.code === 'File.Missing').length;
        notSent = failed.length - missing;
        refresh();
      },
      drawUpload(target, first) {
        const box: Required<Omit<UploadDrawing, 'destroy'>> = mount(UploadBox, {
          target,
          props: {
            first,
            say,
            get problem() {
              return problem;
            },
            onfile: () => {
              pick(first.id);
            },
          },
        });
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
        else asking.ask(asked?.words ?? null, asked?.targets);
      },
      onAskedKey,
      onOpen(asked) {
        // a quick key: what is selected now counts, not what was at the last frame
        tick++;
        flushSync();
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
  // the keyboard comes when somebody has tapped a line, and the list for "@" when the line is written: either may cover it
  $effect(() => {
    const [made, bar, at] = [editor, head, visualViewport];
    if (!phone.current || !made || !bar || !at) return;
    let [height, room, frame] = [bar.offsetHeight, at.height, 0];
    const look = (): void => {
      // the browser's own bar takes less than 100 pixels, and comes while somebody scrolls
      const covers = bar.offsetHeight > height || at.height < room - 100;
      if (covers || at.height > room) room = at.height;
      height = bar.offsetHeight;
      if (!covers) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        made.reveal();
      });
    };
    const watch = new ResizeObserver(look);
    watch.observe(bar);
    at.addEventListener('resize', look);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      at.removeEventListener('resize', look);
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
    set('aria-label', label);
    set('lang', lang);
    set(
      'aria-describedby',
      [description ? `${id}-hint` : '', error ? `${id}-error` : '', indents ? `${id}-leave` : '']
        .filter(Boolean)
        .join(' '),
    );
    set('aria-invalid', error || refused.length > 0 ? 'true' : undefined);
    set('aria-required', required ? 'true' : undefined);
    set('aria-autocomplete', search ? 'list' : undefined);
    set('aria-controls', open && asking.found.length > 0 ? `${id}-asked` : undefined);
    set('aria-activedescendant', open && asking.found.length > 0 ? `${id}-asked-${String(asking.active)}` : undefined);
  });
  $effect(() => {
    if (asking.words !== null && asking.state === 'found') said = say('asked.found', { n: asking.found.length });
  });

  const tools = $derived.by(() => {
    uses(tick);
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
    uses(tick);
    if (!editor || still) return {};
    const selection = editor.selection();
    const part = selection.kind === 'part' ? editor.parts().find((p) => p.id === selection.part) : undefined;
    const table = tableHere(editor);
    const end = selection.kind === 'part' ? undefined : selection.head;
    const cell: CellPlace | undefined =
      table?.inside && end?.row !== undefined && end.column !== undefined
        ? { row: end.row, column: end.column }
        : undefined;
    const link = editor.on('link') === true ? linkHere(editor.parts(), selection) : undefined;
    return {
      picture: part?.kind === 'image' ? part : undefined,
      table: cell && table?.part.id,
      cell,
      address: link?.address ?? '',
      link: link?.at,
    };
  });
  /** Where something is in the element with the text. */
  const boxes = $derived.by(() => {
    uses(moved);
    const at = host?.getBoundingClientRect();
    if (!editor || !at || !head) return {};
    const { picture, table, cell, link } = here;
    const bar = phone.current ? 0 : head.getBoundingClientRect().bottom - at.top;
    const box = picture && editor.box({ part: picture.id });
    const words = link && editor.box(link);
    const [whole, row, column] =
      cell && table
        ? [
            editor.box({ part: table }),
            editor.box({ part: table, row: cell.row }),
            editor.box({ part: table, column: cell.column }),
          ]
        : [];
    return {
      // within the picture at its top, as its step is to be read while it is described; but never under the toolbar. A low picture
      // has no room for it
      picture: box && {
        x: Math.max(0, Math.min(box.left - at.left + 4, at.width - barWidth)),
        y:
          box.height < 2 * barHeight
            ? box.bottom - at.top + 4
            : Math.min(Math.max(box.top - at.top, bar) + 4, box.bottom - at.top - barHeight - 4),
      },
      // below the line: what is written isn't covered
      link: words && {
        x: Math.max(0, Math.min(words.left - at.left, at.width - linkWidth)),
        y: words.bottom - at.top + 4,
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
    uses(moved);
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
  /** A menu that is open has the first Escape, also when the focus is in the text. A menu with the focus closes itself. */
  function escape(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return;
    const menu = root?.querySelector<HTMLElement>('[role=menu]:popover-open');
    if (!menu || menu.contains(e.target as Node)) return;
    e.preventDefault();
    e.stopPropagation();
    menu.hidePopover();
  }
  /** That the text can't be saved any more, and by how much it is too long. */
  const over = $derived.by(() => {
    if (!usage || usage.part <= 1) return undefined;
    const most = { bytes: limits.bytes / 1000, parts: limits.parts, images: limits.images, max: rules.max ?? 0 };
    return say(`over.${usage.of}`, { n: Math.max(1, Math.round((usage.part - 1) * most[usage.of])) });
  });
  const startOf = (): number => {
    const selection = editor?.selection();
    const at = selection?.kind === 'text' ? selection.head.part : selection?.part;
    return editor?.parts().find((p) => p.id === at)?.start ?? 1;
  };
</script>

<!-- It stays with the toolbar: a long paste ends far below its beginning. -->
{#snippet told()}
  {#if over}<p class="t-told t-error">{over}</p>{/if}
  {#if lost}
    <div class="t-told t-lost">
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
{/snippet}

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

<div
  bind:this={root}
  {@attach measured((now) => (width = now))}
  class={['t-writing', { 't-phone': phone.current, 't-disabled': disabled }]}
  onkeydowncapture={escape}
  onfocusout={(e) => {
    if (!(e.relatedTarget instanceof Node && root?.contains(e.relatedTarget))) editor?.closeAsked();
  }}
>
  <div class={['t-field', { 't-invalid': !!error || refused.length > 0 }]}>
    <div bind:this={head} class="t-head">
      {#if phone.current}{@render told()}{/if}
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
      {#if !phone.current}{@render told()}{/if}
    </div>
    <div class="t-text">
      <TextLook bind:element={host} />
      {#if editor && here.picture && boxes.picture}
        {const picture = $derived(here.picture)}
        <div
          class="t-over"
          bind:offsetWidth={barWidth}
          bind:offsetHeight={barHeight}
          style:left="{boxes.picture.x}px"
          style:top="{boxes.picture.y}px"
        >
          <PictureBar
            {say}
            {editor}
            part={picture}
            upload={!!upload}
            {tick}
            {choose}
            ondescribe={() => {
              openDialog('describe');
            }}
            onreplace={() => {
              pick(picture.id);
            }}
          />
        </div>
      {/if}
      {#if here.address && boxes.link && !phone.current}
        <div
          class="t-over t-line t-link"
          bind:offsetWidth={linkWidth}
          style:left="{boxes.link.x}px"
          style:top="{boxes.link.y}px"
        >
          {@render linkLine()}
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
  {#if asking.words !== null && !phone.current}
    <AskedList id="{id}-asked" {asking} {say} strip={false} at={asked} onchoose={take} />
  {/if}
  <!-- it has its place before there is something to say: what stands below doesn't jump -->
  <div class="t-line">
    {#if description}<span id="{id}-hint" class="t-hint">{description}</span>{/if}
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
    {#if usage && usage.part >= 0.8 && !over}
      <span>
        {say(`usage.${usage.of}`, {
          percent: Math.floor(usage.part * 100),
          n: Math.round(usage.part * limits.images),
          most: limits.images,
        })}
      </span>
    {/if}
    {#if busy}<span>{say('sending')}</span>{/if}
    {#if missing > 0}<span class="t-error">{say('missing.some', { n: missing })}</span>{/if}
    {#if notSent > 0}<span class="t-error">{say('sending.failed', { n: notSent })}</span>{/if}
  </div>
  {#if listed && toDos.length > 0}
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
  {#if indents}<span id="{id}-leave" hidden>{say('leave')}</span>{/if}
  <div role="status">
    <VisuallyHidden>{said}{lost ? ` ${lost.words.join(' ')}` : ''}{over ? ` ${over}` : ''}</VisuallyHidden>
  </div>
  <input bind:this={files} type="file" accept="image/*" hidden onchange={picked} />
</div>

{#if editor && dialog === 'link'}
  <LinkDialog
    {say}
    here={link}
    onapply={(to: CommandArgs['link']) => !!editor?.run('link', to)}
    onclose={closeDialog}
  />
{:else if editor && dialog === 'describe' && here.picture}
  <AskDialog
    {say}
    ask="description"
    value={here.picture.alt ?? ''}
    onapply={(alt: string) => {
      editor?.run('image', { alt: alt === '' ? null : alt });
    }}
    onclose={closeDialog}
  />
{:else if editor && dialog === 'start'}
  <AskDialog
    {say}
    ask="start"
    value={startOf()}
    onapply={(at: number) => {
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
  .t-writing {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-1);
    min-inline-size: 0;
    font-size: var(--t-text-sm);
  }
  .t-field {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
  }
  @media screen {
    .t-field:has(:global([role='textbox']:focus)) {
      border-color: var(--t-color-focus);
      outline: 1px solid var(--t-color-focus);
    }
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
  .t-text > :global(.t-rich) {
    display: flex;
    flex-direction: column;
  }
  .t-text > :global(.t-rich > [data-richtext]) {
    flex: 1;
    min-block-size: 8rem;
    padding: var(--t-space-3) var(--t-space-6);
    outline: none;
  }
  .t-phone .t-text > :global(.t-rich > [data-richtext]) {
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
  }
  .t-over.t-link {
    align-items: center;
    padding: var(--t-space-1) var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    box-shadow: var(--t-shadow-1);
    font-size: var(--t-text-sm);
  }
  .t-told {
    margin: 0;
    padding: var(--t-space-2) var(--t-space-3);
    border-block-start: 1px solid var(--t-color-border);
    background: var(--t-color-bg-muted);
  }
  .t-phone .t-told {
    border-block-start: 0;
    border-block-end: 1px solid var(--t-color-border);
  }
  .t-lost {
    display: flex;
    align-items: start;
    justify-content: space-between;
    gap: var(--t-space-2);
    /* what is written stays in sight */
    max-block-size: 30dvh;
    overflow-y: auto;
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
  .t-hint {
    font-size: var(--t-text-xs);
  }
  .t-head .t-line {
    align-items: center;
    padding: var(--t-space-2) var(--t-space-3);
  }
  /* with large letters the address has a line of its own instead of no room */
  .t-link .t-address {
    flex: 1 1 8rem;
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
  /* the bullet stands beside its first line */
  .t-todos button {
    vertical-align: top;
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
  .t-error {
    margin: 0;
    color: var(--t-color-danger);
  }
  /* the page of a form prints the text, as somebody reads it */
  @media print {
    .t-head,
    .t-over,
    .t-line,
    .t-todos,
    .t-text > :global(.t-grip) {
      display: none;
    }
    .t-field,
    .t-text,
    .t-text > :global(.t-rich),
    .t-writing {
      display: block;
    }
    .t-field {
      border: 0;
    }
    .t-text > :global(.t-rich > [data-richtext]) {
      padding: 0;
    }
  }
</style>
