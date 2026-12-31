// The change log's rows as changes: framework-free (no runes), so an app can use them on rows it read itself.

/**
 * A row of Tarol.Audit's change log as `MapAudit` answers it: the generated `AuditRow` is one. Only the members the history
 * reads are named, so a generated row with more fits.
 */
export interface HistoryRow {
  /** The row's id. */
  readonly id: string;
  /** When the store recorded the event (RFC 3339). */
  readonly at: string;
  /** `Created`, `Changed`, `Removed`, `Read` or `Denied`. */
  readonly kind: string;
  /** Who: `kind` (`User`, `Service` …), `id`, and the user a service acted for. */
  readonly actor: { readonly kind: string; readonly id: string; readonly onBehalfOf?: string | null | undefined };
  /** The aggregate's stream type (`software_system`). */
  readonly streamType: string;
  /** The object: the entity of an entity event, else the stream. */
  readonly target: string;
  /** The object's stream. */
  readonly stream: string;
  /**
   * The item of a list inside the object, for an event that names one (Tarol.Audit's `[AuditItem]`): a text or an id as it is,
   * any other key as JSON; absent for a row about the object itself.
   */
  readonly item?: string | null | undefined;
  /** The stored event alias (`software_system.renamed`, an entity's `rental.damage.reported`). */
  readonly event?: string | null | undefined;
  /** The field (its JSON name); absent for an event without an audited member. */
  readonly field?: string | null | undefined;
  /** The field's value before, as JSON. */
  readonly before: unknown;
  /** The field's value after, as JSON. */
  readonly after: unknown;
  /**
   * The sides whose personal value the caller may not see (`before`, `after`), as the server marks them (Tarol-Svelte
   * BC-28, not sent yet: until then a withheld value arrives as `null`, and is shown as the server sends it).
   */
  readonly withheld?: readonly string[] | null | undefined;
}

/** One field an event set. */
export interface ChangedField {
  /** The field's JSON name (`ownerTeam`). */
  readonly field: string;
  /** Its value before (JSON; `null` for none). */
  readonly before: unknown;
  /** Its value after (JSON; `null` for none). */
  readonly after: unknown;
  /** The server withheld the personal value before (BC-28). */
  readonly beforeWithheld: boolean;
  /** The server withheld the personal value after (BC-28). */
  readonly afterWithheld: boolean;
}

/** One event as a person reads it: when, who, what, and the fields it set (none for a lifecycle step such as `retired`). */
export interface Change<R extends HistoryRow = HistoryRow> {
  /** A key unique in the history (`{#each … (c.key)}`). */
  readonly key: string;
  /** When the store recorded it (RFC 3339). */
  readonly at: string;
  /** Who, and on whose behalf. */
  readonly actor: R['actor'];
  /** The aggregate's stream type. */
  readonly streamType: string;
  /** The object the event is about. */
  readonly target: string;
  /** The object's stream. */
  readonly stream: string;
  /** The item of a list inside the object that the event is about (a field's key), or `null`: the object itself. */
  readonly item: string | null;
  /** The stored event alias, as the server sends it (`item.renamed`). */
  readonly event: string;
  /** The event's name without the stream type: `renamed`, an entity's `damage.reported`. */
  readonly name: string;
  /** The rows' kind: `Created`, `Changed`, `Removed` (`Read`, `Denied` only with the history's `access` option). */
  readonly kind: string;
  /** The event created the object (its first event), or the {@link Change.item} it names. */
  readonly created: boolean;
  /** The event removed the object, or the {@link Change.item} it names (`[AuditRemoved]`). */
  readonly removed: boolean;
  /** The fields it set, sorted by name; empty for a lifecycle step. */
  readonly fields: readonly ChangedField[];
  /** The rows it was grouped from. */
  readonly rows: readonly R[];
}

/** The query a history sends: the generated `TarolAuditQuery` accepts it (a type alias, so it fits the client's query record). */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- an interface has no index signature: the client's query record refuses it
export type HistoryQuery = {
  /** The objects, at most the server's maximum per request (the loader splits). */
  readonly target: readonly string[];
  /** The page size. */
  readonly limit: number;
  /** The cursor of the previous page. */
  readonly after?: string;
};

/** Splits targets into requests of at most `size` (in order, duplicates dropped). */
export function chunkTargets(targets: readonly string[], size: number): string[][] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError(`tarol-svelte: maxTargets ${String(size)}`);
  const unique = targets.filter((t, i) => targets.indexOf(t) === i);
  const out: string[][] = [];
  for (let i = 0; i < unique.length; i += size) out.push(unique.slice(i, i + size));
  return out;
}

// the recorded time as [ms, 1/10 000 ms] (the server writes up to 7 fraction digits; Date.parse keeps 3)
const time = (at: string): [number, number] => {
  const fraction = /\.(\d+)/.exec(at)?.[1] ?? '';
  return [Date.parse(at.replace(/(\.\d{3})\d+/, '$1')), Number(fraction.padEnd(7, '0').slice(3, 7))];
};

/** Orders rows as the server does: newest first, then by id descending. */
export function compareRows(a: HistoryRow, b: HistoryRow): number {
  const [am, af] = time(a.at);
  const [bm, bf] = time(b.at);
  return bm - am || bf - af || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
}

/**
 * The rows of several target groups merged newest first, cut where a group that has more pages could still have newer rows:
 * the oldest row shown is newer than the last row of every group with a `next` (so an event is never shown half).
 */
export function mergePages<R extends HistoryRow>(chunks: readonly { rows: readonly R[]; next: string | null }[]): R[] {
  const rows = chunks.flatMap((c) => c.rows).sort(compareRows);
  let frontier: [number, number] | undefined;
  for (const c of chunks) {
    const last = c.rows[c.rows.length - 1];
    if (c.next === null || !last) continue;
    const t = time(last.at);
    if (!frontier || t[0] > frontier[0] || (t[0] === frontier[0] && t[1] > frontier[1])) frontier = t;
  }
  if (!frontier) return rows;
  const [fm, ff] = frontier;
  return rows.filter((r) => {
    const [m, f] = time(r.at);
    return m > fm || (m === fm && f > ff);
  });
}

/**
 * Groups rows into changes, one per event (the rows of an event share its time, target, alias and item), newest first.
 * `Read` and `Denied` rows are left out unless `access` is set.
 */
export function toChanges<R extends HistoryRow>(rows: readonly R[], access = false): Change<R>[] {
  const groups: Record<string, R[]> = {};
  const order: string[] = [];
  for (const r of rows) {
    if (!access && (r.kind === 'Read' || r.kind === 'Denied')) continue;
    const key = `${r.at}|${r.target}|${r.event ?? ''}|${r.kind === 'Read' || r.kind === 'Denied' ? r.id : ''}${r.item == null ? '' : `|${r.item}`}`;
    const group = groups[key];
    if (group) group.push(r);
    else {
      groups[key] = [r];
      order.push(key);
    }
  }
  const out: { change: Change<R>; first: R }[] = [];
  for (const key of order) {
    const group = groups[key] ?? [];
    const first = group[0];
    if (!first) continue;
    const event = first.event ?? '';
    const prefix = `${first.streamType}.`;
    const dot = event.indexOf('.');
    const name = event.startsWith(prefix) ? event.slice(prefix.length) : dot > 0 ? event.slice(dot + 1) : event;
    const fields = group
      .flatMap((r): ChangedField[] =>
        r.field == null
          ? []
          : [
              {
                field: r.field,
                before: r.before ?? null,
                after: r.after ?? null,
                beforeWithheld: r.withheld?.includes('before') ?? false,
                afterWithheld: r.withheld?.includes('after') ?? false,
              },
            ],
      )
      .sort((a, b) => (a.field < b.field ? -1 : a.field > b.field ? 1 : 0));
    out.push({
      first,
      change: {
        key,
        at: first.at,
        actor: first.actor,
        streamType: first.streamType,
        target: first.target,
        stream: first.stream,
        item: first.item ?? null,
        event,
        name,
        kind: first.kind,
        created: group.some((r) => r.kind === 'Created'),
        removed: group.some((r) => r.kind === 'Removed'),
        fields,
        rows: group,
      },
    });
  }
  return out
    .sort((a, b) => compareRows(a.first, b.first) || (a.first.target < b.first.target ? -1 : 1))
    .map((x) => x.change);
}
