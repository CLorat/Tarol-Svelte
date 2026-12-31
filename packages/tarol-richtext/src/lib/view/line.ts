import { isAddress } from '../form/check.js';
import type { Look, Run } from '../form/types.js';
import { atom } from '../model/runs.js';

/**
 * A place for the caret beside something that isn't text: browsers have none there, or don't show it. It stands on both sides
 * of every thing, because the keyboard of a phone reads the words around the caret and would take the name of a target and the
 * letters beside it for one word, and write over both. So two things beside each other have two of them between, and the caret
 * stands in the middle. The sign can't be in a text, so whoever reads the line back drops it.
 */
export const helper = '\ufeff';

/** What a line is made of: words, elements around words, things that aren't text, and the `br` of an empty end. */
type Node_ = string | Wrap | Thing | null;
interface Wrap {
  readonly tag: string;
  /** The one attribute it has, as it stands in the page. */
  readonly name?: string;
  readonly value?: string;
  readonly kids: Node_[];
}
interface Thing {
  readonly run: Run;
}

/** What draws a target or an own inline, and gives the element that is there already if it may stay. */
export type DrawThing = (run: Run, nth: number) => HTMLElement;

/** The elements that are a target or an own inline, with what they stand for. */
export type Things = WeakMap<Node, Run>;

/**
 * What a line should look like in the page: one chain of elements for each run, neighbours with one address in one `a`. An
 * address that is none stays in the text and is shown, but never becomes a link: whoever wrote it could run something with it.
 */
function wanted(runs: readonly Run[]): Node_[] {
  const out: Node_[] = [];
  let before: Run | undefined;
  let link: Wrap | undefined;
  for (const r of runs) {
    let node: Node_ = r.text ?? { run: r };
    if (r.style !== undefined) node = { tag: 'span', name: 'data-style', value: r.style, kids: [node] };
    if (r.italic) node = { tag: 'em', kids: [node] };
    if (r.bold) node = { tag: 'strong', kids: [node] };
    const alone = r.text === undefined;
    if (alone && before && before.text === undefined) out[out.length - 1] = helper + helper;
    else if (alone) out.push(helper);
    if (r.link === undefined) link = undefined;
    else if (link?.value === r.link) link.kids.push(node);
    else
      node = link = isAddress(r.link)
        ? { tag: 'a', name: 'href', value: r.link, kids: [node] }
        : { tag: 'span', name: 'data-link', value: r.link, kids: [node] };
    if (!link || link === node) out.push(node);
    if (alone) out.push(helper);
    before = r;
  }
  if (!before || before.text?.endsWith('\n')) out.push(null);
  return out;
}

const say = (nodes: readonly Node_[]): string =>
  nodes
    .map((n) => {
      if (n === null) return '<br>';
      if (typeof n === 'string') return JSON.stringify(n);
      if ('run' in n) return JSON.stringify(n.run);
      return `<${n.tag} ${n.name ?? ''} ${n.value ?? ''}${say(n.kids)}>`;
    })
    .join('');

/** What a line looks like, in the same words. An attribute that isn't ours doesn't count. */
function saySeen(line: Node, things: Things): string {
  let out = '';
  for (let n = line.firstChild; n; n = n.nextSibling) {
    const run = things.get(n);
    if (run) out += JSON.stringify(run);
    else if (n.nodeType === 3) out += JSON.stringify((n as Text).data);
    else if (n.nodeName === 'BR') out += '<br>';
    else {
      const name = ['href', 'data-style', 'data-link'].find((a) => (n as Element).hasAttribute(a)) ?? '';
      const value = (name && (n as Element).getAttribute(name)) ?? '';
      out += `<${n.nodeName.toLowerCase()} ${name} ${value}${saySeen(n, things)}>`;
    }
  }
  return out;
}

/** Whether the page shows a line as it is. */
export const looksRight = (line: Node, runs: readonly Run[], things: Things): boolean =>
  saySeen(line, things) === say(wanted(runs));

function toNode(doc: Document, n: Node_, thing?: (run: Run) => Node): ChildNode {
  if (typeof n === 'string') return doc.createTextNode(n);
  if (n === null) {
    const fill = doc.createElement('br');
    fill.setAttribute('data-fill', '');
    return fill;
  }
  if ('run' in n) return (thing?.(n.run) ?? doc.createTextNode('')) as ChildNode;
  const e = doc.createElement(n.tag);
  if (n.name) e.setAttribute(n.name, n.value ?? '');
  e.append(...n.kids.map((kid) => toNode(doc, kid, thing)));
  return e;
}

/** Draws a line anew. */
export function drawLine(line: HTMLElement, runs: readonly Run[], thing: DrawThing): void {
  let nth = 0;
  line.replaceChildren(...wanted(runs).map((n) => toNode(line.ownerDocument, n, (run) => thing(run, nth++))));
}

/**
 * Puts a place with another look where the caret is: what is composed next goes in there, so that somebody who chose bold sees
 * it while the word grows. The place holds a helper, and whoever selects that has it replaced by the first letter.
 */
export function openPlace(line: Node, things: Things, at: number, look: Look): Text | undefined {
  const [node, offset] = placeAt(line, things, at);
  const [wrap] = wanted([{ text: helper, ...look }]);
  if (typeof wrap !== 'object' || !wrap || 'run' in wrap) return undefined;
  const place = toNode(line.ownerDocument ?? document, wrap);
  if (node.nodeType !== 3) node.insertBefore(place, node.childNodes[offset] ?? null);
  else {
    const text = node as Text;
    // beside the words of a run, not in them: a bold place in bold words would be bold twice
    const next =
      offset === 0 ? text : text.data.length === offset ? (text.nextSibling ?? text) : text.splitText(offset);
    if (next === text && offset > 0) text.after(place);
    else next.before(place);
  }
  let leaf: Node | null = place;
  while (leaf && leaf.nodeType !== 3) leaf = leaf.firstChild;
  return leaf as Text;
}

/** The leaves of a line in their order: text nodes, things, and line breaks that a browser made. */
export function leaves(line: Node, things: Things): Node[] {
  const out: Node[] = [];
  const walk = (of: Node): void => {
    for (let n = of.firstChild; n; n = n.nextSibling)
      if (things.has(n) || n.nodeType === 3 || n.nodeName === 'BR') out.push(n);
      else walk(n);
  };
  walk(line);
  return out;
}

const seen = (text: string): string => (text.includes(helper) ? text.replaceAll(helper, '') : text);

const isHelper = (text: string): boolean => text !== '' && seen(text) === '';

/** What the page shows in a line: its text, one sign for each thing, and the things in their order. */
export function readLine(line: Node, things: Things): { text: string; things: Run[] } {
  const all = leaves(line, things);
  const found: Run[] = [];
  const text = all
    .map((n, i) => {
      const run = things.get(n);
      if (run) return (found.push(run), atom);
      // somebody may have typed the sign that stands for a thing
      if (n.nodeType === 3) return seen((n as Text).data).replaceAll(atom, '');
      return i === all.length - 1 ? '' : '\n';
    })
    .join('');
  return { text, things: found };
}

/** How long a leaf is in the text. */
const lengthOfLeaf = (n: Node, last: boolean): number =>
  n.nodeType === 3 ? seen((n as Text).data).length : n.nodeName === 'BR' && last ? 0 : 1;

/** The offset in the text of a place in the page. `end`: it is the end of a selection, which takes a thing along that it ends in. */
export function offsetAt(line: Node, things: Things, node: Node, offset: number, end = false): number {
  const all = leaves(line, things);
  let at = 0;
  for (const [i, n] of all.entries()) {
    if (n === node && n.nodeType === 3) return at + seen((n as Text).data.slice(0, offset)).length;
    if (n.contains(node)) return end && things.has(n) ? at + 1 : at;
    if (node.nodeType !== 3) {
      // a place in an element: before the child with that number
      const next = node.childNodes[offset];
      const behind = next
        ? next.contains(n) || !!(next.compareDocumentPosition(n) & 4)
        : !node.contains(n) && !!(node.compareDocumentPosition(n) & 4);
      if (behind) return at;
    }
    at += lengthOfLeaf(n, i === all.length - 1);
  }
  return at;
}

/** The place in the page for an offset in the text: in a text node wherever there is one. */
export function placeAt(line: Node, things: Things, at: number): readonly [Node, number] {
  const all = leaves(line, things);
  let from = 0;
  let found: readonly [Node, number] | undefined;
  for (const [i, n] of all.entries()) {
    const to = from + lengthOfLeaf(n, i === all.length - 1);
    if (from > at) break;
    if (n.nodeType === 3 && at <= to) {
      const { data } = n as Text;
      const only = isHelper(data);
      const text = found && (found[0] as Text).data;
      // behind a line break the next node is the better one: the caret stands in the new line there. Letters are better than a
      // helper: the browser writes into them
      if (text === undefined || text.endsWith('\n') || (isHelper(text) && !only))
        found = [n, only ? (i > 0 && things.has(all[i - 1] ?? line) ? 1 : 0) : place(data, at - from)];
    }
    from = to;
  }
  if (found) return found;
  const last = all.findIndex((n) => n.nodeName === 'BR');
  return last > 0 && at > 0 ? besideNode(all[Math.min(at, all.length) - 1] ?? line) : [line, 0];
}

/** Behind a node. */
const besideNode = (n: Node): readonly [Node, number] => {
  const up = n.parentNode ?? n;
  return [up, Array.prototype.indexOf.call(up.childNodes, n) + 1];
};

/** An offset in a text node that may hold helpers. */
function place(data: string, at: number): number {
  let i = 0;
  for (let left = at; i < data.length; i++) {
    if (data[i] === helper) continue;
    if (left-- === 0) break;
  }
  return i;
}

/** What changed in a line: the letters from `from` to `to` became others. */
export interface Difference {
  readonly from: number;
  readonly to: number;
  readonly insert: string;
}

const isLow = (c: string | undefined): boolean => c !== undefined && c >= '\udc00' && c <= '\udfff';

/**
 * The one place where two texts differ, as near to the caret as it can be: when somebody types a second `l` in `hello`,
 * both are a possible answer, but only one of them has the caret behind it.
 */
export function differ(was: string, now: string, caret: number | undefined): Difference | undefined {
  if (was === now) return undefined;
  const most = Math.min(was.length, now.length);
  const end = (from: number, limit: number): number => {
    let n = from;
    while (n < limit && was[was.length - 1 - n] === now[now.length - 1 - n]) n++;
    return n;
  };
  let behind = caret === undefined ? 0 : end(0, Math.min(most, Math.max(0, now.length - caret)));
  let before = 0;
  while (before < most - behind && was[before] === now[before]) before++;
  behind = end(behind, most - before);
  // never half of a sign that takes two
  if (before > 0 && (isLow(was[before]) || isLow(now[before]))) before--;
  if (behind > 0 && isLow(now[now.length - behind])) behind--;
  return { from: before, to: was.length - behind, insert: now.slice(before, now.length - behind) };
}
