// What programs put on the clipboard (test/corpus/clipboard), pasted into the built page: here the strict policy counts, and a
// picture of a server would be asked for.
import { readdirSync, readFileSync } from 'node:fs';
import { paste, press } from './lib/actions.ts';
import { expect, test } from './lib/test.ts';

const folder = new URL('../test/corpus/clipboard/', import.meta.url);

test.describe('a sample of another program', () => {
  for (const file of readdirSync(folder).filter((f) => f.endsWith('.html')))
    test(file, async ({ robot }) => {
      const html = readFileSync(new URL(file, folder), 'utf8')
        .replace(/^<!--\n[^]*?-->\n/, '')
        // a sign that only the browser knows, so that the policy is asked
        .replace(/<!--EndFragment|$/, '<p>&auml;</p>$&');
      const asked: string[] = [];
      const listen = (r: { url(): string }): void => void asked.push(r.url());
      robot.page.on('request', listen);
      for (const where of ['p |', '# a\n-- b^c|d\n# e', 'h1 A|b\np c']) {
        await robot.load(where);
        const before = await robot.written();
        await robot.do(paste({ 'text/html': html, 'text/plain': 'plain words' }));
        const after = await robot.written();
        expect(after).not.toContain('plain words');
        expect(after).toContain('ä');
        expect(await robot.wrong(), after).toEqual([]);
        await robot.do(press('Control+z'));
        expect((await robot.written()).replace(/[|^]/g, '')).toBe(before.replace(/[|^]/g, ''));
      }
      robot.page.off('request', listen);
      expect(asked.filter((url) => !url.startsWith('http://127.0.0.1'))).toEqual([]);
    });
});
