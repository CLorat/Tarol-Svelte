import { paste, press, run, type, type Action } from '../lib/actions.ts';
import type { Case } from '../lib/case.ts';
import { everything } from '../lib/lab.ts';

const send = (...names: string[]): Action => ({ send: names.map((name) => ({ name })) });
const one = send('one.png');
const arrive: Action = { arrive: true };
const slow: Action = { takes: 300 };
const without = { ...everything, images: false };

/** Pictures: where they come to, while they are on their way, when they fail, and afterwards. The lab calls what is stored up1, up2, … */
const cases: Case[] = [
  // --- where
  {
    name: 'a picture takes the place of an empty paragraph',
    from: 'p x\np |\np y',
    do: [one, arrive],
    to: 'p x\nimg up1\np y',
    anyCaret: true,
  },
  {
    name: 'a picture at the start of a line comes above it',
    from: 'p x\np |y',
    do: [one, arrive],
    to: 'p x\nimg up1\np y',
    anyCaret: true,
  },
  {
    name: 'a picture in the middle of a line comes below it, whole',
    from: 'p on|e\np y',
    do: [one, arrive],
    to: 'p on|e\nimg up1\np y',
  },
  { name: 'a picture within a step', from: '# one|\n# two', do: [one, arrive], to: '# one|\nimg1 up1\n# two' },
  {
    name: 'a picture within a deeper item',
    from: '# one\n-- two|\n# three',
    do: [one, arrive],
    to: '# one\n-- two|\nimg2 up1\n# three',
  },
  {
    name: 'a picture within a step, above what is deeper',
    from: '# one|\n-- two',
    do: [one, arrive],
    to: '# one|\nimg1 up1\n-- two',
  },
  {
    name: 'a picture takes the place of an empty paragraph of a step',
    from: '# one\np1 |\n# two',
    do: [one, arrive],
    to: '# one\nimg1 up1\n# two',
    anyCaret: true,
  },
  { name: 'a picture behind a heading', from: 'h1 Title|\np x', do: [one, arrive], to: 'h1 Title|\nimg up1\np x' },
  {
    name: 'a picture from a cell comes below the table',
    from: 'tab a| ¦ b\np x',
    do: [one, arrive],
    to: 'tab a| ¦ b\nimg up1\np x',
  },
  {
    name: 'a picture from a cell of a table in a step',
    from: '# one\ntab1 a| ¦ b\n# two',
    do: [one, arrive],
    to: '# one\ntab1 a| ¦ b\nimg1 up1\n# two',
  },
  {
    name: 'a picture at a place that somebody names',
    from: 'p one|\np two\np three',
    do: [{ send: [{ name: 'one.png' }], at: { part: 'p00002', at: 1 } }, arrive],
    to: 'p one|\np two\nimg up1\np three',
  },
  {
    name: 'a picture in an empty text, and a line below it',
    from: 'p |',
    do: [one, arrive, press('Control+End'), press('ArrowDown'), type('x')],
    to: 'img up1\np x|',
  },
  {
    name: 'a picture that is stored already',
    from: 'p a|',
    do: [run('insertImage', { image: 'pic1', alt: 'Hall', width: 50 })],
    to: 'p a\nimg pic1 50% "Hall"',
    anyCaret: true,
  },
  // --- on its way
  {
    name: 'a picture on its way isn’t in the text',
    from: 'p a|',
    do: [{ takes: 5000 }, one],
    to: 'p a|',
    left: ['one.png sending'],
  },
  {
    name: 'writing goes on while a picture is on its way',
    from: 'p a|',
    do: [slow, one, type('bc d'), arrive],
    to: 'p abc d|\nimg up1',
  },
  {
    name: 'Enter before a picture on its way',
    from: 'p a|b',
    do: [slow, one, press('Home'), press('Enter'), arrive],
    to: 'p\np |ab\nimg up1',
  },
  {
    name: 'Enter in the line of a picture on its way: it stays below what it stood below',
    from: 'p ab|\np c',
    do: [slow, one, press('ArrowLeft'), press('Enter'), arrive],
    to: 'p a\np |b\nimg up1\np c',
  },
  {
    name: 'lines above are removed while a picture is on its way',
    from: 'p ^x\np y\np |z\np a',
    do: [slow, { send: [{ name: 'one.png' }], at: { part: 'p00004', at: 1 } }, press('Backspace'), arrive],
    to: 'p |z\np a\nimg up1',
  },
  {
    name: 'the step of a picture on its way moves: the picture goes along',
    from: '# a|\n# b',
    do: [slow, one, press('Alt+ArrowDown'), arrive],
    to: '# b\n# a|\nimg1 up1',
  },
  {
    name: 'the step of a picture on its way goes deeper: the picture too',
    from: '# a\n# b|',
    do: [slow, one, press('Tab'), arrive],
    to: '# a\n## b|\nimg2 up1',
  },
  {
    name: 'the place of a picture on its way is removed: nothing comes',
    from: 'p a^\np b\np c|\np d',
    do: [slow, { send: [{ name: 'one.png' }], at: { part: 'p00002', at: 1 } }, press('Delete'), arrive],
    to: 'p a|\np d',
    left: [],
  },
  {
    name: 'undo while a picture is on its way takes the text back, not the picture',
    from: 'p a|',
    do: [slow, type('x'), one, press('Control+z'), arrive],
    to: 'p a|\nimg up1',
    noUndo: true,
  },
  {
    name: 'a picture on its way is given up',
    from: 'p a|',
    do: [{ takes: 5000 }, one, { cancel: 0 }],
    to: 'p a|',
    left: [],
  },
  {
    name: 'the first of two is given up',
    from: 'p a|',
    do: [slow, send('one.png', 'two.png'), { cancel: 0 }, arrive],
    to: 'p a|\nimg up1',
    left: [],
  },
  {
    name: 'several pictures keep their order',
    from: 'p a|\np b',
    do: [slow, send('one.png', 'two.png', 'three.png'), arrive],
    to: 'p a|\nimg up1\nimg up2\nimg up3\np b',
    left: [],
  },
  {
    name: 'nothing comes into a text that nobody may change now, and then it does',
    from: 'p a|',
    do: [one, { readOnly: true }, { wait: 300 }, { readOnly: false }, arrive],
    to: 'p a|\nimg up1',
  },
  {
    name: 'a picture comes while a word is composed: the word goes on',
    from: 'p a |',
    do: [
      slow,
      one,
      { phone: 'gboard', keys: [{ letters: 'dock' }] },
      { wait: 500 },
      { phone: 'gboard', keys: [{ letters: 's' }, 'done'] },
    ],
    to: 'p a docks|\nimg up1',
  },
  // --- it fails
  {
    name: 'a picture that fails stays on the page, not in the text',
    from: 'p a|',
    do: [{ takes: 0, fails: true }, one, arrive],
    to: 'p a|',
    left: ['one.png failed Network'],
  },
  {
    name: 'a picture that fails for a reason of the application',
    from: 'p a|',
    do: [{ takes: 0, fails: 'File.TooLarge' }, one, arrive],
    to: 'p a|',
    left: ['one.png failed File.TooLarge'],
  },
  {
    name: 'a picture that failed is sent again',
    from: 'p a|\np b',
    do: [{ takes: 0, fails: true }, one, arrive, type('x'), { takes: 0 }, { retry: 0 }, arrive],
    to: 'p ax|\nimg up1\np b',
    left: [],
  },
  {
    name: 'a picture that failed fails again',
    from: 'p a|',
    do: [{ takes: 0, fails: true }, one, arrive, { retry: 0 }, arrive],
    to: 'p a|',
    left: ['one.png failed Network'],
  },
  {
    name: 'a picture that failed is removed',
    from: 'p a|',
    do: [{ takes: 0, fails: true }, one, arrive, { cancel: 0 }],
    to: 'p a|',
    left: [],
  },
  {
    name: 'a picture that failed doesn’t hold up the next one',
    from: 'p a|',
    do: [{ takes: 0, fails: true }, one, arrive, { takes: 0 }, send('two.png'), arrive],
    to: 'p a|\nimg up1',
    left: ['one.png failed Network'],
  },
  // --- afterwards
  { name: 'one undo takes a picture out', from: 'p a|', do: [one, arrive, press('Control+z')], to: 'p a|' },
  {
    name: 'and a redo puts it back without sending it again',
    from: 'p a|',
    do: [one, arrive, press('Control+z'), press('Control+Shift+Z')],
    to: 'p a\nimg up1',
    anyCaret: true,
  },
  {
    name: 'a picture and what was written meanwhile are steps of their own',
    from: 'p a|',
    do: [slow, one, type('b'), arrive, press('Control+z')],
    to: 'p ab|',
  },
  {
    name: 'a description',
    from: 'p a\n>img pic1',
    do: [run('image', { alt: 'The gate' })],
    to: 'p a\n>img pic1 "The gate"',
  },
  {
    name: 'a description, undone',
    from: '>img pic1 "Hall"',
    do: [run('image', { alt: 'The gate' }), press('Control+z')],
    to: '>img pic1 "Hall"',
  },
  { name: 'a description is taken away', from: '>img pic1 "Hall"', do: [run('image', { alt: null })], to: '>img pic1' },
  {
    name: 'half as wide, and whole again',
    from: '>img pic1',
    do: [run('image', { width: 50 }), run('image', { width: 75 })],
    to: '>img pic1 75%',
  },
  { name: 'the whole width isn’t written', from: '>img pic1 50%', do: [run('image', { width: 100 })], to: '>img pic1' },
  {
    name: 'another picture in its place keeps description and width',
    from: 'p a\n>img pic1 50% "Hall"',
    do: [{ send: [{ name: 'one.png' }], replace: 'p00002' }, arrive],
    to: 'p a\n>img up1 50% "Hall"',
    anyCaret: true,
  },
  {
    name: 'another picture in its place that fails: the old one stays',
    from: '>img pic1 "Hall"',
    do: [{ takes: 0, fails: true }, { send: [{ name: 'one.png' }], replace: 'p00001' }, arrive],
    to: 'img pic1 "Hall"',
    anyCaret: true,
    left: ['one.png failed Network'],
  },
  {
    name: 'a picture is removed',
    from: 'p a\n>img pic1 "Hall"\np b',
    do: [run('remove')],
    to: 'p a\np b',
    anyCaret: true,
  },
  {
    name: 'a picture moves over a step',
    from: '# a\n# b\n>img1 pic1',
    do: [press('Alt+ArrowUp')],
    to: '# a\n>img1 pic1\n# b',
  },
  {
    name: 'a letter at a selected picture begins a line below it',
    from: '>img pic1 "Hall"',
    do: [type('x')],
    to: 'img pic1 "Hall"\np x|',
  },
  // --- from the clipboard
  {
    name: 'a picture is pasted within a step',
    from: '# one|\n# two',
    do: [{ outside: { files: [{ name: 'shot.png' }] } }, arrive],
    to: '# one|\nimg1 up1\n# two',
    lost: {},
  },
  {
    name: 'a picture is pasted at a heading',
    from: 'h1 Title|\np x',
    do: [{ outside: { files: [{}] } }, arrive],
    to: 'h1 Title|\nimg up1\np x',
  },
  {
    name: 'a picture is pasted into a cell',
    from: 'tab a| ¦ b\np x',
    do: [{ outside: { files: [{}] } }, arrive],
    to: 'tab a| ¦ b\nimg up1\np x',
  },
  {
    name: 'a picture is pasted, and the browser wrote an element for it beside',
    from: 'p a|',
    do: [{ outside: { html: '<meta charset="utf-8"><img src="https://example.org/a.png">', files: [{}] } }, arrive],
    to: 'p a|\nimg up1',
    needs: ['engine', 'paste'],
    lost: {},
  },
  {
    name: 'a picture in a field without pictures',
    from: 'p a|',
    do: [{ outside: { files: [{}] } }, { wait: 50 }],
    to: 'p a|',
    rules: without,
    lost: { pictures: 1 },
    left: [],
  },
  {
    name: 'the button of a field without pictures',
    from: 'p a|',
    do: [one, { wait: 50 }],
    to: 'p a|',
    rules: without,
    left: [],
  },
  {
    name: 'a picture that was copied here comes back',
    from: 'p a\n>img pic1 50% "Hall"\np b',
    do: [press('Control+c'), press('Control+End'), press('Control+v')],
    to: 'p a\nimg pic1 50% "Hall"\np b\nimg pic1 50% "Hall"',
    anyCaret: true,
  },
  {
    name: 'words that are pasted while a picture is on its way',
    from: 'p a|',
    do: [slow, one, paste('b\nc'), arrive],
    to: 'p ab\np c|\nimg up1',
  },
];

const twenty = Array.from({ length: 19 }, (_, i) => `img pic${i + 1}`).join('\n');
const limits: Case[] = [
  {
    name: 'a twentieth picture still comes, a twenty-first doesn’t',
    from: `p a|\n${twenty}`,
    do: [send('one.png', 'two.png'), arrive],
    to: `p a|\nimg up1\n${twenty}`,
    left: [],
  },
  {
    name: 'pictures on their way count, too',
    from: `p a|\n${twenty}`,
    do: [slow, one, send('two.png'), arrive],
    to: `p a|\nimg up1\n${twenty}`,
    left: [],
  },
  {
    name: 'pasted pictures above the limit are said',
    from: `p a|\n${twenty}`,
    do: [{ outside: { files: [{}, {}, {}] } }, arrive],
    to: `p a|\nimg up1\n${twenty}`,
    lost: { pictures: 2 },
  },
];

export const pictures: Case[] = [...cases, ...limits].map((c): Case => ({ needs: ['engine'], ...c }));
