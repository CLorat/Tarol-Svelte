// MONKEY_SEED (0 = by the clock), MONKEY_RUNS, MONKEY_STEPS; ROBOT_SCRIPT plays one failure again. The seed of a failure stands in its name.
import { replay, run, shrink, told, type Script } from './lib/monkey.ts';
import { expect, test } from './lib/test.ts';

const of = (name: string, otherwise: number) => Number(process.env[name] ?? otherwise);
const first = of('MONKEY_SEED', 1) || Math.floor(Date.now() / 1000);
const runs = of('MONKEY_RUNS', 10);
const steps = of('MONKEY_STEPS', 60);

test.describe('monkey', () => {
  const again = process.env['ROBOT_SCRIPT'];
  if (again)
    test('again', async ({ robot }) => {
      expect(await replay(robot, JSON.parse(again) as Script, console.log)).toEqual([]);
    });
  else
    for (let i = 0; i < runs; i++)
      test(`seed ${first + i}`, async ({ robot }, info) => {
        test.setTimeout(240_000);
        const failure = await run(robot, first + i, steps, info.project.name === 'phone');
        if (failure) throw new Error(told(await shrink(robot, failure)));
      });
});
