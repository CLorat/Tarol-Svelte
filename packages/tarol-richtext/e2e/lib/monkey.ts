// Random actions with a seed. A failure is made short and printed as a case that can be pasted into e2e/cases/.
import type { Action, Keyboard, PhoneKey } from './actions.ts';
import type { FormattedText, Part, Point, TextSelection } from './lab.ts';
import { read, site, write } from './notation.ts';
import { type Robot, type State } from './robot.ts';

/** Actions that follow each other without waiting for the page; what must hold is looked at behind them. */
export type Burst = readonly Action[];
export interface Script {
  readonly start: FormattedText;
  readonly bursts: readonly Burst[];
}
export interface Failure extends Script {
  readonly wrong: readonly string[];
}

/** mulberry32: small, and the same on every machine. */
export function dice(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const upTo = (n: number) => Math.floor(next() * n);
  return { chance: (p: number) => next() < p, upTo, one: <T>(list: readonly T[]): T => list[upTo(list.length)]! };
}
type Dice = ReturnType<typeof dice>;

const words = ['a', 'to', 'dock', 'Straße', 'été', 'ready?', '12', '日本', 'שלום', '👍🏽', '🇩🇪', 'x y', 'one two three'];
const texts = [
  'p',
  'p one two three\np four five',
  'h1 Receiving goods\np Ask the {role:r1} at *Dock* 3.\n# Check the ~term:seal~\n-- _colour_ and number\np1 See <the site> now\n# Sign⏎twice\np.note Done.',
  '# one\n# two\n-- three\n--- four\n---- five\n# six\nh2 seven\n#@1 eight',
  'p a\nimg pic1 "Hall"\n# b\nimg1 pic2\ntab a ¦ b ‖ c ¦ *d*\np {asset:a1}{role:r1}',
  '[ ] open\n[x] done {role:r1}\nobj All servers\np {=a+b} and <*bold* site>(https://b.example) end\nh3 last',
  'tab x ¦ y\np\np\n- \n-- deep',
  'p שלום *עולם* {role:r1} ok\np 👨‍👩‍👧🇩🇪e\u0301 x⏎⏎y\np.warning z',
];

export function start(d: Dice): FormattedText {
  return { v: 1, parts: read(d.one(texts)).parts };
}

const lengthOf = (p: Part) => (p.runs ?? []).reduce((n, r) => n + (r.text?.length ?? 1), 0);
function point(d: Dice, parts: readonly Part[]): Point | undefined {
  const lines = parts.filter((p) => p.runs);
  if (!lines.length) return undefined;
  const p = d.one(lines);
  let at = d.upTo(lengthOf(p) + 1);
  const text = (p.runs ?? []).map((r) => r.text ?? '\ufffc').join('');
  // never inside a character
  const edges = [0, ...Array.from(new Intl.Segmenter('en').segment(text), (s) => s.index + s.segment.length)];
  at = edges.findLast((e) => e <= at)!;
  return { part: p.id, at };
}
function selection(d: Dice, parts: readonly Part[]): TextSelection | undefined {
  const things = parts.filter((p) => !p.runs);
  if (things.length && d.chance(0.15)) return { kind: 'part', part: d.one(things).id };
  // a caret or an end of a selection may be beside a picture, a table or an application's own block too
  const any = (): Point | undefined =>
    things.length && d.chance(0.2) ? { part: d.one(things).id, at: d.upTo(2) } : point(d, parts);
  const head = any();
  if (!head) return undefined;
  return { kind: 'text', anchor: d.chance(0.6) ? head : (any() ?? head), head };
}
/** Some letters that stand on the screen, for the mouse. */
function seen(d: Dice, parts: readonly Part[]): string | undefined {
  const all = parts.flatMap((p) => (p.runs ?? []).flatMap((r) => (r.text ?? '').match(/[\p{L}\d]+/gu) ?? []));
  return all.length ? d.one(all) : undefined;
}

export function next(d: Dice, now: State, phone: boolean): Action {
  const key = (k: string, times = 1): Action => ({ key: k, ...(times > 1 ? { times } : {}) });
  const run = (name: string, arg?: unknown): Action => ({ run: name, ...(arg === undefined ? {} : { arg }) });
  const word = seen(d, now.parts);
  const side = () => d.one(['start', 'middle', 'end'] as const);
  const wordOr = (f: (w: string) => Action): Action => (word ? f(word) : key('End'));
  const keyboard = d.one(['gboard', 'samsung', 'swiftkey', 'direct'] as const satisfies readonly Keyboard[]);
  const phoneKeys = (): PhoneKey[] =>
    Array.from({ length: 1 + d.upTo(5) }, () =>
      d.one<() => PhoneKey>([
        () => ({ letters: d.one(['a', 'to', 'dock ', 'é', 'one two', '- ', 'x.']) }),
        () => 'space',
        () => 'backspace',
        () => 'backspace',
        () => 'enter',
        () => ({ correct: 'right' }),
        () => ({ suggestion: 'next' }),
        () => ({ swipe: 'swipe' }),
        () => ({ voice: ['say', 'say so'] }),
        () => 'touchWord',
        () => 'enterInside',
        () => ({ enterWith: 'right' }),
        () => ({ lines: 'x\ny' }),
        () => ({ held: 1 + d.upTo(9) }),
        () => 'fullStop',
      ])(),
    );
  const all: [weight: number, make: () => Action][] = [
    [14, () => ({ type: d.one(words) })],
    [4, () => ({ type: ' ' })],
    [2, () => ({ type: d.one(['- ', '1. ', '3. ', '# ', '## ', '* ']) })],
    [8, () => key('Enter', 1 + d.upTo(2))],
    [2, () => key('Shift+Enter')],
    [9, () => key('Backspace', 1 + d.upTo(4))],
    [5, () => key('Delete', 1 + d.upTo(3))],
    [2, () => key(d.one(['Control+Backspace', 'Control+Delete']))],
    [
      8,
      () =>
        key(
          d.one([
            'ArrowLeft',
            'ArrowRight',
            'ArrowUp',
            'ArrowDown',
            'Home',
            'End',
            'Control+ArrowLeft',
            'Control+ArrowRight',
          ]),
          1 + d.upTo(3),
        ),
    ],
    [
      6,
      () =>
        key(
          `Shift+${d.one(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Control+ArrowLeft'])}`,
          1 + d.upTo(3),
        ),
    ],
    [1, () => key(d.one(['Control+a', 'Control+Home', 'Control+End']))],
    [5, () => key(d.one(['Tab', 'Shift+Tab']))],
    [
      5,
      () =>
        key(
          d.one([
            'Control+b',
            'Control+i',
            'Alt+ArrowUp',
            'Alt+ArrowDown',
            'Alt+Digit1',
            'Alt+Digit0',
            'Control+Shift+Digit7',
            'Control+Shift+Digit8',
          ]),
        ),
    ],
    [
      8,
      () =>
        d.one([
          run('kind', { kind: 'bullet' }),
          run('kind', { kind: 'number' }),
          run('kind', { kind: 'heading', level: 2 }),
          run('kind', { kind: 'paragraph' }),
          run('indent'),
          run('outdent'),
          run('start', { at: 5 }),
          run('start', null),
          run('move', { by: -1 }),
          run('move', { by: 1 }),
          run('style', 'note'),
          run('style', null),
          run('textStyle', 'term'),
          run('textStyle', null),
          run('bold'),
          run('plain'),
          run('link', site),
          run('link', null),
          run('insertTarget', { target: 'role', id: 'r1' }),
          run('insertInline', { kind: 'demo.formula', data: { source: 'c' }, alt: 'c' }),
        ]),
    ],
    [6, () => key(d.one(['Control+z', 'Control+z', 'Control+Shift+Z']), 1 + d.upTo(3))],
    [3, () => key(d.one(['Control+c', 'Control+x']))],
    [4, () => key(d.one(['Control+v', 'Control+v', 'Control+Shift+V']))],
    [1, () => ({ paste: { 'text/plain': d.one(['x', 'one\ntwo', 'a\r\n\r\nb\n', '1. x\ty', '\u200b\u00ad']) } })],
    [10, () => ((s) => (s ? { select: s } : key('End')))(selection(d, now.parts))],
    [
      4,
      () => ({
        compose: d.one([['´'], ['に', 'にほ', '日本'], ['ㅎ', '하', '한']]),
        commit: d.one(['é', '日本', '한', '']),
      }),
    ],
    [3, () => wordOr((w) => ({ click: { words: w, side: side() }, count: 1 + d.upTo(3) }))],
    [1, () => wordOr((w) => ({ click: { words: w, side: side() }, mods: ['Shift'] }))],
    [1, () => wordOr((w) => ({ other: d.one(['spelling', 'extension']), words: w, by: 'right' }))],
    [1, () => ({ other: d.one(['translation', 'stray element', 'attributes']) })],
    [1, () => ({ focus: 'before' })],
    [phone ? 60 : 0, () => ({ phone: keyboard, keys: phoneKeys() })],
  ];
  let n = d.upTo(all.reduce((s, [w]) => s + w, 0));
  for (const [w, make] of all) if ((n -= w) < 0) return make();
  throw new Error('no action');
}

/** What is on the clipboard at the start: not what the run before left there. */
const copied = { 'text/plain': 'copied\ntwice' };

/** Plays a script. What can't be done here, for example a click on words that are gone, is left out. */
export async function replay(robot: Robot, s: Script, say?: (what: string) => void): Promise<string[]> {
  await robot.open();
  await robot.clipboard(copied);
  robot.errors.length = 0;
  await robot.load(s.start);
  await robot.do({ focus: 'text' });
  for (const burst of s.bursts) {
    await play(robot, burst);
    say?.(`${JSON.stringify(burst)}\n${(await robot.written()).replace(/^/gm, '    ')}`);
    const wrong = [...(await arrived(robot, burst)), ...(await robot.wrong())];
    if (wrong.length) return wrong;
  }
  const wrong = await robot.thereAndBack();
  return wrong.length ? wrong : robot.wrong();
}
/** What was written last stands before the caret: nothing typed gets lost, wherever the caret was. */
async function arrived(robot: Robot, burst: Burst): Promise<string[]> {
  const a = burst.at(-1)!;
  const text = 'type' in a ? a.type : 'compose' in a ? a.commit : '';
  // Tab may have left the text before that
  if (burst.some((b) => 'focus' in b || ('key' in b && b.key.endsWith('Tab')))) return [];
  // a blank may make a list or a heading of the line
  if (!text || /[ #*\-.]/.test(text)) return [];
  const { parts, selection } = await robot.state();
  if (selection?.kind !== 'text') return [`typed: "${text}" and then no caret in the text`];
  const { part, at } = selection.head;
  const runs = parts.find((p) => p.id === part)?.runs ?? [];
  const before = runs
    .map((r) => r.text ?? '\ufffc')
    .join('')
    .slice(0, at);
  return before.endsWith(text) ? [] : [`typed: "${text}" isn't before the caret, but "${before.slice(-20)}"`];
}

async function play(robot: Robot, burst: Burst): Promise<void> {
  for (const a of burst) {
    try {
      await robot.do(a);
    } catch (e) {
      if (!/isn't on the screen|isn't in one text node|reading '/.test(String(e))) throw e;
    }
  }
  // Tab may have left the text
  if (await robot.away()) await robot.do({ focus: 'text' });
}

export async function run(robot: Robot, seed: number, steps: number, phone: boolean): Promise<Failure | undefined> {
  const d = dice(seed);
  const from = start(d);
  const bursts: Burst[] = [];
  await robot.open();
  await robot.clipboard(copied);
  robot.errors.length = 0;
  await robot.load(from);
  await robot.do({ focus: 'text' });
  let done = 0;
  while (done < steps) {
    const now = await robot.state();
    const burst = Array.from({ length: d.chance(0.7) ? 1 : 2 + d.upTo(4) }, (_, i) => {
      const a = next(d, now, phone);
      // a place in the text of before the burst may be nowhere now
      return i && 'select' in a ? ({ key: 'End' } as const) : a;
    });
    done += burst.length;
    bursts.push(burst);
    await play(robot, burst);
    const wrong = [...(await arrived(robot, burst)), ...(await robot.wrong())];
    if (wrong.length) return { start: from, bursts, wrong };
  }
  const wrong = [...(await robot.thereAndBack())];
  if (!wrong.length) wrong.push(...(await robot.wrong()));
  return wrong.length ? { start: from, bursts, wrong } : undefined;
}

/** The first words of what is wrong: a shorter script must fail in the same way. */
const sort = (wrong: readonly string[]) => (wrong[0] ?? '').replace(/[\d"{[].*$/s, '').slice(0, 40);

export async function shrink(robot: Robot, f: Failure, tries = 150): Promise<Failure> {
  let best = f;
  const attempt = async (s: Script): Promise<boolean> => {
    if (tries-- <= 0) return false;
    const wrong = await replay(robot, s);
    if (!wrong.length || sort(wrong) !== sort(f.wrong)) return false;
    best = { ...s, wrong };
    return true;
  };
  // whole bursts, in halves, quarters, …
  for (
    let size = Math.ceil(best.bursts.length / 2);
    size >= 1 && tries > 0;
    size = size === 1 ? 0 : Math.ceil(size / 2)
  )
    for (let i = best.bursts.length - size; i >= 0 && tries > 0; i -= size)
      await attempt({ ...best, bursts: best.bursts.toSpliced(i, size) });
  // single actions of a burst, and fewer presses of a key
  for (let b = best.bursts.length - 1; b >= 0; b--)
    for (let i = (best.bursts[b]?.length ?? 0) - 1; i >= 0; i--) {
      const burst = best.bursts[b]!;
      const a = burst[i]!;
      const w = (x: Burst) => ({ ...best, bursts: best.bursts.with(b, x) });
      if (burst.length > 1 && (await attempt(w(burst.toSpliced(i, 1))))) continue;
      if ('times' in a) await attempt(w(burst.with(i, { key: a.key })));
      if ('keys' in a)
        for (let k = a.keys.length - 1; k >= 0; k--) {
          const x = best.bursts[b]![i]!;
          if ('keys' in x && x.keys.length > 1)
            await attempt(w(best.bursts[b]!.with(i, { ...x, keys: x.keys.toSpliced(k, 1) })));
        }
    }
  // lines of the text it began with
  for (let i = best.start.parts.length - 1; i >= 0 && best.start.parts.length > 1; i--)
    await attempt({ ...best, start: { v: 1, parts: best.start.parts.toSpliced(i, 1) } });
  return best;
}

/** As a person reads it, and as `RICHTEXT_SCRIPT` plays it again. */
export function told(f: Failure): string {
  const from = write(f.start.parts, null).replace(/\n\(no selection\)$/, '');
  return `${f.wrong.join('\n')}\n\nfrom:\n${from.replace(/^/gm, '  ')}\ndo:\n${f.bursts.map((b) => `  ${b.map((a) => JSON.stringify(a)).join('  ')}`).join('\n')}\n\nagain: RICHTEXT_SCRIPT='${JSON.stringify({ start: f.start, bursts: f.bursts }).replaceAll("'", '\\u0027')}'`;
}
