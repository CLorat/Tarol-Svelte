import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { generate, type OpenApiDocument } from '../src/generate.js';

// The document is data: whatever it holds, the generated module has the statements the generator wrote and no others.
// Every payload tries to leave one kind of place (a comment, a template, a string, a pattern) and to run `PWN`.

const view = { '200': { content: { 'application/json': { schema: { $ref: '#/components/schemas/Card' } } } } };

/** One document with every construct the generator writes text of. */
const document = {
  openapi: '3.1.1',
  paths: {
    '/plain/{x}': { get: { summary: 'Plain.' } },
    '/cards/{card}': {
      get: {
        operationId: 'CardView',
        summary: 'A card.',
        'x-tarol-kind': 'view',
        'x-tarol-errors': ['Card.Gone'],
        parameters: [
          {
            name: 'card',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
            'x-tarol-id': 'Card',
          },
          { name: 'limit', in: 'query', description: 'How many.', schema: { type: 'integer', maximum: '200' } },
        ],
        responses: view,
      },
      put: {
        operationId: 'ChangeCard',
        description: 'Changes it.',
        'x-tarol-kind': 'change',
        parameters: [{ name: 'card', in: 'path', schema: { type: 'integer' } }],
        requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Card' } } } },
        responses: { '204': {} },
      },
      delete: {
        operationId: 'DropCard',
        'x-tarol-kind': 'admin',
        parameters: [
          { name: 'card', in: 'path', schema: { type: 'string' } },
          { name: 'tenant', in: 'query', schema: { type: 'string' } },
          { name: 'tags', in: 'query', schema: { type: 'array', items: { type: 'string', enum: ['a'] } } },
        ],
        responses: { '204': {} },
      },
    },
    '/cards': {
      get: {
        operationId: 'Cards',
        'x-tarol-kind': 'list',
        parameters: [
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['Name'] } },
          { name: 'facets', in: 'query', schema: { type: 'array', items: { type: 'string', enum: ['state'] } } },
        ],
        responses: {
          '200': {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    items: { type: 'array', items: { $ref: '#/components/schemas/Card' } },
                    facets: { type: 'object', properties: { state: { type: 'integer' } } },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        operationId: 'AddCard',
        'x-tarol-kind': 'creation',
        'x-tarol-files': [{ name: 'photo', types: ['image/png'], maxBytes: 9 }],
        requestBody: {
          content: {
            'multipart/form-data': {
              schema: { type: 'object', properties: { input: { $ref: '#/components/schemas/Card' } } },
            },
          },
        },
        responses: {
          '201': {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { id: { type: 'string', format: 'uuid', 'x-tarol-id': 'Card' } },
                },
              },
            },
          },
        },
      },
    },
    '/photo/{card}': {
      get: {
        operationId: 'CardPhoto',
        'x-tarol-kind': 'file',
        parameters: [{ name: 'card', in: 'path', schema: { type: 'string' } }],
        responses: { '200': {} },
      },
    },
    '/run/{card}': {
      post: {
        operationId: 'PrintCard',
        'x-tarol-kind': 'operation',
        parameters: [
          { name: 'card', in: 'path', schema: { type: 'string' } },
          { name: 'copies', in: 'query', schema: { type: 'integer' } },
        ],
        responses: view,
      },
    },
  },
  components: {
    schemas: {
      Card: {
        type: 'object',
        description: 'The card.',
        required: ['name'],
        properties: {
          name: {
            type: 'string',
            description: 'Its name.',
            'x-tarol-rules': [{ rule: 'Pattern', code: 'Name', pattern: '^a$' }],
          },
          state: { $ref: '#/components/schemas/State' },
          nested: { type: 'object', properties: { zip: { type: 'string', pattern: '^b$' } } },
          map: { type: 'object', additionalProperties: { type: 'string', enum: ['x'] } },
          owner: { type: 'string', format: 'uuid', 'x-tarol-id': 'Owner' },
        },
      },
      State: { type: 'string', enum: ['Open'] },
      Plan: { type: 'object', 'x-tarol-import': { name: 'PlanSheets', from: '@clorat/tarol-components/plans' } },
    },
  },
  'x-tarol-types': ['State'],
  'x-tarol-constants': { MaxCards: 3, Prefix: 'p' },
  'x-tarol-topics': {
    'app.card-added': { version: 1, stream: 'Card', schema: { $ref: '#/components/schemas/Card' }, subscribe: true },
    'app.watching': { keyed: true, presence: 'app.card-added' },
  },
};

const payloads = [
  '*/PWN;/*',
  '\nPWN;//',
  '\rPWN;//',
  '\u2028PWN;//',
  '\u2029PWN;//',
  '`+PWN+`',
  '`,b:PWN,c:`',
  '${PWN}',
  '{PWN}',
  "'+PWN+'",
  '"+PWN+"',
  '\\',
  '\\`+PWN+`',
  '=PWN',
  ':q=PWN',
  ' {} PWN; type X = ',
  "'>;PWN;//",
  // the texts the generator itself once looked for to insert lines
  ' const enc = encodeURIComponent;PWN;//',
  " from '@clorat/tarol-client';PWN;//",
  " import type { %IMPORTS% } from '@clorat/tarol-client';PWN;//",
  "$'$`$&PWN",
];

/** Every document that differs from the ordinary one in one string (a value, or a member's name) or number. */
function* hostile(value: unknown, payload: string, at = ''): Generator<{ at: string; value: unknown }> {
  if (typeof value === 'string') {
    yield { at, value: value + payload };
    yield { at: `${at} (alone)`, value: payload };
  } else if (typeof value === 'number' || typeof value === 'boolean') {
    yield { at, value: payload };
    yield { at: `${at} (a list)`, value: [payload] };
  } else if (Array.isArray(value)) {
    for (const [i, x] of value.entries())
      for (const h of hostile(x, payload, `${at}/${String(i)}`))
        yield { at: h.at, value: value.map((y: unknown, j) => (j === i ? h.value : y)) };
  } else if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value);
    for (const [i, [k, x]] of entries.entries()) {
      const put = (entry: [string, unknown]) => Object.fromEntries(entries.map((e, j) => (j === i ? entry : e)));
      yield { at: `${at}/${k} (name)`, value: put([k + payload, x]) };
      for (const h of hostile(x, payload, `${at}/${k}`)) yield { at: h.at, value: put([k, h.value]) };
    }
  }
}

/** What is wrong with a module: a syntax error, `PWN` as code, a statement that is not a declaration. */
function problems(code: string): string[] {
  const file = ts.createSourceFile('api.ts', code, ts.ScriptTarget.ES2022, false, ts.ScriptKind.TS);
  const found = (
    file as unknown as { readonly parseDiagnostics: readonly ts.DiagnosticWithLocation[] }
  ).parseDiagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' '));
  for (const s of file.statements)
    if (
      // the types of a package (x-tarol-import) are imported and exported again: never a module that only runs, or another's export
      !(ts.isImportDeclaration(s) && s.importClause) &&
      !(ts.isExportDeclaration(s) && !s.moduleSpecifier) &&
      !ts.isInterfaceDeclaration(s) &&
      !ts.isTypeAliasDeclaration(s) &&
      !ts.isFunctionDeclaration(s) &&
      !ts.isVariableStatement(s)
    )
      found.push(`statement ${ts.SyntaxKind[s.kind]}`);
  const visit = (n: ts.Node): void => {
    if (ts.isIdentifier(n) && n.text === 'PWN') found.push('PWN is code');
    ts.forEachChild(n, visit);
  };
  visit(file);
  return found;
}

describe('a hostile document', () => {
  it('the ordinary document has every section, so the checks below reach them', () => {
    const code = generate(document);
    expect(problems(code)).toEqual([]);
    for (const text of [
      '// Not Tarol entries',
      'const qs =',
      'export const MaxCards',
      'export const topics',
      'export const limits',
      'export type CardId',
      'operations: {',
      'files: {',
      'CardsFacets',
      "import type { PlanSheets as Plan } from '@clorat/tarol-components/plans';",
    ])
      expect(code).toContain(text);
  });

  it.each(payloads.map((p) => [JSON.stringify(p), p]))(
    'is refused or gives an inert module: %s',
    { timeout: 60_000 },
    (_, payload) => {
      const failures: string[] = [];
      let generated = 0;
      for (const h of hostile(document, payload)) {
        let code: string;
        try {
          code = generate(h.value as OpenApiDocument, { source: `openapi.json${payload}` });
        } catch {
          continue;
        }
        generated++;
        const found = problems(code);
        if (found.length) failures.push(`${h.at}: ${[...new Set(found)].join(', ')}`);
      }
      expect(failures).toEqual([]);
      expect(generated).toBeGreaterThan(50);
    },
  );
});

describe('unusual but valid names', () => {
  const get = (operationId: string) => ({ get: { operationId, 'x-tarol-kind': 'view', responses: view } });
  const schemas = document.components.schemas;

  it('a path keeps its characters: the template literal has the value of the path', () => {
    const path = '/a`b\\c${d/$e';
    const code = generate({ openapi: '3.1.1', paths: { [path]: get('A') }, components: { schemas } });
    const template = /path: (`.*`) }\),/.exec(code)?.[1] ?? '';
    expect(template).toBe('`/a\\`b\\\\c\\${d/$e`');
    const literal = ts.createSourceFile('t.ts', template, ts.ScriptTarget.ES2022).statements[0];
    expect(literal && ts.isExpressionStatement(literal) && ts.isNoSubstitutionTemplateLiteral(literal.expression)).toBe(
      true,
    );
    expect((literal as ts.ExpressionStatement & { expression: ts.NoSubstitutionTemplateLiteral }).expression.text).toBe(
      path,
    );
  });

  it('a C# name that ends in a letter outside ASCII is still a name', () => {
    const code = generate({
      openapi: '3.1.1',
      paths: { '/menu': get('Menü') },
      components: { schemas: { ...schemas, Café: { type: 'string' } } },
    });
    expect(problems(code)).toEqual([]);
    expect(code).toContain('export type Café = string;');
    expect(code).toContain('  menü: ()');
  });

  it('names the place of a text that gives no identifier', () => {
    const make = (d: object) => () => generate({ openapi: '3.1.1', ...d });
    expect(make({ paths: { '/x': get('A-') } })).toThrow('#/paths/~1x/get/operationId: "A-" gives no identifier');
    expect(make({ components: { schemas: { 'A<B>': { type: 'string' } } } })).toThrow(
      '#/components/schemas/A<B>: "A<B>" gives no identifier',
    );
    expect(make({ paths: { '/x/{id}': get('A') } })).toThrow('{id} in the path is not a path parameter');
  });
});
