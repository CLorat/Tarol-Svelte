<!--
  @component
  What is different between two versions of a formatted text, in one column: whether a part is new, removed, changed or moved
  stands beside it as a word, and within a line what was added is underlined and what went is struck through. The comparison
  itself is the server's. Parts without a change are folded; the arrows lead from change to change.
-->
<script lang="ts">
  import type { FormattedTextComparisonProps } from './props.js';
  import { Button, Checkbox } from '@clorat/tarol-design';
  import { levelOf, numbers, typeOf } from '../form/lists.js';
  import type { TextPartChange } from '../form/comparison.js';
  import type { Part } from '../form/types.js';
  import { style } from '../view/style.js';
  import ComparedRuns from './ComparedRuns.svelte';
  import ComparedTable from './ComparedTable.svelte';
  import { wordsOf } from './say.js';
  import TextLook from './TextLook.svelte';
  import ViewPart from './ViewPart.svelte';
  import { comparisonWords } from './words-comparison.js';
  import { viewWords } from './words-view.js';

  let {
    comparison,
    names = {},
    kinds = [],
    styles = {},
    image,
    href,
    onlyChanges = $bindable(true),
    labels,
  }: FormattedTextComparisonProps = $props();
  const say = wordsOf({
    en: { ...viewWords.en, ...comparisonWords.en },
    de: { ...viewWords.de, ...comparisonWords.de },
  });
  const id = $props.id();
  const look = $derived({ names, kinds, styles, rank: 2, image, href, enlarge: false });
  let root = $state<HTMLDivElement>();
  $effect.pre(() => {
    if (root) return style(root, styles);
    return undefined;
  });
  /** The folds that somebody opened, by the place of their first part. */
  let opened = $state.raw<ReadonlySet<number>>(new Set());

  const isSame = (c: TextPartChange | undefined): boolean => c?.op === 'same' && !c.moved;
  const parts = $derived(comparison.parts);
  const changes = $derived(parts.flatMap((c, i) => (isSame(c) ? [] : [i])));
  /** The numbers of the new text; what was removed has none in it. */
  const count = $derived.by(() => {
    const now = parts.flatMap((c, i) => (c.after ? [{ i, part: c.after }] : []));
    const all = numbers(now.map((x) => x.part));
    return new Map(now.map((x, k) => [x.i, all[k] ?? 0]));
  });
  /** The number of an item as a list writes it on its level: 2., b. or ii. */
  function signOf(at: number, level: number): string {
    const n = count.get(at) ?? 0;
    const type = typeOf(level);
    if (!type || n < 1) return `${String(n)}.`;
    let out = '';
    if (type === 'a')
      for (let m = n; m > 0; m = Math.floor((m - 1) / 26)) out = String.fromCharCode(97 + ((m - 1) % 26)) + out;
    else {
      let m = n;
      for (const [sign, worth] of roman) for (; m >= worth; m -= worth) out += sign;
    }
    return `${out}.`;
  }
  const roman = [
    ['m', 1000],
    ['cm', 900],
    ['d', 500],
    ['cd', 400],
    ['c', 100],
    ['xc', 90],
    ['l', 50],
    ['xl', 40],
    ['x', 10],
    ['ix', 9],
    ['v', 5],
    ['iv', 4],
    ['i', 1],
  ] as const;
  /** What is shown: a part by its place, or a fold from one place to another. One part before and behind a change stays. */
  const rows = $derived.by(() => {
    const out: (number | { from: number; to: number })[] = [];
    for (let i = 0; i < parts.length; i++) {
      let to = i;
      while (to < parts.length && isSame(parts[to])) to++;
      const [from, until] = [i === 0 ? 0 : i + 1, to === parts.length ? to : to - 1];
      if (onlyChanges && changes.length > 0 && until - from > 1 && !opened.has(from)) {
        if (from > i) out.push(i);
        out.push({ from, to: until });
        i = until - 1;
      } else {
        do out.push(i);
        while (++i < to);
        i--;
      }
    }
    return out;
  });

  const looks = ['kind', 'level', 'start', 'style', 'width', 'head'];
  /** The words at the edge. */
  function wordsFor(c: TextPartChange): string[] {
    const onlyLook =
      c.op === 'changed' &&
      !c.words?.some((w) => w.op === 'added' || w.op === 'removed') &&
      !c.rows &&
      (c.what ?? []).every((w) => looks.includes(w));
    const op = onlyLook ? 'look' : c.op;
    return [...(op === 'same' ? [] : [say(`compare.${op}`)]), ...(c.moved ? [say('compare.moved')] : [])];
  }
  /** What a member of a part is, in words; nothing where it can't be said. */
  function valueOf(part: Part | null | undefined, what: string): string | undefined {
    if (!part) return undefined;
    const none = say('compare.none');
    switch (what) {
      case 'kind': {
        const name = `compare.kind.${part.kind}`;
        return say.has(name) ? say(name, { level: part.level }) : say.own('kind', part.kind);
      }
      case 'level':
        return part.kind === 'heading' ? say('compare.level', { level: part.level }) : String(levelOf(part));
      case 'start':
        return part.start === undefined ? none : String(part.start);
      case 'style':
        return part.style === undefined ? none : say.own('style', part.style);
      case 'alt':
        return part.alt === undefined ? none : say('compare.quoted', { words: part.alt });
      case 'width':
        return `${String(part.width ?? 100)} %`;
      case 'head':
        return say(part.head ? 'compare.yes' : 'compare.no');
      default:
        return undefined;
    }
  }
  function sentences(c: TextPartChange): string[] {
    return (c.what ?? [])
      .filter((what) => what !== 'rows' && what !== 'columns')
      .map((what) => {
        const known = say.has(`compare.what.${what}`) ? what : 'other';
        // a heading has no indentation
        const heading = known === 'level' && c.before?.kind === 'heading' && c.after?.kind === 'heading';
        const name = say(`compare.what.${heading ? 'heading' : known}`);
        const [before, after] = [valueOf(c.before, known), valueOf(c.after, known)];
        return before === undefined || after === undefined || before === after
          ? name
          : say('compare.was', { what: name, before, after });
      });
  }

  /** From the change that has the focus, or the first one in sight, to the next. */
  function go(by: 1 | -1): void {
    const all = [...(root?.querySelectorAll<HTMLElement>('[data-change]') ?? [])];
    const at = all.findIndex((e) => e.contains(document.activeElement) || e === current);
    const next = at < 0 ? (by > 0 ? 0 : all.length - 1) : (at + by + all.length) % all.length;
    current = all[next];
    current?.scrollIntoView({ block: 'center' });
    current?.focus({ preventScroll: true });
  }
  let current = $state.raw<HTMLElement>();
  /** Which of the changes it is, from 1. */
  const at = $derived(changes.indexOf(Number(current?.dataset['change'] ?? -1)) + 1);
</script>

<div class="t-compare">
  <div class="t-top">
    <p>
      {say('compare.of', {
        before: labels?.before ?? say('compare.before'),
        after: labels?.after ?? say('compare.after'),
      })}
    </p>
    {#if changes.length > 0}
      <Checkbox label={say('compare.onlyChanges')} bind:checked={onlyChanges} />
      <div class="t-go">
        <span>
          {at > 0 ? say('compare.at', { at, n: changes.length }) : say('compare.changes', { n: changes.length })}
        </span>
        <Button
          variant="secondary"
          aria-label={say('compare.back')}
          title={say('compare.back')}
          onclick={() => {
            go(-1);
          }}
        >
          ‹
        </Button>
        <Button
          variant="secondary"
          aria-label={say('compare.on')}
          title={say('compare.on')}
          onclick={() => {
            go(1);
          }}
        >
          ›
        </Button>
      </div>
    {/if}
  </div>
  {#if comparison.rough}
    <p class="t-note">{say(changes.length > 0 ? 'compare.rough' : 'compare.roughOnly')}</p>
  {:else if comparison.changed === 0}
    <p class="t-note">{say('compare.nothing')}</p>
  {/if}

  <TextLook still data-richtext={id} bind:element={root}>
    {#each rows as row (typeof row === 'number' ? row : `fold ${String(row.from)}`)}
      {#if typeof row !== 'number'}
        <p class="t-fold">
          <span>… {say('compare.unchanged', { n: row.to - row.from })} …</span>
          <button
            type="button"
            onclick={() => {
              opened = new Set([...opened, row.from]);
            }}
          >
            {say('compare.show')}
          </button>
        </p>
      {:else}
        {const c = $derived(parts[row])}
        {const part = $derived(c?.after ?? c?.before)}
        {#if c && part}
          {const edge = $derived(wordsFor(c))}
          <div
            class={['t-row', { 't-changed': edge.length > 0, 't-now': current?.dataset['change'] === String(row) }]}
            data-change={edge.length > 0 ? row : undefined}
            tabindex="-1"
          >
            <p class="t-edge">
              {#each edge as word (word)}<span>{word}</span>{/each}
            </p>
            <div
              class="t-part"
              style:--level={Math.max(part.kind === 'number' || part.kind === 'bullet' ? 1 : 0, levelOf(part))}
            >
              {#if part.kind === 'number' || part.kind === 'bullet'}
                <span class="t-sign" aria-hidden={part.kind === 'number' ? undefined : 'true'}>
                  {part.kind === 'number' ? (c.op === 'removed' ? '–' : signOf(row, levelOf(part))) : '•'}
                </span>
              {/if}
              <div class="t-content">
                {#snippet content()}
                  {#if c.rows && c.columns}<ComparedTable change={c} {say} {look} />
                  {:else if c.words}
                    <ViewPart {part} {say} {look}>
                      {#snippet line()}<ComparedRuns words={c.words ?? []} part={part.id} {say} {look} />{/snippet}
                    </ViewPart>
                  {:else}<ViewPart {part} {say} {look} />{/if}
                {/snippet}
                {#if c.op === 'added'}<ins>{@render content()}</ins>
                {:else if c.op === 'removed'}<del>{@render content()}</del>
                {:else}{@render content()}{/if}
                {#each sentences(c) as sentence (sentence)}<p class="t-said">{sentence}</p>{/each}
              </div>
            </div>
          </div>
        {/if}
      {/if}
    {/each}
  </TextLook>
</div>

<style>
  .t-compare {
    container-type: inline-size;
    /* a container has no width of its own: where its parent asks for one it would have none */
    inline-size: 100%;
  }
  .t-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--t-space-2) var(--t-space-6);
    padding-block-end: var(--t-space-2);
    border-block-end: 1px solid var(--t-color-border);
    font-size: var(--t-text-sm);
  }
  .t-top p {
    flex: 1 1 14rem;
    margin: 0;
  }
  .t-go {
    display: flex;
    align-items: center;
    gap: var(--t-space-2);
  }
  .t-note {
    margin: var(--t-space-3) 0 0;
    color: var(--t-color-fg-muted);
  }
  .t-row {
    display: grid;
    grid-template-columns: 6.5rem minmax(0, 1fr);
    margin-block-start: 0.5em;
    outline-offset: 2px;
  }
  .t-row:focus-visible {
    outline: none;
  }
  .t-edge {
    display: flex;
    flex-direction: column;
    padding-inline-end: var(--t-space-3);
    color: var(--t-color-fg);
    font-size: var(--t-text-xs);
    font-weight: var(--t-weight-medium);
    line-height: 1.5rem;
    text-align: end;
  }
  .t-part {
    display: flex;
    gap: 0.5em;
    min-inline-size: 0;
    /* what belongs to an item stands below its words, not below its sign */
    padding-inline-start: calc(var(--t-space-3) + var(--level) * 1.75em);
    border-inline-start: 3px solid transparent;
  }
  .t-changed > .t-part {
    border-inline-start-color: var(--t-color-border-strong);
  }
  .t-now > .t-part {
    border-inline-start-color: var(--t-color-accent);
    background: var(--t-color-bg-subtle);
  }
  .t-sign {
    flex: none;
    margin-inline-start: -1.75em;
    min-inline-size: 1.25em;
    color: var(--t-color-fg-muted);
    font-variant-numeric: tabular-nums;
    text-align: end;
  }
  .t-content {
    flex: 1;
    min-inline-size: 0;
  }
  .t-said {
    margin-block-start: 0.25em;
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
  }
  .t-compare :global(ins) {
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 0.2em;
    background: color-mix(in srgb, var(--t-color-success) 14%, transparent);
  }
  .t-compare :global(del) {
    text-decoration: line-through;
    background: color-mix(in srgb, var(--t-color-danger) 14%, transparent);
  }
  .t-content > :is(ins, del) {
    display: block;
  }
  .t-fold {
    display: flex;
    flex-wrap: wrap;
    gap: var(--t-space-3);
    margin-block: 0.75em;
    padding: var(--t-space-1) 0 var(--t-space-1) 7.25rem;
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
  }
  .t-fold button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--t-color-accent);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
  /* on a phone the words stand above their part */
  @container (max-width: 36rem) {
    .t-top p {
      flex-basis: 100%;
    }
    .t-top {
      gap: var(--t-space-1) var(--t-space-3);
    }
    .t-row {
      grid-template-columns: minmax(0, 1fr);
    }
    .t-edge {
      flex-direction: row;
      gap: var(--t-space-2);
    }
    .t-fold {
      padding-inline-start: 0;
    }
  }
</style>
