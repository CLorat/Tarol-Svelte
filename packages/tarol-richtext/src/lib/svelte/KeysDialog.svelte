<!-- All shortcuts that count in this field. -->
<script lang="ts">
  import { Dialog } from '@clorat/tarol-design';
  import type { TextRules } from '../form/check.js';
  import type { Say } from './say.js';
  import { keysFor } from './shortcuts.js';

  let { say, rules, onclose }: { say: Say; rules: TextRules; onclose: () => void } = $props();
  let open = $state(true);
  const rows = $derived.by(() => {
    const k = (...shortcuts: string[]): string => shortcuts.map((s) => keysFor(say, s)).join(', ');
    const out: [boolean | undefined, string, string][] = [
      [true, say('keys.toolbar'), k('Alt+F10')],
      [true, say('undo'), k('Mod+z')],
      [true, say('redo'), k('Mod+y', 'Mod+Shift+z')],
      [rules.bold, say('bold'), k('Mod+b')],
      [rules.italic, say('italic'), k('Mod+i')],
      [rules.webLinks, say('link'), k('Mod+k')],
      [!!rules.targets?.length, say('ask'), '@'],
      [true, say('kind.text'), k('Alt+0')],
      ...[1, 2, 3].map((level): [boolean, string, string] => [
        !!rules.headings?.includes(level),
        say('kind.heading', { level }),
        k(`Alt+${String(level)}`),
      ]),
      [rules.lists, say('number'), k('Mod+Shift+7')],
      [rules.lists, say('bullet'), k('Mod+Shift+8')],
      [!!rules.lists || !!rules.headings?.length, say('keys.signs'), say('keys.signs.key')],
      [!!rules.lists || !!rules.tables, say('keys.under'), k('Tab', 'Shift+Tab')],
      [!!rules.lists || !!rules.tables, say('keys.leave'), k('Escape', 'Tab')],
      [true, say('keys.break'), k('Shift+Enter')],
      [true, say('keys.move'), k('Alt+ArrowUp', 'Alt+ArrowDown')],
      [!!rules.images || !!rules.tables || !!rules.blocks?.length, say('keys.object'), 'F2'],
      [
        !!rules.webLinks || !!rules.targets?.length,
        say('keys.follow'),
        `${keysFor(say, 'Mod')}+${say('keys.follow.key')}`,
      ],
      [true, say('keys.plain'), k('Mod+Shift+v')],
      [true, say('keys.all'), k('Mod+a')],
    ];
    return out.filter(([yes]) => yes);
  });
</script>

<Dialog bind:open title={say('keys')} closeOnBackdrop {onclose}>
  <dl>
    {#each rows as [, what, keys] (what)}
      <div>
        <dt>{what}</dt>
        <dd><kbd>{keys}</kbd></dd>
      </div>
    {/each}
  </dl>
</Dialog>

<style>
  dl {
    margin: 0;
    font-size: var(--t-text-sm);
  }
  dl > div {
    display: flex;
    justify-content: space-between;
    gap: var(--t-space-4);
    padding-block: var(--t-space-1);
    border-block-end: 1px solid var(--t-color-border);
  }
  dd {
    flex: none;
    max-inline-size: 50%;
    margin: 0;
    text-align: end;
  }
  kbd {
    font: inherit;
    color: var(--t-color-fg-muted);
  }
</style>
