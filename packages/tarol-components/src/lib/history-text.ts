import type { Change } from '@clorat/tarol-svelte';

const pascal = (s: string): string =>
  s
    .split('_')
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
    .join('');

// the alias's segments: `item.renamed`, an entity's `rental.damage.reported`; a read's intent (`Read<Item>`) has none
const segments = (change: Pick<Change, 'event' | 'streamType'>): string[] => {
  const parts = change.event.split('.').filter(Boolean);
  return parts.length >= 2 ? parts : [change.streamType, change.event];
};

/**
 * The message id of a change's event: the stored alias with each segment in PascalCase, `event.<Stream>.<Event>`
 * (`item.marked_overdue` → `event.Item.MarkedOverdue`; an entity's `rental.damage.reported` → `event.Rental.Damage.Reported`).
 * Tarol-Language's generated `messages.ts` has these ids.
 */
export function changeEventId(change: Pick<Change, 'event' | 'streamType'>): string {
  return `event.${segments(change).map(pascal).join('.')}`;
}

/** The type that owns a change's fields: the entity of an entity event, else the aggregate (`Rental`, `Damage`). */
export function changeOwner(change: Pick<Change, 'event' | 'streamType'>): string {
  const s = segments(change);
  return pascal((s.length >= 3 ? s[s.length - 2] : s[0]) ?? change.streamType);
}

/** The message id of a field of a change: `field.<Owner>.<field>`, as forms and the model name it (`field.Item.name`). */
export function changeFieldId(change: Pick<Change, 'event' | 'streamType'>, field: string): string {
  return `field.${changeOwner(change)}.${field}`;
}

/** A readable name of an alias segment or JSON name: `marked_overdue` → `marked overdue`, `ownerTeam` → `owner team`. */
export function readableName(name: string): string {
  return name
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase();
}

/** The readable name of a change's event, without the stream type: `marked overdue`, `damage reported`. */
export function readableEvent(change: Pick<Change, 'event' | 'streamType'>): string {
  return readableName(segments(change).slice(1).join(' '));
}

/**
 * Turns a function that names many ids at once (one request) into the `label(id)` of ChangeHistory: the ids asked in the
 * same tick go into one call, each id is asked once.
 *
 * @example
 * ```ts
 * const label = batchLabels(async (ids) => names(await api.queries.systemNames({ id: ids })));
 * ```
 */
export function batchLabels(
  load: (ids: readonly string[]) => Promise<ReadonlyMap<string, string> | Readonly<Record<string, string>>>,
): (id: string) => Promise<string | undefined> {
  const known = new Map<string, Promise<string | undefined>>();
  let waiting: { id: string; done: (name: string | undefined) => void }[] = [];
  const flush = (): void => {
    const batch = waiting;
    waiting = [];
    load(batch.map((w) => w.id)).then(
      (names) => {
        const map = names instanceof Map ? (names as ReadonlyMap<string, string>) : undefined;
        const get = (id: string): string | undefined =>
          map ? map.get(id) : (names as Readonly<Record<string, string>>)[id];
        for (const w of batch) w.done(get(w.id));
      },
      () => {
        for (const w of batch) {
          known.delete(w.id); // asked again next time
          w.done(undefined);
        }
      },
    );
  };
  return (id) => {
    const had = known.get(id);
    if (had) return had;
    const p = new Promise<string | undefined>((done) => {
      if (waiting.length === 0) queueMicrotask(flush);
      waiting.push({ id, done });
    });
    known.set(id, p);
    return p;
  };
}
