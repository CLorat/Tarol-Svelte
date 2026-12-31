import { press, run, type } from '../lib/actions.ts';
import type { Case } from '../lib/case.ts';
const bullet = run('kind', { kind: 'bullet' });
const number = run('kind', { kind: 'number' });
const heading = (level: number) => run('kind', { kind: 'heading', level });

export const lists: Case[] = [
  {
    name: 'the focus on a box to tick, then a list from the toolbar',
    from: '[ ] open\nobj All\np three| four',
    do: [press('Tab'), run('kind', { kind: 'bullet' })],
    to: '[ ] open\nobj All\n- three| four',
  },
  {
    name: 'the focus gone by Tab, then a list from the toolbar',
    from: 'p one two\np three| four',
    do: [press('Tab'), run('kind', { kind: 'bullet' })],
    to: 'p one two\n- three| four',
  },
  {
    name: 'the focus in another field, then a list from the toolbar',
    from: 'p {role:r1} three| four',
    do: [{ focus: 'before' }, run('kind', { kind: 'bullet' })],
    to: '- {role:r1} three| four',
  },
  {
    name: 'the focus in another field, then a heading from the toolbar',
    from: 'p three| four',
    do: [{ focus: 'before' }, run('kind', { kind: 'heading', level: 2 })],
    to: 'h2 three| four',
  },
  { name: 'a paragraph becomes an item', from: 'p a|b', do: [bullet], to: '- a|b' },
  { name: 'an item becomes a paragraph again', from: '- a|b', do: [bullet], to: 'p a|b' },
  { name: 'an empty line becomes an item, and type', from: 'p |', do: [number, type('a')], to: '# a|' },
  { name: 'bullets become numbers', from: '- ^a\n- b|', do: [number], to: '# ^a\n# b|' },
  {
    name: 'bullets become numbers and keep their levels',
    from: '- ^a\n-- b\n- c|',
    do: [number],
    to: '# ^a\n## b\n# c|',
  },
  { name: 'only the item with the caret changes', from: '- a\n- b|\n- c', do: [number], to: '- a\n# b|\n- c' },
  { name: 'paragraphs and items together become items', from: 'p ^a\n- b\np c|', do: [bullet], to: '- ^a\n- b\n- c|' },
  { name: 'a paragraph below a list joins it', from: '# a\np b|', do: [number], to: '# a\n# b|' },
  { name: 'a heading becomes an item', from: 'h1 a|', do: [bullet], to: '- a|' },
  { name: 'an item becomes a heading', from: '# a\n# b|\n# c', do: [heading(2)], to: '# a\nh2 b|\n# c' },
  {
    name: 'an item with more under it becomes a heading: what was under it comes up',
    from: '# a|\n-- b\n--- c',
    do: [heading(1)],
    to: 'h1 a|\n- b\n-- c',
  },
  { name: 'the list ends in the middle', from: '- a\n- b|\n- c', do: [bullet], to: '- a\np b|\n- c' },
  { name: 'a heading again: a paragraph', from: 'h1 a|', do: [heading(1)], to: 'p a|' },
  { name: 'another heading', from: 'h1 a|', do: [heading(2)], to: 'h2 a|' },
  // --- deeper and higher
  { name: 'Tab: deeper', from: '- a\n- b|', do: [press('Tab')], to: '- a\n-- b|' },
  {
    name: 'Tab twice: only one deeper than the item above',
    from: '- a\n- b|',
    do: [press('Tab', 2)],
    to: '- a\n-- b|',
  },
  { name: 'Tab with several items', from: '- a\n- ^b\n- c|\n- d', do: [press('Tab')], to: '- a\n-- ^b\n-- c|\n- d' },
  {
    name: 'Tab with an item and its deeper one selected: both once',
    from: '- a\n- ^b\n-- c|',
    do: [press('Tab')],
    to: '- a\n-- ^b\n--- c|',
  },
  { name: 'Shift+Tab: higher', from: '- a\n-- b|\n-- c', do: [press('Shift+Tab')], to: '- a\n- b|\n-- c' },
  {
    name: 'Shift+Tab takes along what is under it',
    from: '- a\n-- b|\n--- c',
    do: [press('Shift+Tab')],
    to: '- a\n- b|\n-- c',
  },
  { name: 'Shift+Tab with several items', from: '- a\n-- ^b\n-- c|', do: [press('Shift+Tab')], to: '- a\n- ^b\n- c|' },
  {
    name: 'Shift+Tab at the first level with more under it',
    from: '- a|\n-- b',
    do: [press('Shift+Tab')],
    to: 'p a|\n- b',
  },
  {
    name: 'Enter twice behind a detail: the next step of that list',
    from: '# one\n-- detail|',
    do: [press('Enter', 2), type('two')],
    to: '# one\n-- detail\n# two|',
    why: 'the way every instruction is written',
  },
  {
    name: 'Shift+Tab: an item of that list',
    from: '# one\n-- detail|\n# three',
    do: [press('Shift+Tab')],
    to: '# one\n# detail|\n# three',
  },
  {
    name: 'Tab: an item of that list',
    from: '# one\n-- detail\n# two|',
    do: [press('Tab')],
    to: '# one\n-- detail\n-- two|',
  },
  {
    name: 'Shift+Tab with several levels: an item of that list',
    from: '# one\n## a\n--- b|\n--- c',
    do: [press('Shift+Tab')],
    to: '# one\n## a\n## b|\n--- c',
  },
  {
    name: 'Shift+Tab and Tab: as before',
    from: '# one\n-- a\n-- b|',
    do: [press('Shift+Tab'), press('Tab')],
    to: '# one\n-- a\n-- b|',
  },
  {
    name: 'four levels and no more',
    from: '- a\n-- b\n--- c\n---- d\n---- e|',
    do: [run('indent')],
    to: '- a\n-- b\n--- c\n---- d\n---- e|',
  },
  {
    name: 'deeper only where all of it fits into four levels',
    from: '- z\n- a|\n-- b\n--- c\n---- d',
    do: [run('indent')],
    to: '- z\n- a|\n-- b\n--- c\n---- d',
  },
  {
    name: 'Tab, type, Shift+Tab, type',
    from: '# one|',
    do: [press('Enter'), press('Tab'), type('deep'), press('Enter'), press('Shift+Tab'), type('two')],
    to: '# one\n## deep\n# two|',
  },
  {
    name: 'a paragraph under an item: into the item',
    from: '# a\np b|\n# c',
    do: [run('indent')],
    to: '# a\np1 b|\n# c',
  },
  { name: 'a paragraph of an item: out of it', from: '# a\np1 b|\n# c', do: [run('outdent')], to: '# a\np b|\n# c' },
  {
    name: 'a picture below a step belongs to the step',
    from: '# a\n>img pic1\n# b',
    do: [run('indent')],
    to: '# a\n>img1 pic1\n# b',
  },
  // --- moving
  { name: 'Alt+Down', from: 'p a|\np b\np c', do: [press('Alt+ArrowDown')], to: 'p b\np a|\np c' },
  { name: 'Alt+Up', from: 'p a\np b\np c|', do: [press('Alt+ArrowUp', 2)], to: 'p c|\np a\np b' },
  { name: 'Alt+Up at the top: nothing', from: 'p a|\np b', do: [press('Alt+ArrowUp')], to: 'p a|\np b' },
  {
    name: 'an item goes past its neighbour with all that is under it',
    from: '# a\n-- x\n# b|\n-- y',
    do: [press('Alt+ArrowUp')],
    to: '# b|\n-- y\n# a\n-- x',
  },
  // --- numbers
  { name: 'begin the list anew', from: '# a\n# b|\n# c', do: [run('start', { at: 1 })], to: '# a\n#@1 b|\n# c' },
  { name: 'count on again', from: '# a\n#@1 b|\n# c', do: [run('start', null)], to: '# a\n# b|\n# c' },
  // --- styles
  { name: 'a paragraph gets a style', from: 'p a|', do: [run('style', 'note')], to: 'p.note a|' },
  { name: 'a style goes', from: 'p.note a|', do: [run('style', null)], to: 'p a|' },
  {
    name: 'a style over three parts',
    from: 'p ^a\n# b\np c|',
    do: [run('style', 'warning')],
    to: 'p.warning ^a\n#.warning b\np.warning c|',
  },
  { name: 'a styled item stays styled as a paragraph', from: '-.note a|', do: [bullet], to: 'p.note a|' },
  // --- keys
  { name: 'Ctrl+Shift+8: bullets', from: 'p a|', do: [press('Control+Shift+Digit8')], to: '- a|' },
  { name: 'Ctrl+Shift+7: numbers', from: 'p a|', do: [press('Control+Shift+Digit7')], to: '# a|' },
  {
    name: 'Alt+2 and Alt+0',
    from: 'p a|\np b',
    do: [press('Alt+Digit2'), press('ArrowDown'), press('Alt+Digit1'), press('Alt+Digit0')],
    to: 'h2 a\np b|',
  },
  {
    name: 'a field without lists: no list',
    from: 'p a|',
    do: [bullet, press('Control+Shift+Digit7')],
    rules: { bold: true },
    to: 'p a|',
  },
  {
    name: 'a field with two headings: no third',
    from: 'p a|',
    do: [heading(3)],
    rules: { headings: [1, 2] },
    to: 'p a|',
  },

  {
    name: 'Enter at the start of a ticked item: the new one above is not ticked',
    from: '[x] |one',
    do: [press('Enter')],
    to: '[ ]\n[x] |one',
  },
  {
    name: 'Enter in the middle of a ticked item: the new one below is not ticked',
    from: '[x] on|e',
    do: [press('Enter')],
    to: '[x] on\n[ ] |e',
  },
  {
    name: 'numbers for a line and a list that begins at 5: it still does',
    from: '#@5 ^a\np b|',
    do: [run('kind', { kind: 'number' })],
    to: '#@5 ^a\n# b|',
  },

  // --- signs in a paragraph that belongs to an item
  {
    name: '"- " after an item was left with Backspace: a bullet under the step',
    from: '# a|',
    do: [press('Enter'), press('Backspace'), type('- x')],
    to: '# a\n-- x|',
  },
  {
    name: '"1. " in a paragraph of a step: a number under it',
    from: '# a\np1 |',
    do: [type('1. x')],
    to: '# a\n## x|',
  },
  {
    name: '"3. " in a paragraph of a step begins at 3',
    from: '# a\np1 |',
    do: [type('3. x')],
    to: '# a\n##@3 x|',
  },
  {
    name: '"# " in a paragraph of a step stays: a heading would end the list',
    from: '# a\np1 |\n# b',
    do: [type('# x')],
    to: '# a\np1 # x|\n# b',
  },
  {
    name: '"- " as deep as a list can be stays',
    from: '- a\n-- b\n--- c\n---- d\np4 |',
    do: [type('- x')],
    to: '- a\n-- b\n--- c\n---- d\np4 - x|',
  },
];
