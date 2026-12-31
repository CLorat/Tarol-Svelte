// A text at the limits (1,500 parts): the time of the page's own work per key. The goals are the contract's (5.13); measured are twice as much, because
// the machine that runs this does other things too. The smallest of several runs counts.
import { readFileSync } from 'node:fs';
import { press, type } from './lib/actions.ts';
import type { FormattedText } from './lib/lab.ts';
import type { Robot } from './lib/robot.ts';
import { expect, test } from './lib/test.ts';

const file = process.env['ROBOT_LARGE'] ?? '../test/corpus/large/manual-1500.json';
const large = () => {
  const x = JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8')) as FormattedText | { text: FormattedText };
  return 'text' in x ? x.text : x;
};
const factor = Number(process.env['ROBOT_SLOW'] ?? 2);

/** Milliseconds of script, style and layout that a few actions cost, by the browser's own counters. */
async function cost(robot: Robot, what: () => Promise<void>): Promise<{ script: number; all: number }> {
  const cdp = await robot.cdp();
  await cdp.send('Performance.enable');
  const now = async () => {
    const { metrics } = await cdp.send('Performance.getMetrics');
    const of = (n: string) => metrics.find((m) => m.name === n)!.value * 1000;
    return { script: of('ScriptDuration'), all: of('TaskDuration') };
  };
  const a = await now();
  await what();
  const b = await now();
  return { script: b.script - a.script, all: b.all - a.all };
}

test.describe('speed', () => {
  test.describe.configure({ mode: 'serial' });
  test('1,500 parts: open, type, Enter, undo, store', async ({ robot }, info) => {
    test.setTimeout(120_000);
    const text = large();
    const middle = text.parts.slice(700).find((p) => p.kind === 'number' && (p.runs?.length ?? 0) > 0)!;
    const best: Record<string, number> = {};
    const keep = (name: string, ms: number) =>
      (best[name] = Math.min(best[name] ?? Infinity, Math.round(ms * 10) / 10));
    for (let i = 0; i < 5; i++) {
      keep(
        'open',
        await robot.page.evaluate(async (t) => {
          const a = performance.now();
          window.lab.load(t);
          await window.lab.settled();
          document.body.getBoundingClientRect();
          return performance.now() - a;
        }, text),
      );
      await robot.do({
        select: { kind: 'text', anchor: { part: middle.id, at: 1 }, head: { part: middle.id, at: 1 } },
      });
      await robot.settled();
      const letters = await cost(robot, () => robot.do(type('abcdefghijklmnopqrstuvwxyzabcd')));
      keep('letter, script', letters.script / 30);
      keep('letter, everything', letters.all / 30);
      const enter = await cost(robot, () => robot.do(press('Enter', 5)));
      keep('Enter, script', enter.script / 5);
      keep('Enter, everything', enter.all / 5);
      const back = await cost(robot, () => robot.do(press('Control+z', 5)));
      keep('undo, script', back.script / 5);
      keep(
        'stored()',
        await robot.page.evaluate(() => {
          const a = performance.now();
          window.lab.stored();
          return performance.now() - a;
        }),
      );
    }
    console.log(JSON.stringify(best));
    await info.attach('speed.json', { body: JSON.stringify(best), contentType: 'application/json' });
    expect.soft(best['open']).toBeLessThan(250 * factor);
    expect.soft(best['letter, script']).toBeLessThan(4 * factor);
    expect.soft(best['Enter, script']).toBeLessThan(12 * factor);
    expect.soft(best['undo, script']).toBeLessThan(16 * factor);
    expect.soft(best['stored()']).toBeLessThan(25 * factor);
  });
  test('select all and bold, 1,500 parts', async ({ robot }) => {
    test.setTimeout(120_000);
    await robot.load(large());
    await robot.do({ focus: 'text' });
    await robot.do(press('Control+a'));
    const c = await cost(robot, () => robot.do(press('Control+b')));
    console.log(`bold over everything: ${Math.round(c.all)} ms`);
    expect(c.script).toBeLessThan(500 * factor);
  });
});
