/**
 * The OpenAPI subset the generator reads: what Tarol-Net's `AddTarolEndpoints()` emits (OpenAPI 3.1/3.2, JSON Schema
 * 2020-12 types) with its `x-tarol-*` extensions: `x-tarol-kind`, `x-tarol-errors`, `x-tarol-id`, `x-tarol-rules`,
 * `x-tarol-email`, and the `TarolProblem` schema of every problem answer.
 */
export interface OpenApiDocument {
  /** The OpenAPI version; 3.1 or later. */
  readonly openapi: string;
  /** Path → method → operation. */
  readonly paths?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  /** The reusable schemas. */
  readonly components?: { readonly schemas?: Readonly<Record<string, Schema>> };
  /** The UI push topics (Tarol-Net BC-25): topic name → its contract version, stream, payload schema and rules. */
  readonly 'x-tarol-topics'?: Readonly<Record<string, TopicDescription>>;
  /**
   * Names of `components.schemas` entries the app needs although no operation references them (an enum a domain
   * function returns); every schema is exported, this list makes the backend's intent checkable (Tarol-Net round 2).
   */
  readonly 'x-tarol-types'?: readonly string[];
  /** Backend constants: PascalCase name → JSON literal (string, number, boolean or a list of them) (Tarol-Net round 2). */
  readonly 'x-tarol-constants'?: Readonly<Record<string, ConstantValue>>;
}

/** The value of one `x-tarol-constants` entry. */
export type ConstantValue = string | number | boolean | readonly (string | number | boolean)[];

/** One topic of `x-tarol-topics`. */
export interface TopicDescription {
  /** The contract version the backend publishes. */
  readonly version?: number;
  /** The aggregate type whose id is the messages' `subject`. */
  readonly stream?: string;
  /** The payload's schema (usually a `$ref` to the contract record). */
  readonly schema?: Schema;
  /** Whether a rule lets someone subscribe. */
  readonly subscribe?: boolean;
  /** Whether a rule lets someone publish. */
  readonly publish?: boolean;
  /** Clients subscribe per key (Tarol-Net `AddUiEvents`, `Keyed<T>`): `subscribe(topic, key, handler)`, `live(t, { key })`. */
  readonly keyed?: boolean;
  /** For a presence topic (Tarol-Net `Presence(name, of)`): the keyed topic whose subscribers it lists, per key. */
  readonly presence?: string;
}

/** One operation of the document. */
export interface Operation {
  /** The operation name (Tarol: the C# type name); becomes the generated function name. */
  readonly operationId?: string;
  /** Short text, used as the generated doc comment. */
  readonly summary?: string;
  /** Long text, used as the doc comment when there is no summary. */
  readonly description?: string;
  /** Path, query and header parameters. */
  readonly parameters?: readonly Parameter[];
  /** The JSON body of a change. */
  readonly requestBody?: { readonly content?: Readonly<Record<string, { readonly schema?: Schema }>> };
  /** Status → content; the success schemas type the results. */
  readonly responses?: Readonly<
    Record<string, { readonly content?: Readonly<Record<string, { readonly schema?: Schema }>> }>
  >;
  /**
   * The entry's kind: `creation`, `change`, `view`, `row` (one projection row, Tarol-Net TN-54), `list`, `search`, `admin`,
   * `me`, `file` (a file view, Tarol-Net step FI-B) or `operation` (Tarol-Net `IOperation`, neither a change nor a read of
   * stored data). Required.
   */
  readonly 'x-tarol-kind'?: string;
  /** The codes the operation can answer with, where the backend knows them statically. */
  readonly 'x-tarol-errors'?: readonly string[];
  /** The files a change takes (Tarol-Net step FI-B): its body is `multipart/form-data` with an `input` part. */
  readonly 'x-tarol-files'?: readonly FileDescription[];
}

/** One file of a change (`x-tarol-files`): the part named by the member's JSON name. */
export interface FileDescription {
  /** The part's name: the member's JSON name (`photo`). */
  readonly name: string;
  /** The content types the backend takes (`image/jpeg`); it sniffs the content, the part's type is a hint. */
  readonly types: readonly string[];
  /** The largest file in bytes. */
  readonly maxBytes: number;
  /** The member is a `FileRef?`: the part may be left out. */
  readonly optional?: boolean;
}

/** A path, query or header parameter. */
export interface Parameter {
  /** The parameter name. */
  readonly name: string;
  /** `path`, `query` or `header`. */
  readonly in: string;
  /** Whether it must be present. */
  readonly required?: boolean;
  /** Long text, used as the doc comment when there is no summary. */
  readonly description?: string;
  /** Its JSON Schema. */
  readonly schema?: Schema;
  /** The aggregate of an `Id<T>` route value (Tarol puts it on the parameter, next to its schema). */
  readonly 'x-tarol-id'?: string;
}

/** The JSON Schema subset used by the backend. */
export interface Schema {
  /** A reference to `#/components/schemas/<name>`. */
  readonly $ref?: string;
  /** The JSON type, or several (JSON Schema 2020-12). */
  readonly type?: string | readonly string[];
  /** `uuid`, `date-time`, `email`, `int64` … */
  readonly format?: string;
  /** The allowed values. */
  readonly enum?: readonly (string | number | boolean | null)[];
  /** The members of an object. */
  readonly properties?: Readonly<Record<string, Schema>>;
  /** The members that must be present (each gets rule `Required`). */
  readonly required?: readonly string[];
  /** The element schema of an array. */
  readonly items?: Schema;
  /** The value schema of a map. */
  readonly additionalProperties?: Schema | boolean;
  /** Alternatives (a union). */
  readonly oneOf?: readonly Schema[];
  /** Alternatives (a union). */
  readonly anyOf?: readonly Schema[];
  /** Parts (an intersection). */
  readonly allOf?: readonly Schema[];
  /** OpenAPI 3.0 style nullability. */
  readonly nullable?: boolean;
  /** Long text, used as the doc comment when there is no summary. */
  readonly description?: string;
  /** Rule `Length` (or `NotEmpty` when 1 without a maximum). */
  readonly minLength?: number;
  /** Rule `Length`. */
  readonly maxLength?: number;
  /** Rule `Range` (Tarol writes it as a string). */
  readonly minimum?: number | string;
  /** Rule `Range` (Tarol writes it as a string). */
  readonly maximum?: number | string;
  /** Rule `Scale`: the step of a number (`0.01` for a backend `[Scale(2)]`, Tarol-Net TN-53). */
  readonly multipleOf?: number;
  /** Rule `Count`. */
  readonly minItems?: number;
  /** Rule `Count`. */
  readonly maxItems?: number;
  /** Rule `Pattern`, when it is an ECMAScript pattern. */
  readonly pattern?: string;
  /** The aggregate an `Id<T>` belongs to, e.g. `Auction`. */
  readonly 'x-tarol-id'?: string;
  /** The .NET type, where a package of Tarol has it: `FormattedText`, `TextPart` and `TextRun` of `Tarol.RichText` (S-28). */
  readonly 'x-tarol-type'?: string;
  /** The type's name in an npm package, and the package or one of its entry points: it is taken from there, not written. */
  readonly 'x-tarol-import'?: { readonly name: string; readonly from: string };
  /** The backend's rules with their codes. */
  readonly 'x-tarol-rules'?: readonly GeneratedRule[];
  /** The exact semantics of the backend's e-mail check, in words (it must be the one `isEmail` implements). */
  readonly 'x-tarol-email'?: string;
}

/** A rule as written into the generated file (the shape of `Rule` in `@clorat/tarol-svelte`). */
export interface GeneratedRule {
  /** The rule kind (`Required`, `NotEmpty`, `Range`, `Length`, `Pattern`, `Email`, `Count`, `Scale`). */
  readonly rule: string;
  /** The backend error code. */
  readonly code: string;
  /** Lower bound. */
  readonly min?: number;
  /** Upper bound. */
  readonly max?: number;
  /** Rule `Pattern`, when it is an ECMAScript pattern. */
  readonly pattern?: string;
  /** Extra regular-expression flags. */
  readonly flags?: string;
  /** Rule `Scale`: the value is a multiple of it. */
  readonly step?: number;
}

/** Settings of {@link generate}. */
export interface GenerateOptions {
  /** Where the document came from, written into the header comment. */
  readonly source?: string;
  /**
   * An operation without `x-tarol-kind` is not a Tarol entry (an app's plain endpoint, e.g. an anonymous sign-up): by
   * default it is skipped, reported here and named in the header comment; with `strict` it is a `GenerateError`.
   */
  readonly strict?: boolean;
  /** Receives each skipped operation (`#/paths/…/post: …`); the CLI writes them to stderr. */
  readonly onWarning?: (message: string) => void;
}

/** A construct the generator cannot translate exactly; generation stops instead of emitting `any` or `unknown`. */
export class GenerateError extends Error {
  /** The JSON pointer of the construct, e.g. `#/components/schemas/Order/properties/lines`. */
  readonly pointer: string;
  constructor(pointer: string, message: string) {
    super(`${pointer}: ${message}`);
    this.name = 'GenerateError';
    this.pointer = pointer;
  }
}

type Kind = 'creation' | 'change' | 'view' | 'row' | 'list' | 'search' | 'admin' | 'me' | 'file' | 'operation';

/** The e-mail check `@clorat/tarol-svelte`'s `isEmail` implements (Tarol.Validations `Rules.Email`), as the backend states it. */
export const emailRule =
  'one @ with 1 to 64 characters before it; a domain of at most 253 characters that contains a dot, does not start or end with one and has no empty label; no white space; at most 254 characters';

/** The rule kinds `@clorat/tarol-svelte`'s `check` knows; another one cannot be checked in the browser. */
const knownRules = new Set(['Required', 'NotEmpty', 'Range', 'Length', 'Pattern', 'Email', 'Count', 'Scale']);

/** The codes of a refused file (Tarol-Net `FileErrors`) the client checks before sending. */
const fileCodes = { tooLarge: 'File.TooLarge', empty: 'File.Empty', type: 'File.TypeNotAllowed' } as const;

/** The schema of every problem answer: the client reads it as its `Violation`, so no type is generated for it. */
const problemSchema = 'TarolProblem';

/** What the types of a formatted text are called in their package, for a document that has no `x-tarol-import` yet. */
const richtext = '@clorat/tarol-richtext';
const olderTypes: ReadonlyMap<string, string> = new Map([
  ['FormattedText', 'FormattedText'],
  ['TextPart', 'Part'],
  ['TextRun', 'Run'],
]);
/** The types that a form has a field of its own for, by where they come from and their name there. */
const ownFields: ReadonlyMap<string, string> = new Map([
  [`${richtext} FormattedText`, 'formatted'],
  ['@clorat/tarol-components/plans PlanSheets', 'plan'],
  ['@clorat/tarol-components/plans PlaceOnPlan', 'place'],
]);
/** An npm package, or an entry point of one. */
const packageEntry = /^(?:@[a-z\d][\w.-]*\/)?[a-z\d][\w.-]*(?:\/[a-z\d][\w.-]*)*$/i;

/** Where a schema's type comes from, or nothing when the document describes it. Both texts become source, so they are checked. */
function importOf(s: Schema, pointer: string): { readonly name: string; readonly from: string } | undefined {
  const given: unknown = s['x-tarol-import'];
  if (given === undefined) {
    const name = olderTypes.get(s['x-tarol-type'] ?? '');
    return name === undefined ? undefined : { name, from: richtext };
  }
  const { name, from } = (given ?? {}) as Readonly<Record<string, unknown>>;
  if (typeof name !== 'string' || !unicodeIdent.test(name) || reserved.has(name))
    throw new GenerateError(`${pointer}/x-tarol-import/name`, `${JSON.stringify(name)} is no identifier`);
  if (typeof from !== 'string' || !packageEntry.test(from))
    throw new GenerateError(`${pointer}/x-tarol-import/from`, `${JSON.stringify(from)} is no package or entry point`);
  return { name, from };
}

interface Op {
  readonly name: string;
  readonly type: string;
  readonly method: string;
  readonly path: string;
  readonly kind: Kind;
  /**
   * A read (`client.read`): views, lists, search, `me`, the admin entry's GETs, and an operation read with GET that answers
   * JSON; every other operation runs (`client.run`), everything else is a change.
   */
  readonly read: boolean;
  /** The codes of `x-tarol-errors`, or none. */
  readonly errors: readonly string[];
  readonly op: Operation;
  readonly pointer: string;
}

const methods = ['get', 'post', 'put', 'patch', 'delete'] as const;
/** The pattern ASP.NET's OpenAPI writes for a `TimeSpan` (`[-][d.]hh:mm:ss[.fffffff]`), which has no `format`. */
const timeSpanPattern = '^-?(\\d+\\.)?\\d{2}:\\d{2}:\\d{2}(\\.\\d{1,7})?$';
const ident = /^[A-Za-z_$][\w$]*$/;
/** An identifier as TypeScript reads it: a C# name may end in a letter outside ASCII. */
const unicodeIdent = /^[\p{ID_Start}_$][\p{ID_Continue}$]*$/u;
const pascal = (s: string): string =>
  s.replace(/(^|[^A-Za-z0-9]+)([A-Za-z0-9])/g, (_, __, c: string) => c.toUpperCase());
const camel = (s: string): string => {
  const p = pascal(s);
  return p.charAt(0).toLowerCase() + p.slice(1);
};
const key = (name: string): string => (ident.test(name) ? name : JSON.stringify(name));
// words a binding may not be in a module (strict mode): a path value named `interface`, `package` or `default` is bound
// to `interface_` and so on; its property keeps the backend's name
const reserved = new Set(
  (
    'await break case catch class const continue debugger default delete do else enum export extends false finally for ' +
    'function if implements import in instanceof interface let new null package private protected public return static ' +
    'super switch this throw true try typeof var void while with yield arguments eval'
  ).split(' '),
);
/** The local name a path or query value is bound to. */
const local = (name: string): string => (reserved.has(name) ? `${name}_` : name);
/** `name` in a destructuring pattern or an object literal, bound to its local name. */
const bind = (name: string): string => (local(name) === name ? name : `${name}: ${local(name)}`);
const pointerPart = (s: string): string => s.replace(/~/g, '~0').replace(/\//g, '~1');

// Every text of the document is escaped for the place it is written to: `doc`/`inBlock` in a block comment, `inLine` in a
// line comment, `template` in a template literal, `JSON.stringify` (or `key`) as a value or a member; a text that becomes
// a name of the module goes through `identifier` (or `ident`), which refuses what is none.

/** Text inside a block comment. */
const inBlock = (text: string): string => text.replace(/\*\//g, '*\\/');
/** Text inside a line comment: every character that ends a line in JavaScript is a space. */
const inLine = (text: string): string => text.replace(/[\r\n\u2028\u2029]+/g, ' ');
/** Literal text of a template literal. */
const template = (text: string): string =>
  text
    .replace(/[`\\]|\$(?=\{)/g, '\\$&')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
/** `name` when it is an identifier; `from` is the document's text it was made of. */
function identifier(name: string, from: string, pointer: string): string {
  if (!unicodeIdent.test(name)) throw new GenerateError(pointer, `${JSON.stringify(from)} gives no identifier`);
  return name;
}

function doc(text: string | undefined, indent = ''): string {
  if (!text) return '';
  const lines = inBlock(text.trim()).split('\n');
  return lines.length === 1
    ? `${indent}/** ${lines[0] ?? ''} */\n`
    : `${indent}/**\n${lines.map((l) => `${indent} * ${l}`).join('\n')}\n${indent} */\n`;
}

function types(s: Schema): string[] {
  return s.type === undefined ? [] : typeof s.type === 'string' ? [s.type] : [...s.type];
}

/**
 * Generates one TypeScript module from an OpenAPI document of a Tarol backend: the schema types, request builders
 * (`requests`, for the Svelte runes), typed calls (`tarol(client)`), and the validation rules (`rules`).
 */
export function generate(document: OpenApiDocument, options: GenerateOptions = {}): string {
  if (!/^3\.[1-9]/.test(document.openapi))
    throw new GenerateError('#/openapi', `OpenAPI ${document.openapi} is not supported (3.1 or later)`);
  const schemas = document.components?.schemas ?? {};
  const ids = new Set<string>();

  const ref = (r: string, pointer: string): string => {
    const m = /^#\/components\/schemas\/(.+)$/.exec(r);
    if (!m?.[1] || !(m[1] in schemas)) throw new GenerateError(pointer, `unresolved $ref ${r}`);
    return typeName(m[1]);
  };
  const typeName = (schema: string): string =>
    identifier(pascal(schema), schema, `#/components/schemas/${pointerPart(schema)}`);

  /** The TypeScript type of a schema; every construct is either translated exactly or an error. */
  const ts = (s: Schema, pointer: string): string => {
    if (s.$ref) return ref(s.$ref, pointer);
    if (s.oneOf ?? s.anyOf) {
      // `T?` and `Option<T>` of a reference, an enum or a record: `oneOf: [{type: "null"}, T]` (TS-9); null goes last
      const parts = (s.oneOf ?? s.anyOf ?? []).map((x, i) =>
        ts(x, `${pointer}/${s.oneOf ? 'oneOf' : 'anyOf'}/${String(i)}`),
      );
      const others = parts.filter((x) => x !== 'null');
      return [...others, ...(others.length < parts.length ? ['null'] : [])].join(' | ');
    }
    if (s.allOf) return s.allOf.map((x, i) => wrap(ts(x, `${pointer}/allOf/${String(i)}`))).join(' & ');
    const t = types(s);
    const nullable = s.nullable === true || t.includes('null');
    if (s.enum) {
      const values = s.enum.map((v) => JSON.stringify(v));
      return nullable && !s.enum.includes(null) ? `${values.join(' | ')} | null` : values.join(' | ');
    }
    const rest = t.filter((x) => x !== 'null');
    if (rest.length === 0 && t.includes('null')) return 'null';
    let out: string;
    // ASP.NET's Web defaults read numbers from strings too and say so as ["number","string"] + pattern; the backend
    // always writes numbers, and the client always sends numbers.
    if (rest.length === 2 && rest.includes('string') && (rest.includes('number') || rest.includes('integer')))
      out = 'number';
    else if (rest.length > 1) throw new GenerateError(pointer, `type ${JSON.stringify(s.type)} is not supported`);
    else
      switch (rest[0]) {
        case 'string':
          if (s.format === 'uuid' && s['x-tarol-id']) {
            const id = s['x-tarol-id'];
            out = `${identifier(pascal(id), id, `${pointer}/x-tarol-id`)}Id`;
            ids.add(id);
          } else out = 'string';
          break;
        case 'number':
        case 'integer':
          out = 'number';
          break;
        case 'boolean':
          out = 'boolean';
          break;
        case 'array':
          if (!s.items) throw new GenerateError(pointer, 'array without items');
          out = `${wrap(ts(s.items, `${pointer}/items`))}[]`;
          break;
        case 'object':
        case undefined:
          if (s.properties) out = objectType(s, pointer, '');
          else if (typeof s.additionalProperties === 'object' && Object.keys(s.additionalProperties).length > 0)
            out = `Record<string, ${ts(s.additionalProperties, `${pointer}/additionalProperties`)}>`;
          // a map whose values may be any JSON: the document names no members and no type for them
          else if (rest[0] === 'object') out = 'Record<string, unknown>';
          else throw new GenerateError(pointer, 'a schema without a type');
          break;
        default:
          throw new GenerateError(pointer, `type ${rest[0]} is not supported`);
      }
    return nullable ? `${out} | null` : out;
  };

  const wrap = (t: string): string => (/[|&]/.test(t) ? `(${t})` : t);

  const objectType = (s: Schema, pointer: string, indent: string): string => {
    const required = new Set(s.required ?? []);
    const props = Object.entries(s.properties ?? {});
    if (props.length === 0) return 'object';
    const lines = props.map(
      ([name, p]) =>
        `${doc(p.description, `${indent}  `)}${indent}  ${key(name)}${required.has(name) ? '' : '?'}: ${ts(p, `${pointer}/properties/${pointerPart(name)}`)};`,
    );
    return `{\n${lines.join('\n')}\n${indent}}`;
  };

  // operations
  const ops: Op[] = [];
  const skipped: string[] = [];
  for (const [path, item] of Object.entries(document.paths ?? {})) {
    for (const method of methods) {
      const op = item[method] as Operation | undefined;
      if (!op) continue;
      const pointer = `#/paths/${pointerPart(path)}/${method}`;
      if (path.startsWith('/webhooks/')) continue; // server to server, not a client interface
      if (op['x-tarol-kind'] === undefined && options.strict !== true) {
        // not a Tarol entry (TS-3): the app calls it with its own code
        skipped.push(`${method.toUpperCase()} ${path}`);
        options.onWarning?.(`${pointer}: skipped, no x-tarol-kind (not a Tarol entry)`);
        continue;
      }
      if (!op.operationId)
        throw new GenerateError(pointer, 'operationId is required (Tarol names it after the C# type)');
      const kind = kindOf(op, pointer);
      if (op['x-tarol-files'] !== undefined && kind !== 'creation' && kind !== 'change')
        throw new GenerateError(`${pointer}/x-tarol-files`, 'files on a read');
      const errors = op['x-tarol-errors'] ?? [];
      if (!Array.isArray(errors) || errors.some((e) => typeof e !== 'string'))
        throw new GenerateError(`${pointer}/x-tarol-errors`, 'not a list of codes');
      identifier(pascal(op.operationId), op.operationId, `${pointer}/operationId`);
      ops.push({
        name: camel(op.operationId),
        type: pascal(op.operationId),
        method: method.toUpperCase(),
        path,
        kind,
        read:
          kind === 'file' ||
          kind === 'view' ||
          kind === 'row' ||
          kind === 'list' ||
          kind === 'search' ||
          kind === 'me' ||
          (kind === 'admin' && method === 'get') ||
          (kind === 'operation' && method === 'get' && !answersFile(op)),
        errors,
        op,
        pointer,
      });
    }
  }
  ops.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const header = [
    `// Generated by @clorat/tarol-codegen${options.source ? ` from ${inLine(options.source)}` : ''}. Do not edit: regenerate.`,
    ...(skipped.length
      ? [`// Not Tarol entries (no x-tarol-kind), not generated: ${inLine(skipped.join(', '))}.`]
      : []),
  ];
  // after the imports, and before the lines that depend on what the operations use (the id types, `enc` and `qs`)
  const intro = [
    '',
    '/** A read for `query(...)` / `list(...)` of `@clorat/tarol-svelte`, or for `client.read`. */',
    'export interface ReadRequest {',
    '  readonly path: string;',
    '  readonly query?: Readonly<Record<string, QueryValue>>;',
    '  /** The stream a view by id shows: its live topics skip messages of other streams. */',
    '  readonly subject?: string;',
    '  /** The aggregate type of `subject` (its `x-tarol-id`). */',
    '  readonly stream?: string;',
    '}',
    '',
  ];
  const out: string[] = [];

  // the extra types the backend wants exported (TS-10): every schema is, so only check that they exist
  const extraTypes: unknown = document['x-tarol-types'];
  if (extraTypes !== undefined) {
    if (!Array.isArray(extraTypes)) throw new GenerateError('#/x-tarol-types', 'not a list of schema names');
    for (const [i, n] of (extraTypes as unknown[]).entries())
      if (typeof n !== 'string' || !(n in schemas))
        throw new GenerateError(`#/x-tarol-types/${String(i)}`, `${String(n)} is not in components.schemas`);
  }
  // the backend's constants (TS-10): one exported literal each
  const constants = Object.entries((document['x-tarol-constants'] ?? {}) as Readonly<Record<string, unknown>>).sort(
    ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0),
  );
  if (constants.length) {
    const literal = (v: unknown): boolean =>
      typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v));
    const lines = constants.map(([name, v]) => {
      const pointer = `#/x-tarol-constants/${pointerPart(name)}`;
      if (!/^[A-Z][A-Za-z0-9]*$/.test(name)) throw new GenerateError(pointer, 'not a PascalCase identifier');
      if (!literal(v) && !(Array.isArray(v) && v.every(literal)))
        throw new GenerateError(pointer, 'not a string, number, boolean or a list of them');
      const text = Array.isArray(v) ? `[${v.map((x) => JSON.stringify(x)).join(', ')}]` : JSON.stringify(v);
      return `export const ${name} = ${text} as const;`;
    });
    out.push('/** Backend constants (x-tarol-constants). */', ...lines, '');
  }

  // a type that a package has is taken from there; the document says only which one it is (S-28). By package, in the order
  // of the document
  const taken = new Map<string, { readonly name: string; readonly theirs: string }[]>();
  // schema types (not the problem schema: the client maps problems to its Violation)
  for (const [name, s] of Object.entries(schemas)) {
    if (name === problemSchema) continue;
    const pointer = `#/components/schemas/${pointerPart(name)}`;
    const theirs = importOf(s, pointer);
    if (theirs) {
      taken.set(theirs.from, [...(taken.get(theirs.from) ?? []), { name: typeName(name), theirs: theirs.name }]);
      continue;
    }
    const t =
      s.properties || (types(s).includes('object') && !s.additionalProperties) ? objectType(s, pointer, '') : null;
    // `Option<Record>` is `type: ["null", "object"]` with the record's members: a type alias `{…} | null` (TS-9)
    const orNull = t !== null && (s.nullable === true || types(s).includes('null')) ? ' | null' : '';
    const decl =
      !t?.startsWith('{') || orNull
        ? `export type ${typeName(name)} = ${t ?? ts(s, pointer)}${orNull};`
        : `export interface ${typeName(name)} ${t}`;
    out.push(doc(s.description) + decl, '');
  }

  // per operation: parameters and input types
  const requests: string[] = [];
  const changes: string[] = [];
  const queries: string[] = [];
  const files: string[] = [];
  const operations: string[] = [];
  const rules: string[] = [];
  const errorLists: string[] = [];
  const limits: string[] = [];
  let usesQs = false;
  // a change with an array query value (the qs that repeats the key); without one the shorter qs keeps the admin budget
  let usesArrayQs = false;
  for (const o of ops) {
    // the operation's codes: a union for its results, and a list for checks (e.g. that a catalogue has every message)
    const code = o.errors.length ? `${o.type}Code` : '';
    if (code) {
      out.push(
        `/** The codes ${o.type} answers with, as the backend declares them (x-tarol-errors). */`,
        `export type ${code} = ${o.errors.map((e) => JSON.stringify(e)).join(' | ')};`,
        '',
      );
      errorLists.push(`  ${o.name}: [${o.errors.map((e) => JSON.stringify(e)).join(', ')}],`);
    }
    const codeArg = code ? `, ${code}` : '';
    const params = o.op.parameters ?? [];
    const pathParams = params.filter((p) => p.in === 'path');
    // offset is left out on purpose: keyset paging only (philosophy P1)
    const queryParams = params.filter((p) => p.in === 'query' && p.name !== 'offset');
    for (const p of pathParams) {
      if (!o.path.includes(`{${p.name}}`))
        throw new GenerateError(`${o.pointer}/parameters`, `path parameter ${p.name} is not in the path`);
      if (!ident.test(p.name))
        throw new GenerateError(`${o.pointer}/parameters`, `path parameter ${p.name} is not an identifier`);
    }
    // a read passes its query object on; the others bind each value to a name
    if (!o.read)
      for (const p of queryParams)
        if (typeof p.name !== 'string' || !unicodeIdent.test(p.name))
          throw new GenerateError(`${o.pointer}/parameters`, `query parameter ${p.name} is not an identifier`);
    const paramSchema = (p: Parameter): Schema => {
      const schema = p.schema ?? { type: 'string' };
      return p['x-tarol-id'] ? { ...schema, 'x-tarol-id': p['x-tarol-id'] } : schema;
    };
    /**
     * The type of a query value. An array (a set filter, `?tags=a&tags=b`, Tarol-Net N-19) is `readonly T[]` of scalars,
     * which `QueryValue` takes and the client sends as one key per element.
     */
    const queryTs = (p: Parameter): string => {
      const pointer = `${o.pointer}/parameters/${String(params.indexOf(p))}/schema`;
      const schema = p.schema ?? { type: 'string' };
      const t = types(schema);
      if (!t.includes('array') || t.filter((x) => x !== 'null').length !== 1 || schema.$ref) return ts(schema, pointer);
      if (!schema.items) throw new GenerateError(pointer, 'array without items');
      const itemType = ts(schema.items, `${pointer}/items`);
      // a named enum (`$ref` to components.schemas) is a scalar too; a reference to a reference is not
      const item = resolve(schema.items);
      const scalars = ['string', 'number', 'integer', 'boolean'];
      const scalar =
        !item.$ref &&
        !item.oneOf &&
        !item.anyOf &&
        !item.allOf &&
        item.nullable !== true &&
        !types(item).includes('null') &&
        (item.enum
          ? item.enum.every((v) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')
          : types(item).length > 0 && types(item).every((x) => scalars.includes(x)));
      if (!scalar)
        throw new GenerateError(`${pointer}/items`, 'a query array of other values than strings, numbers or booleans');
      const out = `readonly ${wrap(itemType)}[]`;
      return t.includes('null') || schema.nullable === true ? `${out} | null` : out;
    };
    const pathType = pathParams.length
      ? `{ ${pathParams.map((p) => `readonly ${key(p.name)}: ${ts(paramSchema(p), `${o.pointer}/parameters/${String(params.indexOf(p))}/schema`)}`).join('; ')} }`
      : '';
    const isString = (n: string): boolean => {
      const t = types(pathParams.find((p) => p.name === n)?.schema ?? { type: 'string' });
      return t.length === 1 && t[0] === 'string';
    };
    // split at the `{name}` parts: every second element is a name
    const url = `\`${o.path
      .split(/\{([^}]+)\}/)
      .map((part, i) => {
        if (i % 2 === 0) return template(part);
        if (!pathParams.some((p) => p.name === part))
          throw new GenerateError(o.pointer, `{${part}} in the path is not a path parameter`);
        return isString(part) ? `\${enc(${local(part)})}` : `\${enc(String(${local(part)}))}`;
      })
      .join('')}\``;
    const destructure = pathParams.length
      ? `{ ${pathParams.map((p) => bind(p.name)).join(', ')}${o.kind === 'change' || o.kind === 'creation' ? ', ...body' : ''} }`
      : '';
    const summary = doc(o.op.summary ?? o.op.description ?? `${o.method} ${o.path}`, '  ');

    const queryRequired = queryParams.some((p) => p.required === true);
    const queryType = `${o.type}Query`;
    if (o.kind === 'file') {
      // a file view (Tarol-Net FI-B): its content is no JSON; the client asks it for a signed link (FI-D) for <img src>
      if (queryParams.some((p) => p.name !== 'link'))
        throw new GenerateError(`${o.pointer}/parameters`, 'a file view with query values is not supported');
      const args = pathParams.length ? `${destructure}: ${pathType}` : '';
      requests.push(`${summary}  ${o.name}: (${args}): ReadRequest => ({ path: ${url} }),`);
      const callArgs = [pathParams.length ? `p: ${pathType}` : '', "options: Omit<ReadOptions, 'query'> = {}"]
        .filter(Boolean)
        .join(', ');
      files.push(
        `${doc(`${o.op.summary ?? o.op.description ?? `${o.method} ${o.path}`} A signed link to the file (\`<img src>\`).`, '      ')}      ${o.name}: (${callArgs}): Promise<Result<FileLink${codeArg}>> =>
        fileLink(client, requests.${o.name}(${pathParams.length ? 'p' : ''}).path, options)${code ? ` as Promise<Result<FileLink${codeArg}>>` : ''},`,
      );
      continue;
    }
    if (o.kind === 'operation' && !o.read) {
      // an operation (Tarol-Net N-47): no idempotency key, no revalidation; a file answer is a FileAnswer
      const body = bodySchema(o);
      if (body)
        for (const p of params)
          if (Object.keys(resolve(body).properties ?? {}).includes(p.name))
            throw new GenerateError(o.pointer, `parameter ${p.name} has the name of a body member`);
      const values = queryParams.map(
        (p) =>
          `readonly ${key(p.name)}${p.required === true ? '' : '?'}: ${queryTs(p)}${p.required === true ? '' : ' | undefined'}`,
      );
      const inputType = [
        pathType,
        values.length ? `{ ${values.join('; ')} }` : '',
        body ? ts(body, bodyPointer(o)) : '',
      ]
        .filter(Boolean)
        .join(' & ');
      const names = [...pathParams, ...queryParams].map((p) => bind(p.name));
      const input = names.length ? `{ ${names.join(', ')}${body ? ', ...body' : ''} }` : 'body';
      // nothing required: the input may be left out
      const optional = pathParams.length === 0 && !queryRequired && !body ? ' = {}' : '';
      const file = answersFile(o.op);
      const result = file ? 'FileAnswer' : o.op.responses?.['204'] ? 'undefined' : viewType(o);
      const typeArg = result === 'undefined' ? '' : `<${result}>`;
      if (inputType) out.push(`/** The input of ${o.type}. */`, `export type ${o.type}Input = ${inputType};`, '');
      const fields = [
        `method: '${o.method}'`,
        `path: ${url}`,
        queryParams.length ? `query: { ${queryParams.map((p) => bind(p.name)).join(', ')} }` : '',
        body ? 'body' : '',
        file ? 'file: true' : '',
      ].filter(Boolean);
      requests.push(
        `${summary}  ${o.name}: (${inputType ? `${input}: ${o.type}Input${optional}` : ''}): OperationRequest${typeArg} => ({ ${fields.join(', ')} }),`,
      );
      operations.push(
        `${doc(o.op.summary ?? o.op.description ?? `${o.method} ${o.path}`, '      ')}      ${o.name}: (${inputType ? `input${optional ? '?' : ''}: ${o.type}Input, ` : ''}options?: OperationOptions): Promise<Result<${result}${codeArg}>> =>\n        client.run${typeArg}(requests.${o.name}(${inputType ? 'input' : ''}), options)${code ? ` as Promise<Result<${result}${codeArg}>>` : ''},`,
      );
      const r = body ? rulesOf(resolve(body), `${o.pointer}/requestBody`, '', new Set()) : [];
      if (r.length) rules.push(`  ${o.name}: {\n${r.join('\n')}\n  },`);
      continue;
    }
    if (o.read) {
      if (queryParams.length)
        out.push(
          `/** The query-string parameters of ${o.type}. */`,
          // a type alias, not an interface: an object type alias is assignable to the client's Record of query values
          `export type ${queryType} = {\n${queryParams
            .map(
              (p) =>
                `${doc(p.description, '  ')}  readonly ${key(p.name)}${p.required === true ? '' : '?'}: ${queryTs(p)}${p.required === true ? '' : ' | undefined'};`,
            )
            .join('\n')}\n};`,
          '',
        );
      let facets = '';
      if (o.kind === 'list') {
        // a name for the row, also where the document writes it inline (GET /findings): `<Operation>Row` (Tarol Atlas 7)
        const row = rowType(o);
        if (row.name !== row.type) out.push(`/** A row of ${o.type}. */`, `export type ${row.name} = ${row.type};`, '');
        // the facet counts (Tarol-Net queries.md §28): `<Operation>Facets`, each value typed as its filter, for `Page<Row, F>`
        const counted = resolve(success(o) ?? {}).properties?.['facets'];
        if (counted) {
          facets = `${o.type}Facets`;
          if (Object.keys(schemas).some((k) => pascal(k) === facets))
            throw new GenerateError(o.pointer, `the facets type ${facets} has the name of a schema`);
          out.push(
            `/** The facet counts of ${o.type} (\`facets: [...]\`): per facet the values held, the most frequent first. */`,
            `export type ${facets} = ${ts(counted, `${o.pointer}/responses/200/content/application~1json/schema/properties/facets`)};`,
            '',
          );
        }
      }
      const result = o.kind === 'list' ? `Page<${o.type}Row${facets ? `, ${facets}` : ''}>` : viewType(o);
      const args = [
        pathParams.length ? `${destructure}: ${pathType}` : '',
        queryParams.length ? `query: ${queryType}${queryRequired ? '' : ' = {}'}` : '',
      ]
        .filter(Boolean)
        .join(', ');
      const q = queryParams.length ? ', query' : '';
      // a view of one aggregate by its id names that stream, so live messages of other streams skip it (SV-24)
      const aggregate = o.kind === 'view' && pathParams.length === 1 ? pathParams[0]?.['x-tarol-id'] : undefined;
      const id =
        aggregate && pathParams[0]
          ? `, subject: ${local(pathParams[0].name)}, stream: ${JSON.stringify(pascal(aggregate))}`
          : '';
      requests.push(`${summary}  ${o.name}: (${args}): ReadRequest => ({ path: ${url}${q}${id} }),`);
      // the bounds the backend publishes for its query values (Tarol-Net #164: the audit's target maxItems, limit 1 … 200)
      const bounds = queryParams.flatMap((p) => {
        const pointer = `${o.pointer}/parameters/${String(params.indexOf(p))}/schema`;
        const schema = resolve(p.schema ?? {});
        const number = (v: number | string | undefined, name: string): string => {
          const n = Number(v);
          if (!Number.isFinite(n)) throw new GenerateError(`${pointer}/${name}`, 'not a number');
          return `${name}: ${String(n)}`;
        };
        const parts = [
          schema.minItems === undefined ? '' : number(schema.minItems, 'minItems'),
          schema.maxItems === undefined ? '' : number(schema.maxItems, 'maxItems'),
          schema.minimum === undefined ? '' : number(schema.minimum, 'minimum'),
          schema.maximum === undefined ? '' : number(schema.maximum, 'maximum'),
        ].filter(Boolean);
        return parts.length ? [`${key(p.name)}: { ${parts.join(', ')} }`] : [];
      });
      if (bounds.length) limits.push(`  ${o.name}: { ${bounds.join(', ')} },`);
      const callArgs = [
        pathParams.length ? `p: ${pathType}` : '',
        queryParams.length ? `query${queryRequired ? '' : '?'}: ${queryType}` : '',
        // the rest of a read's settings (S-9): `readAfter` another client's position, `signal`
        "options: Omit<ReadOptions, 'query'> = {}",
      ]
        .filter(Boolean)
        .join(', ');
      const forward = [pathParams.length ? 'p' : '', queryParams.length ? 'query' : ''].filter(Boolean).join(', ');
      queries.push(
        `${doc(o.op.summary ?? o.op.description ?? `${o.method} ${o.path}`, '      ')}      ${o.name}: (${callArgs}): Promise<Result<${result}${codeArg}>> => {\n        const r = requests.${o.name}(${forward});\n        return client.read<${result}>(r.path, r.query ? { ...options, query: r.query } : options)${code ? ` as Promise<Result<${result}${codeArg}>>` : ''};\n      },`,
      );
    } else {
      const body = bodySchema(o);
      const bodyType = body ? ts(body, bodyPointer(o)) : '';
      if (body && pathParams.length) {
        const bodyProps = Object.keys(resolve(body).properties ?? {});
        for (const p of pathParams)
          if (bodyProps.includes(p.name))
            throw new GenerateError(o.pointer, `path parameter ${p.name} has the name of a body member`);
      }
      // the files of a change (Tarol-Net FI-B): a Blob per file member, sent as its own part of a multipart body
      const fileList = filesOf(o);
      const taken = new Set([
        ...params.map((p) => p.name),
        ...Object.keys(body ? (resolve(body).properties ?? {}) : {}),
      ]);
      for (const f of fileList)
        if (taken.has(f.name))
          throw new GenerateError(`${o.pointer}/x-tarol-files`, `the file ${f.name} has the name of another member`);
      const filesType = fileList.length
        ? `{ ${fileList.map((f) => `readonly ${key(f.name)}${f.optional ? '?: Blob | null | undefined' : ': Blob'}`).join('; ')} }`
        : '';
      const multipart = o.op['x-tarol-files'] !== undefined;
      // a change's query values (the admin entry's `tenant`) are part of its input, next to the path values
      const queryInput = queryParams.length
        ? `{ ${queryParams.map((p) => `readonly ${key(p.name)}${p.required === true ? '' : '?'}: ${queryTs(p)}${p.required === true ? '' : ' | undefined'}`).join('; ')} }`
        : '';
      if (queryParams.length && body)
        throw new GenerateError(o.pointer, 'a change with both a body and query values is not supported');
      const inputType = [pathType, queryInput, bodyType, filesType].filter(Boolean).join(' & ') || 'object';
      const names = [...pathParams, ...queryParams, ...fileList].map((p) => p.name);
      const input = names.length ? `{ ${names.map(bind).join(', ')}${body ? ', ...body' : ''} }` : body ? 'body' : '_';
      const bodyField =
        (body ? ', body' : '') +
        (multipart
          ? `, files: { ${fileList.map((f) => (ident.test(f.name) && local(f.name) === f.name ? f.name : `${key(f.name)}: ${local(f.name)}`)).join(', ')} }`
          : '');
      const queryField = queryParams.length ? `, query: { ${queryParams.map((p) => bind(p.name)).join(', ')} }` : '';
      const id = createdId(o);
      const created = id === 'string' ? 'Created' : `Created<${id}>`;
      // a change that may start its aggregate (Tarol-Net TN-42, IOrStart/ILoads) answers 201 {id, version} or 204 (TS-40)
      const result =
        o.kind === 'creation'
          ? created
          : o.kind === 'change' && o.op.responses?.['201']
            ? `${created} | undefined`
            : o.kind === 'admin' && success(o)
              ? viewType(o)
              : 'undefined';
      // T defaults to undefined; the codes narrow the result by an assertion (TarolClient stays code-agnostic)
      const typeArg = result === 'undefined' ? '' : `<${result}>`;
      out.push(`/** The input of ${o.type}. */`, `export type ${o.type}Input = ${inputType};`, '');
      if (queryParams.length) usesQs = true;
      if (queryParams.some((p) => queryTs(p).startsWith('readonly '))) usesArrayQs = true;
      requests.push(
        `${summary}  ${o.name}: (${input}: ${o.type}Input): ChangeRequest${typeArg} => ({ method: '${o.method}', path: ${queryParams.length ? `${url} + qs(${queryField.slice(', query: '.length)})` : url}${bodyField} }),`,
      );
      changes.push(
        `${doc(o.op.summary ?? o.op.description ?? `${o.method} ${o.path}`, '      ')}      ${o.name}: (input: ${o.type}Input, options?: ChangeOptions): Promise<Result<${result}${codeArg}>> =>\n        client.change${typeArg}(requests.${o.name}(input), options)${code ? ` as Promise<Result<${result}${codeArg}>>` : ''},`,
      );
      const r = [
        ...(body ? rulesOf(resolve(body), `${o.pointer}/requestBody`, '', new Set()) : []),
        ...fileList.map((f) => {
          // what the backend refuses with a 400 at the member, checked before the bytes are sent (its sniffing still decides)
          const list = [
            ...(f.optional ? [] : [{ rule: 'Required', code: 'Required' }]),
            { rule: 'FileSize', code: fileCodes.empty, min: 1 },
            { rule: 'FileSize', code: fileCodes.tooLarge, max: f.maxBytes },
            { rule: 'FileType', code: fileCodes.type, types: f.types },
          ];
          return `    ${JSON.stringify(f.name)}: [${list.map((x) => JSON.stringify(x)).join(', ')}],`;
        }),
      ];
      if (r.length) rules.push(`  ${o.name}: {\n${r.join('\n')}\n  },`);
    }
  }

  // the shapes as data (Tarol-Atlas upstream 04): what default screens and forms render, from the same schemas as the types
  const shapeEnums: Record<string, readonly (string | number)[]> = {};
  const fieldShape = (raw: Schema, required: boolean, seen: ReadonlySet<string>): FieldShape => {
    const inner = nonNull(raw);
    const r = resolve(inner);
    const nullable = inner !== raw || isNullable(raw) || isNullable(r);
    const flags = {
      ...(nullable ? { nullable: true as const } : {}),
      ...(required ? {} : { optional: true as const }),
    };
    const refName = inner.$ref ? /^#\/components\/schemas\/(.+)$/.exec(inner.$ref)?.[1] : undefined;
    if (r.enum) {
      const values = r.enum.filter((v): v is string | number => typeof v === 'string' || typeof v === 'number');
      if (refName) {
        shapeEnums[refName] = values;
        return { type: 'enum', enum: refName, ...flags };
      }
      return { type: 'enum', values, ...flags };
    }
    const theirs = importOf(r, `#/components/schemas/${pointerPart(refName ?? '')}`);
    const own = theirs && ownFields.get(`${theirs.from} ${theirs.name}`);
    if (own) return { type: own, ...flags };
    const t = types(r).filter((x) => x !== 'null');
    if (t.length === 2 && t.includes('string') && (t.includes('number') || t.includes('integer')))
      return { type: t.includes('integer') ? 'integer' : 'number', ...flags };
    switch (t[0]) {
      case 'string': {
        const id = r['x-tarol-id'] ?? raw['x-tarol-id'];
        if (r.format === 'uuid' && id) return { type: 'id', id: pascal(id), ...flags };
        // a .NET TimeSpan: ASP.NET writes no format, only its constant pattern (`1.02:03:04`, S-13)
        if (r.pattern === timeSpanPattern) return { type: 'duration', ...flags };
        const format =
          r.format === 'date'
            ? 'date'
            : r.format === 'date-time'
              ? 'datetime'
              : r.format === 'time'
                ? 'time'
                : r.format === 'uuid'
                  ? 'uuid'
                  : 'text';
        return { type: format, ...flags };
      }
      case 'integer':
      case 'number':
        return { type: t[0], ...flags };
      case 'boolean':
        return { type: 'boolean', ...flags };
      case 'array':
        return r.items
          ? { type: 'list', of: fieldShape(r.items, true, seen), ...flags }
          : { type: 'unknown', ...flags };
      default: {
        // a record: its members, one level per schema (a recursive record stops at its second visit)
        if (!r.properties || (refName && seen.has(refName))) return { type: 'unknown', ...flags };
        const next = refName ? new Set(seen).add(refName) : seen;
        // its schema name names its members in the model's texts (`field.<Record>.<member>`, S-6)
        return { type: 'record', ...(refName ? { record: refName } : {}), fields: fieldsOf(r, next), ...flags };
      }
    }
  };
  const fieldsOf = (s: Schema, seen: ReadonlySet<string> = new Set()): Record<string, FieldShape> => {
    const required = new Set(s.required ?? []);
    return Object.fromEntries(
      Object.entries(s.properties ?? {}).map(([n, p]) => [n, fieldShape(p, required.has(n), seen)]),
    );
  };
  const paramsOf = (o: Op): Record<string, FieldShape> =>
    Object.fromEntries(
      (o.op.parameters ?? [])
        .filter((p) => p.in === 'path')
        .map((p) => [
          p.name,
          fieldShape(
            { ...(p.schema ?? { type: 'string' }), ...(p['x-tarol-id'] ? { 'x-tarol-id': p['x-tarol-id'] } : {}) },
            true,
            new Set(),
          ),
        ]),
    );
  const shapeChanges: Record<string, unknown> = {};
  const shapeReads: Record<string, unknown> = {};
  for (const o of ops) {
    if (o.kind === 'creation' || o.kind === 'change') {
      const body = bodySchema(o);
      const fileList = filesOf(o);
      shapeChanges[o.name] = {
        kind: o.kind,
        params: paramsOf(o),
        fields: body ? fieldsOf(resolve(body)) : {},
        // a change's files (FI-B): what a photo field accepts
        ...(fileList.length
          ? {
              files: Object.fromEntries(
                fileList.map((f) => [
                  f.name,
                  { types: f.types, maxBytes: f.maxBytes, ...(f.optional ? { optional: true } : {}) },
                ]),
              ),
            }
          : {}),
      };
    } else if (o.kind === 'file') {
      shapeReads[o.name] = { kind: o.kind, params: paramsOf(o), fields: {} }; // a file has none; a read's shape says so
    } else if (o.kind === 'view' || o.kind === 'row' || o.kind === 'list') {
      const s = resolve(success(o) ?? {});
      const row = o.kind === 'list' ? resolve(s.properties?.['items']?.items ?? {}) : s;
      const query = (o.op.parameters ?? []).filter(
        (p) => p.in === 'query' && !['sort', 'after', 'limit', 'offset', 'count', 'facets'].includes(p.name),
      );
      const sort = (o.op.parameters ?? []).find((p) => p.in === 'query' && p.name === 'sort')?.schema?.enum;
      // the filters a list counts its rows by (Tarol-Net queries.md §28): `?facets=` names them
      const facetNames = (o.op.parameters ?? []).find((p) => p.in === 'query' && p.name === 'facets')?.schema?.items
        ?.enum;
      shapeReads[o.name] = {
        kind: o.kind,
        params: paramsOf(o),
        fields: fieldsOf(row),
        ...(o.kind === 'list'
          ? {
              filters: Object.fromEntries(
                query.map((p) => [p.name, fieldShape(p.schema ?? { type: 'string' }, false, new Set())]),
              ),
              sort: (sort ?? []).filter((v): v is string => typeof v === 'string'),
              ...(facetNames ? { facets: facetNames.filter((v): v is string => typeof v === 'string') } : {}),
            }
          : {}),
      };
    }
  }

  // the UI push topics (BC-25): a typed name per topic, its stream for the subject filter, its payload as a type
  const topicDoc = Object.entries(document['x-tarol-topics'] ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  if (topicDoc.length) {
    const short = (t: string): string => camel(t.slice(t.indexOf('.') + 1));
    const clash = (t: string): boolean => topicDoc.filter(([o]) => short(o) === short(t)).length > 1;
    out.push(
      '/** The UI push topics the backend describes (x-tarol-topics): `query(…, { live: topics.x })`, typed `PushedMessage<T>`. */',
      `export const topics = {\n${topicDoc
        .map(([name, t]) => {
          const pointer = `#/x-tarol-topics/${pointerPart(name)}`;
          const payload = t.schema ? ts(t.schema, `${pointer}/schema`) : 'unknown';
          const stream = t.stream ? identifier(pascal(t.stream), t.stream, `${pointer}/stream`) : undefined;
          const member = identifier(clash(name) ? camel(name) : short(name), name, pointer);
          const facts = [
            t.version === undefined ? '' : inBlock(`version ${String(t.version)}`),
            stream ? `about a ${stream}` : '',
            t.subscribe === true ? 'subscribable' : t.subscribe === false ? 'not subscribable' : '',
            t.publish === true ? 'publishable' : '',
            t.keyed === true ? 'keyed: subscribe with a key' : '',
            typeof t.presence === 'string' ? inBlock(`who is subscribed to ${t.presence}`) : '',
          ].filter(Boolean);
          const keyed = t.keyed === true;
          const params = [payload, stream ? JSON.stringify(stream) : keyed ? 'string' : '', keyed ? 'true' : ''].filter(
            Boolean,
          );
          return `  /** ${inBlock(name)}${facts.length ? ` (${facts.join(', ')})` : ''} */\n  ${member}: { topic: ${JSON.stringify(name)}${stream ? `, stream: ${JSON.stringify(stream)}` : ''}${keyed ? ', keyed: true' : ''} } as Topic<${params.join(', ')}>,`;
        })
        .join('\n')}\n};`,
      '',
    );
  }

  out.push(
    '/**',
    ' * The shapes of the inputs and reads as data, for default screens and forms (`ScreenApp`, `CommandForm` of',
    " * `@clorat/tarol-components`): per change its path values and body fields, per view, row and list its fields, a list's",
    ' * filters and sort members, and the enums by name. Unused, it is left out of the bundle.',
    ' */',
    `export const shapes = ${literal({ enums: sortedRecord(shapeEnums), changes: shapeChanges, reads: shapeReads })} as const;`,
    '',
    '/** Request builders: pass them to the runes (`list(() => requests.x(...))`, `changeForm(requests.y, …)`) or to the client. */',
    `export const requests = {\n${requests.join('\n')}\n};`,
    '',
    "/** Validation rules per change and field path (`lines[].quantity`), with the backend's codes: `changeForm(…, { rules })`. */",
    `export const rules = {\n${rules.join('\n')}\n} as const;`,
    '',
    ...(limits.length
      ? [
          "/** The bounds of each read's query values (minItems, maxItems, minimum, maximum), e.g. `changeHistory(…, { limits: limits.tarolAudit })`. */",
          `export const limits = {\n${limits.join('\n')}\n} as const;`,
          '',
        ]
      : []),
    '/** The codes each operation answers with (x-tarol-errors), e.g. to check that a message catalogue has them all. */',
    `export const errors = {\n${errorLists.join('\n')}\n} as const;`,
    '',
    '/** Typed calls over a client: `const api = tarol(client); await api.changes.createAuction({ reserve: 100 })`. */',
    'export function tarol(client: TarolClient) {',
    '  return {',
    `    changes: {\n${changes.join('\n')}\n    },`,
    `    queries: {\n${queries.join('\n')}\n    },`,
    ...(operations.length ? [`    operations: {\n${operations.join('\n')}\n    },`] : []),
    ...(files.length ? [`    files: {\n${files.join('\n')}\n    },`] : []),
    '  };',
    '}',
    '',
  );
  const idTypes = [...ids]
    .sort()
    .map((a) => `/** The id of a ${pascal(a)} (a UUID string). */\nexport type ${pascal(a)}Id = Id<'${pascal(a)}'>;`);
  const helpers = [
    'const enc = encodeURIComponent;',
    ...(usesQs
      ? [
          '/** The query string of a change (the admin entry takes `tenant` there). */',
          'const qs = (q: Readonly<Record<string, QueryValue>>): string => {',
          '  const p = new URLSearchParams();',
          ...(usesArrayQs
            ? [
                '  // an array repeats the key per element (?tags=a&tags=b)',
                '  for (const [k, v] of Object.entries(q)) for (const e of [v].flat()) if (e != null) p.append(k, String(e));',
              ]
            : ['  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null) p.set(k, String(v));']),
          '  const s = p.toString();',
          "  return s ? `?${s}` : '';",
          '};',
        ]
      : []),
    '',
  ];
  // only the client types the module uses (an admin-only document has no creation and no list)
  const text = [...header, ...intro, ...helpers, ...out].join('\n');
  const used = [
    'ChangeOptions',
    'ChangeRequest',
    'Created',
    'FileAnswer',
    'OperationOptions',
    'OperationRequest',
    'Page',
    'QueryValue',
    'ReadOptions',
    'Result',
    'TarolClient',
  ].filter((n) => new RegExp(`\\b${n}\\b`).test(text));
  const imported = [...used, ...(files.length ? ['FileLink'] : []), ...(ids.size ? ['Id'] : [])];
  // the parts are put together here and never searched for in the text: the document's text could hold what is searched for
  return [
    ...header,
    // a file view's call asks the client for a signed link: the module's one value import
    files.length
      ? `import { fileLink, ${imported.map((n) => `type ${n}`).join(', ')} } from '@clorat/tarol-client';`
      : `import type { ${imported.join(', ')} } from '@clorat/tarol-client';`,
    ...(topicDoc.length ? ["import type { Topic } from '@clorat/tarol-client/push';"] : []),
    ...[...taken].map(
      ([from, all]) =>
        `import type { ${all.map((x) => (x.name === x.theirs ? x.name : `${x.theirs} as ${x.name}`)).join(', ')} } from '${from}';`,
    ),
    ...(taken.size
      ? [
          '',
          `export type { ${[...taken.values()]
            .flat()
            .map((x) => x.name)
            .join(', ')} };`,
        ]
      : []),
    ...intro,
    ...(idTypes.length ? [...idTypes, ''] : []),
    ...helpers,
    ...out,
  ].join('\n');

  /** The other member of `oneOf`/`anyOf` `[{type: "null"}, T]`, or the schema itself. */
  function nonNull(s: Schema): Schema {
    const list = s.oneOf ?? s.anyOf;
    if (list?.length !== 2) return s;
    const other = list.filter((x) => !(types(x).length === 1 && types(x)[0] === 'null' && !x.$ref));
    return other.length === 1 && other[0] ? other[0] : s;
  }

  function resolve(s: Schema): Schema {
    if (!s.$ref) return s;
    const name = /^#\/components\/schemas\/(.+)$/.exec(s.$ref)?.[1] ?? '';
    return schemas[name] ?? s;
  }

  /** The JSON body of a change; of a change with files the schema of its `input` part (none when it takes only files). */
  function bodySchema(o: Op): Schema | undefined {
    const content = o.op.requestBody?.content;
    if (o.op['x-tarol-files'] !== undefined) return content?.['multipart/form-data']?.schema?.properties?.['input'];
    return content?.['application/json']?.schema;
  }

  function bodyPointer(o: Op): string {
    return o.op['x-tarol-files'] !== undefined
      ? `${o.pointer}/requestBody/content/multipart~1form-data/schema/properties/input`
      : `${o.pointer}/requestBody/content/application~1json/schema`;
  }

  /** The files of a change (`x-tarol-files`), checked: a name, content types and a positive size each. */
  function filesOf(o: Op): readonly FileDescription[] {
    const list: unknown = o.op['x-tarol-files'];
    if (list === undefined) return [];
    const pointer = `${o.pointer}/x-tarol-files`;
    if (!Array.isArray(list)) throw new GenerateError(pointer, 'not a list of files');
    return list.map((raw: unknown, i) => {
      const f = raw as Partial<FileDescription> | null;
      const at = `${pointer}/${String(i)}`;
      if (typeof f?.name !== 'string' || !ident.test(f.name)) throw new GenerateError(at, 'a file needs a name');
      if (!Array.isArray(f.types) || !f.types.length || f.types.some((t) => typeof t !== 'string'))
        throw new GenerateError(at, 'a file needs its content types');
      if (typeof f.maxBytes !== 'number' || !(f.maxBytes > 0)) throw new GenerateError(at, 'a file needs maxBytes');
      return { name: f.name, types: f.types, maxBytes: f.maxBytes, ...(f.optional === true ? { optional: true } : {}) };
    });
  }

  function success(o: Op): Schema | undefined {
    return (
      o.op.responses?.['200']?.content?.['application/json']?.schema ??
      o.op.responses?.['201']?.content?.['application/json']?.schema
    );
  }

  function viewType(o: Op): string {
    const s = success(o);
    // an admin answer without a schema (the subject export before Tarol-Net 0.1.0-preview.11, BC-20) stays readable as unknown
    if (!s && o.kind === 'admin') return 'unknown';
    if (!s)
      throw new GenerateError(
        `${o.pointer}/responses/200`,
        `${o.kind === 'operation' ? 'an operation' : 'a view'} needs a JSON schema for 200`,
      );
    return ts(s, `${o.pointer}/responses/200/content/application~1json/schema`);
  }

  /** A list's row: its name (`<Operation>Row`) and its type; the name is the row schema's own when they are one. */
  function rowType(o: Op): { name: string; type: string } {
    const s = resolve(success(o) ?? {});
    const items = s.properties?.['items']?.items;
    if (!items) throw new GenerateError(`${o.pointer}/responses/200`, 'a list needs {items, next}');
    const type = ts(items, `${o.pointer}/responses/200/content/application~1json/schema/properties/items/items`);
    const name = `${o.type}Row`;
    if (name !== type && Object.keys(schemas).some((k) => pascal(k) === name))
      throw new GenerateError(o.pointer, `the row type ${name} has the name of a schema`);
    return { name, type };
  }

  function createdId(o: Op): string {
    const id = o.op.responses?.['201']?.content?.['application/json']?.schema?.properties?.['id'];
    return id ? ts(id, `${o.pointer}/responses/201/content/application~1json/schema/properties/id`) : 'string';
  }

  /** The rules of a body schema per field path, from `x-tarol-rules` or from the JSON Schema keywords. */
  function rulesOf(s: Schema, pointer: string, prefix: string, seen: Set<string>): string[] {
    const out: string[] = [];
    const required = new Set(s.required ?? []);
    for (const [name, raw] of Object.entries(s.properties ?? {})) {
      const path = prefix + name;
      // a nullable member (`oneOf: [{type: "null"}, T]`) has T's rules, and no Required: null is a valid value (TS-9)
      const inner = nonNull(raw);
      const p = raw['x-tarol-rules'] ? raw : resolve(inner);
      const nullable = inner !== raw || isNullable(p) || isNullable(resolve(inner));
      const own = fieldRules(p, required.has(name) && !nullable, `${pointer}/properties/${pointerPart(name)}`);
      // and no NotEmpty: a form sends a blank text as null there, so it asks for none
      const list = nullable ? own.filter((r) => r.rule !== 'NotEmpty') : own;
      if (list.length) out.push(`    ${JSON.stringify(path)}: [${list.map((r) => JSON.stringify(r)).join(', ')}],`);
      const refName = inner.$ref ?? p.items?.$ref ?? '';
      if (refName && seen.has(refName)) continue; // a recursive schema: one level is enough for the fields of a form
      const next = new Set(seen).add(refName);
      if (p.properties) out.push(...rulesOf(p, `${pointer}/properties/${pointerPart(name)}`, `${path}.`, next));
      const item = p.items ? resolve(p.items) : undefined;
      if (item?.properties)
        out.push(...rulesOf(item, `${pointer}/properties/${pointerPart(name)}/items`, `${path}[].`, next));
    }
    return out;
  }
}

/**
 * The shape of one field as `shapes` writes it: `text`, `number`, `integer`, `boolean`, `date`, `datetime`, `time`,
 * `duration` (a `TimeSpan`), `uuid`, `id` (of the aggregate `id`), `enum` (named `enum` in `shapes.enums`, or inline `values`), `list` (of `of`),
 * `formatted` (a formatted text), `plan` (the sheets of a plan), `place` (a place on one), `record` (its `fields`, and its schema name `record`) or `unknown`; `nullable` when null is a value, `optional` when the member may be absent.
 */
export interface FieldShape {
  /** The kind of value, one of those listed above. */
  readonly type: string;
  /** Null is a value of the field. */
  readonly nullable?: true;
  /** The member may be absent. */
  readonly optional?: true;
  /** The name of the enum in `shapes.enums`. */
  readonly enum?: string;
  /** The values of an enum without a name. */
  readonly values?: readonly (string | number)[];
  /** The aggregate an `id` refers to (`x-tarol-id`). */
  readonly id?: string;
  /** The item of a `list`. */
  readonly of?: FieldShape;
  /** The members of a `record`. */
  readonly fields?: Readonly<Record<string, FieldShape>>;
  /** A `record`'s schema name (the model's record: its members' labels are `field.<record>.<member>`). */
  readonly record?: string;
}

function sortedRecord<T>(o: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** A JSON value as a TypeScript literal: identifier keys unquoted, two-space indents. */
function literal(v: unknown, indent = ''): string {
  if (Array.isArray(v)) return `[${v.map((x) => literal(x, indent)).join(', ')}]`;
  if (v !== null && typeof v === 'object') {
    const entries = Object.entries(v);
    if (entries.length === 0) return '{}';
    const inner = `${indent}  `;
    return `{\n${entries.map(([k, x]) => `${inner}${key(k)}: ${literal(x, inner)},`).join('\n')}\n${indent}}`;
  }
  return JSON.stringify(v);
}

/** Whether an operation answers a file: its 200 is binary content (Tarol-Net `FileAnswer`). */
function answersFile(op: Operation): boolean {
  return Object.values(op.responses?.['200']?.content ?? {}).some((c) => c.schema?.format === 'binary');
}

function kindOf(op: Operation, pointer: string): Kind {
  const declared = op['x-tarol-kind'];
  if (declared === undefined)
    throw new GenerateError(
      `${pointer}/x-tarol-kind`,
      'x-tarol-kind is required (a Tarol backend emits it on every entry)',
    );
  const kinds: readonly string[] = [
    'creation',
    'change',
    'view',
    'row',
    'list',
    'search',
    'admin',
    'me',
    'file',
    'operation',
  ];
  if (!kinds.includes(declared)) throw new GenerateError(`${pointer}/x-tarol-kind`, `unknown kind ${declared}`);
  return declared as Kind;
}

/**
 * Rules of one field: `Required` for a required member, then `x-tarol-rules` when the backend emits them (the same codes
 * as its 400s), else the JSON Schema keywords. A pattern that is no ECMAScript pattern is left to the server.
 */
function fieldRules(s: Schema, required: boolean, pointer: string): GeneratedRule[] {
  const tarol = s['x-tarol-rules'];
  const email = s['x-tarol-email'];
  if (email !== undefined && email !== emailRule)
    throw new GenerateError(
      `${pointer}/x-tarol-email`,
      `the backend's e-mail check is not the one the client implements (${emailRule}): ${email}`,
    );
  if (tarol) {
    for (const [i, r] of tarol.entries())
      if (!knownRules.has(r.rule))
        throw new GenerateError(`${pointer}/x-tarol-rules/${String(i)}`, `rule ${r.rule} is not checked by the client`);
    const head: GeneratedRule[] =
      required && !tarol.some((r) => r.rule === 'Required') ? [{ rule: 'Required', code: 'Required' }] : [];
    return [...head, ...tarol.filter((r) => r.rule !== 'Pattern' || compiles(r.pattern ?? '', r.flags))];
  }
  const out: GeneratedRule[] = [];
  const t = types(s).filter((x) => x !== 'null');
  const isString = t.length === 1 && t[0] === 'string';
  if (required) out.push({ rule: 'Required', code: 'Required' });
  if (isString && s.minLength === 1 && s.maxLength === undefined) out.push({ rule: 'NotEmpty', code: 'Required' });
  else if (isString && (s.minLength !== undefined || s.maxLength !== undefined))
    out.push({
      rule: 'Length',
      code: 'Length',
      ...(s.minLength === undefined ? {} : { min: s.minLength }),
      ...(s.maxLength === undefined ? {} : { max: s.maxLength }),
    });
  if (s.minimum !== undefined || s.maximum !== undefined)
    out.push({
      rule: 'Range',
      code: 'Range',
      ...(s.minimum === undefined ? {} : { min: Number(s.minimum) }),
      ...(s.maximum === undefined ? {} : { max: Number(s.maximum) }),
    });
  if (typeof s.multipleOf === 'number' && s.multipleOf > 0 && (t.includes('number') || t.includes('integer')))
    out.push({ rule: 'Scale', code: 'Scale', step: s.multipleOf });
  if (t.includes('array') && (s.minItems !== undefined || s.maxItems !== undefined))
    out.push({
      rule: 'Count',
      code: 'Count',
      ...(s.minItems === undefined ? {} : { min: s.minItems }),
      ...(s.maxItems === undefined ? {} : { max: s.maxItems }),
    });
  // a pattern only on a pure string: the ["number","string"] patterns are ASP.NET's number format, not a rule; and only
  // when it compiles as an ECMAScript pattern (a .NET pattern without x-tarol-rules may not)
  if (isString && s.pattern !== undefined && compiles(s.pattern))
    out.push({ rule: 'Pattern', code: 'Pattern', pattern: s.pattern });
  if (isString && s.format === 'email') out.push({ rule: 'Email', code: 'Email' });
  return out;
}

function isNullable(s: Schema): boolean {
  return s.nullable === true || types(s).includes('null');
}

function compiles(pattern: string, flags = ''): boolean {
  try {
    new RegExp(pattern, [...new Set(`u${flags}`)].join(''));
    return true;
  } catch {
    return false;
  }
}
