import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { generate, GenerateError, type OpenApiDocument, type Schema } from '../src/generate.js';

const fixture = JSON.parse(
  readFileSync(new URL('fixtures/artflow.openapi.json', import.meta.url), 'utf8'),
) as OpenApiDocument;

/** Type-checks files with the repository's strict settings; returns the diagnostics as text. */
function typecheck(files: Record<string, string>): string[] {
  const dir = mkdtempSync(join(tmpdir(), 'tarol-codegen-'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  const program = ts.createProgram(
    Object.keys(files).map((f) => join(dir, f)),
    {
      strict: true,
      exactOptionalPropertyTypes: true,
      noUncheckedIndexedAccess: true,
      noEmit: true,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      target: ts.ScriptTarget.ES2022,
      lib: ['lib.es2023.d.ts', 'lib.dom.d.ts'],
      types: [],
      paths: {
        '@clorat/tarol-components/plans': [
          new URL('../../tarol-components/dist/plans/stored.d.ts', import.meta.url).pathname,
        ],
        '@clorat/tarol-client': [new URL('../../tarol-client/dist/index.d.ts', import.meta.url).pathname],
        '@clorat/tarol-client/push': [new URL('../../tarol-client/dist/push.d.ts', import.meta.url).pathname],
        '@clorat/tarol-richtext': [new URL('../../tarol-richtext/dist/index.d.ts', import.meta.url).pathname],
        '@clorat/tarol-svelte': [new URL('../../tarol-svelte/dist/index.d.ts', import.meta.url).pathname],
      },
    },
  );
  return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
}

const doc = (schemas: Record<string, Schema>, paths: OpenApiDocument['paths'] = {}): OpenApiDocument => ({
  openapi: '3.1.0',
  paths,
  components: { schemas },
});
const post = (operationId: string, body: string, created = false) => ({
  post: {
    operationId,
    'x-tarol-kind': created ? 'creation' : 'change',
    requestBody: { content: { 'application/json': { schema: { $ref: `#/components/schemas/${body}` } } } },
    responses: created
      ? {
          '201': {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { id: { type: 'string', format: 'uuid', 'x-tarol-id': 'Order' } },
                },
              },
            },
          },
        }
      : { '204': {} },
  },
});

describe('the sample (samples/Sagas /openapi/v1.json)', () => {
  const code = generate(fixture, { source: 'artflow.openapi.json' });

  it('matches the reviewed snapshot', async () => {
    await expect(code).toMatchFileSnapshot('__snapshots__/artflow.ts');
  });

  it('names the stream of a view by id (its x-tarol-id path parameter) as the request subject, and only there', () => {
    expect(code).toContain('({ path: `/auctions/${enc(auction)}`, subject: auction, stream: "Auction" })');
    expect(code.match(/, subject: \w+, stream: "\w+" }\)/g)).toHaveLength(1);
  });

  it('types the UI push topics of x-tarol-topics, with their stream and payload (BC-25)', () => {
    expect(code).toContain("import type { Topic } from '@clorat/tarol-client/push';");
    expect(code).toContain(
      'bidPlaced: { topic: "artflow.bid-placed", stream: "Auction" } as Topic<BidPlacedV1, "Auction">,',
    );
    expect(code).toContain('/** artflow.bid-placed (version 1, about a Auction, subscribable) */');
  });

  it('compiles with strict settings, and its builders fit the Svelte runes', () => {
    const usage = `
import { asId, createClient, type ClientCode } from '@clorat/tarol-client';
import { changeForm, list, live, query } from '@clorat/tarol-svelte';
import { errors, requests, rules, tarol, topics, type PlaceBidCode } from './artflow.js';

const api = tarol(createClient({ baseUrl: '/api' }));
export async function run(): Promise<void> {
  const created = await api.changes.createAuction({ reserve: 100 });
  if (!created.ok) return;
  // the 201 id carries x-tarol-id (BC-19): already an AuctionId, no branding
  const auction = created.value.id;
  const bid = await api.changes.placeBid({ auction, amount: 150 }, { expectedVersion: created.value.version });
  if (!bid.ok && bid.violation.kind === 'error') {
    const code: PlaceBidCode | ClientCode = bid.violation.code;
    void code;
    // @ts-expect-error not a code of PlaceBid
    void (bid.violation.code === 'Auction.NotSeller');
  }
  const listed: readonly string[] = errors.placeBid;
  void listed;
  const plain: string = created.value.id;
  // @ts-expect-error a plain string is not an auction's id
  await api.changes.settleAuction({ auction: plain });
  await api.changes.settleAuction({ auction }); // a change whose body schema is empty
  const page = await api.queries.auctionSearch({ sort: 'HighestBid', limit: 20 });
  if (page.ok) for (const a of page.value.items) a.highestBid.toFixed(2);
  // @ts-expect-error amount is required
  await api.changes.placeBid({ auction: 'x' });
  // @ts-expect-error not a sort of the backend
  await api.queries.auctionSearch({ sort: 'Price' });
  // @ts-expect-error offset is not offered: keyset paging only
  await api.queries.auctionSearch({ offset: 10 });
}
export function screen(): void {
  list(() => requests.auctionSearch({ settled: false }));
  query(() => requests.auctionView({ auction: asId<'Auction'>('01a1fa49-3098-785c-817a-9f7832ceea0e') }));
  changeForm(requests.createAuction, { reserve: 0 }, { rules: rules.createAuction });
  list(() => requests.auctionSearch({}), { live: topics.bidPlaced });
  const bids = live(() => topics.bidPlaced);
  bids.message?.data.amount.toFixed(2); // the payload is typed
  // @ts-expect-error not a member of BidPlacedV1
  void bids.message?.data.bidder;
  // @ts-expect-error not a topic of the backend
  void topics.bidPlacd;
}
`;
    expect(typecheck({ 'artflow.ts': code, 'usage.ts': usage })).toEqual([]);
  });

  it('leaves the server-to-server webhook out and finds every client entry', () => {
    expect(code).not.toContain('webhook');
    for (const name of ['auctionSearch', 'auctionView', 'createAuction', 'myAuctions', 'placeBid', 'settleAuction'])
      expect(code).toContain(`  ${name}: (`);
  });
});

describe('schema constructs', () => {
  const schemas: Record<string, Schema> = {
    Line: {
      type: 'object',
      required: ['sku', 'quantity'],
      properties: {
        sku: { type: 'string', minLength: 1 },
        quantity: { type: ['integer', 'string'], pattern: '^-?(?:0|[1-9]\\d*)$', minimum: '1', maximum: '100' },
      },
    },
    PlaceOrder: {
      type: 'object',
      required: ['customer', 'lines'],
      properties: {
        customer: { type: 'string', minLength: 3, maxLength: 80 },
        email: { type: ['null', 'string'], format: 'email' },
        zip: { type: 'string', pattern: '^\\d{5}$' },
        atomic: { type: 'string', pattern: '(?>a)b' },
        lines: { type: 'array', items: { $ref: '#/components/schemas/Line' }, minItems: 1, maxItems: 50 },
        status: { enum: ['Open', 'Closed'] },
        tags: { type: 'object', additionalProperties: { type: 'string' } },
        // a map of any JSON (`IReadOnlyDictionary<string, JsonElement>`), as documents write it
        values: { type: 'object' },
        extra: { type: ['null', 'object'], additionalProperties: {} },
        more: { type: 'object', additionalProperties: true },
        payment: { oneOf: [{ $ref: '#/components/schemas/Card' }, { $ref: '#/components/schemas/Invoice' }] },
        owner: { type: 'string', format: 'uuid', 'x-tarol-id': 'Customer' },
      },
    },
    Card: { type: 'object', properties: { number: { type: 'string' } } },
    Invoice: {
      allOf: [
        { $ref: '#/components/schemas/Card' },
        { type: 'object', properties: { due: { type: 'string', format: 'date-time' } } },
      ],
    },
  };
  const code = generate(doc(schemas, { '/orders': post('PlaceOrder', 'PlaceOrder', true) }));

  it('translates types exactly', () => {
    expect(code).toContain('  email?: string | null;');
    expect(code).toContain('  lines: Line[];');
    expect(code).toContain('  status?: "Open" | "Closed";');
    expect(code).toContain('  tags?: Record<string, string>;');
    expect(code).toContain('  values?: Record<string, unknown>;');
    expect(code).toContain('  extra?: Record<string, unknown> | null;');
    expect(code).toContain('  more?: Record<string, unknown>;');
    expect(code).toContain('  payment?: Card | Invoice;');
    expect(code).toContain('export type Invoice = Card & {');
    expect(code).toContain('  quantity: number;');
  });

  it('brands ids named by x-tarol-id and types the created id', () => {
    expect(code).toContain("export type CustomerId = Id<'Customer'>;");
    expect(code).toContain('  owner?: CustomerId;');
    expect(code).toContain('Promise<Result<Created<OrderId>>>');
  });

  it('derives rules with the backend codes per field path, nested lines included', () => {
    const r = /export const rules = (\{[\s\S]*?\}) as const;/.exec(code)?.[1] ?? '';
    expect(r).toContain(
      '"customer": [{"rule":"Required","code":"Required"}, {"rule":"Length","code":"Length","min":3,"max":80}]',
    );
    expect(r).toContain('"email": [{"rule":"Email","code":"Email"}]');
    expect(r).toContain('"zip": [{"rule":"Pattern","code":"Pattern","pattern":"^\\\\d{5}$"}]');
    expect(r).not.toContain('atomic'); // a .NET-only pattern (atomic group) is not an ECMAScript pattern: left to the server
    expect(r).toContain(
      '"lines": [{"rule":"Required","code":"Required"}, {"rule":"Count","code":"Count","min":1,"max":50}]',
    );
    expect(r).toContain(
      '"lines[].sku": [{"rule":"Required","code":"Required"}, {"rule":"NotEmpty","code":"Required"}]',
    );
    expect(r).toContain(
      '"lines[].quantity": [{"rule":"Required","code":"Required"}, {"rule":"Range","code":"Range","min":1,"max":100}]',
    );
  });

  it('prefers x-tarol-rules over the JSON Schema keywords', () => {
    const c = generate(
      doc(
        {
          In: {
            type: 'object',
            properties: {
              iban: {
                type: 'string',
                minLength: 1,
                'x-tarol-rules': [{ rule: 'Pattern', code: 'Iban', pattern: '^[A-Z]{2}' }],
              },
            },
          },
        },
        { '/x': post('Pay', 'In') },
      ),
    );
    expect(c).toContain('"iban": [{"rule":"Pattern","code":"Iban","pattern":"^[A-Z]{2}"}]');
  });

  it('compiles', () => {
    expect(typecheck({ 'api.ts': code })).toEqual([]);
  });
});

describe('array query values: a set filter, ?roles=a&roles=b (Tarol-Net N-19, Tarol Atlas tarol-svelte-03)', () => {
  const page = (row: string) => ({
    '200': {
      content: {
        'application/json': {
          schema: {
            type: 'object',
            required: ['items', 'next'],
            properties: {
              items: { type: 'array', items: { $ref: `#/components/schemas/${row}` } },
              next: { type: ['null', 'string'] },
            },
          },
        },
      },
    },
  });
  const schemas: Record<string, Schema> = {
    VendorRole: { enum: ['Supplier', 'Carrier'], type: 'string' },
    Vendor: {
      type: 'object',
      required: ['id', 'name'],
      properties: { id: { type: 'string', format: 'uuid', 'x-tarol-id': 'Vendor' }, name: { type: 'string' } },
    },
    Line: { type: 'object', properties: { sku: { type: 'string' } } },
  };
  const array = (items: Schema): Schema => ({ type: 'array', items });
  const paths: OpenApiDocument['paths'] = {
    '/vendors': {
      get: {
        operationId: 'VendorList',
        'x-tarol-kind': 'list',
        parameters: [
          { name: 'roles', in: 'query', schema: array({ $ref: '#/components/schemas/VendorRole' }) },
          { name: 'states', in: 'query', schema: array({ enum: ['Open', 'Paid'], type: 'string' }) },
          { name: 'tags', in: 'query', schema: array({ type: 'string' }) },
          { name: 'vendors', in: 'query', schema: array({ type: 'string', format: 'uuid', 'x-tarol-id': 'Vendor' }) },
          { name: 'plain', in: 'query', schema: array({ type: 'string', format: 'uuid' }) },
          { name: 'sizes', in: 'query', schema: array({ type: 'integer', format: 'int32' }) },
          { name: 'after', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', format: 'int32' } },
        ],
        responses: page('Vendor'),
      },
    },
    '/admin/purge': {
      post: {
        operationId: 'AdminPurge',
        'x-tarol-kind': 'admin',
        parameters: [{ name: 'kinds', in: 'query', required: true, schema: array({ type: 'string' }) }],
        responses: { '204': {} },
      },
    },
  };
  const code = generate(doc(schemas, paths));

  it('types an array parameter as a readonly array of its items: enums, branded ids, strings, numbers', () => {
    expect(code).toContain('  readonly roles?: readonly VendorRole[] | undefined;');
    expect(code).toContain('  readonly states?: readonly ("Open" | "Paid")[] | undefined;');
    expect(code).toContain('  readonly tags?: readonly string[] | undefined;');
    expect(code).toContain('  readonly vendors?: readonly VendorId[] | undefined;');
    expect(code).toContain('  readonly plain?: readonly string[] | undefined;');
    expect(code).toContain('  readonly sizes?: readonly number[] | undefined;');
    expect(code).toContain('export type AdminPurgeInput = { readonly kinds: readonly string[] };');
  });

  it('repeats the key per element in the query string of a change, in order; an empty array sends nothing', async () => {
    const js = ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const file = join(mkdtempSync(join(tmpdir(), 'tarol-codegen-')), 'api.mjs');
    writeFileSync(file, js);
    const m = (await import(file)) as {
      requests: { adminPurge: (input: { kinds: readonly string[] }) => { path: string } };
    };
    expect(m.requests.adminPurge({ kinds: ['b', 'a,c'] }).path).toBe('/admin/purge?kinds=b&kinds=a%2Cc');
    expect(m.requests.adminPurge({ kinds: [] }).path).toBe('/admin/purge');
  });

  it("passes a typed query's read options to client.read with the list's query (S-9)", async () => {
    const js = ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const file = join(mkdtempSync(join(tmpdir(), 'tarol-codegen-')), 'api.mjs');
    writeFileSync(file, js);
    const m = (await import(file)) as {
      tarol: (client: unknown) => { queries: { vendorList: (q: object, o?: object) => Promise<unknown> } };
    };
    const calls: unknown[][] = [];
    const client = { read: (...a: unknown[]) => (calls.push(a), Promise.resolve({ ok: true, value: null })) };
    await m.tarol(client).queries.vendorList({ tags: ['a'] }, { readAfter: '7' });
    await m.tarol(client).queries.vendorList({});
    expect(calls[0]).toEqual(['/vendors', { readAfter: '7', query: { tags: ['a'] } }]);
    expect(calls[1]?.[1]).toEqual({ query: {} });
  });

  it('refuses an array of objects or of nullable items in the query', () => {
    const bad = (items: Schema) =>
      generate(
        doc(schemas, {
          '/x': {
            get: {
              operationId: 'X',
              'x-tarol-kind': 'list',
              parameters: [{ name: 'q', in: 'query', schema: array(items) }],
              responses: page('Vendor'),
            },
          },
        }),
      );
    expect(() => bad({ $ref: '#/components/schemas/Line' })).toThrow(
      '#/paths/~1x/get/parameters/0/schema/items: a query array of other values than strings, numbers or booleans',
    );
    expect(() => bad({ type: ['null', 'string'] })).toThrow(GenerateError);
    expect(() => bad({ type: 'array', items: { type: 'string' } })).toThrow(GenerateError);
  });

  it('compiles, and the generated list query fits client.read, query(), list() and the typed calls', () => {
    const usage = `
import { asId, createClient, type QueryValue, type ReadOptions } from '@clorat/tarol-client';
import { list } from '@clorat/tarol-svelte';
import { requests, tarol, type VendorListQuery, type VendorRole } from './api.js';

const client = createClient({ baseUrl: '/api' });
const roles: readonly VendorRole[] = ['Supplier'];
const q: VendorListQuery = {
  roles,
  states: ['Open', 'Paid'],
  tags: ['a', 'b'],
  vendors: [asId<'Vendor'>('01a1fa49-3098-785c-817a-9f7832ceea0e')],
  plain: [],
  sizes: [1, 2],
  limit: 20,
};
const asRecord: Readonly<Record<string, QueryValue>> = q;
const options: ReadOptions = { query: q };
void asRecord;
void options;
export async function run(): Promise<void> {
  const r = requests.vendorList(q);
  await client.read(r.path, r.query ? { query: r.query } : {});
  await client.read('/vendors', { query: q });
  const page = await tarol(client).queries.vendorList({ roles: ['Carrier'] });
  if (page.ok) for (const v of page.value.items) v.name.toUpperCase();
  await tarol(client).changes.adminPurge({ kinds: ['Dead'] });
  // @ts-expect-error not a role of the backend
  await tarol(client).queries.vendorList({ roles: ['Buyer'] });
  // @ts-expect-error a plain string is not a vendor's id
  await tarol(client).queries.vendorList({ vendors: ['x'] });
  // @ts-expect-error an array of objects is no query value
  await client.read('/x', { query: { lines: [{ sku: 'a' }] } });
}
export function screen(): void {
  list(() => requests.vendorList({ roles: ['Supplier', 'Carrier'] }));
}
`;
    expect(typecheck({ 'api.ts': code, 'usage.ts': usage })).toEqual([]);
  });
});

describe('a named row type per list operation (Tarol Atlas 7)', () => {
  const items = (item: Schema) => ({
    '200': {
      content: {
        'application/json': {
          schema: {
            type: 'object',
            required: ['items', 'next'],
            properties: { items: { type: 'array', items: item }, next: { type: ['null', 'string'] } },
          },
        },
      },
    },
  });
  const schemas: Record<string, Schema> = {
    Vendor: {
      type: 'object',
      required: ['id', 'name'],
      properties: { id: { type: 'string', format: 'uuid', 'x-tarol-id': 'Vendor' }, name: { type: 'string' } },
    },
    AuctionRow: { type: 'object', required: ['title'], properties: { title: { type: 'string' } } },
  };
  // Tarol-Net's findings endpoint writes its item inline
  const finding: Schema = {
    type: 'object',
    required: ['code', 'severity', 'aggregate', 'id', 'values'],
    properties: {
      code: { type: 'string' },
      severity: { enum: ['Error', 'Warning', 'Info'], type: 'string' },
      aggregate: { type: 'string' },
      id: { type: 'string', format: 'uuid' },
      values: { type: 'object', additionalProperties: { type: 'string' } },
    },
  };
  const list = (operationId: string, item: Schema) => ({
    get: { operationId, 'x-tarol-kind': 'list', responses: items(item) },
  });
  const paths: OpenApiDocument['paths'] = {
    '/vendors': list('VendorList', { $ref: '#/components/schemas/Vendor' }),
    '/findings': list('TarolFindings', finding),
    // the row's own schema has the name already: no second declaration
    '/auctions': list('Auction', { $ref: '#/components/schemas/AuctionRow' }),
  };
  const code = generate(doc(schemas, paths));

  it('exports <Operation>Row for each list and reads pages of it', () => {
    expect(code).toContain('export type VendorListRow = Vendor;');
    expect(code).toMatch(/export type TarolFindingsRow = \{\n {2}code: string;/);
    expect(code).toContain('Promise<Result<Page<TarolFindingsRow>>>');
    expect(code).toContain('Promise<Result<Page<VendorListRow>>>');
    expect(code).not.toContain('export type AuctionRow = AuctionRow');
    expect(code).toContain('Promise<Result<Page<AuctionRow>>>');
  });

  it("refuses a list whose row name is another schema's", () => {
    const clash = doc({ ...schemas, VendorListRow: { type: 'object', properties: {} } }, paths);
    expect(() => generate(clash)).toThrow(GenerateError);
  });

  it('compiles, and an app names a finding by its type', () => {
    const usage = `
import { createClient } from '@clorat/tarol-client';
import { tarol, type TarolFindingsRow, type VendorListRow } from './api.js';

export async function run(): Promise<readonly TarolFindingsRow[]> {
  const page = await tarol(createClient({ baseUrl: '/api' })).queries.tarolFindings();
  const vendors: VendorListRow[] = [];
  void vendors;
  return page.ok ? page.value.items.filter((f) => f.severity === 'Error') : [];
}
`;
    expect(typecheck({ 'api.ts': code, 'usage.ts': usage })).toEqual([]);
  });
});

describe('facet counts of a list (Tarol-Net queries.md §28, Tarol Atlas 47)', () => {
  // as Tarol-Net's OpenAPI transformer writes them: the facets parameter, and the page's facets typed per filter
  const status = { type: 'string', enum: ['Open', 'Closed'] } as const;
  const value = (schema: Schema): Schema => ({
    type: 'object',
    required: ['value', 'count'],
    properties: { value: schema, count: { type: 'integer', format: 'int64' } },
  });
  const paths: OpenApiDocument['paths'] = {
    '/sites': {
      get: {
        operationId: 'Sites',
        'x-tarol-kind': 'list',
        parameters: [
          { name: 'state', in: 'query', schema: status },
          { name: 'categories', in: 'query', schema: { type: 'array', items: { type: 'string', format: 'uuid' } } },
          { name: 'staffed', in: 'query', schema: { type: 'boolean' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', format: 'int32' } },
          { name: 'count', in: 'query', schema: { type: 'boolean' } },
          {
            name: 'facets',
            in: 'query',
            schema: { type: 'array', maxItems: 8, items: { type: 'string', enum: ['state', 'categories', 'staffed'] } },
          },
        ],
        responses: {
          '200': {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['items', 'next'],
                  properties: {
                    items: { type: 'array', items: { $ref: '#/components/schemas/SitesRow' } },
                    next: { type: ['null', 'string'] },
                    total: { type: 'integer', format: 'int64' },
                    facets: {
                      type: 'object',
                      properties: {
                        state: {
                          type: 'array',
                          items: value({ type: ['null', 'string'], enum: ['Open', 'Closed', null] }),
                        },
                        categories: { type: 'array', items: value({ type: ['null', 'string'], format: 'uuid' }) },
                        staffed: { type: 'array', items: value({ type: ['null', 'boolean'] }) },
                      },
                    },
                    facetsCapped: {
                      type: 'array',
                      items: { type: 'string', enum: ['state', 'categories', 'staffed'] },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
  const schemas: Record<string, Schema> = {
    SitesRow: {
      type: 'object',
      required: ['id', 'state'],
      properties: { id: { type: 'string', format: 'uuid' }, state: status },
    },
  };
  const code = generate(doc(schemas, paths));

  it('types the facets parameter and the page of a list with its facet counts', () => {
    expect(code).toContain('readonly facets?: readonly ("state" | "categories" | "staffed")[] | undefined;');
    expect(code).toContain('export type SitesFacets = {');
    expect(code).toContain('Promise<Result<Page<SitesRow, SitesFacets>>>');
  });

  it("keeps facets out of a list's filters in shapes and names them there", () => {
    const shapes = /export const shapes = (\{[\s\S]*?\}) as const;/.exec(code)?.[1] ?? '';
    expect(shapes).toContain('facets: ["state", "categories", "staffed"]');
    const filters = shapes.slice(shapes.indexOf('filters: {'), shapes.indexOf('sort: ['));
    expect(filters).toContain('staffed: {');
    expect(filters).not.toContain('facets');
  });

  it('leaves the page of a list without facets as it was', () => {
    const plain = structuredClone(paths) as {
      '/sites': { get: { parameters: unknown[]; responses: Record<string, unknown> } };
    };
    const props = (
      plain['/sites'].get.responses['200'] as {
        content: { 'application/json': { schema: { properties: Record<string, unknown> } } };
      }
    ).content['application/json'].schema.properties;
    delete props['facets'];
    delete props['facetsCapped'];
    const without = generate(doc(schemas, plain));
    expect(without).toContain('Promise<Result<Page<SitesRow>>>');
    expect(without).not.toContain('SitesFacets');
  });

  it('compiles: a start page counts by state without reading rows, typed down to the enum', () => {
    const usage = `
import { createClient } from '@clorat/tarol-client';
import { tarol, requests } from './api.js';

export async function open(): Promise<number> {
  const page = await tarol(createClient({ baseUrl: '/api' })).queries.sites({ facets: ['state', 'categories'], limit: 1 });
  if (!page.ok) return 0;
  const state: 'Open' | 'Closed' | null | undefined = page.value.facets?.state?.[0]?.value;
  const capped: readonly ('state' | 'categories' | 'staffed')[] = page.value.facetsCapped ?? [];
  void capped;
  void requests.sites({ facets: ['staffed'] });
  return page.value.facets?.state?.find((v) => v.value === state)?.count ?? 0;
}
// @ts-expect-error a facet the list does not have
void requests.sites({ facets: ['owner'] });
`;
    expect(typecheck({ 'api.ts': code, 'usage.ts': usage })).toEqual([]);
  });
});

describe('files: a change with photos and a file view (Tarol-Net FI-B, FI-D)', () => {
  // the document Tarol-Net writes for RegisterBike (input + photo + manual), ChangeBikePhoto (only a photo) and BikePhoto
  const bike = {
    name: 'bike',
    in: 'path',
    required: true,
    schema: { type: 'string', format: 'uuid' },
    'x-tarol-id': 'Bike',
  };
  const multipart = (properties: Record<string, Schema>, required: string[]) => ({
    content: { 'multipart/form-data': { schema: { type: 'object', properties, required } } },
  });
  const files = doc(
    {
      RegisterBike: { type: 'object', required: ['name'], properties: { name: { type: 'string', minLength: 1 } } },
    },
    {
      '/bikes': {
        post: {
          operationId: 'RegisterBike',
          'x-tarol-kind': 'creation',
          'x-tarol-errors': ['Auth.Forbidden', 'File.TooLarge', 'File.TypeNotAllowed'],
          requestBody: multipart(
            {
              input: { $ref: '#/components/schemas/RegisterBike' },
              photo: { type: 'string', format: 'binary' },
              manual: { type: 'string', format: 'binary' },
            },
            ['photo'],
          ),
          'x-tarol-files': [
            { name: 'photo', types: ['image/jpeg', 'image/png'], maxBytes: 4096 },
            { name: 'manual', types: ['application/pdf'], maxBytes: 10485760, optional: true },
          ],
          responses: {
            '201': {
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { id: { type: 'string', format: 'uuid', 'x-tarol-id': 'Bike' } },
                  },
                },
              },
            },
          },
        },
      },
      '/bikes/{bike}/photo': {
        put: {
          operationId: 'ChangeBikePhoto',
          'x-tarol-kind': 'change',
          parameters: [bike],
          requestBody: multipart({ photo: { type: 'string', format: 'binary' } }, ['photo']),
          'x-tarol-files': [{ name: 'photo', types: ['image/jpeg'], maxBytes: 4096 }],
          responses: { '204': {} },
        },
        get: {
          operationId: 'BikePhoto',
          'x-tarol-kind': 'file',
          'x-tarol-errors': ['Auth.Forbidden', 'Bike.NotFound', 'File.NotFound'],
          'x-tarol-file-link': { parameter: 'link' },
          parameters: [bike, { name: 'link', in: 'query', schema: { type: 'string' } }],
          responses: { '200': { content: { '*/*': { schema: { type: 'string', format: 'binary' } } } } },
        },
      },
    },
  );
  const code = generate(files);

  it('types the files as Blobs next to the input members and sends them as files', () => {
    expect(code).toContain(
      'export type RegisterBikeInput = RegisterBike & { readonly photo: Blob; readonly manual?: Blob | null | undefined };',
    );
    expect(code).toContain(
      "registerBike: ({ photo, manual, ...body }: RegisterBikeInput): ChangeRequest<Created<BikeId>> => ({ method: 'POST', path: `/bikes`, body, files: { photo, manual } }),",
    );
    expect(code).toContain(
      "changeBikePhoto: ({ bike, photo }: ChangeBikePhotoInput): ChangeRequest => ({ method: 'PUT', path: `/bikes/${enc(bike)}/photo`, files: { photo } }),",
    );
  });

  it('checks a file before it is sent: required, empty, too large, a type not allowed', () => {
    expect(code).toContain(
      '"photo": [{"rule":"Required","code":"Required"}, {"rule":"FileSize","code":"File.Empty","min":1}, {"rule":"FileSize","code":"File.TooLarge","max":4096}, {"rule":"FileType","code":"File.TypeNotAllowed","types":["image/jpeg","image/png"]}],',
    );
    expect(code).toContain(
      '"manual": [{"rule":"FileSize","code":"File.Empty","min":1}, {"rule":"FileSize","code":"File.TooLarge","max":10485760}, {"rule":"FileType","code":"File.TypeNotAllowed","types":["application/pdf"]}],',
    );
  });

  it('asks a file view for a signed link, and describes files and file views in shapes', () => {
    expect(code).toContain(
      'bikePhoto: ({ bike }: { readonly bike: BikeId }): ReadRequest => ({ path: `/bikes/${enc(bike)}/photo` }),',
    );
    expect(code).toContain(
      "bikePhoto: (p: { readonly bike: BikeId }, options: Omit<ReadOptions, 'query'> = {}): Promise<Result<FileLink, BikePhotoCode>> =>",
    );
    expect(code).toContain('import { fileLink, type ');
    expect(code).toContain('type FileLink');
    const flat = code.replace(/\s+/g, '');
    expect(flat).toContain(
      'files:{photo:{types:["image/jpeg","image/png"],maxBytes:4096,},manual:{types:["application/pdf"],maxBytes:10485760,optional:true,},},',
    );
    // `fields` as on every read: ScreenApp's `api` takes the shapes as they are (Tarol Workbook WS-18)
    expect(flat).toContain('bikePhoto:{kind:"file",params:{bike:{type:"id",id:"Bike",},},fields:{},},');
  });

  it('refuses a file with the name of another member, a file without types, and files on a read', () => {
    const clash = structuredClone(files) as { paths: Record<string, Record<string, Record<string, unknown>>> };
    (clash.paths['/bikes/{bike}/photo']!['put']!['x-tarol-files'] as { name: string }[])[0]!.name = 'bike';
    expect(() => generate(clash as OpenApiDocument)).toThrow(/the file bike has the name of another member/);
    const untyped = structuredClone(files) as typeof clash;
    untyped.paths['/bikes']!['post']!['x-tarol-files'] = [{ name: 'photo', types: [], maxBytes: 1 }];
    expect(() => generate(untyped as OpenApiDocument)).toThrow(/a file needs its content types/);
    const read = structuredClone(files) as typeof clash;
    read.paths['/bikes/{bike}/photo']!['get']!['x-tarol-files'] = [];
    expect(() => generate(read as OpenApiDocument)).toThrow(/files on a read/);
  });

  it('compiles, and the generated calls fit the client and changeForm', () => {
    const app = [
      "import { createClient } from '@clorat/tarol-client';",
      "import { changeForm } from '@clorat/tarol-svelte';",
      "import { requests, rules, tarol, type BikeId } from './api.js';",
      "const api = tarol(createClient({ baseUrl: '/api' }));",
      "const photo = new Blob([], { type: 'image/jpeg' });",
      "export const created = api.changes.registerBike({ name: 'Bolt', photo });",
      'export const link = (bike: BikeId) => api.files.bikePhoto({ bike }).then((r) => (r.ok ? r.value.url : null));',
      "export const form = () => changeForm(requests.registerBike, { name: '', photo, manual: null }, { rules: rules.registerBike });",
    ].join('\n');
    expect(typecheck({ 'api.ts': code, 'app.ts': app })).toEqual([]);
  });
});

describe('operations (Tarol-Net N-47): neither a change nor a read of stored data', () => {
  const run = {
    name: 'run',
    in: 'path',
    required: true,
    schema: { type: 'string', format: 'uuid' },
    'x-tarol-id': 'Run',
  };
  const json = (schema: Schema) => ({ '200': { content: { 'application/json': { schema } } } });
  const pdf = { '200': { content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } } } };
  const operations = doc(
    {
      Draft: {
        type: 'object',
        required: ['request'],
        properties: { request: { type: 'string', maxLength: 100, minLength: 1 }, source: { type: ['null', 'string'] } },
      },
      Drafted: { type: 'object', required: ['text'], properties: { text: { type: 'string' } } },
    },
    {
      '/drafts': {
        post: {
          operationId: 'DraftText',
          'x-tarol-kind': 'operation',
          'x-tarol-errors': ['Ai.Unavailable', 'Auth.Forbidden'],
          requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Draft' } } } },
          responses: json({ $ref: '#/components/schemas/Drafted' }),
        },
      },
      '/runs/{run}/pdf': {
        get: {
          operationId: 'RunPdf',
          'x-tarol-kind': 'operation',
          parameters: [run, { name: 'trail', in: 'query', schema: { type: 'boolean' } }],
          responses: pdf,
        },
      },
      '/export': {
        get: {
          operationId: 'Export',
          'x-tarol-kind': 'operation',
          parameters: [{ name: 'year', in: 'query', schema: { type: 'integer', format: 'int32' } }],
          responses: pdf,
        },
      },
      '/language': {
        get: { operationId: 'Language', 'x-tarol-kind': 'operation', responses: json({ type: 'string' }) },
      },
      '/ping': { post: { operationId: 'Ping', 'x-tarol-kind': 'operation', responses: { '204': {} } } },
    },
  );
  const code = generate(operations);

  it('builds a request that carries the answer and has no key', () => {
    expect(code).toContain('export type DraftTextInput = Draft;');
    expect(code).toContain(
      "draftText: (body: DraftTextInput): OperationRequest<Drafted> => ({ method: 'POST', path: `/drafts`, body }),",
    );
    expect(code).toContain("ping: (): OperationRequest => ({ method: 'POST', path: `/ping` }),");
    expect(code).toContain('"request": [{"rule":"Required"'); // the rules, for a form's checks
  });

  it('answers a file as a FileAnswer, its query values next to the path values', () => {
    expect(code).toContain(
      'export type RunPdfInput = { readonly run: RunId } & { readonly trail?: boolean | undefined };',
    );
    expect(code).toContain(
      "runPdf: ({ run, trail }: RunPdfInput): OperationRequest<FileAnswer> => ({ method: 'GET', path: `/runs/${enc(run)}/pdf`, query: { trail }, file: true }),",
    );
  });

  it('reads JSON with GET like a view', () => {
    expect(code).toContain('language: (): ReadRequest => ({ path: `/language` }),');
  });

  it('compiles, and the calls have typed answers and codes', () => {
    const app = [
      "import { createClient, saveFile } from '@clorat/tarol-client';",
      "import { tarol, type RunId } from './api.js';",
      "const api = tarol(createClient({ baseUrl: '/api' }));",
      "export const draft = api.operations.draftText({ request: 'x' }).then((r) => (r.ok ? r.value.text : r.violation.kind === 'error' && r.violation.code === 'Ai.Unavailable' ? 'later' : null));",
      'export const save = async (run: RunId) => { const r = await api.operations.runPdf({ run, trail: true }); if (r.ok) saveFile(r.value); };',
      'export const all = api.operations.export();',
      'export const language = api.queries.language().then((r) => (r.ok ? r.value.length : 0));',
      'export const ping = api.operations.ping({ signal: new AbortController().signal });',
    ].join('\n');
    expect(typecheck({ 'api.ts': code, 'app.ts': app })).toEqual([]);
    const wrong = app.replace("'Ai.Unavailable'", "'Ai.Nope'");
    expect(typecheck({ 'api.ts': code, 'app.ts': wrong }).join()).toContain('\'"Ai.Nope"\'');
  });

  it('refuses a JSON answer without a schema and a parameter with the name of a body member', () => {
    const bare = structuredClone(operations) as { paths: Record<string, Record<string, Record<string, unknown>>> };
    bare.paths['/drafts']!['post']!['responses'] = { '200': {} };
    expect(() => generate(bare as OpenApiDocument)).toThrow(/needs a JSON schema for 200/);
    const clash = structuredClone(operations) as typeof bare;
    clash.paths['/drafts']!['post']!['parameters'] = [{ name: 'request', in: 'query' }];
    expect(() => generate(clash as OpenApiDocument)).toThrow(/request has the name of a body member/);
  });
});

describe('errors instead of any', () => {
  const fails = (d: OpenApiDocument, pointer: string) => {
    expect(() => generate(d)).toThrow(GenerateError);
    try {
      generate(d);
    } catch (e) {
      expect((e as GenerateError).pointer).toBe(pointer);
    }
  };

  it('rejects OpenAPI 3.0, unresolved refs, unknown types, arrays without items and missing operation ids', () => {
    fails({ openapi: '3.0.3' }, '#/openapi');
    fails(
      doc({ A: { type: 'object', properties: { b: { $ref: '#/components/schemas/Nope' } } } }),
      '#/components/schemas/A/properties/b',
    );
    fails(
      doc({ A: { type: 'object', properties: { b: { type: ['string', 'boolean'] } } } }),
      '#/components/schemas/A/properties/b',
    );
    fails(doc({ A: { type: 'object', properties: { b: { type: 'array' } } } }), '#/components/schemas/A/properties/b');
    fails(doc({}, { '/x': { get: { responses: {}, 'x-tarol-kind': 'view' } } }), '#/paths/~1x/get');
  });

  it('binds a path value named by a reserved word (an aggregate Interface) to a local name, and compiles', () => {
    const id = {
      name: 'interface',
      in: 'path',
      required: true,
      'x-tarol-id': 'Interface',
      schema: { type: 'string', format: 'uuid', 'x-tarol-id': 'Interface' },
    };
    const code = generate(
      doc(
        {
          Change: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
          InterfaceView: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
        },
        {
          '/interfaces/{interface}/change': { post: { ...post('ChangeInterface', 'Change').post, parameters: [id] } },
          '/interfaces/{interface}': {
            get: {
              operationId: 'InterfaceDetails',
              'x-tarol-kind': 'view',
              parameters: [id],
              responses: {
                '200': { content: { 'application/json': { schema: { $ref: '#/components/schemas/InterfaceView' } } } },
              },
            },
          },
        },
      ),
    );
    expect(code).toContain('({ interface: interface_, ...body }: ChangeInterfaceInput)');
    expect(code).toContain('`/interfaces/${enc(interface_)}/change`');
    expect(code).toContain('({ interface: interface_ }: { readonly interface: InterfaceId })');
    expect(code).toContain('subject: interface_, stream: "Interface"');
    expect(typecheck({ 'api.ts': code })).toEqual([]);
  });

  it('rejects a path parameter that collides with a body member, and an unknown x-tarol-kind', () => {
    const body = { A: { type: 'object', properties: { id: { type: 'string' } } } } satisfies Record<string, Schema>;
    const op = post('Rename', 'A');
    fails(
      doc(body, {
        '/x/{id}': {
          post: { ...op.post, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }] },
        },
      }),
      '#/paths/~1x~1{id}/post',
    );
    fails(doc(body, { '/x': { post: { ...op.post, 'x-tarol-kind': 'other' } } }), '#/paths/~1x/post/x-tarol-kind');
  });
});

describe('Tarol extensions', () => {
  const problem = {
    content: { 'application/problem+json': { schema: { $ref: '#/components/schemas/TarolProblem' } } },
  };
  const schemas: Record<string, Schema> = {
    TarolProblem: { type: 'object', required: ['type', 'status', 'title'], properties: { code: { type: 'string' } } },
    Signup: {
      type: 'object',
      required: ['email', 'name'],
      properties: {
        email: {
          type: 'string',
          format: 'email',
          'x-tarol-rules': [{ rule: 'Email', code: 'Email' }],
          'x-tarol-email':
            'one @ with 1 to 64 characters before it; a domain of at most 253 characters that contains a dot, does not start or end with one and has no empty label; no white space; at most 254 characters',
        },
        name: {
          type: 'string',
          minLength: 3,
          'x-tarol-rules': [{ rule: 'Pattern', code: 'Pattern', pattern: '^\\p{L}+$', flags: 'iu' }],
        },
      },
    },
    Erasure: { type: 'object', required: ['streams'], properties: { streams: { type: 'integer' } } },
  };
  const paths: OpenApiDocument['paths'] = {
    '/signups': {
      post: {
        ...post('Signup', 'Signup').post,
        'x-tarol-errors': ['Signup.Taken', 'Auth.Forbidden'],
        responses: { '204': {}, '409': problem },
      },
    },
    '/me': {
      get: {
        operationId: 'Me',
        'x-tarol-kind': 'me',
        responses: {
          '200': {
            content: {
              'application/json': { schema: { type: 'object', properties: { subject: { type: 'string' } } } },
            },
          },
        },
      },
    },
    '/admin/subjects/{id}/erase': {
      post: {
        operationId: 'AdminErase',
        'x-tarol-kind': 'admin',
        'x-tarol-errors': ['Admin.Tenant', 'DataProtection.ErasureIncomplete'],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'tenant', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: { '200': { content: { 'application/json': { schema: { $ref: '#/components/schemas/Erasure' } } } } },
      },
    },
    '/admin/subjects/{id}/export': {
      get: {
        operationId: 'AdminExport',
        'x-tarol-kind': 'admin',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'tenant', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: { '200': {} },
      },
    },
    '/admin/dead/{kind}/{id}': {
      delete: {
        operationId: 'AdminDiscard',
        'x-tarol-kind': 'admin',
        parameters: [
          { name: 'kind', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'id', in: 'path', required: true, schema: { type: 'integer', format: 'int64' } },
        ],
        responses: { '204': {} },
      },
    },
  };
  const code = generate(doc(schemas, paths));

  it('types the error codes of each operation from x-tarol-errors', () => {
    expect(code).toContain(`export type SignupCode = "Signup.Taken" | "Auth.Forbidden";`);
    expect(code).toContain('Promise<Result<undefined, SignupCode>>');
    expect(code).toContain(`signup: ["Signup.Taken", "Auth.Forbidden"],`);
  });

  it('generates admin and me operations by their kind, with required query values and untyped answers only where the document has none', () => {
    expect(code).toContain(
      'adminErase: (input: AdminEraseInput, options?: ChangeOptions): Promise<Result<Erasure, AdminEraseCode>>',
    );
    expect(code).toContain('export type AdminEraseInput = { readonly id: string } & { readonly tenant: string };');
    expect(code).toMatch(
      /adminExport: \(p: \{ readonly id: string \}, query: AdminExportQuery, options: Omit<ReadOptions, 'query'> = \{\}\): Promise<Result<unknown>>/,
    );
    expect(code).toContain('  readonly tenant: string;');
    expect(code).toContain(
      'adminDiscard: (input: AdminDiscardInput, options?: ChangeOptions): Promise<Result<undefined>>',
    );
    expect(code).toContain("me: (options: Omit<ReadOptions, 'query'> = {}): Promise<Result<{");
  });

  it('keeps Required next to x-tarol-rules, passes flags, and checks the e-mail semantics', () => {
    const r = /export const rules = (\{[\s\S]*?\}) as const;/.exec(code)?.[1] ?? '';
    expect(r).toContain('"email": [{"rule":"Required","code":"Required"}, {"rule":"Email","code":"Email"}]');
    expect(r).toContain(
      '"name": [{"rule":"Required","code":"Required"}, {"rule":"Pattern","code":"Pattern","pattern":"^\\\\p{L}+$","flags":"iu"}]',
    );
    const changed = structuredClone(schemas);
    const email = changed['Signup']?.properties?.['email'] as Record<string, unknown>;
    email['x-tarol-email'] = 'any text with an @';
    expect(() => generate(doc(changed, paths))).toThrow(/x-tarol-email/);
  });

  it('marks keyed topics (Tarol-Net AddUiEvents) in the value and the type', () => {
    const t = generate({
      ...doc({ SessionChanged: { type: 'object', properties: { sessionId: { type: 'string' } } } }),
      'x-tarol-topics': {
        'atlas.session-changed': {
          version: 1,
          schema: { $ref: '#/components/schemas/SessionChanged' },
          subscribe: true,
          publish: false,
          keyed: true,
        },
        'atlas.landscape-reloaded': { version: 2, subscribe: true, publish: false },
      },
    });
    expect(t).toContain(
      'sessionChanged: { topic: "atlas.session-changed", keyed: true } as Topic<SessionChanged, string, true>,',
    );
    expect(t).toContain('/** atlas.session-changed (version 1, subscribable, keyed: subscribe with a key) */');
    expect(t).toContain('landscapeReloaded: { topic: "atlas.landscape-reloaded" } as Topic<unknown>,');
  });

  it('describes a presence topic (Tarol-Net Presence) as keyed, with the topic it lists', () => {
    const t = generate({
      ...doc({
        UiPresence: {
          type: 'object',
          required: ['users'],
          properties: {
            users: {
              type: 'array',
              items: {
                type: 'object',
                required: ['id', 'name'],
                properties: { id: { type: 'string' }, name: { type: ['null', 'string'] } },
              },
            },
          },
        },
      }),
      'x-tarol-topics': {
        'atlas.session-presence': {
          version: 1,
          schema: { $ref: '#/components/schemas/UiPresence' },
          subscribe: true,
          publish: false,
          keyed: true,
          presence: 'atlas.session-changed',
        },
      },
    });
    expect(t).toContain(
      'sessionPresence: { topic: "atlas.session-presence", keyed: true } as Topic<UiPresence, string, true>,',
    );
    expect(t).toContain(
      '/** atlas.session-presence (version 1, subscribable, keyed: subscribe with a key, who is subscribed to atlas.session-changed) */',
    );
    expect(t).toMatch(/export interface UiPresence \{[^}]*users:/s);
  });

  it('names topics by their name after the system, and by the whole name when two systems share it', () => {
    const t = generate({
      ...doc({}),
      'x-tarol-topics': {
        'artflow.note-added': { publish: true },
        'billing.note-added': { subscribe: true },
        'artflow.chat': {},
      },
    });
    expect(t).toContain('chat: { topic: "artflow.chat" } as Topic<unknown>,');
    expect(t).toContain('artflowNoteAdded: { topic: "artflow.note-added" } as Topic<unknown>,');
    expect(t).toContain('billingNoteAdded: { topic: "billing.note-added" } as Topic<unknown>,');
    expect(t).toContain('/** artflow.note-added (publishable) */');
    expect(generate(doc({}))).not.toContain('Topic');
  });

  it('imports only the client types it uses (no list and no creation here: no Page, no Created)', () => {
    expect(code).toMatch(
      /^import type \{ ChangeOptions, ChangeRequest, QueryValue, ReadOptions, Result, TarolClient \} from/m,
    );
  });

  it('leaves TarolProblem to the client (its Violation)', () => {
    expect(code).not.toContain('TarolProblem');
  });

  it('skips an operation without x-tarol-kind with a warning, or refuses it with strict (TS-3)', () => {
    const plain: Record<string, unknown> = { ...post('Pay', 'Signup').post };
    delete plain['x-tarol-kind'];
    delete plain['operationId']; // a plain ASP.NET endpoint often has neither
    const warnings: string[] = [];
    const out = generate(doc(schemas, { ...paths, '/konto/registrierung': { post: plain } }), {
      onWarning: (m) => warnings.push(m),
    });
    expect(warnings).toEqual(['#/paths/~1konto~1registrierung/post: skipped, no x-tarol-kind (not a Tarol entry)']);
    expect(out).toContain('// Not Tarol entries (no x-tarol-kind), not generated: POST /konto/registrierung.');
    expect(out.replace(/^\/\/ Not Tarol entries.*\n/m, '')).toBe(code);
    expect(() =>
      generate(doc(schemas, { '/pay': { post: { ...plain, operationId: 'Pay' } } }), { strict: true }),
    ).toThrow(/x-tarol-kind is required/);
  });

  it('compiles', () => {
    expect(typecheck({ 'api.ts': code })).toEqual([]);
  });
});

describe('a view of a per-tenant aggregate (TS-8, Tarol-Net TN-2)', () => {
  const schemas: Record<string, Schema> = {
    HouseView: {
      type: 'object',
      required: ['id', 'name'],
      properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string' } },
    },
  };
  // the document Tarol-Net writes for GET /house over a [PerTenant] House: no path parameter, x-tarol-kind view
  const house = doc(schemas, {
    '/house': {
      get: {
        operationId: 'HouseView',
        'x-tarol-kind': 'view',
        'x-tarol-errors': ['Auth.Forbidden', 'House.NotFound'],
        responses: {
          '200': { content: { 'application/json': { schema: { $ref: '#/components/schemas/HouseView' } } } },
        },
      },
    },
  });
  const code = generate(house);

  it('is a read without an id: requests.houseView() and api.houseView()', () => {
    expect(code).toContain('houseView: (): ReadRequest => ({ path: `/house` }),');
    expect(code).toContain(
      "houseView: (options: Omit<ReadOptions, 'query'> = {}): Promise<Result<HouseView, HouseViewCode>> => {",
    );
    expect(code).not.toContain('asId');
  });

  it('compiles', () => {
    expect(typecheck({ 'api.ts': code })).toEqual([]);
  });
});

describe('one projection row (TS-39, Tarol-Net TN-54)', () => {
  const schemas: Record<string, Schema> = {
    HouseRow: {
      type: 'object',
      required: ['id', 'name', 'renames'],
      properties: {
        id: { type: 'string', format: 'uuid' },
        name: { type: 'string' },
        renames: { type: 'integer', format: 'int32' },
      },
    },
  };
  // the document Tarol-Net writes for an IRowQuery<HouseRow>: x-tarol-kind row, a Tarol-Read-After header
  const rows = doc(schemas, {
    '/house/row': {
      get: {
        operationId: 'TenantHouseRow',
        'x-tarol-kind': 'row',
        'x-tarol-errors': ['Auth.Forbidden', 'House.NotFound', 'Projection.Building'],
        parameters: [{ name: 'Tarol-Read-After', in: 'header', schema: { type: 'string' } }],
        responses: {
          '200': { content: { 'application/json': { schema: { $ref: '#/components/schemas/HouseRow' } } } },
        },
      },
    },
  });
  const code = generate(rows);

  it('is a read of the row, like a view', () => {
    expect(code).toContain('tenantHouseRow: (): ReadRequest => ({ path: `/house/row` }),');
    expect(code).toContain(
      "tenantHouseRow: (options: Omit<ReadOptions, 'query'> = {}): Promise<Result<HouseRow, TenantHouseRowCode>> => {",
    );
  });

  it('compiles', () => {
    expect(typecheck({ 'api.ts': code })).toEqual([]);
  });
});

describe('a change that may start its aggregate (TS-40, Tarol-Net TN-42)', () => {
  // the document Tarol-Net writes for an IOrStart<T> change: 204, or 201 {id, version} when it started the stream
  const starts = doc(
    {},
    {
      '/attendance/{child}/{month}/check-in': {
        post: {
          operationId: 'CheckIn',
          'x-tarol-kind': 'change',
          'x-tarol-errors': ['Auth.Forbidden'],
          parameters: [
            { name: 'child', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
            { name: 'month', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '204': { description: 'Committed' },
            '201': {
              description: 'Committed, and the change started the aggregate (TN-42)',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['id', 'version'],
                    properties: {
                      id: { type: 'string', format: 'uuid' },
                      version: { type: 'integer', format: 'int64' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  );
  const code = generate(starts);

  it('answers the new id when it started the aggregate, nothing otherwise', () => {
    expect(code).toContain(
      'checkIn: (input: CheckInInput, options?: ChangeOptions): Promise<Result<Created | undefined, CheckInCode>> =>',
    );
  });

  it('compiles', () => {
    expect(typecheck({ 'api.ts': code })).toEqual([]);
  });
});

describe('nullable schemas (TS-9, Tatalu FB-3, FB-F01.1-4, FB-F17.3-3, FB-F02.1-5, FB-F13.3-5)', () => {
  const nul: Schema = { type: 'null' };
  const schemas: Record<string, Schema> = {
    PersonName: { type: 'string', minLength: 1, maxLength: 80 },
    Gender: { enum: ['Female', 'Male', 'Diverse'] },
    PostalAddress: {
      type: 'object',
      required: ['street', 'city'],
      properties: { street: { type: 'string', minLength: 1 }, city: { type: 'string' } },
    },
    // Option<PostalAddress> as Tarol-Net writes it today: a type array with "null" and the record's members
    OptionOfPostalAddress: {
      type: ['null', 'object'],
      required: ['street', 'city'],
      properties: { street: { type: 'string' }, city: { type: 'string' } },
    },
    ChildView: {
      type: 'object',
      required: ['name', 'gender', 'address', 'status', 'previous', 'second', 'count'],
      properties: {
        name: { oneOf: [nul, { $ref: '#/components/schemas/PersonName' }] },
        gender: { oneOf: [nul, { $ref: '#/components/schemas/Gender' }] },
        address: { anyOf: [{ $ref: '#/components/schemas/PostalAddress' }, nul] },
        status: { oneOf: [nul, { enum: ['Open', 'Closed'] }] },
        previous: { $ref: '#/components/schemas/OptionOfPostalAddress' },
        second: { type: ['string', 'null'], enum: ['A', 'B'] },
        count: { oneOf: [nul, { type: 'integer' }] },
        inline: {
          type: ['null', 'object'],
          properties: { at: { type: 'string', format: 'date-time' } },
        },
      },
    },
    RegisterChild: {
      type: 'object',
      required: ['name', 'address'],
      properties: {
        name: { oneOf: [nul, { $ref: '#/components/schemas/PersonName' }] },
        address: { oneOf: [nul, { $ref: '#/components/schemas/PostalAddress' }] },
        moved: { $ref: '#/components/schemas/OptionOfPostalAddress' },
      },
    },
  };
  const view = {
    get: {
      operationId: 'ChildView',
      'x-tarol-kind': 'view',
      responses: {
        '200': { content: { 'application/json': { schema: { $ref: '#/components/schemas/ChildView' } } } },
      },
    },
  };
  const code = generate(doc(schemas, { '/children/x': view, '/children': post('RegisterChild', 'RegisterChild') }));

  it('types oneOf/anyOf of null and one schema as T | null, for value types, enums, records and primitives', () => {
    expect(code).toContain('  name: PersonName | null;');
    expect(code).toContain('  gender: Gender | null;');
    expect(code).toContain('  address: PostalAddress | null;');
    expect(code).toContain('  status: "Open" | "Closed" | null;');
    expect(code).toContain('  count: number | null;');
  });

  it('types a type array with "null" as T | null, also for an object with properties (Option<Record>)', () => {
    expect(code).toMatch(/export type OptionOfPostalAddress = \{\n {2}street: string;\n {2}city: string;\n\} \| null;/);
    expect(code).toContain('  previous: OptionOfPostalAddress;');
    expect(code).toContain('  second: "A" | "B" | null;');
    expect(code).toMatch(/ {2}inline\?: \{\n\s+at\?: string;\n\} \| null;/);
  });

  it('gives a nullable member no Required rule, and keeps the rules of its value type and of a nullable record', () => {
    const r = /export const rules = (\{[\s\S]*?\}) as const;/.exec(code)?.[1] ?? '';
    expect(r).toContain('"name": [{"rule":"Length","code":"Length","min":1,"max":80}]');
    expect(r).not.toContain('"address": [');
    expect(r).toContain(
      '"address.street": [{"rule":"Required","code":"Required"}, {"rule":"NotEmpty","code":"Required"}]',
    );
    expect(r).not.toContain('"moved": [');
  });

  it('asks for no text in a nullable member: blank is null there, also when the value type may not be empty', () => {
    const c = generate(
      doc(
        {
          Label: { type: 'string', minLength: 1 },
          Marked: {
            type: 'string',
            'x-tarol-rules': [
              { rule: 'Length', code: 'Length', min: 1, max: 80 },
              { rule: 'NotEmpty', code: 'Required' },
            ],
          },
          In: {
            type: 'object',
            required: ['label', 'other', 'marked', 'second'],
            properties: {
              label: { $ref: '#/components/schemas/Label' },
              other: { oneOf: [nul, { $ref: '#/components/schemas/Label' }] },
              marked: { $ref: '#/components/schemas/Marked' },
              second: { oneOf: [nul, { $ref: '#/components/schemas/Marked' }] },
            },
          },
        },
        { '/x': post('Name', 'In') },
      ),
    );
    expect(c).toContain('"label": [{"rule":"Required","code":"Required"}, {"rule":"NotEmpty","code":"Required"}]');
    expect(c).not.toContain('"other": [');
    expect(c).toContain(
      '"marked": [{"rule":"Required","code":"Required"}, {"rule":"Length","code":"Length","min":1,"max":80}, {"rule":"NotEmpty","code":"Required"}]',
    );
    expect(c).toContain('"second": [{"rule":"Length","code":"Length","min":1,"max":80}]');
  });

  it('compiles, and null is accepted where the backend sends or accepts it', () => {
    const usage = `
import { tarol, type ChildView, type RegisterChildInput } from './api.js';
import { createClient } from '@clorat/tarol-client';
export const input: RegisterChildInput = { name: null, address: null, moved: null };
export function show(v: ChildView): string {
  return (v.name ?? '-') + (v.gender ?? '') + (v.address?.city ?? '') + (v.previous?.street ?? '');
}
void tarol(createClient({ baseUrl: '/api' })).changes.registerChild(input);
`;
    expect(typecheck({ 'api.ts': code, 'usage.ts': usage })).toEqual([]);
  });
});

describe('x-tarol-types and x-tarol-constants (TS-10, Tatalu FB-F02.6-2, FB-F13.5-1)', () => {
  const schemas: Record<string, Schema> = {
    MeaslesStatus: { type: 'string', enum: ['NotRequired', 'Missing', 'Sufficient', 'FollowUpDue', 'Expired'] },
  };
  const withExtras = (extra: Record<string, unknown>): OpenApiDocument => ({ ...doc(schemas), ...extra });

  it('exports a type no operation references when x-tarol-types names it, and refuses a name that is no schema', () => {
    const code = generate(withExtras({ 'x-tarol-types': ['MeaslesStatus'] }));
    expect(code).toContain(
      'export type MeaslesStatus = "NotRequired" | "Missing" | "Sufficient" | "FollowUpDue" | "Expired";',
    );
    expect(() => generate(withExtras({ 'x-tarol-types': ['Measles'] }))).toThrow(
      '#/x-tarol-types/0: Measles is not in components.schemas',
    );
    expect(() => generate(withExtras({ 'x-tarol-types': 'MeaslesStatus' }))).toThrow(
      '#/x-tarol-types: not a list of schema names',
    );
  });

  it('writes x-tarol-constants as exported literals, sorted by name', () => {
    const code = generate(
      withExtras({
        'x-tarol-constants': {
          ProcessingAgreementVersion: '2026-03',
          MaxChildren: 12,
          Strict: true,
          Weekdays: ['Mon', 'Tue'],
        },
      }),
    );
    expect(code).toContain(
      [
        '/** Backend constants (x-tarol-constants). */',
        'export const MaxChildren = 12 as const;',
        'export const ProcessingAgreementVersion = "2026-03" as const;',
        'export const Strict = true as const;',
        'export const Weekdays = ["Mon", "Tue"] as const;',
      ].join('\n'),
    );
    expect(
      typecheck({
        'api.ts': code,
        'usage.ts':
          "import { ProcessingAgreementVersion } from './api.js';\nexport const v: '2026-03' = ProcessingAgreementVersion;\n",
      }),
    ).toEqual([]);
  });

  it('refuses a constant that is no identifier or no JSON literal', () => {
    expect(() => generate(withExtras({ 'x-tarol-constants': { 'max-children': 1 } }))).toThrow(
      '#/x-tarol-constants/max-children: not a PascalCase identifier',
    );
    expect(() => generate(withExtras({ 'x-tarol-constants': { Limits: { a: 1 } } }))).toThrow(
      '#/x-tarol-constants/Limits: not a string, number, boolean or a list of them',
    );
    expect(() => generate(withExtras({ 'x-tarol-constants': { Rate: Number.NaN } }))).toThrow(/Rate/);
  });
});

describe('typed creations (TS-11, Tatalu FB-F02.1-8)', () => {
  const code = generate(fixture, { source: 'artflow.openapi.json' });

  it('types the request of a creation with its result, so changeForm and client.change infer it', () => {
    expect(code).toContain('createAuction: (body: CreateAuctionInput): ChangeRequest<Created<AuctionId>> =>');
    const usage = `
import { createClient, type Created } from '@clorat/tarol-client';
import { changeForm } from '@clorat/tarol-svelte';
import { requests } from './artflow.js';

export async function screen(): Promise<string | undefined> {
  const form = changeForm(requests.createAuction, { reserve: 0 });
  const r = await form.submit();
  const created: Created | undefined = r?.ok ? r.value : undefined;
  const bid = changeForm(requests.placeBid, { auction: created?.id as never, amount: 1 });
  const placed = await bid.submit();
  // a plain change still returns nothing
  const nothing: undefined = placed?.ok ? placed.value : undefined;
  void nothing;
  const direct = await createClient({ baseUrl: '/api' }).change(requests.createAuction({ reserve: 1 }));
  return direct.ok ? direct.value.id : created?.id;
}
`;
    expect(typecheck({ 'artflow.ts': code, 'usage.ts': usage })).toEqual([]);
  });
});

describe('a form over a generated change with nothing chosen yet (TS-21, Tatalu FB-F01.1-11)', () => {
  it('type-checks allowNull(requests.x) with null in a required member, and refuses null without it', () => {
    const code = generate(fixture, { source: 'artflow.openapi.json' });
    const usage = `
import { allowNull, changeForm } from '@clorat/tarol-svelte';
import { requests, rules } from './artflow.js';

export function screen(): void {
  const form = changeForm(allowNull(requests.createAuction), { reserve: null }, { rules: rules.createAuction });
  form.values.reserve = 100;
  // @ts-expect-error without allowNull the input type has no null
  changeForm(requests.createAuction, { reserve: null });
}
`;
    expect(typecheck({ 'artflow.ts': code, 'usage.ts': usage })).toEqual([]);
  });
});

// Round 3: the nullable objects Tatalu flattened in waves 1–3, in the shapes Tarol-Net writes them (a nullable reference
// `T?` and, since TN-31, `Option<T>` of a component as `oneOf [{type: "null"}, {$ref}]` in place; the older component
// `type: ["null", "object"]`), in an input, a view, a list row and an Option<T> of a change.
describe('nullable objects in inputs, views, rows and Option<T> (TS-38 = TS-9; Tatalu FB-F06.6-1, FB-F05.8-2, FB-F06.5-1)', () => {
  const nul: Schema = { type: 'null' };
  const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
  const schemas: Record<string, Schema> = {
    AppointmentDetails: {
      type: 'object',
      required: ['title'],
      properties: { title: { type: 'string', minLength: 1 }, place: { type: ['string', 'null'] } },
    },
    // FB-F06.6-1: `AppointmentDetails? Details` in a row (null = "not shared with you")
    AppointmentRow: {
      type: 'object',
      required: ['id', 'details'],
      properties: { id: { type: 'string', format: 'uuid' }, details: { oneOf: [nul, ref('AppointmentDetails')] } },
    },
    AuthorizationInput: {
      type: 'object',
      required: ['from', 'doctor'],
      properties: { from: { type: 'string', format: 'date' }, doctor: { type: 'string', minLength: 1 } },
    },
    // FB-F05.8-2: `AuthorizationInput?` in an input, `MedicationAuthorization?` in a view
    CreateMedicationOrder: {
      type: 'object',
      required: ['name', 'authorization'],
      properties: {
        name: { type: 'string', minLength: 1 },
        authorization: { oneOf: [nul, ref('AuthorizationInput')] },
      },
    },
    MedicationOrderView: {
      type: 'object',
      required: ['name', 'authorization', 'details'],
      properties: {
        name: { type: 'string' },
        authorization: { anyOf: [nul, ref('AuthorizationInput')] },
        // the older component shape of Option<Record>
        details: { $ref: '#/components/schemas/OptionOfMedicationDetails' },
      },
    },
    OptionOfMedicationDetails: {
      type: ['null', 'object'],
      required: ['dose'],
      properties: { dose: { type: 'string' } },
    },
    ExternalSubstituteInput: {
      type: 'object',
      required: ['name'],
      properties: { name: { type: 'string', minLength: 1 }, contact: { type: 'string' } },
    },
    // FB-F06.5-1: `Option<ExternalSubstituteInput>` in a change (TN-31: oneOf in place)
    AssignSubstitute: {
      type: 'object',
      required: ['external'],
      properties: { external: { oneOf: [nul, ref('ExternalSubstituteInput')] } },
    },
  };
  const listOp = {
    get: {
      operationId: 'AppointmentSearch',
      'x-tarol-kind': 'list',
      responses: {
        '200': {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['items'],
                properties: {
                  items: { type: 'array', items: ref('AppointmentRow') },
                  next: { type: ['string', 'null'] },
                },
              },
            },
          },
        },
      },
    },
  };
  const viewOp = {
    get: {
      operationId: 'MedicationOrderView',
      'x-tarol-kind': 'view',
      responses: { '200': { content: { 'application/json': { schema: ref('MedicationOrderView') } } } },
    },
  };
  const code = generate(
    doc(schemas, {
      '/appointments': listOp,
      '/medication-orders/x': viewOp,
      '/medication-orders': post('CreateMedicationOrder', 'CreateMedicationOrder'),
      '/absences/substitute': post('AssignSubstitute', 'AssignSubstitute'),
    }),
  );

  it('generates T | null for each, and no Required rule on the nullable member', () => {
    expect(code).toContain('  details: AppointmentDetails | null;');
    expect(code).toContain('  authorization: AuthorizationInput | null;');
    expect(code).toContain('  details: OptionOfMedicationDetails;');
    expect(code).toMatch(/export type OptionOfMedicationDetails = \{\n {2}dose: string;\n\} \| null;/);
    expect(code).toContain('  external: ExternalSubstituteInput | null;');
    const r = /export const rules = (\{[\s\S]*?\}) as const;/.exec(code)?.[1] ?? '';
    expect(r).not.toContain('"authorization": [');
    expect(r).not.toContain('"external": [');
    expect(r).toContain('"external.name": [');
  });

  it('compiles, and an app can send null and read null without a placeholder', () => {
    const usage = `
import { tarol, type AppointmentRow, type MedicationOrderView } from './api.js';
import { createClient } from '@clorat/tarol-client';
const api = tarol(createClient({ baseUrl: '/api' }));
void api.changes.createMedicationOrder({ name: 'Ibuprofen', authorization: null });
void api.changes.assignSubstitute({ external: null });
export const title = (row: AppointmentRow): string => row.details?.title ?? 'hidden';
export const dose = (v: MedicationOrderView): string => (v.details?.dose ?? '') + (v.authorization?.doctor ?? '');
`;
    expect(typecheck({ 'api.ts': code, 'usage.ts': usage })).toEqual([]);
  });
});

// Owner decision 2026-11-25: a `decimal` stays a JSON number; Tarol-Net TN-53 writes `[Scale(n)]` as `multipleOf: 10^-n`.
describe('multipleOf as the client rule Scale (TS-29, Tatalu FB-F04.5-1)', () => {
  const schemas: Record<string, Schema> = {
    SetFee: {
      type: 'object',
      required: ['amount'],
      properties: {
        amount: { type: 'number', minimum: '0', maximum: '10000', multipleOf: 0.01 },
        rate: { type: ['number', 'null'], multipleOf: 0.001 },
      },
    },
  };
  const code = generate(doc(schemas, { '/fees': post('SetFee', 'SetFee') }));

  it('carries multipleOf into the rules with its step, after Range', () => {
    const r = /export const rules = (\{[\s\S]*?\}) as const;/.exec(code)?.[1] ?? '';
    expect(r).toContain(
      '"amount": [{"rule":"Required","code":"Required"}, {"rule":"Range","code":"Range","min":0,"max":10000}, {"rule":"Scale","code":"Scale","step":0.01}]',
    );
    expect(r).toContain('"rate": [{"rule":"Scale","code":"Scale","step":0.001}]');
    expect(code).toContain('  amount: number;');
  });

  it('takes Scale from x-tarol-rules as Tarol-Net e147531 writes it (code Scale, a numeric step)', () => {
    const tarol = generate(
      doc(
        {
          SetPrice: {
            type: 'object',
            properties: {
              price: {
                type: 'number',
                multipleOf: 0.01,
                'x-tarol-rules': [{ rule: 'Scale', code: 'Scale', step: 0.01 }],
              },
            },
          },
        },
        { '/prices': post('SetPrice', 'SetPrice') },
      ),
    );
    expect(tarol).toContain('"price": [{"rule":"Scale","code":"Scale","step":0.01}]');
  });
});

describe("limits: the bounds of a read's query values (Tarol-Net #164, the audit read)", () => {
  const row: Schema = { type: 'object', required: ['id'], properties: { id: { type: 'string' } } };
  const audit = (target: Schema, limit: Schema): OpenApiDocument['paths'] => ({
    '/history': {
      get: {
        operationId: 'Tarol.Audit',
        'x-tarol-kind': 'list',
        parameters: [
          { name: 'target', in: 'query', schema: target },
          { name: 'after', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: limit },
        ],
        responses: {
          '200': {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['items', 'next'],
                  properties: {
                    items: { type: 'array', items: { $ref: '#/components/schemas/AuditRow' } },
                    next: { type: ['null', 'string'] },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  const ids: Schema = { type: 'array', items: { type: 'string', format: 'uuid' } };

  it('exports maxItems, minimum and maximum per read and query value, as numbers', () => {
    // Tarol-Net writes minimum and maximum as strings; a decimal string is still the number
    const code = generate(
      doc(
        { AuditRow: row },
        audit({ ...ids, maxItems: 100 }, { type: 'integer', format: 'int32', minimum: '1.0', maximum: '200' }),
      ),
    );
    expect(code).toContain(
      'export const limits = {\n  tarolAudit: { target: { maxItems: 100 }, limit: { minimum: 1, maximum: 200 } },\n} as const;',
    );
    // they fit changeHistory's limits option
    const usage = `import { changeHistory } from '@clorat/tarol-svelte';
import { limits, requests } from './api.js';
export const make = () => changeHistory(requests.tarolAudit, () => ['a'], { limits: limits.tarolAudit });
`;
    expect(typecheck({ 'api.ts': code, 'usage.ts': usage })).toEqual([]);
  });

  // eight runs of the compiler: on a busy machine they need more than the usual limit
  it('types a kind that takes several values, so changesOnly compiles only then', () => {
    const kind = (schema: Schema): string => {
      const paths = audit(ids, { type: 'integer' });
      const get = paths?.['/history']?.['get'] as { readonly parameters: readonly object[] };
      return generate(
        doc(
          { AuditRow: row },
          {
            '/history': {
              get: { ...get, parameters: [...get.parameters, { name: 'kind', in: 'query', schema }] },
            },
          },
        ),
      );
    };
    const one: Schema = { type: 'string', enum: ['Created', 'Changed', 'Removed', 'Read', 'Denied'] };
    const usage = (options: string): string => `import { changeHistory } from '@clorat/tarol-svelte';
import { requests } from './api.js';
export const make = () => changeHistory(requests.tarolAudit, () => ['a'], ${options});
`;
    const several = kind({ type: 'array', items: one });
    expect(typecheck({ 'api.ts': several, 'usage.ts': usage('{ changesOnly: true }') })).toEqual([]);
    expect(typecheck({ 'api.ts': several, 'usage.ts': usage('{ limit: 20 }') })).toEqual([]);
    // the options as a variable, e.g. of an app's own wrapper
    const wrapper = (type: string): string => `import { changeHistory, type ${type} } from '@clorat/tarol-svelte';
import { requests } from './api.js';
export const make = (ids: () => string[], options: ${type}) => changeHistory(requests.tarolAudit, ids, options);
`;
    expect(typecheck({ 'api.ts': kind(one), 'usage.ts': wrapper('ChangeHistoryOptions') })).toEqual([]);
    expect(typecheck({ 'api.ts': several, 'usage.ts': wrapper('ChangeHistoryOptions') })).toEqual([]);
    expect(typecheck({ 'api.ts': several, 'usage.ts': wrapper('ChangesOnlyOptions') })).toEqual([]);
    expect(typecheck({ 'api.ts': kind(one), 'usage.ts': wrapper('ChangesOnlyOptions') })).not.toEqual([]);
    // the last of several values would win on this server: the history would silently miss changes
    expect(typecheck({ 'api.ts': kind(one), 'usage.ts': usage('{ changesOnly: true }') })).not.toEqual([]);
    expect(typecheck({ 'api.ts': kind(one), 'usage.ts': usage('{ limit: 20 }') })).toEqual([]);
  }, 60_000);

  it('writes no limits without bounds, and refuses a bound that is not a number', () => {
    expect(generate(doc({ AuditRow: row }, audit(ids, { type: 'integer' })))).not.toContain('export const limits');
    expect(() => generate(doc({ AuditRow: row }, audit(ids, { type: 'integer', maximum: 'many' })))).toThrow(
      '#/paths/~1history/get/parameters/2/schema/maximum: not a number',
    );
  });
});

describe('shapes: the inputs and reads as data for default screens and forms (Tarol-Atlas upstream 04)', () => {
  const schemas: Record<string, Schema> = {
    Name: { type: 'string', minLength: 1, maxLength: 80 },
    Kind: { type: 'string', enum: ['Web', 'Batch'] },
    IdOfVendor: { type: 'string', format: 'uuid', 'x-tarol-id': 'Vendor' },
    Location: { type: 'object', required: ['dock'], properties: { dock: { type: 'integer' } } },
    PlanSystem: {
      type: 'object',
      required: ['name', 'kind', 'vendor', 'supportBy', 'liveFrom', 'at'],
      properties: {
        name: { $ref: '#/components/schemas/Name' },
        kind: { $ref: '#/components/schemas/Kind' },
        vendor: { oneOf: [{ type: 'null' }, { $ref: '#/components/schemas/IdOfVendor' }] },
        supportBy: { type: 'array', items: { $ref: '#/components/schemas/IdOfVendor' } },
        liveFrom: { type: ['null', 'string'], format: 'date' },
        at: { oneOf: [{ type: 'null' }, { $ref: '#/components/schemas/Location' }] },
        note: { type: 'string' },
      },
    },
    SystemsRow: {
      type: 'object',
      required: ['id', 'name'],
      properties: {
        id: { type: 'string', format: 'uuid' },
        name: { type: 'string' },
        kind: { $ref: '#/components/schemas/Kind' },
      },
    },
  };
  const paths: OpenApiDocument['paths'] = {
    '/systems': {
      post: post('PlanSystem', 'PlanSystem', true).post,
      get: {
        operationId: 'Systems',
        'x-tarol-kind': 'list',
        parameters: [
          { name: 'kind', in: 'query', schema: { enum: ['Web', 'Batch'], type: 'string' } },
          { name: 'supportBy', in: 'query', schema: { type: 'array', items: { type: 'string', format: 'uuid' } } },
          { name: 'sort', in: 'query', schema: { enum: ['Name'], type: 'string' } },
          { name: 'after', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer' } },
        ],
        responses: {
          '200': {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    items: { type: 'array', items: { $ref: '#/components/schemas/SystemsRow' } },
                    next: { type: ['null', 'string'] },
                  },
                },
              },
            },
          },
        },
      },
    },
  };

  async function shapesOf(d: OpenApiDocument): Promise<Record<string, unknown>> {
    const js = ts.transpileModule(generate(d), {
      compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
    });
    const file = join(mkdtempSync(join(tmpdir(), 'tarol-shapes-')), 'api.mjs');
    writeFileSync(file, js.outputText);
    return ((await import(file)) as { shapes: Record<string, unknown> }).shapes;
  }

  it('gives each body field its kind: text, enum by name, nullable reference, list of references, date, record', async () => {
    const shapes = await shapesOf(doc(schemas, paths));
    expect(shapes['enums']).toEqual({ Kind: ['Web', 'Batch'] });
    expect((shapes['changes'] as Record<string, unknown>)['planSystem']).toEqual({
      kind: 'creation',
      params: {},
      fields: {
        name: { type: 'text' },
        kind: { type: 'enum', enum: 'Kind' },
        vendor: { type: 'id', id: 'Vendor', nullable: true },
        supportBy: { type: 'list', of: { type: 'id', id: 'Vendor' } },
        liveFrom: { type: 'date', nullable: true },
        at: { type: 'record', record: 'Location', fields: { dock: { type: 'integer' } }, nullable: true },
        note: { type: 'text', optional: true },
      },
    });
  });

  it('describes a list: its row fields, its filters (a set filter as a list) and its sort members, not the paging', async () => {
    const shapes = await shapesOf(doc(schemas, paths));
    expect((shapes['reads'] as Record<string, unknown>)['systems']).toEqual({
      kind: 'list',
      params: {},
      fields: { id: { type: 'uuid' }, name: { type: 'text' }, kind: { type: 'enum', enum: 'Kind', optional: true } },
      filters: {
        kind: { type: 'enum', values: ['Web', 'Batch'], optional: true },
        supportBy: { type: 'list', of: { type: 'uuid' }, optional: true },
      },
      sort: ['Name'],
    });
  });

  it('gives a TimeSpan (ASP.NET: a string with its pattern, no format) the kind duration (S-13)', async () => {
    const span = { type: 'string', pattern: '^-?(\\d+\\.)?\\d{2}:\\d{2}:\\d{2}(\\.\\d{1,7})?$' };
    const shapes = await shapesOf(
      doc(
        {
          ...schemas,
          SystemsRow: {
            type: 'object',
            required: ['id', 'used'],
            properties: {
              id: { type: 'string', format: 'uuid' },
              used: span,
              left: { type: ['null', 'string'], pattern: span.pattern },
              code: { type: 'string', pattern: '^[A-Z]{3}$' },
            },
          },
        },
        paths,
      ),
    );
    expect(((shapes['reads'] as Record<string, { fields: unknown }>)['systems'] ?? { fields: {} }).fields).toEqual({
      id: { type: 'uuid' },
      used: { type: 'duration' },
      left: { type: 'duration', nullable: true, optional: true },
      code: { type: 'text', optional: true },
    });
  });

  it('keeps the limits in rules, where the forms already check them', () => {
    expect(generate(doc(schemas, paths))).toContain(
      '"name": [{"rule":"Required","code":"Required"}, {"rule":"Length","code":"Length","min":1,"max":80}],',
    );
  });
});

describe('a formatted text (x-tarol-type, S-28)', () => {
  const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
  const formatted: Record<string, Schema> = {
    FormattedText: { type: 'object', 'x-tarol-type': 'FormattedText' },
    TextPart: { type: 'object', 'x-tarol-type': 'TextPart' },
    TextRun: { type: 'object', 'x-tarol-type': 'TextRun' },
    TextPartChange: {
      type: 'object',
      required: ['op', 'after'],
      properties: {
        op: { type: 'string' },
        after: { oneOf: [{ type: 'null' }, ref('TextPart')] },
        runs: { type: 'array', items: ref('TextRun') },
      },
    },
    WriteGuide: {
      type: 'object',
      required: ['text', 'note'],
      properties: { text: ref('FormattedText'), note: { oneOf: [{ type: 'null' }, ref('FormattedText')] } },
    },
  };
  const code = generate(doc(formatted, { '/guides/write': post('WriteGuide', 'WriteGuide') }));

  it('has the types of @clorat/tarol-richtext, under the names of the document', () => {
    expect(code).toContain(
      "import type { FormattedText, Part as TextPart, Run as TextRun } from '@clorat/tarol-richtext';",
    );
    expect(code).toContain('export type { FormattedText, TextPart, TextRun };');
    expect(code).not.toContain('FormattedText = object');
    expect(code).toContain('note: FormattedText | null;');
  });

  it('compiles, takes a text and refuses what is none', () => {
    const app = (text: string) => ({
      'api.ts': code,
      'app.ts': `import type { FormattedText, TextPartChange, WriteGuide } from './api.js';
import type { FormattedText as Theirs } from '@clorat/tarol-richtext';
export const input: WriteGuide = { text: ${text}, note: null };
export const same: Theirs = input.text;
export const back: FormattedText = same;
export const change: TextPartChange = { op: 'added', after: same.parts[0] ?? null, runs: [{ text: 'x' }] };`,
    });
    expect(typecheck(app("{ v: 1, parts: [{ id: 'abc123', kind: 'paragraph' }] }"))).toEqual([]);
    expect(typecheck(app('{ words: 1 }')).join()).toContain('words');
  });

  it('says so in the shapes, for the form and the detail', () => {
    expect(code).toMatch(/text: \{\s*type: "formatted",\s*\}/);
    expect(code).toMatch(/note: \{\s*type: "formatted",\s*nullable: true,\s*\}/);
  });

  it('of a type that it doesn’t know it writes what the document says', () => {
    const other = generate(
      doc({ Later: { type: 'object', 'x-tarol-type': 'Later', properties: { a: { type: 'string' } } } }),
    );
    expect(other).toContain('export interface Later {');
    expect(other).not.toContain('tarol-richtext');
  });
});

describe('a type that an npm package has (x-tarol-import)', () => {
  const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
  const from = (type: string, name: string, from: string): Schema => ({
    type: 'object',
    'x-tarol-type': type,
    'x-tarol-import': { name, from },
  });
  const plans = '@clorat/tarol-components/plans';
  const richtext = '@clorat/tarol-richtext';
  const schemas: Record<string, Schema> = {
    FormattedText: from('FormattedText', 'FormattedText', richtext),
    PlaceOnPlan: from('PlaceOnPlan', 'PlaceOnPlan', plans),
    PlanSheets: from('PlanSheets', 'PlanSheets', plans),
    TextPart: from('TextPart', 'Part', richtext),
    DrawBuilding: {
      type: 'object',
      required: ['plan', 'camera', 'note', 'part'],
      properties: {
        plan: ref('PlanSheets'),
        camera: { oneOf: [{ type: 'null' }, ref('PlaceOnPlan')] },
        note: ref('FormattedText'),
        part: ref('TextPart'),
      },
    },
  };
  const draw = { '/buildings/draw': post('DrawBuilding', 'DrawBuilding') };
  const code = generate(doc(schemas, draw));

  it('is imported from there, once for each package, and exported again', () => {
    expect(code.match(/^import type .* from '@clorat\/tarol-(?!client).*$/gm)).toEqual([
      "import type { FormattedText, Part as TextPart } from '@clorat/tarol-richtext';",
      "import type { PlaceOnPlan, PlanSheets } from '@clorat/tarol-components/plans';",
    ]);
    expect(code).toContain('export type { FormattedText, TextPart, PlaceOnPlan, PlanSheets };');
    expect(code).not.toMatch(/(type|interface) (PlanSheets|PlaceOnPlan|TextPart)\b/);
  });

  it('decides the field of a form, by both of its members together', () => {
    expect(code).toMatch(/plan: \{\s*type: "plan",\s*\}/);
    expect(code).toMatch(/camera: \{\s*type: "place",\s*nullable: true,\s*\}/);
    expect(code).toMatch(/note: \{\s*type: "formatted",\s*\}/);
    expect(code).toMatch(/part: \{\s*type: "unknown",\s*\}/);
    // an application's own PlaceOnPlan and FormattedText are not ours
    const own = generate(
      doc(
        {
          ...schemas,
          PlaceOnPlan: from('PlaceOnPlan', 'PlaceOnPlan', '@other/plans'),
          PlanSheets: from('PlanSheets', 'PlanSheet', plans),
          FormattedText: from('FormattedText', 'FormattedText', '@other/texts'),
        },
        draw,
      ),
    );
    expect(own).not.toMatch(/type: "(plan|place|formatted)"/);
    expect(own).toContain("import type { PlanSheet as PlanSheets } from '@clorat/tarol-components/plans';");
  });

  it('compiles with the types of the packages', () => {
    const app = (plan: string) => ({
      'api.ts': code,
      'app.ts': `import type { DrawBuilding, PlanSheets } from './api.js';
import type { PlanSheets as Theirs } from '@clorat/tarol-components/plans';
export const plan: Theirs = ${plan};
export const same: PlanSheets = plan;
export const place: DrawBuilding['camera'] = { of: 'b', sheet: 's', x: 1, y: 2 };`,
    });
    expect(typecheck(app("{ sheets: [{ id: 's', name: 'Roof', picture: { id: 'p' } }] }"))).toEqual([]);
    expect(typecheck(app('{ floors: [] }')).join()).toContain('floors');
  });

  it('gives the same module as a document that only says x-tarol-type, from an older server', () => {
    const texts = (marked: boolean): string =>
      generate(
        doc(
          Object.fromEntries(
            [
              ['FormattedText', 'FormattedText'],
              ['TextPart', 'Part'],
              ['TextRun', 'Run'],
            ].map(([type = '', name = '']) => [
              type,
              marked ? from(type, name, richtext) : { type: 'object', 'x-tarol-type': type },
            ]),
          ),
        ),
      );
    expect(texts(true)).toBe(texts(false));
    expect(texts(false)).toContain('Part as TextPart');
  });

  it.each([
    ['name', "x } from 'y'; PWN; //"],
    ['name', 'a-b'],
    ['name', 'default'],
    ['name', ''],
    ['name', 7],
    ['from', "a'; PWN; //"],
    ['from', 'a\n'],
    ['from', './mine'],
    ['from', '../mine'],
    ['from', '@clorat/../mine'],
    ['from', '/mine'],
    ['from', 'https://example.org/a.js'],
    ['from', 'node:fs'],
    ['from', '@clorat'],
    ['from', 'a//b'],
    ['from', ''],
    ['from', null],
  ])('refuses what is no %s: %j', (member, value) => {
    const wrong = { ...schemas['PlanSheets'], 'x-tarol-import': { name: 'A', from: 'b', [member]: value } } as Schema;
    expect(() => generate(doc({ 'Plan/Sheets': wrong }))).toThrow(
      `#/components/schemas/Plan~1Sheets/x-tarol-import/${member}: `,
    );
  });

  it('refuses a mark that is none', () => {
    const wrong = { type: 'object', 'x-tarol-import': null } as unknown as Schema;
    expect(() => generate(doc({ Plan: wrong }))).toThrow('#/components/schemas/Plan/x-tarol-import/name: ');
  });
});
