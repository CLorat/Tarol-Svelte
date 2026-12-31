import type { Form, List } from '@clorat/tarol-svelte';
import { describe, expect, it } from 'vitest';
import type {
  Column,
  DataTableProps,
  FieldConflictProps,
  GraphProps,
  ReadModel,
  ScreenActionModel,
} from '../src/lib/index.js';
import type { Row } from './fake.js';

// Type tests: svelte-check (`pnpm typecheck`) fails on an unused @ts-expect-error, so each line must stay an error.
const auctions = {} as List<Row>; // only its type matters
const columns: Column[] = [{ key: 'title', header: 'Title' }]; // an app's Column[] (Column<unknown>) still fits
const common = { columns, rowKey: (r: Row) => r.id, caption: 'Auctions' };

export const overList: DataTableProps<Row> = { ...common, list: auctions };
export const overRows: DataTableProps<Row> = { ...common, rows: [] };
// @ts-expect-error a table takes a list or rows, not both
export const both: DataTableProps<Row> = { ...common, list: auctions, rows: [] };
// @ts-expect-error a table needs a list or rows
export const neither: DataTableProps<Row> = { ...common };
// @ts-expect-error sortBy reads the row's type
export const wrongRow: Column<Row> = { key: 'bids', header: 'Bids', sortBy: (r: { other: number }) => r.other };

interface System {
  id: string;
  name: string;
}
const graph = { nodes: [] as System[], nodeKey: (s: System) => s.id, label: (s: System) => s.name, caption: 'Map' };
export const needs: GraphProps<System, { source: string; target: string; links: number }> = {
  ...graph,
  edges: [{ source: 'a', target: 'b', links: 2 }],
  weight: (e: { links: number }) => e.links,
};
// @ts-expect-error an edge names its ends `source` and `target` (node keys)
export const wrongEdge: GraphProps<System, { from: string; to: string }> = { ...graph, edges: [] };

// as Tarol-Language writes them (`as const`): columns with one that is hidden, and the states of a command
const roles = { kind: 'list', aggregate: 'Role', columns: ['name', { name: 'key', hidden: true }] } as const;
export const read: ReadModel = roles;
const retire = {
  request: 'retireRole',
  label: 'command.RetireRole',
  aggregate: 'Role',
  kind: 'change',
  states: ['Active'],
} as const;
export const command: ScreenActionModel = retire;

// an input of the app's own (`inputs` of ScreenApp) hands its form on, and says the value in the member's own type
declare const given: Form<Record<string, unknown>, unknown>;
export const notice = (): FieldConflictProps<string[]> => ({
  form: given,
  path: 'includes',
  text: (theirs: string[]) => theirs.join(', '),
});

describe('DataTableProps', () => {
  it('is checked by svelte-check (this file compiles only with the errors above)', () => {
    expect([overList, overRows, both, neither, wrongRow, needs, wrongEdge]).toHaveLength(7);
  });
});
