<!-- What can be done with the picture that is selected, within it. -->
<script lang="ts">
  import { MenuButton } from '@clorat/tarol-design';
  import type { Part } from '../form/types.js';
  import type { Editor } from '../editor.js';
  import Icon from './Icon.svelte';
  import { icons } from './icons.js';
  import { uses } from './measured.js';
  import type { Say } from './say.js';

  interface Props {
    say: Say;
    editor: Editor;
    part: Part;
    /** Whether another picture can be sent. */
    upload: boolean;
    /** Another state of the text: what can be done is read anew, and a menu that is open stays. */
    tick: number;
    ondescribe: () => void;
    onreplace: () => void;
    choose: (name: string, arg?: unknown) => void;
  }

  let { say, editor, part, upload, tick, ondescribe, onreplace, choose }: Props = $props();
  const width = $derived(part.width ?? 100);
  const more = $derived.by(() => {
    uses(tick);
    return [
      { id: '-1', label: say('moveUp'), disabled: !editor.can('move', { by: -1 }) },
      { id: '1', label: say('moveDown'), disabled: !editor.can('move', { by: 1 }) },
      { id: 'remove', label: say('remove'), separator: true as const },
    ];
  });
  const keep = (e: MouseEvent): void => {
    e.preventDefault();
  };
</script>

<div class="t-picture" role="group" aria-label={say('picture')}>
  <button type="button" onmousedown={keep} onclick={ondescribe}>
    {say(part.alt ? 'description' : 'description.missing')}
  </button>
  <MenuButton
    variant="ghost"
    keepFocus
    aria-label="{say('width')} {width} %"
    items={[25, 50, 75, 100].map((n) => ({ id: String(n), label: `${String(n)} %`, checked: n === width }))}
    onselect={(n) => {
      choose('image', { width: n === '100' ? null : Number(n) });
    }}
  >
    <span class="t-word">{say('width')}&nbsp;</span>{width} %<Icon path={icons.down} size={14} />
  </MenuButton>
  {#if upload}<button type="button" onmousedown={keep} onclick={onreplace}>{say('replace')}</button>{/if}
  <MenuButton
    variant="ghost"
    keepFocus
    aria-label={say('more')}
    items={more}
    onselect={(id) => {
      if (id === 'remove') choose('remove');
      else choose('move', { by: Number(id) });
    }}
  >
    <Icon path={icons.more} />
  </MenuButton>
</div>

<style>
  .t-picture {
    display: flex;
    flex-wrap: wrap;
    inline-size: max-content;
    max-inline-size: 100%;
    padding: 2px;
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    box-shadow: var(--t-shadow-1);
  }
  .t-picture > :global(button) {
    min-block-size: 2rem;
    padding: 0 var(--t-space-2);
    border: 0;
    border-radius: var(--t-radius-1);
    background: none;
    color: var(--t-color-fg);
    font: inherit;
    font-size: var(--t-text-sm);
    cursor: pointer;
  }
  .t-picture > :global(button:hover) {
    background: var(--t-color-bg-muted);
  }
  /* on a phone all of it has one line, also in German */
  @media (width < 30rem) {
    .t-word {
      display: none;
    }
  }
  @media (pointer: coarse) {
    .t-picture > :global(button) {
      min-block-size: 2.75rem;
    }
  }
</style>
