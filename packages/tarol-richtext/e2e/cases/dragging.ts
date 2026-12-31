import type { Action, Where } from '../lib/actions.ts';
import type { Case } from '../lib/case.ts';

const to = (words: string, side: Where['side'] = 'start'): Where => ({ words, side });
const carry = (words: string, where: Where, copy = false): Action => ({ carry: { words }, to: where, copy });
const at = (n: number, at: number, cell?: { row: string; column: string }) => ({
  part: `p${String(n).padStart(5, '0')}`,
  ...(cell ? { ...cell, line: 0 } : {}),
  at,
});

/** The mouse carries something: within the text by the browser itself, from outside by events that the page makes. */
const cases: Case[] = [
  {
    name: 'words within their line',
    from: 'p one ^two| three',
    do: [carry('two', to('one'))],
    to: 'p twoone  three',
    anyCaret: true,
  },
  {
    name: 'words behind others of their line',
    from: 'p ^one| two',
    do: [carry('one', to('two', 'end'))],
    to: 'p \\ twoone',
    anyCaret: true,
  },
  {
    name: 'words into another paragraph',
    from: 'p a ^one| b\np two',
    do: [carry('one', to('two', 'end'))],
    to: 'p a  b\np twoone',
    anyCaret: true,
  },
  {
    name: 'words keep their looks',
    from: 'p a ^*one*| b\n# two',
    do: [carry('one', to('two', 'end'))],
    to: 'p a  b\n# two*one*',
    anyCaret: true,
  },
  {
    name: 'words onto their own place: nothing changes',
    from: 'p a ^one two| b',
    do: [carry('one', to('two', 'middle'))],
    to: 'p a one two b',
    anyCaret: true,
  },
  {
    name: 'words over the name of a target: beside it, never into it',
    from: 'p ^one| {role:r1}',
    do: [carry('one', to('Driver', 'end'))],
    to: 'p \\ {role:r1}one',
    anyCaret: true,
  },
  {
    name: 'words with Ctrl are copied',
    from: 'p a ^one| b\np two',
    do: [carry('one', to('two', 'end'), true)],
    to: 'p a one b\np twoone',
    anyCaret: true,
  },
  {
    name: 'words into a cell',
    from: 'p a ^one| b\ntab x ¦ y',
    do: [carry('one', to('x', 'end'))],
    to: 'p a  b\ntab xone ¦ y',
    anyCaret: true,
  },
  {
    name: 'words out of a cell',
    from: 'tab a ^one| ¦ y\np two',
    do: [carry('one', to('two', 'end'))],
    to: 'tab a␣ ¦ y\np twoone',
    anyCaret: true,
  },
  {
    name: 'words over two paragraphs',
    from: 'p a^b\np c|d\np two',
    do: [carry('b', to('two', 'end'))],
    to: 'p ad\np twob\np c',
    anyCaret: true,
  },
  // --- from outside
  {
    name: 'words from outside',
    from: 'p a|b',
    do: [{ drop: { text: 'xy' }, at: at(1, 1) }],
    to: 'p axyb',
    anyCaret: true,
  },
  {
    name: 'two lines from outside',
    from: 'p a|b',
    do: [{ drop: { text: 'x\ny' }, at: at(1, 1) }],
    to: 'p ax\np yb',
    anyCaret: true,
  },
  {
    name: 'words from outside into a cell',
    from: 'p z|\ntab ab ¦ c',
    do: [{ drop: { text: 'xy' }, at: at(2, 1, { row: 'r00001', column: 'c00001' }) }],
    to: 'p z\ntab axyb ¦ c',
    anyCaret: true,
  },
  {
    name: 'a picture from outside within a step',
    from: '# one|\n# two',
    do: [{ drop: { files: [{ name: 'one.png' }] }, at: at(1, 3) }, { arrive: true }],
    to: '# one\nimg1 up1\n# two',
    anyCaret: true,
  },
  {
    name: 'a picture from outside onto a cell',
    from: 'tab a| ¦ b\np x',
    do: [{ drop: { files: [{}] }, at: at(1, 1, { row: 'r00001', column: 'c00001' }) }, { arrive: true }],
    to: 'tab a ¦ b\nimg up1\np x',
    anyCaret: true,
  },
  {
    name: 'formatted words from outside',
    from: 'p a|b',
    do: [{ drop: { html: 'x <b>y</b>', text: 'x y' }, at: at(1, 1) }],
    to: 'p ax *y*b',
    anyCaret: true,
    needs: ['engine', 'paste'],
  },
  {
    name: 'nothing is dropped into a text that nobody may change',
    from: 'p a|b',
    do: [{ readOnly: true }, { drop: { text: 'xy' }, at: at(1, 1) }, { readOnly: false }],
    to: 'p ab',
    anyCaret: true,
  },
  {
    name: 'something that hangs over the text changes nothing',
    from: 'p a|b',
    do: [{ drop: { text: 'xy' }, at: at(1, 1), over: true }],
    to: 'p ab',
    anyCaret: true,
  },
];

export const dragging: Case[] = cases.map((c): Case => ({ needs: ['engine'], ...c }));
