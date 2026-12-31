import { allowsKind, blockOf, hadOf, inlineOf, isAddress, limits } from '../form/check.js';
import { newId } from '../form/ids.js';
import { clean } from '../form/letters.js';
import { endOf, isItem, isOwn, levelOf, numbers, without } from '../form/lists.js';
import type { Data, Look, Part, Run } from '../form/types.js';
import { allowsLink, allowsLook, altOf, kindMembers } from './allowed.js';
import {
  blockOfSelection,
  changeOf,
  isLine,
  linesOfSelection,
  ownerOf,
  rangeOf,
  settle,
  stretches,
  type Change,
  type Origin,
  type State,
} from './change.js';
import { indexOf, isCaret, type Point, type TextSelection } from './point.js';
import {
  dressRuns,
  lengthOfRuns,
  lookForText,
  lookOf,
  nextPlace,
  runAt,
  sameLook,
  sliceRuns,
  textOfRuns,
} from './runs.js';
import type { Members } from './steps.js';

/** Whether something is on for what is selected; `mixed` for a part of it. */
export type On = boolean | 'mixed';

/** Something that the editor can do. It gives a change, or nothing if it can't be done here. */
export interface Command {
  /**
   * Makes the change. It must not do anything else: the editor also calls it to ask whether it can be done. With `asking` that is
   * all it wants to know, and a command that goes through many lines may stop at the first that it changes.
   */
  run(state: State, arg?: unknown, asking?: boolean): Change | undefined;
  /** Whether it is on for what is selected. */
  on?(state: State, arg?: unknown): On;
}

type LinePart = Part & { readonly runs: readonly Run[] };
type Arg = Readonly<Record<string, unknown>>;
const argOf = (arg: unknown): Arg => (typeof arg === 'object' && arg !== null ? (arg as Arg) : {});
const text = (x: unknown): string | undefined => (typeof x === 'string' ? x : undefined);
const whole = (x: unknown): number | undefined => (Number.isInteger(x) ? (x as number) : undefined);
const did = (change: Change): Change | undefined => (change.steps.length > 0 ? change : undefined);
const from = (origin: Origin, change: Change): Change => {
  change.origin = origin;
  return change;
};
const all = (values: readonly boolean[]): On =>
  values.length > 0 && values.every(Boolean) ? true : values.some(Boolean) ? 'mixed' : false;

/** The line that the caret stands in, if it stands in one. */
function here(state: State): { part: LinePart; at: number; i: number } | undefined {
  if (!isCaret(state.selection)) return undefined;
  const { part: id, at } = state.selection.head;
  const i = indexOf(state.parts, id);
  const part = state.parts[i];
  return isLine(part, state.setting) ? { part, at, i } : undefined;
}

/** An own line that begins anew: its data is empty, and so is what it says. */
function freshLine(state: State, part: Part): Members & { readonly kind: string } {
  const alt = altOf(state.setting, part.kind, undefined);
  const { level = null, style = null } = part;
  return kindMembers(part.kind, isOwn(part.kind) ? { level, alt: alt ?? null } : { level, style });
}
const present = (members: Members & { readonly kind: string }): Members & { readonly kind: string } =>
  Object.fromEntries(Object.entries(members).filter(([, v]) => v !== null)) as Members & { readonly kind: string };

/** The look that letters get which take the place of what is selected. */
function lookOver(state: State): Look & Pick<Run, 'link'> {
  const { from: start, to } = rangeOf(state.parts, state.selection);
  const line = state.parts[indexOf(state.parts, start.part)];
  if (!isLine(line, state.setting)) return state.next ?? {};
  if (start.part === to.part) return lookForText(line.runs, start.at, to.at, state.next);
  const end = start.at === lengthOfRuns(line.runs) ? start.at : start.at + 1;
  return without(lookForText(line.runs, start.at, end, state.next), 'link');
}

/** Looks that nobody chose: they are left from letters that were taken out. */
const left = new WeakSet<Look>();

/**
 * Who corrects a word goes on in its look, also when nothing of the word is left. `over`: where the letters stood. An address
 * doesn't come back.
 */
export function goOn(change: Change, over: TextSelection): Change {
  const { before } = change;
  // a look that somebody chose stays, one that is left from the letter before doesn't: or a whole line would be bold after its last word
  if (before.next && !left.has(before.next)) return change;
  const look = lookOf(lookOver({ ...before, selection: over, next: undefined }));
  const at = here(change.after);
  const now = at && lookOf(lookForText(at.part.runs, at.at, at.at));
  change.next = !now || sameLook(look, now) ? undefined : look;
  if (change.next) left.add(look);
  return change;
}

/** Takes out what stands between the two ends of a selection. */
export function takeOut(state: State, selection: TextSelection): Change {
  return goOn(from('delete', changeOf(state)).cut(rangeOf(state.parts, selection)), selection);
}

/** Writes runs where the caret is, in the place of what is selected. */
export function typeRuns(
  state: State,
  make: (look: Look & Pick<Run, 'link'>) => readonly Run[],
  origin: Origin,
): Change {
  const change = from(origin, changeOf(state));
  // the look comes from what stands there before it goes
  const runs = make(lookOver(state));
  const point = change.line();
  change.text({ part: point.part }, point.at, point.at, runs);
  change.next = undefined;
  return change.caret(point.part, point.at + lengthOfRuns(runs));
}

/** Makes room for what somebody begins to compose: a line of its own, without what was selected, and the look for it. */
export function makeRoom(state: State): Change {
  const change = from('compose', changeOf(state));
  const point = change.line();
  change.caret(point.part, point.at);
  change.next = lookOf(lookOver(state));
  return change;
}

const insertText = (state: State, arg: unknown): Change | undefined => {
  const typed = clean(text(argOf(arg)['text']) ?? '');
  if (!typed) return undefined;
  return typeRuns(state, ({ link, ...look }) => [{ text: typed, ...look, ...(link ? { link } : {}) }], 'type');
};

function enter(state: State): Change | undefined {
  const change = changeOf(state);
  if (state.selection.kind === 'text') change.clear();
  const at = here(change.after);
  if (!at) {
    change.line();
    return change;
  }
  const { part, i } = at;
  const length = lengthOfRuns(part.runs);
  const level = levelOf(part);
  if (length === 0 && change.steps.length === 0) {
    if (isItem(part)) {
      if (level > 1) shift(change, [i, endOf(change.parts, i)], -1);
      else change.set(part.id, kindMembers('paragraph'));
      return change;
    }
    const owner = part.kind === 'paragraph' ? ownerOf(change.parts, i) : undefined;
    if (isLine(owner, state.setting))
      return change.set(part.id, { ...freshLine(state, { ...owner, level }), style: null });
    if (owner) return shift(change, [i, i + 1], -1);
    if (part.kind === 'paragraph' && part.style !== undefined) return change.set(part.id, { style: null });
  }
  const own = isOwn(part.kind);
  if (part.kind === 'heading' && at.at === length) change.split(part.id, at.at, { kind: 'paragraph' });
  else if (own && at.at > 0) change.split(part.id, at.at, present(freshLine(state, part)));
  else change.split(part.id, at.at);
  const upper = change.parts[i];
  const lower = change.parts[i + 1];
  // a new line above a ticked one isn't ticked
  if (own && at.at === 0 && upper && length > 0) change.set(upper.id, freshLine(state, part));
  if (lower) change.caret(lower.id, 0);
  return change;
}

const lineBreak = (state: State): Change | undefined => {
  if (state.selection.kind === 'part') return enter(state);
  return from(
    'command',
    typeRuns(state, ({ link, ...look }) => [{ text: '\n', ...look, ...(link ? { link } : {}) }], 'command'),
  );
};

/**
 * What the items of the list are that an item comes into: the nearest one above it on its new level, under the same item.
 * Nothing if the block brings its own list along.
 */
function listAbove(parts: readonly Part[], at: number, first: number, level: number): Part | undefined {
  for (let i = at - 1; i >= 0; i--) {
    const p = parts[i];
    if (!p || p.kind === 'heading' || levelOf(p) < level - (isItem(p) ? 0 : 1)) return undefined;
    if (isItem(p) && levelOf(p) === level && i < first) return p;
  }
  return undefined;
}

/**
 * Moves a block deeper or higher. An item becomes what the items of its new list are: the step after a bullet under a
 * step is a step again. What stands at level 0 afterwards and was an item is a paragraph.
 */
function shift(change: Change, [first, behind]: readonly [number, number], by: -1 | 1): Change {
  for (let i = first; i < behind; i++) {
    const p = change.parts[i];
    if (!p || p.kind === 'heading') continue;
    const level = levelOf(p) + by;
    if (!isItem(p)) {
      if (level >= 0) change.set(p.id, { level });
      continue;
    }
    // an item of a newer version stays one: nobody here knows what else it is
    const known = isLine(p, change.setting);
    if (level === 0) {
      if (known) change.set(p.id, kindMembers('paragraph'));
      continue;
    }
    const like = listAbove(change.parts, i, first, level);
    if (known && like && like.kind !== p.kind && isLine(like, change.setting))
      change.set(p.id, freshLine(change.before, { ...without(p, 'start', 'data', 'alt'), kind: like.kind, level }));
    else change.set(p.id, { level });
  }
  return change;
}

/** What is right above or below: joins it, or selects it if it is one thing. */
function meet(state: State, upper: number): Change | undefined {
  const change = from('delete', changeOf(state));
  const above = state.parts[upper];
  const below = state.parts[upper + 1];
  if (!above || !below) return undefined;
  if (!isLine(above, state.setting)) return change.select({ kind: 'part', part: above.id });
  if (!isLine(below, state.setting)) return change.select({ kind: 'part', part: below.id });
  const at = lengthOfRuns(above.runs);
  // an empty paragraph goes as a whole: what stands below it stays what it is
  if (at === 0 && above.kind === 'paragraph') return change.remove(upper).caret(below.id, 0);
  change.join(above.id);
  const joined = change.parts[upper];
  return joined && change.caret(joined.id, at);
}

function erase(state: State, unit: 'letter' | 'word' | 'line', back: boolean): Change | undefined {
  if (!isCaret(state.selection)) return takeOut(state, state.selection);
  const change = from('delete', changeOf(state));
  const at = here(state);
  if (!at) {
    // beside an object
    const { part, at: side } = state.selection.head;
    const i = indexOf(state.parts, part) + (side ? (back ? 0 : 1) : back ? -1 : 0);
    const next = state.parts[i];
    if (!next) return undefined;
    if (!isLine(next, state.setting)) return change.select({ kind: 'part', part: next.id });
    return change.caret(next.id, back ? lengthOfRuns(next.runs) : 0);
  }
  const { part, i } = at;
  const line = textOfRuns(part.runs);
  const to = nextPlace(line, at.at, unit, back);
  if (to !== at.at)
    return takeOut(state, { kind: 'text', anchor: { part: part.id, at: to }, head: { part: part.id, at: at.at } });
  if (!back) return meet(state, i);
  const above = state.parts[i - 1];
  if (isItem(part) || !above) {
    const plain = kindMembers('paragraph', { level: above ? Math.min(levelOf(part), levelOf(above)) || null : null });
    return did(change.set(part.id, isItem(part) ? { ...plain, style: part.style ?? null } : plain));
  }
  if (isOwn(part.kind)) return change.set(part.id, kindMembers('paragraph', { level: part.level ?? null }));
  return meet(state, i - 1);
}

/** What a line becomes when it gets another kind. */
function asKind(state: State, part: LinePart, arg: Arg): Members | undefined {
  const kind = text(arg['kind']) ?? '';
  const level = whole(arg['level']);
  const start = whole(arg['start']);
  if (kind === 'heading') return kindMembers(kind, { level: level ?? 1 });
  const style = part.kind === 'heading' || isOwn(part.kind) ? null : (part.style ?? null);
  if (kind === 'paragraph') return kindMembers(kind, { style, level: level ?? null });
  const deep = level ?? (levelOf(part) || 1);
  if (kind === 'bullet') return kindMembers(kind, { style, level: deep });
  if (kind === 'number')
    return kindMembers(kind, {
      style,
      level: deep,
      start: start ?? (part.kind === kind ? (part.start ?? null) : null),
    });
  const own = blockOf(state.setting.kinds, { kind });
  if (own?.place !== 'line') return undefined;
  const same = part.kind === kind;
  const data = (arg['data'] as Data | undefined) ?? (same ? part.data : undefined);
  const alt = own.alt?.(data ?? {}) ?? text(arg['alt']) ?? (same ? part.alt : undefined);
  return kindMembers(kind, { level: deep, data: data ?? null, alt: alt ?? null });
}
const isKind = (p: Part, arg: Arg): boolean =>
  p.kind === arg['kind'] && (p.kind !== 'heading' || arg['level'] === undefined || p.level === arg['level']);

const kind: Command = {
  run(state, arg, asking = false) {
    const wanted = argOf(arg);
    const lines = linesOfSelection(state);
    const again = lines.length > 0 && wanted['kind'] !== 'paragraph' && lines.every((p) => isKind(p, wanted));
    const change = changeOf(state);
    for (const p of lines) {
      const members = asKind(state, p, again ? { kind: 'paragraph' } : wanted);
      if (!members) return undefined;
      const { rules, stored } = state.setting;
      const next = { kind: members.kind ?? '', ...(members.level ? { level: members.level } : {}) };
      if (allowsKind(rules, next, stored.get(p.id))) change.set(p.id, members);
      if (asking && change.steps.length > 0) break;
    }
    return did(change);
  },
  on: (state, arg) => all(linesOfSelection(state).map((p) => isKind(p, argOf(arg)))),
};

const indent = (state: State): Change | undefined => {
  const [first, behind] = blockOfSelection(state);
  const top = state.parts[first];
  if (!top || top.kind === 'heading') return undefined;
  const above = levelOf(state.parts[first - 1] ?? { kind: '' });
  const block = state.parts.slice(first, behind);
  const most = isItem(top) ? above + 1 : above;
  if (levelOf(top) + 1 > most || block.some((p) => p.kind === 'heading' || levelOf(p) >= limits.level))
    return undefined;
  return did(shift(changeOf(state), [first, behind], 1));
};
const outdent = (state: State): Change | undefined => did(shift(changeOf(state), blockOfSelection(state), -1));

const start: Command = {
  run(state, arg) {
    const item = linesOfSelection(state).find((p) => p.kind === 'number');
    const at = arg === null ? null : whole(argOf(arg)['at']);
    if (!item || at === undefined || (at !== null && (at < 1 || at > limits.start))) return undefined;
    return did(changeOf(state).set(item.id, { start: at }));
  },
  on: (state) => all(linesOfSelection(state).map((p) => p.start !== undefined)),
};

/** How many items a part stands in: what belongs to an item stands as deep as the items under it. */
const nesting = (p: Part): number => levelOf(p) - (isItem(p) ? 1 : 0);

const move = (state: State, arg: unknown): Change | undefined => {
  const by = argOf(arg)['by'];
  const { parts } = state;
  const [first, behind] = blockOfSelection(state);
  const top = parts[first];
  if (!top) return undefined;
  const deep = nesting(top);
  const change = changeOf(state);
  if (by === -1) {
    let to = first - 1;
    for (let p = parts[to]; p && nesting(p) > deep; p = parts[--to]);
    return to < 0 ? undefined : did(change.move([first, behind], parts[to - 1]?.id ?? null));
  }
  const next = parts[behind];
  if (by !== 1 || !next) return undefined;
  const end = nesting(next) < deep ? behind + 1 : endOf(parts, behind);
  return did(change.move([first, behind], parts[end - 1]?.id ?? null));
};

const style: Command = {
  run(state, arg, asking = false) {
    const key = arg === null ? null : text(arg);
    if (key === undefined) return undefined;
    const { rules, stored } = state.setting;
    const change = changeOf(state);
    for (const p of linesOfSelection(state)) {
      if (
        ['paragraph', 'bullet', 'number'].includes(p.kind) &&
        (key === null || rules.paragraphStyles?.includes(key) || hadOf(stored.get(p.id)).styles.has(key))
      )
        change.set(p.id, { style: key });
      if (asking && change.steps.length > 0) break;
    }
    return did(change);
  },
  on: (state, arg) => all(linesOfSelection(state).map((p) => (p.style ?? null) === (arg ?? null))),
};

/** What a caret would type now. */
function lookHere(state: State): Look {
  const at = here(state);
  if (state.next) return state.next;
  return at ? lookOf(lookForText(at.part.runs, at.at, at.at)) : {};
}

/** Whether every letter that is selected has something. */
function letters(state: State, has: (r: Run) => boolean, counts: (r: Run) => boolean = () => true): On {
  if (isCaret(state.selection)) return has(lookHere(state));
  let [some, others] = [false, false];
  for (const { part, from: a, to: b } of stretches(state)) {
    for (const r of sliceRuns(part.runs, a, b))
      if (r.text !== '' && counts(r)) {
        if (has(r)) some = true;
        else others = true;
      }
    if (some && others) return 'mixed';
  }
  return some;
}

/** Changes the look of what is selected, or of what is typed next. A line that may not have it stays as it is. */
function dress(
  state: State,
  asking: boolean,
  may: (part: Part) => boolean,
  change: (r: Run) => Run,
): Change | undefined {
  const out = changeOf(state);
  if (isCaret(state.selection)) {
    const at = here(state);
    if (!at || !may(at.part)) return undefined;
    out.next = lookOf(change(lookHere(state)));
    return out;
  }
  for (const { part, from: a, to: b } of stretches(state)) {
    if (a === b || !may(part)) continue;
    const runs = dressRuns(part.runs, a, b, change);
    if (JSON.stringify(runs) !== JSON.stringify(dressRuns(part.runs, a, b, (r) => r)))
      out.text({ part: part.id }, a, b, runs);
    if (asking && out.steps.length > 0) break;
  }
  return did(out);
}

const toggle = (look: 'bold' | 'italic'): Command => ({
  run(state, _, asking = false) {
    const off = letters(state, (r) => !!r[look]) === true;
    const { rules, stored } = state.setting;
    return dress(
      state,
      asking,
      (p) => off || allowsLook(rules, hadOf(stored.get(p.id)), look),
      (r) => (off ? without(r, look) : { ...r, [look]: true }),
    );
  },
  on: (state) => letters(state, (r) => !!r[look]),
});

const textStyle: Command = {
  run(state, arg, asking = false) {
    const key = arg === null ? null : text(arg);
    if (key === undefined) return undefined;
    const { rules, stored } = state.setting;
    return dress(
      state,
      asking,
      (p) => key === null || allowsLook(rules, hadOf(stored.get(p.id)), { style: key }),
      (r) => (key === null ? without(r, 'style') : { ...r, style: key }),
    );
  },
  on: (state, arg) => letters(state, (r) => (r.style ?? null) === (arg ?? null)),
};

const plainLook = (state: State, _: unknown, asking = false): Change | undefined =>
  dress(
    state,
    asking,
    () => true,
    (r) => without(r, 'bold', 'italic', 'style'),
  );

/** The link that the caret stands in or at the end of, from its first letter to its last. */
export function linkAt(state: State): { part: string; from: number; to: number; address: string } | undefined {
  const at = here(state);
  if (!at) return undefined;
  const { runs } = at.part;
  const address = runAt(runs, at.at)?.link ?? runAt(runs, at.at - 1)?.link;
  if (address === undefined) return undefined;
  let [a, b] = [at.at, at.at];
  while (runAt(runs, a - 1)?.link === address) a--;
  while (runAt(runs, b)?.link === address) b++;
  return { part: at.part.id, from: a, to: b, address };
}

const link: Command = {
  run(state, arg, asking = false) {
    const address = arg === null ? null : text(arg);
    if (address === undefined || (address !== null && !isAddress(address))) return undefined;
    const around = linkAt(state);
    const { rules, stored } = state.setting;
    const change = changeOf(state);
    const where = around
      ? [{ part: change.part(around.part) as LinePart, from: around.from, to: around.to }]
      : isCaret(state.selection)
        ? []
        : stretches(state);
    for (const { part, from: a, to: b } of where) {
      if (address !== null && !allowsLink(rules, hadOf(stored.get(part.id)), address)) continue;
      const runs = dressRuns(part.runs, a, b, (r) =>
        address === null || r.text === undefined ? without(r, 'link') : { ...r, link: address },
      );
      if (JSON.stringify(runs) !== JSON.stringify(dressRuns(part.runs, a, b, (r) => r)))
        change.text({ part: part.id }, a, b, runs);
      if (asking && change.steps.length > 0) break;
    }
    return did(change);
  },
  on: (state, arg) => {
    const has = (address: string | undefined): boolean =>
      typeof arg === 'string' ? address === arg : address !== undefined;
    if (isCaret(state.selection)) return has(linkAt(state)?.address);
    return letters(
      state,
      (r) => has(r.link),
      (r) => r.text !== undefined,
    );
  },
};

const insertTarget = (state: State, arg: unknown): Change | undefined => {
  const { target, id } = argOf(arg);
  if (typeof target !== 'string' || typeof id !== 'string') return undefined;
  const { rules, stored } = state.setting;
  const at = rangeOf(state.parts, state.selection).from.part;
  if (!rules.targets?.includes(target) && !hadOf(stored.get(at)).targets.has(`${target}:${id}`)) return undefined;
  return typeRuns(state, (look) => [{ target, id, ...lookOf(look) }], 'command');
};

const insertInline = (state: State, arg: unknown): Change | undefined => {
  const { kind: inline, data, alt } = argOf(arg);
  if (typeof inline !== 'string' || !state.setting.rules.inlines?.includes(inline)) return undefined;
  const own = inlineOf(state.setting.kinds, { inline });
  const says = own?.alt?.((data as Data | undefined) ?? {}) ?? text(alt);
  if (!own || !says) return undefined;
  return typeRuns(
    state,
    (look) => [{ inline, ...(data ? { data: data as Data } : {}), alt: says, ...lookOf(look) }],
    'command',
  );
};

const insertBlock = (state: State, arg: unknown): Change | undefined => {
  const { kind: name, data, alt } = argOf(arg);
  if (typeof name !== 'string' || !state.setting.rules.blocks?.includes(name)) return undefined;
  const own = blockOf(state.setting.kinds, { kind: name });
  if (!own) return undefined;
  if (own.place === 'line') return kind.run(state, arg);
  const says = own.alt?.((data as Data | undefined) ?? {}) ?? text(alt);
  if (!says) return undefined;
  const change = changeOf(state);
  const { last } = rangeOf(state.parts, state.selection);
  const here = state.parts[last];
  const level = levelOf(here ?? { kind: '' });
  const id = newId();
  change.insert(here?.id ?? null, [
    { id, kind: name, alt: says, ...(data ? { data: data as Data } : {}), ...(level ? { level } : {}) },
  ]);
  // the empty paragraph that the caret stood in was the place for it
  if (here?.kind === 'paragraph' && here.runs?.length === 0) change.remove(last);
  return change.select({ kind: 'part', part: id });
};

/** Writes the data of an own block, or of an own inline by its place, and what it says. */
const data = (state: State, arg: unknown): Change | undefined => {
  const { part: id, at, data: next, alt } = argOf(arg);
  const part = state.parts[indexOf(state.parts, text(id) ?? '')];
  if (!part || typeof next !== 'object') return undefined;
  const change = changeOf(state);
  const value = next as Data | null;
  if (typeof at === 'number') {
    const run = runAt(part.runs ?? [], at);
    const says = run && (inlineOf(state.setting.kinds, run)?.alt?.(value ?? {}) ?? text(alt) ?? run.alt);
    if (!run?.inline || !says) return undefined;
    return change.text({ part: part.id }, at, at + 1, [
      { ...without(run, 'data'), alt: says, ...(value ? { data: value } : {}) },
    ]);
  }
  const own = blockOf(state.setting.kinds, part);
  if (!own) return undefined;
  return did(change.set(part.id, { data: value, alt: own.alt?.(value ?? {}) ?? text(alt) ?? part.alt ?? null }));
};

const everything = (state: State): TextSelection => {
  const first = state.parts[0];
  const last = state.parts.at(-1);
  const end = isLine(last, state.setting) ? lengthOfRuns(last.runs) : 1;
  const point = (part: Part | undefined, at: number): Point => ({ part: part?.id ?? '', at });
  return settle(state.parts, { kind: 'text', anchor: point(first, 0), head: point(last, end) }, state.setting);
};

/** What the editor can do. Undo and redo aren't among them: they belong to the editor, not to a state. */
export const commands: Readonly<Record<string, Command>> = {
  insertText: { run: insertText },
  enter: { run: enter },
  lineBreak: { run: lineBreak },
  backspace: { run: (state) => erase(state, 'letter', true) },
  forward: { run: (state) => erase(state, 'letter', false) },
  delete: {
    run(state, arg) {
      const { unit = 'letter', back = false } = argOf(arg);
      return unit === 'letter' || unit === 'word' || unit === 'line' ? erase(state, unit, back === true) : undefined;
    },
  },
  kind,
  indent: { run: indent },
  outdent: { run: outdent },
  start,
  move: { run: move },
  style,
  textStyle,
  bold: toggle('bold'),
  italic: toggle('italic'),
  plain: { run: plainLook },
  link,
  insertTarget: { run: insertTarget },
  insertInline: { run: insertInline },
  insertBlock: { run: insertBlock },
  data: { run: data },
  select: {
    run(state, arg) {
      const wanted = arg as TextSelection;
      const cell = wanted.kind === 'cells' || (wanted.kind === 'text' && (wanted.anchor.row ?? wanted.head.row));
      // a cell can't be written in yet, and the whole table is something else than what was asked for
      if (cell) return undefined;
      const change = changeOf(state).select(wanted);
      change.next = undefined;
      return change;
    },
  },
  selectAll: { run: (state) => changeOf(state).select(everything(state)) },
};

/** The number that an item would get at a place if it counted on. */
export const countAt = (parts: readonly Part[], at: number, level: number): number =>
  numbers([...parts.slice(0, at), { kind: 'number', level }]).at(-1) ?? 1;
