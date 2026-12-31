import { clipboard } from './cases/clipboard.ts';
import { composing } from './cases/composing.ts';
import { deleting } from './cases/deleting.ts';
import { dragging } from './cases/dragging.ts';
import { links } from './cases/links.ts';
import { lists } from './cases/lists.ts';
import { marks } from './cases/marks.ts';
import { pictures } from './cases/pictures.ts';
import { programs } from './cases/programs.ts';
import { selecting } from './cases/selecting.ts';
import { tables } from './cases/tables.ts';
import { typing } from './cases/typing.ts';
import { undoing } from './cases/undoing.ts';
import { play, test } from './lib/test.ts';

for (const [name, cases] of Object.entries({
  typing,
  deleting,
  lists,
  marks,
  selecting,
  undoing,
  clipboard,
  composing,
  programs,
  tables,
  pictures,
  dragging,
  links,
}))
  test.describe(name, () => {
    play(cases);
  });
