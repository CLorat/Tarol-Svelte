import {
  allowsKind,
  bareInline,
  blockOf,
  hadOf,
  inlineOf,
  isAddress,
  isNewer,
  limits,
  membersOf,
  type Had,
  type TextRules,
} from '../form/check.js';
import { clean } from '../form/letters.js';
import { isOwn, levelUnder } from '../form/lists.js';
import type { Line, Part, Run } from '../form/types.js';
import { nameOf } from '../form/words.js';
import type { Change, Setting } from './change.js';
import type { Place } from './point.js';
import { lengthOfRuns } from './runs.js';
import type { Members } from './steps.js';

/**
 * What was left out or changed of what came in, by its sort. `cells`: merged cells that became single ones. `cut`: rows and
 * columns above the limit. `comments`: comments of another writer. `tooLong`: 1 if nothing was taken, because the text would
 * have grown above what can be stored.
 */
export type Lost = Record<
  | 'pictures'
  | 'tables'
  | 'headings'
  | 'links'
  | 'colours'
  | 'styles'
  | 'deleted'
  | 'hidden'
  | 'failed'
  | 'newer'
  | 'cells'
  | 'cut'
  | 'comments'
  | 'tooLong',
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
  cells: 0,
  cut: 0,
  comments: 0,
  tooLong: 0,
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
    const own = inlineOf(kinds, r);
    const same = inlines.has(bareInline(r));
    if (own ? !!rules.inlines?.includes(r.inline) || had.inlines.has(r.inline) : same) {
      const said = same ? r.alt : (own?.alt?.(r.data ?? {}) ?? cleanAlt(r.alt));
      const alt = said === undefined || said === '' ? r.inline : said;
      return { inline: r.inline, ...(r.data ? { data: r.data } : {}), alt, ...look };
    }
    if (lost) lost.newer++;
    return { text: clean(r.alt ?? ''), ...look };
  }
  const link = r.link !== undefined && allowsLink(rules, had, r.link) ? { link: r.link } : {};
  if (lost && r.link !== undefined && link.link === undefined) lost.links++;
  return { text: clean(r.text ?? ''), ...look, ...link };
}

/** Words of a writer that stand for something: one line, and not a long one. */
const cleanAlt = (alt = ''): string => clean(alt.replace(/\s+/g, ' ').slice(0, limits.alt), false);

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
  const old = change.part(id);
  const was = stored.get(id);
  if (!old) return;
  if (isNewer(old, kinds)) {
    // nobody here can make one: it can only stay
    if (!lost || was) return;
    lost.newer++;
    change.remove(change.parts.indexOf(old));
    return;
  }
  // another program may have written a rank that there isn't
  if (old.kind === 'heading') change.set(id, { level: Math.min(3, Math.max(1, old.level ?? 1)) });
  let part = change.part(id) ?? old;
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
  part = change.part(id) ?? part;
  const own = blockOf(kinds, part);
  const may = [...membersOf(part, kinds), 'id', 'kind'];
  const members: Record<string, unknown> = Object.fromEntries(
    Object.keys(part)
      .filter((name) => !may.includes(name))
      .map((name) => [name, null]),
  );
  if (own?.alt) members['alt'] = own.alt(part.data ?? {});
  else if (part.alt !== undefined && part.alt !== was?.alt)
    members['alt'] = cleanAlt(part.alt) || (own ? part.kind : null);
  change.set(id, members);
  const had = hadOf(was);
  fitLine(change, { part: id }, part, had, lost);
  const { rows = [], columns = [] } = part;
  const places = change.cells.get(id);
  if (!places) return;
  const all = places.has('/');
  // most changes are about one cell, and a table may have thousands
  const byRow = new Set([...places].map((place) => place.split('/')[0]));
  for (const row of rows) {
    if (!all && !byRow.has('') && !byRow.has(row.id)) continue;
    row.cells.forEach((cell, x) => {
      const column = columns[x]?.id ?? '';
      if (all || places.has(`${row.id}/${column}`) || places.has(`${row.id}/`) || places.has(`/${column}`))
        fitCell(change, { part: id, row: row.id, column }, cell.lines, had, lost);
    });
  }
}

/** Takes away what the lines of a cell may not have, and puts their levels right. */
function fitCell(change: Change, place: Place, lines: readonly Line[], had: Had, lost?: Lost): void {
  let above = 0;
  lines.forEach((line, i) => {
    const plain = line.kind !== 'paragraph' && !change.setting.rules.lists && !had.lists;
    if (plain) change.set({ ...place, line: i }, { kind: 'paragraph', start: null });
    above = levelUnder(plain ? { kind: 'paragraph' } : line, above);
    if (above !== (line.level ?? 0)) change.set({ ...place, line: i }, { level: above });
    fitLine(change, { ...place, line: i }, line, had, lost);
  });
}

/** The rows of a table as lines, for a field without tables: no word is lost. */
export const linesOfTable = (table: Part): Part[] =>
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
