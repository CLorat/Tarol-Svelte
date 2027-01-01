// What isn't one text before and one after: two editors, the focus, reading only, the policy, the question of "@", speed of drawing.
import { compose, paste, press, run, type } from './lib/actions.ts';
import { canonical, site, write } from './lib/notation.ts';
import { Robot } from './lib/robot.ts';
import { expect, test } from './lib/test.ts';

const focused = (robot: Robot) =>
  robot.page.evaluate(
    () =>
      document.activeElement?.closest('[data-testid]')?.getAttribute('data-testid') ?? document.activeElement?.tagName,
  );

test.describe('focus', () => {
  test('Tab leaves a paragraph, Shift+Tab goes back to it', async ({ robot }) => {
    await robot.load('p ab|');
    await robot.do(press('Tab'));
    expect(await focused(robot)).toBe('after');
    await robot.do(press('Shift+Tab'));
    expect(await focused(robot)).toBe('text');
    await robot.do(type('c'));
    expect(await robot.written()).toBe('p abc|');
    await robot.do(press('Shift+Tab'));
    expect(await focused(robot)).toBe('before');
    expect(await robot.wrong()).toEqual([]);
  });
  test('Tab stays in an item that can go no deeper, and behind Escape it leaves the text', async ({ robot }) => {
    await robot.load('- a\n-- b|');
    await robot.do(press('Tab'));
    expect(await focused(robot)).toBe('text');
    await robot.do(press('Escape'));
    await robot.do(press('Tab'));
    expect(await focused(robot)).toBe('after');
    expect((await robot.written()).startsWith('- a\n-- b')).toBe(true);
  });
  test('Tab into an empty text, and type', async ({ robot }) => {
    await robot.load({ v: 1, parts: [] });
    await robot.do({ focus: 'before' });
    await robot.do(press('Tab'));
    await robot.do(type('ab'));
    expect(await robot.written()).toBe('p ab|');
    expect(await robot.wrong()).toEqual([]);
  });
  test('a command goes to the selection there was, while the focus is elsewhere', async ({ robot }) => {
    await robot.load('p a ^bc| d');
    await robot.do({ focus: 'before' });
    await robot.do(run('bold'));
    expect(await robot.written()).toBe(canonical('p a *^bc|* d'));
  });
  test('typing in another field changes nothing', async ({ robot }) => {
    await robot.load('p ab|');
    await robot.do({ focus: 'before' });
    await robot.do(type('xyz'));
    await robot.do(press('Control+a'));
    await robot.do(press('Backspace'));
    const s = await robot.state();
    expect(s.parts.map((p) => p.runs)).toEqual([[{ text: 'ab' }]]);
    expect(await robot.wrong()).toEqual([]);
  });
  test('Escape does nothing to the text', async ({ robot }) => {
    await robot.load('p a^b|');
    await robot.do(press('Escape'));
    expect((await robot.state()).parts).toHaveLength(1);
    expect(await robot.wrong()).toEqual([]);
  });
});

test.describe('reading only', () => {
  test('nothing changes it: keys, a composition, a paste, a command', async ({ robot }) => {
    await robot.load('p ab|c');
    await robot.page.evaluate(() => {
      window.lab.readOnly(true);
    });
    await robot.do(type('x'));
    await robot.do(press('Backspace'));
    await robot.do(press('Enter'));
    await robot.do(compose(['´'], 'é'));
    await robot.do(paste('zzz'));
    await robot.do(press('Control+b'));
    expect((await robot.state()).parts.map((p) => p.runs)).toEqual([[{ text: 'abc' }]]);
    await robot.page.evaluate(() => {
      window.lab.readOnly(false);
    });
    await robot.do({ focus: 'text' });
    await robot.do(press('Control+End'));
    await robot.do(type('d'));
    expect(await robot.written()).toBe('p abcd|');
    expect(await robot.wrong()).toEqual([]);
  });
  test('it can be copied', async ({ robot }) => {
    await robot.load('p a*b*c');
    await robot.page.evaluate(() => {
      window.lab.readOnly(true);
    });
    await robot.do({ click: { words: 'b' }, count: 3 });
    await robot.do(press('Control+c'));
    const copied = await robot.page.evaluate(() => navigator.clipboard.readText());
    expect(copied.trim()).toBe('abc');
  });
});

test.describe('"@"', () => {
  const asked = (robot: Robot) => robot.page.evaluate(async () => (await window.lab.settled(), window.lab.asked()));
  test('asks at the start and behind a blank, with the letters behind it', async ({ robot }) => {
    await robot.load('p |');
    await robot.do(type('@'));
    expect((await asked(robot))?.words).toBe('');
    await robot.do(type('dr'));
    expect((await asked(robot))?.words).toBe('dr');
    await robot.do(press('Backspace', 3));
    expect(await asked(robot)).toBeNull();
    expect(await robot.written()).toBe('p |');
  });
  test('asks nothing in an address of mail', async ({ robot }) => {
    await robot.load('p write to |');
    await robot.do(type('me@example.org'));
    expect(await asked(robot)).toBeNull();
  });
  test('Escape ends the question, the sign stays', async ({ robot }) => {
    await robot.load('p |');
    await robot.do(type('@d'));
    await robot.do(press('Escape'));
    expect(await asked(robot)).toBeNull();
    expect(await robot.written()).toBe('p @d|');
    expect(await focused(robot)).toBe('text');
  });
  test('the chosen one takes the place of the letters', async ({ robot }) => {
    await robot.load('p a |b');
    await robot.do(type('@dr'));
    await robot.run('insertTarget', { target: 'role', id: 'r1' });
    expect((await robot.written()).replace('} ', '}')).toBe('p a {role:r1}|b');
    expect(await robot.wrong()).toEqual([]);
    expect(await robot.thereAndBack()).toEqual([]);
  });
});

test.describe('two editors', () => {
  test('copy in one, paste in the other; each has its own history', async ({ robot }) => {
    await robot.open('?editors=2');
    const other = new Robot(robot.page, 'text-2', 'lab2');
    await robot.load('h1 ^A\n# *b* {role:r1}\n-- c|');
    await other.load('p x|y');
    await robot.do({ focus: 'text' });
    await robot.do(press('Control+a'));
    await robot.do(press('Control+c'));
    await other.do({ focus: 'text' });
    await other.do(press('Control+End'));
    await other.do(press('Enter'));
    await other.do(press('Control+v'));
    expect(await other.written()).toBe('p xy\nh1 A\n# *b* {role:r1}\n-- c|');
    expect(await robot.written()).toContain('h1');
    expect(await robot.can('undo')).toBe(false);
    expect(await other.wrong()).toEqual([]);
    expect(await other.thereAndBack()).toEqual([]);
    const ids = [...(await robot.state()).parts, ...(await other.state()).parts].map((p) => p.id);
    expect(
      ids.filter((x) => x.length > 6 || !x.startsWith('p0')).length,
      'pasted parts have ids of their own',
    ).toBeGreaterThan(2);
  });
  test('what the other field does not allow stays outside, and it is said', async ({ robot }) => {
    await robot.open('?editors=2');
    const other = new Robot(robot.page, 'text-2', 'lab2');
    await robot.load('h1 ^A\n# *b* {role:r1} <c>\nimg pic1\np d|');
    await other.load('p |', { rules: { italic: true } });
    await robot.do({ focus: 'text' });
    await robot.do(press('Control+a'));
    await robot.do(press('Control+c'));
    await other.do({ focus: 'text' });
    await other.do(press('Control+v'));
    const s = await other.written();
    expect(s).not.toMatch(/^h1|^#|\*|\{|</m);
    expect(s).toContain('A');
    expect(s).toContain('b');
    expect(await robot.page.evaluate(() => window.lab2!.lost()), 'it is said').not.toBeNull();
    expect(await other.wrong()).toEqual([]);
  });
});

test.describe('the page', () => {
  test('the policy is on, and nothing of it is broken', async ({ robot }) => {
    const answer = await robot.page.request.get('/lab.html');
    const policy =
      answer.headers()['content-security-policy'] ??
      (await robot.page.locator('meta[http-equiv=Content-Security-Policy]').getAttribute('content')) ??
      '';
    expect(policy).toContain('require-trusted-types-for');
    expect(policy).not.toContain('unsafe-inline');
    expect(policy).not.toContain('unsafe-eval');
    await robot.load('p ^a|');
    await robot.do(
      paste({
        'text/html':
          '<p style="color:red">x<img src=x onerror="document.title=1"><script>document.title=2</script></p>',
        'text/plain': 'x',
      }),
    );
    await robot.do(run('link', site));
    expect(await robot.page.title()).not.toMatch(/^[12]$/);
    expect(await robot.wrong()).toEqual([]);
  });
  test('a letter draws nothing but its own line', async ({ robot }) => {
    await robot.load('h1 A\np one\n# b|\n-- c\np d');
    await robot.page.evaluate(() => window.lab.drawn());
    await robot.do(type('x'));
    const d = await robot.page.evaluate(async () => (await window.lab.settled(), window.lab.drawn()));
    expect(d.parts).toBe(0);
    expect(d.lines).toBeLessThanOrEqual(1);
  });
  test('Enter in a list makes no other element anew', async ({ robot }) => {
    await robot.load('h1 A\n# a\n# b|\n-- c\n# d\np e');
    const kept = async () =>
      robot.page.evaluate(() => {
        const w = window as unknown as { was?: Map<string, Element> };
        const now = new Map(
          Array.from(document.querySelectorAll('[data-testid="text"] [data-part]')).map((e) => [
            e.getAttribute('data-part')!,
            e,
          ]),
        );
        const same = [...(w.was ?? now)].filter(([id, e]) => now.get(id) === e).length;
        w.was = now;
        return same;
      });
    await kept();
    await robot.do(press('Enter'));
    await robot.settled();
    expect(await kept()).toBe(6);
  });
  test('the keyboard, a screen reader: names and roles', async ({ robot }) => {
    await robot.load('h1 Title\n# one\n-- two\np a <site> {role:r1}|');
    const box = robot.page.locator('[role="textbox"][aria-multiline="true"]').first();
    await expect(box).toBeVisible();
    expect(await box.getAttribute('aria-label')).toBeTruthy();
    await expect(box.getByRole('heading', { name: 'Title' })).toBeVisible();
    await expect(box.getByRole('list')).toHaveCount(2);
    await expect(box.getByRole('listitem')).toHaveCount(2);
    await expect(box.getByRole('link', { name: 'site' })).toBeVisible();
  });
  test('the caret stays in the window while somebody writes on', async ({ robot }) => {
    await robot.load('p |');
    for (let i = 0; i < 60; i++) await robot.do(press('Enter'));
    await robot.do(type('x'));
    const y = await robot.page.evaluate(() => {
      const s = document.getSelection()!;
      const b = s.getRangeAt(0).getBoundingClientRect();
      const e = b.height ? b : s.focusNode!.parentElement!.getBoundingClientRect();
      return { top: e.top, bottom: e.bottom, height: innerHeight };
    });
    expect(y.top).toBeGreaterThanOrEqual(0);
    expect(y.bottom).toBeLessThanOrEqual(y.height);
  });
});

test.describe('a box to tick has the focus', () => {
  const at = async (robot: Robot) => {
    await robot.load('p one |two\n[ ] open');
    await robot.page.evaluate(() => {
      document.querySelector<HTMLElement>('[data-part] input')!.focus();
    });
  };
  for (const key of ['Backspace', 'Delete', 'x', 'Enter', 'Control+b', 'Control+v'])
    test(`${key} changes nothing in the text`, async ({ robot }) => {
      await robot.clipboard({ 'text/plain': 'copied' });
      await at(robot);
      const before = await robot.state();
      await robot.do(press(key));
      expect((await robot.state()).parts).toEqual(before.parts);
    });
  test('a blank ticks it, Ctrl+Z takes that back', async ({ robot }) => {
    await at(robot);
    await robot.do(press('Space'));
    expect(write((await robot.state()).parts, null)).toContain('[x] open');
    await robot.do(press('Control+z'));
    expect(write((await robot.state()).parts, null)).toContain('[ ] open');
  });
  test('a click ticks it, Ctrl+Z takes that back', async ({ robot }) => {
    await robot.load('p one |two\n[ ] open');
    await robot.page.locator('[data-part] input').click();
    expect(write((await robot.state()).parts, null)).toContain('[x] open');
    await robot.do(press('Control+z'));
    expect(write((await robot.state()).parts, null)).toContain('[ ] open');
  });
});

test('after a click on a box to tick, what is typed goes where the caret was', async ({ robot }) => {
  await robot.load('p one |two\n[ ] open');
  await robot.do({ focus: 'text' });
  await robot.page.locator('[data-part] input').click();
  await robot.do(type('x'));
  expect(await robot.written()).toBe('p one x|two\n[x] open');
  expect(await robot.wrong()).toEqual([]);
});

test.describe('a toolbar that sticks to the top', () => {
  const lines = `${'p line\n'.repeat(60)}p end`;
  const caretTop = (robot: Robot) =>
    robot.page.evaluate(() => {
      const s = document.getSelection()!;
      const r = document.createRange();
      r.setStart(s.focusNode!, s.focusOffset);
      return (Array.from(r.getClientRects()).at(-1) ?? s.focusNode!.parentElement!.getBoundingClientRect()).top;
    });
  for (const [where, box] of [
    ['of the page', false],
    ['of a box that scrolls', true],
  ] as const)
    test(`${where}: a command brings the caret below it`, async ({ robot }) => {
      const { page } = robot;
      await robot.load(lines);
      await page.evaluate((box) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(
          box ? '#editors{height:300px;overflow:auto;scroll-padding-top:60px}' : 'html{scroll-padding-top:60px}',
        );
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      }, box);
      await robot.do({ select: { kind: 'text', anchor: { part: 'p00005', at: 2 }, head: { part: 'p00005', at: 2 } } });
      await robot.do(type('x'));
      await page.evaluate((box) => {
        (box ? document.getElementById('editors')! : document.documentElement).scrollTop = 900;
      }, box);
      await robot.do(press('Control+z'));
      const top = box ? await page.evaluate(() => document.getElementById('editors')!.getBoundingClientRect().top) : 0;
      expect(await caretTop(robot)).toBeGreaterThanOrEqual(top + 59);
      expect(await robot.wrong()).toEqual([]);
    });
});
