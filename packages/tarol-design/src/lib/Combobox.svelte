<!--
  @component
  A combobox (WAI-ARIA APG editable combobox with list autocomplete) on the native `popover`: typing filters the options
  and opens the list; Arrow Down/Up move the active option (focus stays in the input, `aria-activedescendant`), Enter
  chooses it, Escape closes the list and a second Escape clears the text (neither closes a dialog around it; an Escape
  in a box that was not used since it got the focus does nothing), Alt+Arrow Down opens without moving. Enter on a text that
  is typed and not chosen takes the option of exactly that name, else the only one shown, and never sends the form around
  it; while the options of the text are `loading`, it does so when they are there. The list opens above the input where there
  is no room below it. Leaving the field restores the chosen option's label;
  with `bind:text` it keeps what is typed, and the app knows that something is typed and not chosen. The text
  follows the value however it is set (bound by another input, or chosen before its options arrived) while the user
  isn't typing. With `filter={false}` the app supplies `options` for the text it gets in `onquery` (a server search).
  Where there may be `more` options than these, Enter takes the exact name only.
-->
<script module lang="ts">
  /** One option. */
  export interface ComboboxOption {
    /** The value `value` takes when it is chosen. */
    value: string;
    /** The option's text (already translated). */
    label: string;
  }
</script>

<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import Field from './Field.svelte';
  import { getMessages } from './messages.js';

  interface Props {
    /** The visible label. */
    label: string;
    /** The options. */
    options: readonly ComboboxOption[];
    /** The chosen option's value, or `null` (bindable). */
    value?: string | null | undefined;
    /**
     * The text in the box (bindable): bound to a text (`''` at first), it stays when the box is left. It is the chosen option's
     * label once one is chosen. The value stays until another is chosen or the box is emptied by hand: `''` from the app takes
     * back what is typed, to the choice's label or to nothing.
     */
    text?: string | undefined;
    /** Filters `options` by the text (default: contains, ignoring case), or `false` when `options` are already filtered. */
    filter?: ((option: ComboboxOption, text: string) => boolean) | false | undefined;
    /** There may be more options than `options` (a first page). Default: with `filter={false}`; `false` when they are every match. */
    more?: boolean | undefined;
    /** Called with the text whenever it changes (for a server search). */
    onquery?: ((text: string) => void) | undefined;
    /** Called after an option was chosen. */
    onchange?: ((value: string | null) => void) | undefined;
    /** The app fetches options: shows the loading text instead of "no results", and Enter waits for them. */
    loading?: boolean | undefined;
    /** Replaces "no results" where there is no option to show (already translated), e.g. that the search failed. */
    empty?: string | undefined;
    /** Help text under the input. */
    hint?: string | undefined;
    /** The error text, already translated. */
    error?: string | undefined;
    /** Marks the field as required. */
    required?: boolean | undefined;
    /** The input's placeholder (already translated). */
    placeholder?: string | undefined;
    /** Renders an option's content (default: its label as text), e.g. a second line; never render server text as HTML. */
    item?: Snippet<[ComboboxOption]> | undefined;
  }

  let {
    label,
    options,
    value = $bindable(null),
    text = $bindable<string>(),
    filter,
    more = filter === false,
    onquery,
    onchange,
    loading = false,
    empty,
    hint,
    error,
    required = false,
    placeholder,
    item,
  }: Props = $props();
  const t = getMessages();
  const id = $props.id();
  const labelOf = (v: string | null | undefined): string => options.find((o) => o.value === v)?.label ?? '';
  // given from the start, or the app doesn't read it
  const keeps = (text as string | undefined) !== undefined;
  // the value and its label last shown: a change of the value from outside shows the label, and so does one of the label (the
  // options arrived) unless something is typed. So does an empty text that the app wrote: by hand the box itself is empty.
  // Options without the value (those of another text) have no label for it: the text and the label last shown stay
  let shownFor: [unknown, string] = [keeps ? value : NaN, ''];
  let box = $state<HTMLInputElement>();
  $effect.pre(() => {
    const label = labelOf(value);
    if ((!text && box?.value) || shownFor[0] !== value || (label && label !== shownFor[1] && text === shownFor[1]))
      text = label;
    shownFor = [value, label || (text && shownFor[1])];
  });
  let open = $state(false);
  // since the box got the focus its list was open: an Escape before that is not meant for the text
  let used = false;
  // Enter was pressed for options that are on their way
  let entered = false;
  let active = $state(-1);
  let list = $state<HTMLDivElement>();

  const contains = (o: ComboboxOption, q: string): boolean =>
    o.label.toLocaleLowerCase().includes(q.toLocaleLowerCase());
  const shown = $derived(
    filter === false || text === labelOf(value) ? options : options.filter((o) => (filter ?? contains)(o, text.trim())),
  );

  $effect(() => {
    if (list && open !== list.matches(':popover-open')) list.togglePopover(open);
  });
  $effect(() => {
    if (active >= 0) list?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  });

  $effect(() => {
    if (!loading && entered) untrack(enter);
  });

  function show(): void {
    open = used = true;
    entered = false;
  }

  function hide(): void {
    open = entered = false;
    active = -1;
  }

  function choose(option: ComboboxOption): void {
    value = option.value;
    hide();
    onchange?.(option.value);
    // the value as it is now: the caller may have taken it and emptied the box (a list adding entries)
    text = labelOf(value);
  }

  function input(): void {
    active = -1;
    show();
    if (text === '' && value !== null) {
      value = null;
      onchange?.(null);
    }
    onquery?.(text);
  }

  /** The one option the text can mean: of exactly its name, else the only one there is. */
  function only(): ComboboxOption | undefined {
    const name = (s: string): string => s.trim().toLocaleLowerCase();
    const same = shown.filter((o) => name(o.label) === name(text));
    const [one, another] = same.length > 0 || more || loading ? same : shown;
    return another ? undefined : one;
  }

  /** Chooses the active option, else the one that can be meant; shows the list where there is none. */
  function enter(): void {
    const meant = shown[active] ?? only();
    if (meant) choose(meant);
    else {
      show();
      entered = loading;
    }
  }

  function keydown(e: KeyboardEvent): void {
    const count = shown.length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      show();
      if (!e.altKey && count > 0) active = (active + 1) % count;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      show();
      if (count > 0) active = active <= 0 ? count - 1 : active - 1;
    } else if (e.key === 'Enter' && !e.isComposing) {
      // nothing is typed, or what is chosen already: the form's key
      if (!shown[active] && (!text.trim() || text === labelOf(value))) return;
      e.preventDefault();
      enter();
    } else if (e.key === 'Escape' && (open || (used && text !== ''))) {
      e.preventDefault(); // used here: a dialog around the box stays open
      if (!open) {
        text = '';
        input();
      }
      hide();
    }
  }

  function blur(): void {
    hide();
    used = false;
    // the text shows the chosen option, unless the app reads what is typed; a half-typed text is not a value
    if (!keeps || !text.trim()) text = labelOf(value);
  }
</script>

<Field {label} {hint} {error} {required}>
  {#snippet control(c)}
    <input
      {...c}
      bind:this={box}
      type="text"
      role="combobox"
      class="t-input t-combobox"
      autocomplete="off"
      aria-autocomplete="list"
      aria-expanded={open}
      aria-controls="{id}-list"
      aria-activedescendant={active >= 0 ? `${id}-option-${String(active)}` : undefined}
      {required}
      {placeholder}
      style:anchor-name="--{id}"
      bind:value={text}
      oninput={input}
      onkeydown={keydown}
      onblur={blur}
      onclick={show}
    />
  {/snippet}
</Field>
<div bind:this={list} popover="manual" class="t-listbox" style:position-anchor="--{id}">
  <div id="{id}-list" role="listbox" aria-label={label}>
    {#each shown as option, i (option.value)}
      <!-- pointerdown keeps the focus in the input; the input owns the keyboard (aria-activedescendant) -->
      <!-- svelte-ignore a11y_click_events_have_key_events (keys are handled on the input, APG combobox; design.md §9) -->
      <div
        id="{id}-option-{i}"
        role="option"
        class="t-option"
        aria-selected={option.value === value}
        data-active={i === active ? '' : undefined}
        tabindex="-1"
        onpointerdown={(e) => {
          e.preventDefault();
        }}
        onclick={() => {
          choose(option);
        }}
      >
        {#if item}{@render item(option)}{:else}{option.label}{/if}
      </div>
    {/each}
  </div>
  <div role="status" class="t-option-empty" hidden={shown.length > 0}>
    {#if shown.length === 0}{loading ? t('ui.loading') : (empty ?? t('ui.noResults'))}{/if}
  </div>
</div>

<style>
  .t-input {
    min-height: var(--t-control-height);
    padding: 0 var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    font: inherit;
  }
  .t-input[aria-invalid='true'] {
    border-color: var(--t-color-danger);
  }
  .t-listbox {
    position: fixed;
    inset: auto;
    top: anchor(bottom);
    left: anchor(left);
    position-try-fallbacks: flip-block;
    width: anchor-size(width);
    max-height: 16rem;
    overflow-y: auto;
    margin: var(--t-space-1) 0 0;
    padding: var(--t-space-1);
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    box-shadow: var(--t-shadow-3);
  }
  /* too low for the whole list on either side of the input: it takes the roomier one and scrolls */
  @media (height < 40rem) {
    .t-listbox {
      inset: auto;
      position-area: block-end span-inline-end;
      position-try-order: most-height;
      max-height: min(16rem, calc(100% - var(--t-space-1)));
    }
  }
  .t-option,
  .t-option-empty:not([hidden]) {
    padding: var(--t-space-2) var(--t-space-3);
    border-radius: var(--t-radius-1);
    font-size: var(--t-text-sm);
  }
  .t-option {
    cursor: pointer;
  }
  .t-option[data-active] {
    outline: 2px solid var(--t-color-focus);
    outline-offset: -2px;
    background: var(--t-color-bg-muted);
  }
  .t-option-empty {
    color: var(--t-color-fg-muted);
  }
</style>
