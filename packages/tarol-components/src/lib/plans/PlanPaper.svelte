<!-- A plan on paper: one sheet a page with numbers instead of pins, and what each number is; or the sheets alone. -->
<script lang="ts">
  import { addressOf, picturesHere } from './pictures.js';
  import { bundle, depth, isOn, mostPins, unit, type PlanRow, type PlanSheet } from './plan.js';
  import type { Say } from './words.js';

  let {
    sheets,
    every = false,
    rows,
    say,
    fits,
    describe,
    rest,
  }: {
    sheets: readonly PlanSheet[];
    /** Also those with nothing on them: the drawing itself is what is wanted. */
    every?: boolean;
    /** What has a spot of its own: also what only holds something that is shown. */
    rows: readonly PlanRow[];
    say: Say;
    /** Whether the filter shows it itself. */
    fits: (row: PlanRow) => boolean;
    /** What an entry is besides its name. */
    describe: (row: PlanRow) => string;
    /** The groups without a spot of their own. */
    rest: readonly { key: string; title: string; rows: readonly PlanRow[] }[];
  } = $props();

  const pictures = picturesHere();
  /** The sheets whose small picture can't be had. */
  let noSmall = $state.raw<readonly string[]>([]);

  // numbers that would touch are one label, "3–5": so what stands together is numbered together
  const pages = $derived.by(() => {
    let n = 0;
    return sheets.flatMap((sheet) => {
      const here = rows.flatMap((row) =>
        row.spot && isOn(row.spot, sheet) ? [{ row, x: row.spot.x, y: row.spot.y }] : [],
      );
      if (here.length === 0 && !every) return [];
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
    <div class="whole">
      <h2>{sheet.name}</h2>
      <!-- as wide as the page, but never higher than what the lines above and a short list leave of it -->
      <div class="sheet" style:max-width="calc(min(17cm, 100vh - 6.5cm) * {unit / depth(sheet)})">
        <!-- the small one is there already: it does when the large one doesn't come. None is fetched only to be printed where the
          small one can be had, which has 240 dots an inch: ten large ones would be a hundred megabytes -->
        {#if sheet.small !== undefined}<img
            src={addressOf(sheet.small)}
            {@attach pictures.draw(sheet, 'small')}
            alt={sheet.name}
            onerror={() => (noSmall = [...noSmall, sheet.id])}
          />{/if}
        {#if typeof sheet.src === 'string' || sheet.small === undefined || noSmall.includes(sheet.id) || pictures.has(sheet)}<img
            src={addressOf(sheet.src)}
            {@attach pictures.draw(sheet, 'src')}
            alt={sheet.small === undefined ? sheet.name : ''}
          />{/if}
        <div style:aspect-ratio="{unit} / {depth(sheet)}"></div>
        {#each marks as m (m.from)}
          <span
            class={{ holder: !m.rows.some(fits) }}
            style:left="{m.x / 100}%"
            style:top="{(100 * m.y) / depth(sheet)}%"
          >
            {m.text}
          </span>
        {/each}
      </div>
    </div>
    {#if more}<p>{say(rows.some((r) => r.pin) ? 'plan.tooManyPins' : 'plan.tooMany', { n: mostPins })}</p>{/if}
    {#if marks.length > 0}
      <ol start={first}>
        {#each marks.flatMap((m) => m.rows) as row (row.item.key)}
          <li><strong>{row.item.name}</strong>{describe(row)}</li>
        {/each}
      </ol>
    {/if}
  </section>
{/each}
{#each rest as group (group.key)}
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
  .whole {
    break-inside: avoid;
  }
  h2 {
    margin: 0 0 var(--t-space-2);
    font-size: var(--t-text-lg);
    break-after: avoid;
  }
  .sheet {
    position: relative;
    border: 1px solid #000;
  }
  img {
    position: absolute;
    inline-size: 100%;
    block-size: 100%;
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
  /* only what stands in it is shown, as on the screen */
  .holder {
    border-style: dashed;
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
