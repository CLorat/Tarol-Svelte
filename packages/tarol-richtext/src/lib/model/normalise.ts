import { isItem, levelOf, levelUnder } from '../form/lists.js';
import type { Part } from '../form/types.js';
import { fit, type Lost } from './allowed.js';
import { settle, type Change } from './change.js';

/**
 * Brings a change to its end: what a changed part may not have goes, levels and the beginnings of lists are right again. It belongs to the change itself, so undo takes it back too.
 */
export function finish(change: Change, lost?: Lost): Change {
  if (change.steps.length > 0) {
    for (const id of change.touched) fit(change, id, lost);
    if (change.shape) {
      emptyTables(change);
      levels(change);
      starts(change);
    }
  }
  change.selection = settle(change.parts, change.selection, change.setting);
  return change;
}

/**
 * Brings what undo gave back into order, after the text was saved or the field changed: what it had may not come back if the
 * field no longer allows it, or nobody could save the text any more.
 */
export function mend(change: Change, lost: Lost): void {
  for (const id of change.touched) fit(change, id, lost);
  levels(change);
}

/** A table without rows or columns goes. */
function emptyTables(change: Change): void {
  change.parts.forEach((p) => {
    if (p.kind === 'table' && change.touched.has(p.id) && (p.rows?.length === 0 || p.columns?.length === 0))
      change.remove(change.parts.indexOf(change.part(p.id) ?? p));
  });
}

/** A part that is too deep comes up, as far as needed. */
function levels(change: Change): void {
  let above = 0;
  for (const p of change.parts) {
    if (p.kind === 'heading') {
      above = 0;
      continue;
    }
    const now = levelUnder(p, above);
    // a level that no program of ours writes stays with a part that nobody touched
    if (now !== (change.touched.has(p.id) ? (p.level ?? 0) : levelOf(p))) change.set(p.id, { level: now });
    above = now;
  }
}

/** The item with which the list of each numbered item begins, by the item's id. */
function begins(parts: readonly Part[]): Map<string, Part> {
  const out = new Map<string, Part>();
  const open: (Part | undefined)[] = [];
  for (const p of parts) {
    const level = levelOf(p);
    open.length = level + 1;
    if (p.kind === 'number') {
      const first = p.start === undefined ? (open[level] ?? p) : p;
      open[level] = first;
      out.set(p.id, first);
    } else if (isItem(p) || level === 0) open[level] = undefined;
  }
  return out;
}

/**
 * When the item that began a list goes, or moves behind the next one, the next one begins the list with its number. Else
 * the rest of the list would count on from the one above.
 */
function starts(change: Change): void {
  const was = change.before.parts;
  if (!was.some((p) => p.start !== undefined)) return;
  const old = begins(was);
  const levelsWere = new Map(was.map((p) => [p.id, levelOf(p)]));
  const place = new Map(change.parts.map((p, i) => [p.id, i]));
  // the upper of two joined lines goes on under the id of the lower one, if that has more text
  for (const step of [...change.steps].reverse()) {
    const now = step.do === 'join' && step.keep === 'below' ? place.get(step.part) : undefined;
    if (step.do === 'join' && now !== undefined && !place.has(step.id)) place.set(step.id, now);
  }
  const given = new Map<string, string>();
  const open: (string | undefined)[] = [];
  change.parts.forEach((p, i) => {
    const level = levelOf(p);
    open.length = level + 1;
    if (p.kind !== 'number') {
      if (isItem(p) || level === 0) open[level] = undefined;
      return;
    }
    if (p.start !== undefined) {
      if (given.has(p.id) && given.get(p.id) === open[level]) change.set(p.id, { start: null });
      else open[level] = p.id;
      return;
    }
    const first = old.get(p.id);
    const begin = open[level];
    open[level] ??= p.id;
    if (first?.start === undefined || first.id === p.id || levelsWere.get(p.id) !== level || given.has(first.id))
      return;
    const there = place.get(first.id);
    const now = there === undefined ? undefined : change.parts[there];
    const goes = there === undefined || now?.kind !== 'number' || levelOf(now) !== level || there > i;
    if (!goes) return;
    given.set(first.id, p.id);
    if (begin === undefined && first.start === 1) return;
    change.set(p.id, { start: first.start });
    open[level] = p.id;
  });
}
