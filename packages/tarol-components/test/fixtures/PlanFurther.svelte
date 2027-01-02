<!-- An application whose things can have several places: each is an entry, and one without any is there without a place. -->
<script lang="ts">
  import { ThemeRoot } from '@clorat/tarol-design';
  import { PlanView, type PlanItem, type PlanPlace, type PlanViewProps } from '../../src/lib/plans/index.js';

  let {
    given,
    locale = 'en',
    theme = 'light',
    most = 3,
    answer = () => undefined,
    read = (then) => {
      then();
    },
  }: {
    given: PlanViewProps;
    locale?: string;
    theme?: 'light' | 'dark';
    /** How many places a thing can have. */
    most?: number;
    /** What the server says, or nothing if it does it. */
    answer?: () => string | undefined;
    /** When the entries are read again. */
    read?: (then: () => void) => void;
  } = $props();
  // svelte-ignore state_referenced_locally
  let items = $state.raw<readonly PlanItem[]>(given.items ?? []);
  let made = 0;

  const thing = (i: PlanItem): string => i.thing ?? i.key;
  const further = (item: PlanItem): PlanItem | undefined =>
    items.filter((i) => thing(i) === thing(item) && i.place).length < most
      ? { key: `${thing(item)}:new${String(++made)}`, thing: thing(item), name: item.name, kind: item.kind }
      : undefined;
  const { onplace, ...rest } = $derived(given);
  async function save(item: PlanItem, place: PlanPlace | undefined) {
    await onplace?.(item, place);
    const code = answer();
    if (code !== undefined) return { ok: false, status: 409, violation: { kind: 'error', code } } as const;
    read(() => {
      const others = items.filter((i) => i.key !== item.key);
      if (place) {
        const was = items.findIndex((i) => i.key === item.key);
        // what had no place at all was there as the thing itself
        const now = others.filter((i) => i.place ?? thing(i) !== thing(item));
        items = now.toSpliced(was < 0 ? now.length : was, 0, { ...item, place });
      } else if (others.some((i) => thing(i) === thing(item))) items = others;
      else items = [...others, { key: thing(item), name: item.name, kind: item.kind }];
    });
    return { ok: true, value: undefined, status: 204, replayed: false, stale: false, notModified: false } as const;
  }
</script>

<ThemeRoot {locale} {theme} motion="reduce">
  <PlanView
    {...rest}
    {items}
    {further}
    onplace={onplace && save}
    bind:filter={given.filter}
    bind:sheet={given.sheet}
    bind:at={given.at}
  />
</ThemeRoot>
