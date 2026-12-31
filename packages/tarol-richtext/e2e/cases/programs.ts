import { press, type, type as typed } from '../lib/actions.ts';
import type { Action } from '../lib/actions.ts';
import type { Case } from '../lib/case.ts';
const other = (name: string, words = '', by = ''): Action => ({ other: name, words, by });

/** Spelling, grammar, translation: other programs in the same page. */
export const programs: Case[] = [
  {
    name: 'the browser corrects a word',
    from: 'p one twwo three|',
    do: [other('spelling', 'twwo', 'two')],
    to: 'p one two| three',
  },
  {
    name: 'the browser corrects a bold word: it stays bold',
    from: 'p one *twwo* three|',
    do: [other('spelling', 'twwo', 'two')],
    to: 'p one *two|* three',
  },
  {
    name: 'a corrected word, undone',
    from: 'p one twwo three|',
    do: [other('spelling', 'twwo', 'two'), press('Control+z')],
    to: 'p one twwo three',
    anyCaret: true,
  },
  {
    name: 'an extension corrects a word',
    from: 'p one twwo three|',
    do: [other('extension', 'twwo', 'two'), typed('x')],
    to: 'p one twox| three',
  },
  {
    name: 'an extension corrects a word of a link',
    from: 'p a <one twwo> b|',
    do: [other('extension', 'twwo', 'two')],
    to: 'p a <one two|> b',
  },
  {
    name: 'the page is translated: the text stays',
    from: 'h1 One\np two *three*|',
    do: [{ focus: 'before' }, other('translation', '', 'x ')],
    to: 'h1 One\np two *three*',
    anyCaret: true,
  },
  {
    name: 'the page is translated, then somebody types',
    from: 'p two *three*|',
    do: [{ focus: 'before' }, other('translation', '', 'x '), { focus: 'text' }, press('Control+End'), typed('!')],
    to: 'p two *three!|*',
  },
  {
    name: 'an extension writes while nobody is in the text: it stays',
    from: 'p one two|',
    do: [{ focus: 'before' }, other('write', 'two', 'three')],
    to: 'p one two',
    anyCaret: true,
  },
  {
    name: 'a line is taken out of the page',
    from: 'p one\np two|\np three',
    do: [{ focus: 'before' }, other('remove line', 'one')],
    to: 'p one\np two\np three',
    anyCaret: true,
  },
  { name: 'an element is put into the text', from: 'p one|', do: [other('stray element'), type('x')], to: 'p onex|' },
  { name: 'attributes are put into the text', from: 'p one|', do: [other('attributes'), type('x')], to: 'p onex|' },
];
