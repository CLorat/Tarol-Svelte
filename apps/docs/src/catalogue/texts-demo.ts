// What the pages of the formatted text share: a made-up text, two kinds of an application, its pictures and its search.
import type { Extension, FormattedText, Picture, Styles, TextRules } from '@clorat/tarol-richtext/editor';
import { fromSvelte, type Found } from '@clorat/tarol-richtext/svelte';
import DoneBox from './examples/parts/DoneBox.svelte';
import Formula from './examples/parts/Formula.svelte';

/** What the field allows. */
export const rules: TextRules = {
  headings: [1, 2],
  lists: true,
  tables: true,
  images: true,
  bold: true,
  italic: true,
  webLinks: true,
  targets: ['role', 'asset'],
  paragraphStyles: ['note', 'warning'],
  textStyles: ['term'],
  blocks: ['demo.check'],
  inlines: ['demo.formula'],
  max: 20_000,
};

/** The kinds of the application: an item that can be ticked off, and a formula within a line. */
export const kinds: readonly Extension[] = [
  {
    name: 'demo',
    blocks: [
      {
        kind: 'demo.check',
        place: 'line',
        check: (data) => (Object.keys(data).every((name) => name === 'done') ? undefined : 'done'),
        alt: (data) => (data['done'] ? '[x]' : '[ ]'),
        draw: fromSvelte(DoneBox),
      },
    ],
    inlines: [
      {
        kind: 'demo.formula',
        check: (data) => (typeof data['source'] === 'string' ? undefined : 'source'),
        alt: (data) => (typeof data['source'] === 'string' ? data['source'] : ''),
        draw: fromSvelte(Formula),
      },
    ],
    toolbar: [
      {
        command: 'kind',
        arg: { kind: 'demo.check', level: 1 },
        label: 'Checklist',
        icon: 'M4 5h5v5H4zM13 7h7M4 14h5v5H4zM13 16h7',
        needs: 'demo.check',
      },
      {
        command: 'insertInline',
        arg: { kind: 'demo.formula', data: { source: 'm × g' } },
        label: 'Formula',
        needs: 'demo.formula',
      },
    ],
  },
];

/** What the styles look like: `term` in a line, the others for a paragraph. */
export const styles: Styles = {
  note: { 'border-inline-start': '3px solid', 'padding-inline-start': '0.5rem' },
  warning: { 'border-inline-start': '3px double', 'padding-inline-start': '0.5rem', 'font-weight': '600' },
  term: { 'text-decoration': 'underline dotted' },
};

export const names = {
  role: { driver: 'Driver', dispatcher: 'Dispatcher', 'shift-lead': 'Shift lead' },
  asset: { a1: 'Dock 3', a2: 'Dock leveller 3', a3: 'Forklift 12' },
};
const found: readonly Found[] = [
  { target: 'role', id: 'driver', name: 'Driver' },
  { target: 'role', id: 'dispatcher', name: 'Dispatcher', hint: 'office' },
  { target: 'role', id: 'shift-lead', name: 'Shift lead' },
  { target: 'asset', id: 'a1', name: 'Dock 3', hint: 'hall 2' },
  { target: 'asset', id: 'a2', name: 'Dock leveller 3', hint: 'hall 2' },
  { target: 'asset', id: 'a3', name: 'Forklift 12' },
];
/** The search of the application for what `@` leads to. */
export const search = (words: string, targets: readonly string[]): Promise<readonly Found[]> =>
  Promise.resolve(
    found.filter((f) => targets.includes(f.target) && f.name.toLowerCase().includes(words.toLowerCase())),
  );
export const href = (target: string, id: string): string => `#/components/FormattedTextView?${target}=${id}`;

const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320"><rect width="640" height="320" fill="#d9e2ec"/>
<rect x="40" y="60" width="360" height="180" rx="8" fill="#486581"/><rect x="410" y="110" width="120" height="130" rx="8" fill="#829ab1"/>
<circle cx="130" cy="250" r="30" fill="#243b53"/><circle cx="320" cy="250" r="30" fill="#243b53"/><circle cx="470" cy="250" r="30" fill="#243b53"/>
<rect y="280" width="640" height="40" fill="#9fb3c8"/></svg>`;
const stored = new Map<string, Picture>([
  ['pic1', { url: `data:image/svg+xml,${encodeURIComponent(drawing)}`, width: 640, height: 320 }],
]);
/** Where a picture is. */
export const image = (id: string): Promise<Picture> => {
  const picture = stored.get(id);
  return picture ? Promise.resolve(picture) : Promise.reject(new Error('not found'));
};

const p = (id: string, text: string) => ({ id, kind: 'paragraph', runs: [{ text }] });
const cell = (text: string) => ({ lines: [{ kind: 'paragraph', runs: text ? [{ text }] : [] }] });
/** The work instruction, with a picture and a table within its steps. */
export const guide: FormattedText = {
  v: 1,
  parts: [
    { id: 'guide1', kind: 'heading', level: 1, runs: [{ text: 'Loading a lorry' }] },
    {
      id: 'guide2',
      kind: 'paragraph',
      runs: [
        { text: 'The ' },
        { target: 'role', id: 'driver' },
        { text: ' waits at the ' },
        { text: 'loading ramp', style: 'term' },
        { text: '. See the ' },
        { text: 'plan of the yard', link: 'https://example.org/yard' },
        { text: '.' },
      ],
    },
    {
      id: 'guide3',
      kind: 'number',
      level: 1,
      runs: [{ text: 'Chock the ' }, { text: 'rear wheels', bold: true }, { text: '.' }],
    },
    { id: 'guide4', kind: 'image', image: 'pic1', alt: 'The lorry stands straight', level: 1, width: 50 },
    { id: 'guide5', kind: 'bullet', level: 2, runs: [{ text: 'on a slope both sides' }] },
    {
      id: 'guide6',
      kind: 'number',
      level: 1,
      runs: [{ text: 'Lower ' }, { target: 'asset', id: 'a2' }, { text: ' and check the load:' }],
    },
    {
      id: 'guide7',
      kind: 'table',
      level: 1,
      head: true,
      columns: [{ id: 'colaaa' }, { id: 'colbbb' }, { id: 'colccc' }],
      rows: [
        { id: 'rowaaa', cells: [cell('Load'), cell('Straps'), cell('Checked by')] },
        { id: 'rowbbb', cells: [cell('Pallets'), cell('2'), cell('Driver')] },
        { id: 'rowccc', cells: [cell('Drums'), cell('4, crossed'), cell('Shift lead')] },
      ],
    },
    { ...p('guide8', 'A torn strap goes into the red box, never back on the rack.'), style: 'warning' },
    { id: 'guide9', kind: 'demo.check', level: 1, data: { done: true }, alt: '[x]', runs: [{ text: 'Doors closed' }] },
    {
      id: 'guide0',
      kind: 'demo.check',
      level: 1,
      alt: '[ ]',
      runs: [
        { text: 'Weight noted: ' },
        { inline: 'demo.formula', data: { source: 'F = m × g' }, alt: 'F = m × g' },
      ],
    },
  ],
};
