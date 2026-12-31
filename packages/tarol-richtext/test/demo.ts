import type { Kinds } from '../src/lib/form/check.js';

/** The kinds of contract 1.4 that the samples register, without what draws them. */
export const demo: Kinds = {
  blocks: {
    'demo.check': {
      place: 'line',
      check: (d) =>
        Object.keys(d).every((name) => name === 'done') && (d['done'] === undefined || d['done'] === true)
          ? undefined
          : 'done',
      alt: (d) => (d['done'] ? '[x]' : '[ ]'),
    },
    'demo.assets': {
      place: 'object',
      check: (d) =>
        typeof d['type'] === 'string' &&
        d['type'].length <= 40 &&
        Object.keys(d).every((name) => name === 'type' || name === 'near')
          ? undefined
          : 'type',
      targets: (d) => (typeof d['near'] === 'string' ? [`asset:${d['near']}`] : []),
    },
  },
  inlines: {
    'demo.formula': {
      check: (d) =>
        typeof d['source'] === 'string' &&
        d['source'].length >= 1 &&
        d['source'].length <= 200 &&
        Object.keys(d).length === 1
          ? undefined
          : 'source',
      alt: (d) => (typeof d['source'] === 'string' ? d['source'] : ''),
    },
  },
};
