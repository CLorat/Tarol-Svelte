<!-- A form with a Combobox whose text the app reads (`bound`), one whose text it doesn't, and one a server fills. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Combobox, ThemeRoot } from '../../src/lib/index.js';

  let {
    initial = '',
    start = null,
    loading = false,
    complete = false,
    part = false,
    answer = (_: string) => undefined,
  }: {
    initial?: string;
    start?: string | null;
    loading?: boolean;
    /** The server's answers hold every match. */
    complete?: boolean;
    /** The plain box knows only a part of the options there are. */
    part?: boolean;
    /** What the server finds for a text; the first answer is every city. */
    answer?: (text: string) => readonly string[] | undefined;
  } = $props();
  const options = ['Berlin', 'Bern', 'Bremen', 'Bremerhaven', 'Bremen'].map((label, i) => ({
    value: `${label}${i === 4 ? '-2' : ''}`,
    label,
  }));
  const cities = options.slice(0, 4);
  let typed = $state(untrack(() => initial));
  let city = $state<string | null>(untrack(() => start));
  let plain = $state<string | null>(untrack(() => start));
  let twice = $state<string | null>(null);
  let found = $state<string | null>(untrack(() => start));
  let hits = $state.raw<readonly string[]>(['Berlin', 'Bern', 'Bremen', 'Bremerhaven']);
  // a box that adds to a list: its own value is always nothing
  let added = $state<string[]>([]);
  let adding = $state('');
  let sent = $state(0);
  let left = $state('');
</script>

<ThemeRoot>
  <main>
    <form
      onsubmit={(e) => {
        e.preventDefault();
        sent++;
      }}
    >
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div onkeydown={(e) => (left = e.key === 'Enter' && e.defaultPrevented ? typed : '')}>
        <Combobox label="City" options={cities} {loading} bind:value={city} bind:text={typed} />
      </div>
      <Combobox label="Plain" options={cities} more={part} bind:value={plain} />
      <Combobox label="Twice" {options} bind:value={twice} />
      <Combobox
        label="Server"
        options={hits.map((label) => ({ value: label, label }))}
        filter={false}
        more={!complete}
        onquery={(q) => (hits = answer(q) ?? hits)}
        bind:value={found}
      />
      <Combobox
        label="Add"
        options={cities}
        bind:value={
          () => null,
          (v) => {
            if (v !== null) added = [...added, v];
          }
        }
        bind:text={adding}
      />
      <button type="submit">Save</button>
      <button type="button" onclick={() => (typed = '')}>Empty</button>
      <button type="button" onclick={() => (city = 'Bern')}>Pick Bern</button>
    </form>
    <output data-testid="values">
      {JSON.stringify({ typed, city, plain, twice, found, added, adding, sent, left })}
    </output>
  </main>
</ThemeRoot>
