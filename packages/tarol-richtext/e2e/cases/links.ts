import { compose, direct, gboard, letters, paste, press, run, type } from '../lib/actions.ts';
import type { Case } from '../lib/case.ts';
import { everything } from '../lib/lab.ts';

const without = { ...everything, webLinks: false };
/** What must never become a link. */
const code = ['javascript', 'alert(1)'].join(':');
const www = '<www.example.org>(https://www.example.org)';

/** Web addresses: what is typed becomes a link, what is pasted links the words it is pasted over, and the command of the dialog. */
const cases: Case[] = [
  { name: 'an address and a blank', from: 'p see |', do: [type('www.example.org ')], to: `p see ${www} |` },
  {
    name: 'an address with its scheme',
    from: 'p |',
    do: [type('https://example.org/a?b=1 x')],
    to: 'p <https://example.org/a?b=1>(https://example.org/a?b=1) x|',
  },
  {
    name: 'an address without encryption',
    from: 'p |',
    do: [type('http://example.org ')],
    to: 'p <http://example.org>(http://example.org) |',
  },
  {
    name: 'an address and a full stop: it stays outside',
    from: 'p |',
    do: [type('www.example.org. x')],
    to: `p ${www}. x|`,
  },
  { name: 'an address and a comma', from: 'p |', do: [type('www.example.org, x')], to: `p ${www}, x|` },
  { name: 'an address in brackets', from: 'p |', do: [type('(www.example.org) x')], to: `p (${www}) x|` },
  { name: 'an address and a question mark', from: 'p |', do: [type('www.example.org? x')], to: `p ${www}? x|` },
  {
    name: 'an address and Enter',
    from: 'p |',
    do: [type('www.example.org'), press('Enter'), type('x')],
    to: `p ${www}\np x|`,
  },
  {
    name: 'an address and Enter in an item',
    from: '# |',
    do: [type('www.example.org'), press('Enter')],
    to: `# ${www}\n# |`,
  },
  { name: 'an address in a cell', from: 'tab | ¦ b', do: [type('www.example.org ')], to: `tab ${www} | ¦ b` },
  {
    name: 'an address in bold words stays bold',
    from: 'p *a |*',
    do: [type('www.example.org x')],
    to: 'p *a *<*www.example.org*>(https://www.example.org)* x|*',
  },
  {
    name: 'Ctrl+Z takes the link away and leaves what was typed',
    from: 'p see |',
    do: [type('www.example.org '), press('Control+z')],
    to: 'p see www.example.org |',
    anyCaret: true,
  },
  {
    name: 'Ctrl+Z, then more words: it doesn’t become a link again',
    from: 'p |',
    do: [type('www.example.org '), press('Control+z'), press('End'), type('x y')],
    to: 'p www.example.org x y|',
  },
  {
    name: 'words behind the link aren’t linked',
    from: 'p |',
    do: [type('www.example.org one two')],
    to: `p ${www} one two|`,
  },
  { name: 'a name without www is no address', from: 'p |', do: [type('example.org x')], to: 'p example.org x|' },
  { name: 'www with one letter behind the dot is none', from: 'p |', do: [type('www.x.y z')], to: 'p www.x.y z|' },
  { name: 'www without a dot is none', from: 'p |', do: [type('www. z')], to: 'p www. z|' },
  { name: 'a scheme alone is none', from: 'p |', do: [type('https:// x')], to: 'p https:// x|' },
  {
    name: 'an address of code is none',
    from: 'p |',
    do: [type(`${code} x`)],
    to: `p ${code} x|`,
  },
  {
    name: 'an address in a field without links',
    from: 'p |',
    do: [type('www.example.org x')],
    to: 'p www.example.org x|',
    rules: without,
  },
  {
    name: 'a blank behind an address in a link',
    from: 'p <see www.example.org|>',
    do: [type(' x')],
    to: 'p <see www.example.org> x|',
  },
  {
    name: 'an address before words that are there',
    from: 'p |one',
    do: [type('www.example.org ')],
    to: `p ${www} |one`,
  },
  {
    name: 'Gboard: an address and a blank',
    from: 'p |',
    do: [gboard(letters('www.example.org '), letters('x'), 'done')],
    to: `p ${www} x|`,
  },
  {
    name: 'a keyboard without compositions: an address and a blank',
    from: 'p |',
    do: [direct(letters('www.example.org x'))],
    to: `p ${www} x|`,
  },
  {
    name: 'an address, then a composed word',
    from: 'p |',
    do: [type('www.example.org '), compose(['に'], '日')],
    to: `p ${www} 日|`,
  },
  // --- pasted
  {
    name: 'an address over a word links it',
    from: 'p a ^one| b',
    do: [paste('https://example.org/x')],
    to: 'p a <one>(https://example.org/x) b',
    anyCaret: true,
  },
  {
    name: 'an address over two words, one of them bold',
    from: 'p a ^one *two*| b',
    do: [paste('https://example.org/x')],
    to: 'p a <one >(https://example.org/x)<*two*>(https://example.org/x) b',
    anyCaret: true,
  },
  {
    name: 'an address over words, and one undo',
    from: 'p a ^one two| b',
    do: [paste('https://example.org/x'), press('Control+z')],
    to: 'p a ^one two| b',
  },
  {
    name: 'an address over a link gives it another address',
    from: 'p a ^<one>| b',
    do: [paste('https://example.org/x')],
    to: 'p a <one>(https://example.org/x) b',
    anyCaret: true,
  },
  {
    name: 'an address over two paragraphs takes their place',
    from: 'p a^b\np c|d',
    do: [paste('https://example.org/x')],
    to: 'p a<https://example.org/x>(https://example.org/x)d',
    anyCaret: true,
  },
  {
    name: 'an address at a caret is written and linked',
    from: 'p a | b',
    do: [paste('https://example.org/x')],
    to: 'p a <https://example.org/x>(https://example.org/x) b',
    anyCaret: true,
  },
  {
    name: 'two addresses over a word are a paste',
    from: 'p a ^one| b',
    do: [paste('https://a.example https://b.example')],
    to: 'p a https://a.example https://b.example b',
    anyCaret: true,
  },
  { name: 'words over a word are a paste', from: 'p a ^one| b', do: [paste('two')], to: 'p a two| b' },
  {
    name: 'an address over a word in a field without links',
    from: 'p a ^one| b',
    do: [paste('https://example.org/x')],
    to: 'p a https://example.org/x| b',
    rules: without,
  },
  {
    name: 'an address of code over a word is only words',
    from: 'p a ^one| b',
    do: [paste(code)],
    to: `p a ${code}| b`,
  },
  {
    name: 'an address over a word of a cell',
    from: 'tab ^one| ¦ b',
    do: [paste('https://example.org/x')],
    to: 'tab <one>(https://example.org/x) ¦ b',
    anyCaret: true,
  },
  // --- the dialog's command
  {
    name: 'an address and its words at a caret',
    from: 'p a |b',
    do: [run('link', { address: 'https://example.org/x', words: 'one two' })],
    to: 'p a <one two>(https://example.org/x)b',
    anyCaret: true,
  },
  {
    name: 'an address and other words in the middle of a link',
    from: 'p a <on|e> b',
    do: [run('link', { address: 'https://example.org/x', words: 'two' })],
    to: 'p a <two>(https://example.org/x) b',
    anyCaret: true,
  },
  {
    name: 'the same words with another address keep their looks',
    from: 'p a <on|e *two*> b',
    do: [run('link', 'https://example.org/x')],
    to: 'p a <one >(https://example.org/x)<*two*>(https://example.org/x) b',
    anyCaret: true,
  },
  {
    name: 'words and an address over a selection',
    from: 'p a ^one| b',
    do: [run('link', { address: 'https://example.org/x', words: 'two' })],
    to: 'p a <two>(https://example.org/x) b',
    anyCaret: true,
  },
  {
    name: 'an address that can’t be used changes nothing',
    from: 'p a ^one| b',
    do: [run('link', { address: code, words: 'two' })],
    to: 'p a ^one| b',
  },
  {
    name: 'a link is taken away with only a caret in it',
    from: 'p a <on|e> b',
    do: [run('link', null)],
    to: 'p a on|e b',
  },
];

export const links: Case[] = cases.map((c): Case => ({ needs: ['engine'], ...c }));
