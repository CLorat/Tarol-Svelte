<!-- A plan on paper: one sheet a page with numbers instead of pins, and what each number is. -->
<script lang="ts">
  import { bundle, depth, isOn, mostPins, unit, type PlanRow, type PlanSheet } from './plan.js';
  import type { Say } from './words.js';

  let {
    sheets,
    rows,
    say,
    describe,
    rest,
  }: {
    sheets: readonly PlanSheet[];
    rows: readonly PlanRow[];
    say: Say;
    /** What an entry is besides its name. */
    describe: (row: PlanRow) => string;
    /** The groups without a spot of their own. */
    rest: readonly { title: string; rows: readonly PlanRow[] }[];
  } = $props();

  // numbers that would touch are one label, "3–5": so what stands together is numbered together
  const pages = $derived.by(() => {
    let n = 0;
    return sheets.flatMap((sheet) => {
      const here = rows.flatMap((row) =>
        row.group === 'here' && row.spot && isOn(row.spot, sheet) ? [{ row, x: row.spot.x, y: row.spot.y }] : [],
      );
      if (here.length === 0) return [];
      const marks = bundle(here.slice(0, mostPins), 550)
        .map((b) => ({ x: b[0]?.x ?? 0, y: b[0]?.y ?? 0, rows: b.map((p) => p.row) }))
        .sort((a, b) => a.y - b.y || a.x - b.x)
        .map((m) => {
          const from = n + 1;
          n += m.rows.length;
          return { ...m, from, text: n > from ? `${String(from)}–${String(n)}` : String(n) };
        });
      return [{ sheet, marks, first: marks[0]?.from ?? 1, more: here.length > mostPins }];
    });
  });
</script>

{#each pages as { sheet, marks, first, more } (sheet.id)}
  <section class="page">
    <h2>{sheet.name}</h2>
    <!-- as wide as the page, but never higher than most of it -->
    <div class="sheet" style:max-width="calc(17cm * {unit / depth(sheet)})">
      <img src={sheet.src} alt={sheet.name} style:aspect-ratio="{unit} / {depth(sheet)}" />
      {#each marks as m (m.from)}
        <span style:left="{m.x / 100}%" style:top="{(100 * m.y) / depth(sheet)}%">{m.text}</span>
      {/each}
    </div>
    {#if more}<p>{say('plan.tooMany', { n: mostPins })}</p>{/if}
    <ol start={first}>
      {#each marks.flatMap((m) => m.rows) as row (row.item.key)}
        <li><strong>{row.item.name}</strong>{describe(row)}</li>
      {/each}
    </ol>
  </section>
{/each}
{#each rest as group (group.title)}
  {#if group.rows.length > 0}
    <section>
      <h2>{group.title}</h2>
      <ul>
        {#each group.rows as row (row.item.key)}<li><strong>{row.item.name}</strong>{describe(row)}</li>{/each}
      </ul>
    </section>
  {/if}
{/each}

<style>
  section {
    margin-block-start: var(--t-space-4);
  }
  .page + section {
    break-before: page;
  }
  h2 {
    margin: 0 0 var(--t-space-2);
    font-size: var(--t-text-lg);
  }
  .sheet {
    position: relative;
    break-inside: avoid;
  }
  img {
    display: block;
    inline-size: 100%;
    border: 1px solid #000;
  }
  span {
    position: absolute;
    translate: -50% -50%;
    padding: 0 0.25em;
    border: 1px solid #000;
    border-radius: 0.75em;
    background: #fff;
    color: #000;
    font-size: 8pt;
    font-weight: var(--t-weight-bold);
    line-height: 1.3;
    white-space: nowrap;
    print-color-adjust: exact;
  }
  ol,
  ul {
    columns: 2;
    column-gap: var(--t-space-6);
    margin-block: var(--t-space-3) 0;
    padding-inline-start: 2.5em;
  }
  li {
    break-inside: avoid;
  }
</style>
