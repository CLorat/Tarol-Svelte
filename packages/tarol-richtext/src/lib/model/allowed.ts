import {
  allowsKind,
  bareInline,
  blockOf,
  hadOf,
  inlineOf,
  isAddress,
  isNewer,
  type Had,
  type TextRules,
} from '../form/check.js';
import { clean } from '../form/letters.js';
import { isOwn } from '../form/lists.js';
import type { Line, Part, Run } from '../form/types.js';
import { nameOf } from '../form/words.js';
import type { Change, Setting } from './change.js';
import type { Place } from './point.js';
import { lengthOfRuns } from './runs.js';
import type { Members } from './steps.js';

/** What was left out of what came in, by its sort. */
export type Lost = Record<
  'pictures' | 'tables' | 'headings' | 'links' | 'colours' | 'styles' | 'deleted' | 'hidden' | 'failed' | 'newer',
  number
>;
/** Nothing was left out. */
export const nothingLost = (): Lost => ({
  pictures: 0,
  tables: 0,
  headings: 0,
  links: 0,
  colours: 0,
  styles: 0,
  deleted: 0,
  hidden: 0,
  failed: 0,
  newer: 0,
});

/** Whether a part may have a look: the field allows it, or the part had it when it was stored. */
export function allowsLook(rules: TextRules, had: Had, look: 'bold' | 'italic' | { readonly style: string }): boolean {
  if (typeof look === 'string') return !!rules[look] || had[look];
  return !!rules.textStyles?.includes(look.style) || had.textStyles.has(look.style);
}

/** Whether a line may lead to a web address. */
export const allowsLink = (rules: TextRules, had: Had, link: string): boolean =>
  had.links.has(link) || (!!rules.webLinks && isAddress(link));

/**
 * What a run becomes where it may not stand as it is: a look goes, and a target or an own inline becomes the words that
 * the writer sees. So no word is lost when somebody splits a paragraph with something that is no longer allowed.
 */
function fitRun(r: Run, had: Had, { rules, kinds, names, inlines }: Setting, lost?: Lost): Run {
  const look = {
    ...(r.bold && allowsLook(rules, had, 'bold') ? { bold: true as const } : {}),
    ...(r.italic && allowsLook(rules, had, 'italic') ? { italic: true as const } : {}),
    ...(r.style !== undefined && allowsLook(rules, had, { style: r.style }) ? { style: r.style } : {}),
  };
  if (lost && r.style !== undefined && !('style' in look)) lost.styles++;
  if (r.target !== undefined) {
    if (rules.targets?.includes(r.target) || had.targets.has(`${r.target}:${r.id ?? ''}`))
      return { target: r.target, id: r.id ?? '', ...look };
    if (lost) lost.links++;
    return { text: clean(nameOf(names, r)), ...look };
  }
  if (r.inline !== undefined) {
    const allowed = inlineOf(kinds, r)
      ? !!rules.inlines?.includes(r.inline) || had.inlines.has(r.inline)
      : inlines.has(bareInline(r));
    if (allowed) return { inline: r.inline, ...(r.data ? { data: r.data } : {}), alt: r.alt ?? '', ...look };
    if (lost) lost.newer++;
    return { text: clean(r.alt ?? ''), ...look };
  }
  const link = r.link !== undefined && allowsLink(rules, had, r.link) ? { link: r.link } : {};
  if (lost && r.link !== undefined && link.link === undefined) lost.links++;
  return { text: clean(r.text ?? ''), ...look, ...link };
}

/** What a kind has besides its text: the members of every other kind go when a line becomes one. */
export function kindMembers(kind: string, members: Members = {}): Members & { readonly kind: string } {
  return { level: null, start: null, style: null, alt: null, data: null, ...members, kind };
}

/** What an own kind of block says in words for its data. */
export const altOf = (setting: Setting, kind: string, data: Part['data']): string | undefined =>
  blockOf(setting.kinds, { kind })?.alt?.(data ?? {});

/** Takes away what a changed or a new part may not have. A stored part keeps what it had. */
export function fit(change: Change, id: string, lost?: Lost): void {
  const { setting } = change;
  const { rules, stored, kinds } = setting;
  const part = change.part(id);
  if (!part || isNewer(part, kinds)) return;
  const was = stored.get(id);
  if (!allowsKind(rules, part, was)) {
    if (lost && part.kind === 'heading') lost.headings++;
    if (lost && isOwn(part.kind)) lost.newer++;
    if (!part.runs) {
      if (lost && part.kind === 'image') lost.pictures++;
      const at = change.parts.indexOf(part);
      if (part.kind === 'table') {
        if (lost) lost.tables++;
        change.insert(id, linesOfTable(part)); // they are touched now, so they are looked at too
      }
      change.remove(at);
      return;
    }
    change.set(id, kindMembers('paragraph'));
  }
  const had = hadOf(was);
  fitLine(change, { part: id }, part, had, lost);
  for (const row of part.rows ?? [])
    row.cells.forEach((cell, x) => {
      const place = { part: id, row: row.id, column: part.columns?.[x]?.id ?? '' };
      cell.lines.forEach((line, i) => {
        if (line.kind !== 'paragraph' && !rules.lists && !had.lists)
          change.set({ ...place, line: i }, { kind: 'paragraph', level: null, start: null });
        fitLine(change, { ...place, line: i }, line, had, lost);
      });
    });
}

/** The rows of a table as lines, for a field without tables: no word is lost. */
const linesOfTable = (table: Part): Part[] =>
  (table.rows ?? []).map((row) => ({
    id: '',
    kind: 'paragraph',
    runs: row.cells.flatMap((cell, x) => [
      ...(x ? [{ text: '\t' }] : []),
      ...cell.lines.flatMap((line, y) => [...(y ? [{ text: ' ' }] : []), ...(line.runs ?? [])]),
    ]),
  }));

function fitLine(change: Change, place: Place, line: Line, had: Had, lost?: Lost): void {
  const { rules } = change.setting;
  if (line.style !== undefined && !rules.paragraphStyles?.includes(line.style) && !had.styles.has(line.style)) {
    if (lost) lost.styles++;
    change.set(place, { style: null });
  }
  const runs = line.runs ?? [];
  let end = lengthOfRuns(runs);
  // from the last to the first, so the offsets of those before stay right
  for (const run of [...runs].reverse()) {
    const from = end - (run.text?.length ?? 1);
    const now = fitRun(run, had, change.setting, lost);
    if (JSON.stringify(now) !== JSON.stringify(run)) replace(change, place, from, run, now);
    end = from;
  }
}

/** Exchanges a run. Letters that nobody sees go one by one, so a caret among the others stays where it is. */
function replace(change: Change, place: Place, at: number, was: Run, now: Run): void {
  const old = was.text;
  if (old === undefined) {
    change.text(place, at, at + 1, now.text === '' ? [] : [now]);
    return;
  }
  const text = now.text ?? '';
  for (let i = old.length, j = text.length; i > 0; i--) {
    if (j > 0 && old[i - 1] === text[j - 1]) j--;
    else change.text(place, at + i - 1, at + i, []);
  }
  if (text && JSON.stringify({ ...was, text }) !== JSON.stringify(now)) change.text(place, at, at + text.length, [now]);
}
