<script lang="ts">
  import type { TextComparison } from '@clorat/tarol-richtext';
  import { FormattedTextComparison } from '@clorat/tarol-richtext/svelte';
  import { guide, href, image, kinds, names, styles } from '../texts-demo.js';

  const [title, intro, chock, lorry, slope, lower, table, strap, doors, weight] = guide.parts;
  // the server's answer (Tarol-Net's `TextComparer`), under the names it has there
  const comparison: TextComparison = {
    changed: 5,
    rough: false,
    parts: [
      { op: 'same', after: title },
      { op: 'same', after: intro },
      { op: 'same', after: chock },
      { op: 'same', after: lorry },
      { op: 'added', after: slope },
      {
        op: 'changed',
        before: { id: 'guide6', kind: 'number', level: 1, runs: [{ text: 'Lower the ramp and check the load:' }] },
        after: lower,
        words: [
          { op: 'same', run: { text: 'Lower ' } },
          { op: 'removed', run: { text: 'the ramp' } },
          { op: 'added', run: { target: 'asset', id: 'a2' } },
          { op: 'same', run: { text: ' and check the load:' } },
        ],
      },
      {
        op: 'changed',
        before: table,
        after: table,
        columns: [
          { op: 'same', id: 'colaaa' },
          { op: 'same', id: 'colbbb' },
          { op: 'added', id: 'colccc' },
        ],
        rows: [
          { op: 'same', id: 'rowaaa', cells: [{ op: 'same' }, { op: 'same' }, { op: 'added' }] },
          { op: 'same', id: 'rowbbb', cells: [{ op: 'same' }, { op: 'same' }, { op: 'added' }] },
          {
            op: 'changed',
            id: 'rowccc',
            cells: [
              { op: 'same' },
              {
                op: 'changed',
                words: [
                  { op: 'same', run: { text: '4' } },
                  { op: 'added', run: { text: ', crossed' } },
                ],
              },
              { op: 'added' },
            ],
          },
        ],
      },
      { op: 'changed', what: ['style'], before: { ...strap, style: 'note' } as typeof strap, after: strap },
      { op: 'removed', before: { id: 'guidea', kind: 'paragraph', runs: [{ text: 'Sound the horn twice.' }] } },
      { op: 'same', after: doors },
      { op: 'same', after: weight },
    ],
  };
</script>

<FormattedTextComparison
  {comparison}
  {names}
  {kinds}
  {styles}
  {image}
  {href}
  labels={{ before: 'version 3', after: 'the draft' }}
/>
