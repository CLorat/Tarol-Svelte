// What a table does that no line of a case can say: what can be done where, what is drawn, what goes on the clipboard, and the fingers of a phone.
import { press, run, type } from './lib/actions.ts';
import { everything, type Part, type TextSelection } from './lib/lab.ts';
import { later } from './lib/later.ts';
import { idOf, write } from './lib/notation.ts';
import { cellsOf } from './lib/robot.ts';
import { expect, test } from './lib/test.ts';

const waits = later('engine');
const grid = (rows: number, columns: number) =>
  `tab ${Array.from({ length: rows }, (_, y) => Array.from({ length: columns }, (_, x) => `${y + 1}.${x + 1}`).join(' ¦ ')).join(' ‖ ')}`;
const inCell = (row: number, column: number, at = 0) => ({
  part: idOf(1),
  row: `r${String(row).padStart(5, '0')}`,
  column: `c${String(column).padStart(5, '0')}`,
  line: 0,
  at,
});
const caret = (row: number, column: number, at = 0): TextSelection => ({
  kind: 'text',
  anchor: inCell(row, column, at),
  head: inCell(row, column, at),
});
const all = ['before', 'after', 'remove', 'back', 'on'] as const;

test.describe('tables', () => {
  test.skip(!!waits, waits);

  test('what can be done with rows and columns, by where the caret is', async ({ robot }) => {
    const can = async (command: string) =>
      Object.fromEntries(await Promise.all(all.map(async (op) => [op, await robot.can(command, { op })] as const)));
    await robot.load(`${grid(3, 2)}\np x|`);
    expect(await can('row'), 'outside a table').toEqual({
      before: false,
      after: false,
      remove: false,
      back: false,
      on: false,
    });
    expect(await robot.can('head')).toBe(false);
    await robot.do({ select: caret(1, 1) });
    expect(await can('row'), 'in the first row').toEqual({
      before: true,
      after: true,
      remove: true,
      back: false,
      on: true,
    });
    expect(await can('column'), 'in the first column').toEqual({
      before: true,
      after: true,
      remove: true,
      back: false,
      on: true,
    });
    await robot.do({ select: caret(3, 2) });
    expect(await can('row'), 'in the last row').toEqual({
      before: true,
      after: true,
      remove: true,
      back: true,
      on: false,
    });
    expect(await can('column'), 'in the last column').toEqual({
      before: true,
      after: true,
      remove: true,
      back: true,
      on: false,
    });
    expect(await robot.can('insertTable', { rows: 2, columns: 2 }), 'no table in a table').toBe(false);
    expect(await robot.can('kind', { kind: 'heading', level: 1 }), 'no heading in a cell').toBe(false);
    expect(await robot.can('kind', { kind: 'number' })).toBe(true);
    expect(await robot.can('remove')).toBe(true);
  });

  test('the limits of a table: 12 columns and 200 rows', async ({ robot }) => {
    await robot.load(grid(1, 12));
    await robot.do({ select: caret(1, 1) });
    expect(await robot.can('column', { op: 'after' })).toBe(false);
    expect(await robot.can('column', { op: 'before' })).toBe(false);
    expect(await robot.can('row', { op: 'after' })).toBe(true);
    await robot.load(grid(2, 11));
    await robot.do({ select: { kind: 'cells', part: idOf(1), anchor: inCell(1, 1), head: inCell(1, 2) } });
    expect(await robot.can('column', { op: 'after' }), 'two more would be 13').toBe(false);
    await robot.load(grid(200, 1));
    await robot.do({ select: caret(200, 1, 5) });
    expect(await robot.can('row', { op: 'after' })).toBe(false);
    await robot.do(press('Tab'));
    expect((await robot.state()).parts[0]!.rows).toHaveLength(200);
    await robot.load('p |');
    for (const [rows, columns] of [
      [201, 1],
      [1, 13],
      [0, 2],
      [2, 0],
    ])
      expect(await robot.can('insertTable', { rows, columns }), `${rows} × ${columns}`).toBe(false);
    expect(await robot.can('insertTable', { rows: 200, columns: 12 })).toBe(true);
  });

  test('no table where the field allows none, but the one that is there can be changed', async ({ robot }) => {
    await robot.load('p x|\ntab a ¦ b', { rules: { ...everything, tables: false } });
    expect(await robot.can('insertTable', { rows: 2, columns: 2 })).toBe(false);
    await robot.do({ cell: [1, 1] });
    await robot.do(press('End'));
    await robot.do(type('x'));
    expect(await robot.written()).toBe('p x\ntab ax| ¦ b');
    expect(await robot.wrong()).toEqual([]);
  });

  test('whether the first row is the head', async ({ robot }) => {
    await robot.load('tab a| ¦ b ‖ c ¦ d');
    expect(await robot.on('head')).toBe(false);
    await robot.do(run('head'));
    expect(await robot.on('head')).toBe(true);
    const heads = await robot.page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-testid=text] th'), (e) => [
        e.textContent.trim(),
        e.getAttribute('scope'),
      ]),
    );
    expect(heads.map(([, scope]) => scope)).toEqual(['col', 'col']);
    expect(heads.map(([words]) => words!.replaceAll('\ufeff', ''))).toEqual(['a', 'b']);
  });

  test('Ctrl+A goes from the cell to the table to everything', async ({ robot }) => {
    await robot.load('p x\ntab one ¦ b| ‖ c ¦ d\np y');
    await robot.do({ cell: [1, 1] });
    await robot.do(press('Control+a'));
    expect(await robot.written()).toBe('p x\ntab ^one| ¦ b ‖ c ¦ d\np y');
    await robot.do(press('Control+a'));
    const { parts, selection } = await robot.state();
    // the table as one thing, or all of its cells: the plan says only "table"
    if (selection?.kind === 'cells') expect(cellsOf(parts, selection)).toHaveLength(4);
    else expect(selection).toEqual({ kind: 'part', part: idOf(2) });
    await robot.do(press('Control+a'));
    await robot.do(type('z'));
    expect(await robot.written()).toBe('p z|');
  });

  test('Tab is no trap: it leaves the text behind an empty last row, and Shift+Tab before the first cell', async ({
    robot,
  }) => {
    await robot.load('tab a ¦ b ‖ ¦ |');
    for (let i = 0; i < 3 && !(await robot.away()); i++) await robot.do(press('Tab'));
    expect(await robot.away()).toBe(true);
    expect((await robot.state()).parts[0]!.rows).toHaveLength(2);
    await robot.load('tab |a ¦ b');
    for (let i = 0; i < 3 && !(await robot.away()); i++) await robot.do(press('Shift+Tab'));
    expect(await robot.away()).toBe(true);
  });

  test('a row moved over the head: every row is still there, and the page shows what the text says', async ({
    robot,
  }) => {
    await robot.load('tabh a| ¦ b ‖ c ¦ d ‖ e ¦ f');
    await robot.do({ run: 'row', arg: { op: 'on' } });
    expect((await robot.written()).replace(/^tabh? /, '')).toBe('c ¦ d ‖ a| ¦ b ‖ e ¦ f');
    expect(await robot.wrong()).toEqual([]);
    expect(await robot.thereAndBack()).toEqual([]);
  });

  test('selected cells on the clipboard: a table for others, words with tabs for the rest', async ({ robot }) => {
    await robot.load('p x\ntabh [Load ¦ *Straps* ‖ Pallet ¦ - one⏎- two] ‖ c ¦ d');
    await robot.do(press('Control+c'));
    const { html, plain } = await robot.page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      const get = async (type: string) => (item!.types.includes(type) ? (await item!.getType(type)).text() : '');
      return { html: await get('text/html'), plain: await get('text/plain') };
    });
    // the lab lets nobody parse HTML but the editor itself: another page does
    const other = await robot.page.context().newPage();
    const cells = await other.evaluate((html) => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      return Array.from(doc.querySelectorAll('tr'), (r) =>
        Array.from(r.querySelectorAll('td,th'), (c) => c.textContent.replace(/\s+/g, ' ').trim()),
      );
    }, html);
    await other.close();
    expect(cells).toEqual([
      ['Load', 'Straps'],
      ['Pallet', expect.stringMatching(/^one ?two$/)],
    ]);
    expect(html).not.toMatch(/data-(row|column|part|cell)=|contenteditable|\ufeff/);
    const rows = plain.replaceAll('\r', '').trimEnd().split('\n');
    expect(rows[0]).toBe('Load\tStraps');
    expect(rows[1]).toMatch(/^Pallet\t.*one.*two/);
  });

  test('selected cells as others got them, and back again', async ({ robot }) => {
    test.skip(!!later('paste'), later('paste'));
    await robot.load('tabh [Load ¦ Straps ‖ *Pallet* ¦ - one⏎- two] ‖ c ¦ d');
    await robot.do(press('Control+c'));
    // without what the editor itself knows about it: only the HTML that a word processor would take
    const html = await robot.page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      const words = await (await item!.getType('text/html')).text();
      return words.replaceAll(/ data-[a-z-]+=("[^"]*"|'[^']*')/g, '').replaceAll(/<!--.*?-->/gs, '');
    });
    await robot.load('p |');
    await robot.do({ outside: { html, text: 'x' } });
    const { parts } = await robot.state();
    expect(write(parts, null).split('\n')[0]).toBe('tabh Load ¦ Straps ‖ *Pallet* ¦ - one⏎- two');
    expect(await robot.wrong()).toEqual([]);
    expect(await robot.thereAndBack()).toEqual([]);
  });

  test('a letter in a cell of a large table draws only its line', async ({ robot }) => {
    await robot.load(grid(200, 5));
    await robot.do({ select: caret(100, 3, 5) });
    await robot.page.evaluate(() => window.lab.drawn());
    await robot.do(type('x'));
    const typed = await robot.page.evaluate(async () => {
      await window.lab.settled();
      return window.lab.drawn();
    });
    expect(typed.lines).toBeLessThanOrEqual(1);
    await robot.do(press('Control+b'));
    await robot.do(type('y'));
    const bold = await robot.page.evaluate(async () => {
      await window.lab.settled();
      return window.lab.drawn();
    });
    expect(bold.lines).toBeLessThanOrEqual(2);
    expect(await robot.wrong()).toEqual([]);
  });

  test('F2, Ctrl+K and Alt+F10 ask the application, by where the caret is', async ({ robot }) => {
    const opened = () => robot.page.evaluate(() => window.lab.opened());
    await robot.load('p a|\nimg pic1\ntab a ¦ b');
    await opened();
    await robot.do({ cell: [1, 1] });
    await robot.do(press('F2'));
    expect(await opened()).toEqual(['table']);
    await robot.do({ select: { kind: 'part', part: idOf(2) } });
    await robot.do(press('F2'));
    expect(await opened()).toEqual(['picture']);
    await robot.do({ click: { words: 'a' } });
    await robot.do(press('Control+k'));
    await robot.do(press('Alt+F10'));
    expect(await opened()).toEqual(['link', 'toolbar']);
  });

  test('where a row, a column and a cell are', async ({ robot }) => {
    await robot.load('p x\ntab a ¦ b ‖ c| ¦ d ‖ e ¦ f');
    const { row, column, cell, table, drawn } = await robot.page.evaluate(() => {
      const [part, row, column] = ['p00002', 'r00002', 'c00002'];
      const box = (of: unknown) => window.lab.box(of);
      const e = document.querySelector(`[data-cell="${row}/${column}"]`)!.getBoundingClientRect();
      return {
        row: box({ part, row })!,
        column: box({ part, column })!,
        cell: box({ part, row, column })!,
        table: box({ part })!,
        drawn: { x: e.x, y: e.y, width: e.width, height: e.height },
      };
    });
    for (const k of ['x', 'y', 'width', 'height'] as const) expect(cell[k], k).toBeCloseTo(drawn[k], 0);
    expect(row.y).toBeCloseTo(cell.y, 0);
    expect(row.height).toBeCloseTo(cell.height, 0);
    expect(row.width).toBeGreaterThan(cell.width * 1.5);
    expect(column.x).toBeCloseTo(cell.x, 0);
    expect(column.width).toBeCloseTo(cell.width, 0);
    expect(column.height).toBeGreaterThan(cell.height * 2.5);
    expect(table.height).toBeGreaterThanOrEqual(column.height - 1);
    expect(await robot.page.evaluate(() => window.lab.box({ part: 'p00002', row: 'nowhere' }))).toBeNull();
  });

  test('a wide table scrolls within itself: the page never does, and the caret is seen', async ({ robot }) => {
    const wide = `tab ${Array.from({ length: 12 }, (_, i) => `Unbreakable${i + 1}`).join(' ¦ ')}`;
    await robot.load(wide);
    await robot.do({ select: caret(1, 1) });
    await robot.do(press('Tab', 11));
    const { page, caretIn } = await robot.page.evaluate(async () => {
      await window.lab.settled();
      const box = window.lab.box('caret')!;
      return {
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        caretIn: box.x >= 0 && box.x <= document.documentElement.clientWidth,
      };
    });
    expect(page).toBeLessThanOrEqual(0);
    expect(caretIn).toBe(true);
  });

  test('a target is asked for and chosen in a cell', async ({ robot }) => {
    await robot.load('tab a | ¦ b');
    await robot.do(type('@dri'));
    await robot.settled();
    expect(await robot.page.evaluate(() => window.lab.asked()?.words)).toBe('dri');
    await robot.do(run('insertTarget', { target: 'role', id: 'r1' }));
    expect(await robot.written()).toMatch(/^tab a \{role:r1\}[ ␣]?\| ¦ b$/);
    expect(await robot.wrong()).toEqual([]);
  });

  test('cells keep their ids when rows and columns move, and new ones get new ids', async ({ robot }) => {
    await robot.load('tab a| ¦ b ‖ c ¦ d');
    const ids = (p: Part) => [p.rows!.map((r) => r.id), p.columns!.map((c) => c.id)] as const;
    await robot.do(run('row', { op: 'on' }));
    await robot.do(run('column', { op: 'on' }));
    expect(ids((await robot.state()).parts[0]!)).toEqual([
      ['r00002', 'r00001'],
      ['c00002', 'c00001'],
    ]);
    await robot.do(run('row', { op: 'after' }));
    const [rows] = ids((await robot.state()).parts[0]!);
    expect(new Set(rows).size).toBe(3);
    expect(rows.slice(0, 2)).toEqual(['r00002', 'r00001']);
    expect(rows[2]).toMatch(/^[a-z0-9]{6,12}$/);
  });
});
