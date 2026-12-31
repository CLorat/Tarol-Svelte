import { errorsOf, isNewer } from '../form/check.js';
import { clean } from '../form/letters.js';
import { isItem, levelOf, without } from '../form/lists.js';
import type { Part, Run } from '../form/types.js';
import { nameOf } from '../form/words.js';
import { kindMembers, linesOfTable, type Lost } from '../model/allowed.js';
import { changeOf, isLine, rangeOf, type Change, type Setting, type State } from '../model/change.js';
import { typeRuns } from '../model/commands.js';
import { indexOf } from '../model/point.js';
import { lengthOfRuns, sliceRuns } from '../model/runs.js';
import { readSigns } from './signs.js';
import { readTabs } from './tabs.js';

/** A piece of a text, on its way to another place. */
export interface Slice {
  /** The parts. */
  readonly parts: readonly Part[];
  /** Whether the first and the last part are only a piece of a line. */
  readonly open: readonly [first: boolean, last: boolean];
}

/** What is selected; nothing for a caret. */
export function sliceOf(state: State): Slice | undefined {
  const { from, to, first, last } = rangeOf(state.parts, state.selection);
  const parts: Part[] = [];
  const open: [boolean, boolean] = [false, false];
  for (let i = first; i <= last; i++) {
    const p = state.parts[i];
    if (!p) continue;
    if (!isLine(p, state.setting)) {
      if ((i > first || from.at === 0) && (i < last || to.at === 1)) parts.push(p);
      continue;
    }
    const length = lengthOfRuns(p.runs);
    const a = i === first ? from.at : 0;
    const b = i === last ? to.at : length;
    if (i === first) open[0] = a > 0 || (first === last && b < length);
    if (i === last) open[1] = b < length || (first === last && a > 0);
    if (first === last && a === b) return undefined;
    parts.push(a > 0 || b < length ? { ...p, runs: sliceRuns(p.runs, a, b) } : p);
  }
  return parts.length ? { parts, open } : undefined;
}

/** What the end of a change takes away or puts right by itself. */
const mended = 'NotAllowed StyleNotAllowed Address Character Level Alt AltTooLong TooLong'.split(' ');

/**
 * A piece may come from anywhere, also from a page that wants to break the text. What is no part becomes its words: a text
 * with it couldn't be saved.
 */
function sound(p: Part, { rules, kinds, names }: Setting, lost: Lost): readonly Part[] {
  const one = { v: 1, parts: [{ ...p, id: 'aaaaaa' }] };
  if (errorsOf(rules, one, { kinds }, (code) => !mended.includes(code)).length === 0) return [p];
  lost.newer++;
  const lines = p.rows ? linesOfTable(p) : p.runs ? [p] : [];
  return lines
    .map(({ runs = [] }) => ({
      id: '',
      kind: 'paragraph',
      runs: runs.map((r) => ({ text: r.text ?? r.alt ?? nameOf(names, r) })),
    }))
    .filter((line) => line.runs.some((r) => r.text));
}

/**
 * Puts a piece of a text where the caret is, in the place of what is selected. One line stays in the line. Of more, the
 * first goes on in the line above the caret and the last in the one below it.
 *
 * `keep`: the piece was cut out of this very text, so its parts get their ids again if these are free. A part of a newer
 * version can only be moved like this, never copied.
 */
export function pasteSlice(state: State, { parts: all, open }: Slice, keep: boolean, lost: Lost): Change | undefined {
  const { kinds } = state.setting;
  const there = new Set(state.parts.map((p) => p.id));
  const parts = all
    .filter((p) => {
      const stays = !isNewer(p, kinds) || (keep && !there.has(p.id));
      if (!stays) lost.newer++;
      return stays;
    })
    .flatMap((p) => (keep ? [p] : sound(p, state.setting, lost).map((x) => ({ ...x, id: '' }))));
  const [first] = parts;
  let last = parts.at(-1);
  if (!first || !last) return undefined;
  const line = (p: Part | undefined): p is Part & { readonly runs: readonly Run[] } => isLine(p, state.setting);

  const change = changeOf(state);
  if (state.selection.kind === 'text') change.clear();
  const { selection } = change;
  const point = selection.kind === 'text' ? selection.head : { part: selection.part, at: 1 };
  const i = indexOf(change.parts, point.part);
  const here = change.parts[i];
  if (parts.length === 1 && line(first) && (open[0] || (line(here) && here.runs.length > 0))) {
    const runs = typeRuns(state, () => first.runs, 'paste');
    return runs;
  }
  change.origin = 'paste';
  let after = point.at ? point.part : (change.parts[i - 1]?.id ?? null);
  if (!line(here)) return end(change, parts, after);

  const length = lengthOfRuns(here.runs);
  const mid = [...parts];
  if (length === 0 && !(open[0] && line(first))) {
    // an empty line was only the place for what comes
    end(change, mid, here.id);
    return change.remove(i);
  }
  const above = point.at > 0 || length === 0;
  const below = point.at < length;
  if (above && below) change.split(here.id, point.at);
  const upper = above ? change.parts[i] : undefined;
  const lower = below ? change.parts[above ? i + 1 : i] : undefined;
  after = upper?.id ?? change.parts[i - 1]?.id ?? null;
  if (upper && line(first)) {
    mid.shift();
    change.text({ part: upper.id }, point.at, point.at, first.runs);
    // what was under the first item stays under it
    const by = isItem(upper) && isItem(first) ? levelOf(upper) - levelOf(first) : 0;
    if (by) mid.forEach((p, n) => (mid[n] = { ...p, level: Math.max(isItem(p) ? 1 : 0, levelOf(p) + by) }));
  }
  last = mid.at(-1);
  if (!lower || !line(last)) {
    if (mid.length === 0 && upper) return change.caret(upper.id, lengthOfRuns(change.runs({ part: upper.id })));
    return end(change, mid, after);
  }
  mid.pop();
  change.text({ part: lower.id }, 0, 0, last.runs);
  if (above) {
    change.set(lower.id, kindMembers(last.kind, without(last, 'id', 'kind', 'runs')));
  }
  const at = lengthOfRuns(last.runs);
  return change.insert(after, mid).caret(lower.id, at);
}

/** Puts whole parts below another one, and the caret behind the last. */
function end(change: Change, parts: readonly Part[], after: string | null): Change {
  change.insert(after, parts);
  const from = after === null ? 0 : indexOf(change.parts, after) + 1;
  const last = change.parts[from + parts.length - 1];
  if (!last) return change;
  return change.caret(last.id, isLine(last, change.setting) ? lengthOfRuns(last.runs) : 1);
}

/**
 * Puts plain text where the caret is. Each line becomes a part, or an item if the caret stands in a list or the line begins
 * with the sign of one: "1. ", "- ".
 */
export function pasteText(state: State, text: string, lost: Lost): Change | undefined {
  const lines = clean(text.replace(/\r\n?/g, '\n').normalize('NFC')).split('\n');
  // what is copied from a table or an editor often ends with a line break that nobody meant
  if (lines.length > 1 && lines.at(-1) === '') lines.pop();
  if (lines.length === 1) {
    if (!lines[0]) return undefined;
    const typed = lines[0];
    return typeRuns(state, ({ link, ...look }) => [{ text: typed, ...look, ...(link ? { link } : {}) }], 'paste');
  }
  const { from } = rangeOf(state.parts, state.selection);
  const here = state.parts[indexOf(state.parts, from.part)];
  const table = state.setting.rules.tables ? readTabs(lines) : undefined;
  if (table) return pasteSlice(state, { parts: [table], open: [false, false] }, false, lost);
  // where the field has no lists, the signs stay as they were typed
  const list = state.setting.rules.lists ? readSigns(lines, here && line(here) ? here : undefined) : undefined;
  if (list) return pasteSlice(state, { parts: list, open: [!isItem(list[0] ?? { kind: '' }), true] }, false, lost);
  const like =
    here && line(here)
      ? { kind: here.kind, level: levelOf(here), ...(here.style ? { style: here.style } : {}) }
      : { kind: 'paragraph' };
  const parts = lines.map((typed): Part => ({ id: '', ...like, runs: typed ? [{ text: typed }] : [] }));
  return pasteSlice(state, { parts, open: [true, true] }, false, lost);
}
const line = (p: Part): boolean => p.kind === 'bullet' || p.kind === 'number' || p.kind === 'paragraph';
