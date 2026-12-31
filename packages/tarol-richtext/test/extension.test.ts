import { expect, test } from 'vitest';
import { demo } from '../lab/demo.js';
import { createEditor } from '../src/lib/editor.js';
import type { TextRules } from '../src/lib/form/check.js';

const editor = (rules: TextRules, extensions = [demo]) =>
  createEditor({
    text: { v: 1, parts: [{ id: 'aaaaaa', kind: 'paragraph', runs: [{ text: 'x' }] }] },
    rules,
    label: 'Text',
    extensions,
  });

test("a command of an extension can't be done where the field doesn't allow what it makes", () => {
  const e = editor({});
  // it makes a change, and bringing it in order takes the change back: that is nothing
  expect(e.can('demo.list')).toBe(false);
  expect(e.run('demo.list')).toBe(false);
  expect(e.can('undo')).toBe(false);
  const allowed = editor({ blocks: ['demo.check'] });
  expect(allowed.can('demo.list')).toBe(true);
  expect(allowed.run('demo.list')).toBe(true);
  expect(allowed.parts()[0]?.kind).toBe('demo.check');
  expect(allowed.run('undo')).toBe(true);
  expect(allowed.parts()[0]?.kind).toBe('paragraph');
});

test('a kind that nobody registered can’t be made, and is nothing to do for a writer', () => {
  const e = createEditor({
    text: { v: 1, parts: [{ id: 'aaaaaa', kind: 'paragraph', runs: [{ text: 'x' }] }] },
    rules: { blocks: ['acme.check'] },
    label: 'Text',
  });
  expect(e.run('insertBlock', { kind: 'acme.check', data: {} })).toBe(false);
  e.load({ v: 1, parts: [{ id: 'aaaaaa', kind: 'acme.check', alt: '[ ]' }] });
  // what is stored may stay
  expect(e.errors()).toEqual([]);
  expect(e.toDos()).toEqual([]);
  expect(e.can('bold')).toBe(false);
});
