import { paste, press, type } from '../lib/actions.ts';
import type { Case } from '../lib/case.ts';
const copy = press('Control+c');
const cut = press('Control+x');
const put = press('Control+v');

export const clipboard: Case[] = [
  // --- inside the text
  { name: 'copy a word, paste it at the end', from: 'p a ^bc| d', do: [copy, press('End'), put], to: 'p a bc dbc|' },
  { name: 'cut a word, paste it at the end', from: 'p a ^bc| d', do: [cut, press('End'), put], to: 'p a  dbc|' },
  { name: 'a bold word stays bold', from: 'p a *^bc|* d', do: [copy, press('End'), put], to: 'p a *bc* d*bc|*' },
  { name: 'a link stays a link', from: 'p a ^<bc>| d', do: [copy, press('End'), put], to: 'p a <bc> d<bc>|' },
  {
    name: 'a target stays a target',
    from: 'p a^{role:r1}| d',
    do: [copy, press('End'), put],
    to: 'p a{role:r1} d{role:r1}|',
  },
  { name: 'a formula stays a formula', from: 'p a^{=a+b}| d', do: [copy, press('End'), put], to: 'p a{=a+b} d{=a+b}|' },
  {
    name: 'from the middle of one part into the middle of another',
    from: 'p a^b\np c|d',
    do: [copy, press('Control+End'), press('ArrowLeft'), put],
    to: 'p ab\np cb\np c|d',
  },
  {
    name: 'a word of a heading into a paragraph: only the word',
    from: 'h1 a^b|c\np xy',
    do: [copy, press('Control+End'), put],
    to: 'h1 abc\np xyb|',
  },
  {
    name: 'several items into an empty line: items',
    from: '- ^a\n-- b\n- c|\np',
    do: [copy, press('Control+End'), put],
    to: '- a\n-- b\n- c\n- a\n-- b\n- c|',
  },
  {
    name: 'several items into the middle of an item',
    from: '# ^a\n# b|\np x\n# cd',
    do: [copy, press('Control+End'), press('ArrowLeft'), put],
    to: '# a\n# b\np x\n# ca\n# b|d',
  },
  {
    name: 'cut an item with what is under it and paste it below',
    from: '# ^a\n-- x|\n# b\np',
    do: [cut, press('Control+End'), put],
    to: '#\n# b\n# a\n-- x|',
    why: 'as in Word: the line itself stays, empty',
  },
  {
    name: 'copy everything, paste over everything: the same',
    from: 'h1 ^A\np *b* {role:r1}\n# c\n-- d\np e|',
    do: [copy, put],
    to: 'h1 A\np *b* {role:r1}\n# c\n-- d\np e|',
  },
  {
    name: 'cut everything, paste: the same',
    from: 'h1 ^A\np *b* {role:r1}\n# c\nimg1 pic1 "Hall"\ntab a ¦ b\np e|',
    do: [cut, put],
    to: 'h1 A\np *b* {role:r1}\n# c\nimg1 pic1 "Hall"\ntab a ¦ b\np e|',
  },
  { name: 'cut everything, then type', from: 'p ^a\np b|', do: [cut, type('x')], to: 'p x|' },
  { name: 'paste twice', from: 'p ^ab|', do: [copy, press('End'), put, put], to: 'p ababab|' },
  {
    name: 'paste over a selection',
    from: 'p ^ab| cd ef',
    do: [copy, press('ArrowRight'), press('Control+Shift+ArrowRight'), put],
    to: 'p abab| ef',
  },
  {
    name: 'copy a table and paste it below',
    from: 'p a\n>tab a ¦ b\np c|',
    do: [copy, press('Control+End'), press('Enter'), put],
    to: 'p a\ntab a ¦ b\np c\ntab a ¦ b',
    anyCaret: true,
  },
  {
    name: 'copy, and paste without the look',
    from: 'p *^ab|* c',
    do: [copy, press('End'), press('Control+Shift+V')],
    to: 'p *ab* cab|',
  },
  {
    name: 'copy with only a caret leaves the clipboard',
    from: 'p ^ab| c',
    do: [copy, press('End'), copy, put],
    to: 'p ab cab|',
  },
  // --- from elsewhere
  { name: 'a word', from: 'p a|b', do: [paste('xyz')], to: 'p axyz|b' },
  { name: 'three lines', from: 'p a|b', do: [paste('x\ny\nz')], to: 'p ax\np y\np z|b' },
  { name: 'three lines of Windows', from: 'p a|b', do: [paste('x\r\ny\r\nz')], to: 'p ax\np y\np z|b' },
  { name: 'an empty line in between', from: 'p |', do: [paste('x\n\ny')], to: 'p x\np\np y|' },
  {
    name: 'signs of HTML are only signs',
    from: 'p |',
    do: [paste('<img src=x onerror=alert(1)> & <b>')],
    to: 'p \\<img src=x onerror=alert(1)\\> & \\<b\\>|',
  },
  { name: 'a tab stays a tab', from: 'p |', do: [paste('a\tb')], to: 'p a⇥b|' },
  {
    name: 'three lines into an item: items',
    from: '# a|\n# b',
    do: [paste('x\ny')],
    to: '# ax\n# y|\n# b',
    why: 'Word and Google Docs go on with the list',
  },
  { name: 'text over a selection', from: 'p a^b\np c|d', do: [paste('x')], to: 'p ax|d' },
  { name: 'text into bold is bold', from: 'p *a|b*', do: [paste('x')], to: 'p *ax|b*' },
  { name: 'text over a bold word', from: 'p a *^bc|* d', do: [paste('x')], to: 'p a *x|* d' },
  {
    name: 'nothing on the clipboard but a picture that nobody can read: nothing',
    from: 'p a|',
    do: [paste({ 'text/unknown': 'x' })],
    to: 'p a|',
  },
  {
    name: 'letters in two forms become one',
    from: 'p |',
    do: [paste('e\u0301')],
    to: 'p é|',
    why: 'contract 5.4: NFC for what is pasted',
  },
  { name: 'emoji', from: 'p a|', do: [paste('👨‍👩‍👧 🇩🇪 ❤️')], to: 'p a👨‍👩‍👧 🇩🇪 ❤️|' },
  { name: 'blanks that do not break stay', from: 'p |', do: [paste('10\u00a0kg')], to: 'p 10⍽kg|' },
];
