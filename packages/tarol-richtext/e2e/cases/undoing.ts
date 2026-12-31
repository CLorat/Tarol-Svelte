import { click, compose, paste, press, run, type } from '../lib/actions.ts';
import type { Case } from '../lib/case.ts';
const undo = (times?: number) => press('Control+z', times);
const redo = (times?: number) => press('Control+Shift+Z', times);

export const undoing: Case[] = [
  { name: 'undo typing: one word', from: 'p a|', do: [type('bcd'), undo()], to: 'p a|' },
  {
    name: 'undo a pause: only what came behind it',
    from: 'p |',
    do: [type('one'), { wait: 1300 }, type(' two'), undo()],
    to: 'p one|',
  },
  {
    name: 'undo a long text bit by bit',
    from: 'p |',
    do: [type('one two three four five six seven eight'), undo(20)],
    to: 'p |',
  },
  { name: 'undo Enter alone', from: 'p a|', do: [press('Enter'), undo()], to: 'p a|' },
  { name: 'undo Enter, not the word before it', from: 'p |', do: [type('ab'), press('Enter'), undo()], to: 'p ab|' },
  {
    name: 'undo what was typed behind an Enter',
    from: 'p a|',
    do: [press('Enter'), type('bc'), undo()],
    to: 'p a\np |',
  },
  {
    name: 'undo a deletion, not the typing before it',
    from: 'p |',
    do: [type('abc'), press('Backspace', 2), undo()],
    to: 'p abc|',
  },
  { name: 'undo brings the selection back', from: 'p a^bc|d', do: [type('x'), undo()], to: 'p a^bc|d' },
  {
    name: 'undo a deletion over parts',
    from: 'p a^b\n# c\nimg pic1\np d|e',
    do: [press('Delete'), undo()],
    to: 'p a^b\n# c\nimg pic1\np d|e',
  },
  { name: 'undo bold', from: 'p a^bc|d', do: [press('Control+b'), undo()], to: 'p a^bc|d' },
  { name: 'undo and redo bold', from: 'p a^bc|d', do: [press('Control+b'), undo(), redo()], to: 'p a^*bc|*d' },
  { name: 'Ctrl+Y does it again too', from: 'p a|', do: [type('b'), undo(), press('Control+y')], to: 'p ab|' },
  { name: 'typing after an undo ends the redo', from: 'p a|', do: [type('b'), undo(), type('c'), redo()], to: 'p ac|' },
  {
    name: 'type, click elsewhere, type: two',
    from: 'p |one two',
    do: [type('a'), click('two', 'end'), type('b'), undo()],
    to: 'p aone two|',
  },
  {
    name: 'type, move with the arrows, type: two',
    from: 'p |one',
    do: [type('a'), press('ArrowRight'), type('b'), undo()],
    to: 'p ao|ne',
  },
  { name: 'undo a join', from: 'p ab\nh1 |cd', do: [press('Backspace', 2), undo(2)], to: 'p ab\nh1 |cd' },
  {
    name: 'undo deeper with all that is under it',
    from: '- a\n- b|\n-- c',
    do: [press('Tab'), undo()],
    to: '- a\n- b|\n-- c',
  },
  { name: 'undo a paste of several lines', from: 'p a|b', do: [paste('x\ny\nz'), undo()], to: 'p a|b' },
  { name: 'undo a paste, not what was typed before it', from: 'p |', do: [type('a'), paste('x'), undo()], to: 'p a|' },
  { name: 'undo a composition', from: 'p a |', do: [compose(['´'], 'é'), undo()], to: 'p a |' },
  {
    name: 'undo a long composition at once',
    from: 'p a|',
    do: [compose(['に', 'にほ', 'にほん', '日本'], '日本'), undo()],
    to: 'p a|',
  },
  { name: 'undo a move', from: 'p a\np b|', do: [press('Alt+ArrowUp'), undo()], to: 'p a\np b|' },
  { name: 'undo with nothing to undo', from: 'p a|', do: [undo(3), redo(3)], to: 'p a|' },
  { name: 'undo the signs of a list, then the typing', from: 'p |', do: [type('- '), undo(2)], to: 'p |' },
  {
    name: 'undo a target that was put in',
    from: 'p a|',
    do: [run('insertTarget', { target: 'role', id: 'r1' }), undo()],
    to: 'p a|',
  },
  { name: 'undo cut', from: 'p a^b\np c|d', do: [press('Control+x'), undo()], to: 'p a^b\np c|d' },
  {
    name: 'undo, redo, undo over many kinds of steps',
    from: 'p a|',
    do: [
      type('b'),
      press('Enter'),
      type('- c'),
      press('Tab'),
      press('Control+b'),
      type('d'),
      undo(9),
      redo(9),
      undo(9),
    ],
    to: 'p a|',
  },
];
