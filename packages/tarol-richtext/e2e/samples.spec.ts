import { readdirSync, readFileSync } from 'node:fs';
import { paste, press } from './lib/actions.ts';
import { expect, test } from './lib/test.ts';
const dir = new URL('../test/corpus/clipboard/', import.meta.url);
for (const f of readdirSync(dir).filter((f) => f.endsWith('.html')))
  test(f, async ({ robot }) => {
    const html = readFileSync(new URL(f, dir), 'utf8').replace(/^<!--\n[^]*?-->\n/, '').replace('Wear', 'W&auml;re');
    const asked: string[] = [];
    robot.page.on('request', (r) => asked.push(r.url()));
    for (const where of ['p |', '# a\n-- b^c|d\n# e', 'h1 A|b\np c']) {
      await robot.load(where);
      const before = await robot.written();
      await robot.do(paste({ 'text/html': html, 'text/plain': 'plain words' }));
      const after = await robot.written();
      expect(after).not.toContain('plain words');
      expect(after).not.toContain('&auml;');
      expect(await robot.wrong(), after).toEqual([]);
      await robot.do(press('Control+z'));
      expect((await robot.written()).replace(/[|^]/g, '')).toBe(before.replace(/[|^]/g, ''));
    }
    expect(asked.filter((u) => !u.startsWith('http://127.0.0.1'))).toEqual([]);
  });
