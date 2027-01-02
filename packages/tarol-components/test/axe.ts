import axe from 'axe-core';
import { expect } from 'vitest';

/** The violations of axe-core's WCAG 2.0–2.2 A/AA rules, plus the experimental rules named in `enable`. */
export async function violations(root: Element = document.body, enable: readonly string[] = []): Promise<string[]> {
  let run = axe.run;
  const view = root.ownerDocument.defaultView as (Window & { axe?: typeof axe; eval(code: string): unknown }) | null;
  if (view && view !== window) {
    view.eval(axe.source); // axe checks only the window it was loaded in (Undock)
    if (view.axe) run = view.axe.run;
  }
  const result = await run(root, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    // experimental in axe, and no less a criterion (2.5.3): who speaks the words that are shown reaches what has them
    rules: Object.fromEntries(['label-content-name-mismatch', ...enable].map((id) => [id, { enabled: true }])),
  });
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** Runs axe-core (WCAG 2.0–2.2 A/AA rules) on an element and expects no violation (philosophy P6). */
export async function expectAccessible(root: Element = document.body, enable: readonly string[] = []): Promise<void> {
  // what fades in (the site menu) has its contrast only at the end
  const ending = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
  await Promise.allSettled(ending.map((a) => a.finished));
  expect(await violations(root, enable)).toEqual([]);
}
