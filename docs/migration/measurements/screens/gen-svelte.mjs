// A measurement prototype, not shipped: writes the screens of a model as generated .svelte files, the way a generator
// that "writes what a person would write" would: one page per read, one form per command, literal columns, fields,
// options, routes and role checks, on the same public components ScreenApp uses (ListScreen, DetailLayout, ChangeForm,
// FormField, Combobox, Dialog, MenuButton, AppShell). Compared with ScreenApp (runtime from metadata) by measure.mjs.
//
//   node gen-svelte.mjs <tarol-ui.json> <api.ts> <messages.ts> <out dir>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [uiFile, apiFile, messagesFile, out] = process.argv.slice(2);
const ui = JSON.parse(readFileSync(uiFile, 'utf8'));
// the generated modules import only types: Node strips them and imports the data, nothing is evaluated from text
const { shapes, rules: apiRules } = await import(pathToFileURL(resolve(apiFile)).href);
const { en } = await import(pathToFileURL(resolve(messagesFile)).href);

const pascal = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const humanize = (n) => {
  const w = n.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return w.charAt(0).toUpperCase() + w.slice(1);
};
/** A JS string literal that is also safe inside markup and template literals. */
const q = (s) =>
  JSON.stringify(s).replace(/[<>/`$\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
/** A label: the catalogue's key through `t`, else the humanized name as a literal. */
const label = (keys, name) => {
  const k = keys.find((x) => en[x] !== undefined);
  return k ? `t(${q(k)})` : q(humanize(name));
};
const rolesOf = (request) => Object.keys(ui.access[request] ?? {});
const may = (request) => `may(roles, ${q(rolesOf(request))})`;
const files = new Map();
const write = (path, text) => files.set(path, text);

// ---- support: what a person writes once per app ----
write(
  'support/format.ts',
  `export const may = (roles: readonly string[], allowed: readonly string[]): boolean => roles.some((r) => allowed.includes(r));
export const date = (v: unknown): string => (typeof v === 'string' ? new Date(\`\${v}T00:00:00\`).toLocaleDateString() : '—');
export const instant = (v: unknown): string => (typeof v === 'string' ? new Date(v).toLocaleString() : '—');
export const num = (v: unknown): string => (typeof v === 'number' ? v.toLocaleString() : '—');
export const plain = (v: unknown): string =>
  v === null || v === undefined || v === '' ? '—' : Array.isArray(v) ? v.map(plain).join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v as string);
`,
);
write(
  'support/Reference.svelte',
  `<script lang="ts">
  import { Combobox, getMessages } from '@clorat/tarol-design';
  import { at, list, type Form, type ReadRequest } from '@clorat/tarol-svelte';
  let { form, path, label, request, name, required = false }: {
    form: Form<object, unknown>; path: string; label: string; request: (q: { limit: number }) => ReadRequest; name: string; required?: boolean;
  } = $props();
  const t = getMessages();
  const rows = list<Record<string, unknown>>(() => request({ limit: 200 }));
  const options = $derived(rows.items.map((r) => ({ value: String(r['id']), label: String(r[name] ?? r['id']) })));
  $effect(() => form.register(path));
</script>
<Combobox {label} {required} {options} loading={rows.loading}
  error={form.error(path) === undefined ? undefined : t(form.error(path) ?? '')}
  bind:value={() => (at(form.values as Record<string, unknown>, path) as string | null) ?? null, (v) => { (form.values as Record<string, unknown>)[path] = v; form.touch(path); }} />
`,
);

// ---- a value as text, by shape ----
function format(expr, s, references) {
  if (!s) return `plain(${expr})`;
  if (references) return `plain(${expr})`;
  switch (s.type) {
    case 'enum': {
      const keys = (shapes.enums[s.enum] ?? []).filter((v) => en[`enum.${s.enum}.${v}`] !== undefined);
      return keys.length > 0 ? `(${expr} == null ? '—' : t(\`enum.${s.enum}.\${String(${expr})}\`))` : `plain(${expr})`;
    }
    case 'boolean':
      return `(${expr} ? t('ui.yes') : t('ui.no'))`;
    case 'number':
    case 'integer':
      return `num(${expr})`;
    case 'date':
      return `date(${expr})`;
    case 'datetime':
      return `instant(${expr})`;
    default:
      return `plain(${expr})`;
  }
}

const detailOf = (aggregate) =>
  ui.screens.flatMap((s) => s.reads).find((r) => r.kind === 'view' && r.aggregate === aggregate && r.route.includes(':id'));
const formName = (request) => `${pascal(request)}Form`;
const pageName = (read) => `${pascal(read.request)}Page`;

// ---- one form per command ----
const commands = new Map();
for (const s of ui.screens) for (const a of s.actions) commands.set(a.request, a);
for (const [request, a] of commands) {
  const c = shapes.changes[request] ?? { params: {}, fields: {} };
  const Name = pascal(request);
  const param = Object.entries(c.params).find(([, p]) => p.id === a.aggregate)?.[0];
  const hints = ui.hints[request] ?? {};
  const errorFields = ui.errorFields[request] ?? {};
  const start = Object.fromEntries(Object.entries(c.fields).map(([n, f]) => [n, f.type === 'list' ? [] : f.type === 'boolean' ? false : null]));
  const fields = Object.entries(c.fields).map(([n, f]) => {
    const l = label([`field.${Name}.${n}`], n);
    const required = (literalRules(request)[n] ?? false) ? ' required' : '';
    if (f.type === 'id' && ui.pickers[f.id]) {
      const p = ui.pickers[f.id];
      return `<Reference form={anyForm} path=${q(n)} label={${l}} request={requests.${p.list}} name=${q(p.label)}${required} />`;
    }
    const type = { number: 'number', integer: 'number', date: 'date', datetime: 'datetime', time: 'time', boolean: 'checkbox', enum: 'select' }[f.type] ?? (hints[n] === 'multiline' ? 'textarea' : 'text');
    if (f.type === 'record' || (f.type === 'list' && f.of?.type !== 'text')) return `<p>{t('ui.inputMissing', { name: ${l} })}</p>`;
    const options =
      f.type === 'enum'
        ? ` options={[${(f.values ?? shapes.enums[f.enum] ?? []).map((v) => `{ value: ${q(String(v))}, label: ${label([`enum.${f.enum}.${v}`], String(v))} }`).join(', ')}]} placeholder={t('ui.choose')}`
        : '';
    return `<FormField form={anyForm} path=${q(n)} label={${l}} type=${q(type)}${options} rules={rules.${request}?.[${q(n)}]}${required} />`;
  });
  const nullable = Object.entries(c.fields).filter(([, f]) => f.nullable).map(([n]) => n);
  write(
    `forms/${formName(request)}.svelte`,
    `<script lang="ts">
  import { getMessages } from '@clorat/tarol-design';
  import { changeForm, type Form } from '@clorat/tarol-svelte';
  import type { Snippet } from 'svelte';
  import { ChangeForm, FormField } from '@clorat/tarol-components';
  import Reference from '../support/Reference.svelte';
  import { requests, rules } from '../api.js';
  let { ${param ? 'id, from, version, ' : ''}onsuccess, actions }: { ${param ? 'id: string; from?: () => Record<string, unknown> | undefined; version?: () => number | undefined; ' : ''}onsuccess: (id?: string) => void; actions?: Snippet } = $props();
  const t = getMessages();
  const clean = (i: Record<string, unknown>): Record<string, unknown> => {
    const o = { ...i };
    for (const k of ${q(nullable)}) if (o[k] === '') o[k] = null;
    return o;
  };
  // svelte-ignore state_referenced_locally
  const form = changeForm<Record<string, unknown>, unknown>(
    (i) => requests.${request}({ ${param ? `${param}: id as never, ` : ''}...clean(i) } as never),
    { ...${q(start)}, ...${param ? `Object.fromEntries(Object.entries(from?.() ?? {}).filter(([k]) => k in ${q(start)}))` : '{}'} },
    { rules: rules.${request} ?? {}, errorFields: ${q(errorFields)}, awaitRevalidation: true, ${param ? 'expectedVersion: version, ' : ''}onSuccess: (r) => onsuccess((r.value as { id?: string } | undefined)?.id) },
  );
  const anyForm = form as unknown as Form<object, unknown>;
</script>
<ChangeForm form={anyForm} submitLabel={${label([a.label], a.request)}} {actions}>
  ${fields.join('\n  ')}
</ChangeForm>
`,
  );
}
function literalRules(request) {
  return Object.fromEntries(
    Object.entries(apiRules[request] ?? {}).map(([k, v]) => [k, v.some((r) => r.rule === 'Required' || r.rule === 'NotEmpty')]),
  );
}

// ---- one page per read ----
for (const s of ui.screens) {
  for (const read of s.reads) {
    const shape = shapes.reads[read.request] ?? { fields: {}, params: {} };
    const model = ui.reads[read.request] ?? {};
    const Agg = read.aggregate;
    const refs = model.references ?? {};
    const copies = model.copies ?? {};
    if (read.kind === 'list') {
      const followed = new Set(Object.values(copies));
      const cols = (model.columns ?? Object.keys(shape.fields).filter((k) => k !== 'id')).filter((c) => !followed.has(c));
      const creates = s.actions.filter((a) => a.kind === 'create' && a.aggregate === Agg);
      const detail = detailOf(Agg);
      const columns = cols.map((c) => {
        const f = shape.fields[c];
        const sort = shape.sort?.includes(pascal(c)) ? `, sort: { value: ${q(pascal(c))}, direction: 'ascending' }` : '';
        return `{ key: ${q(c)}, header: ${label([`field.${Agg}.${c}`, ...(copies[c] ? [`field.${Agg}.${copies[c]}`] : [])], c)}, text: (r) => ${format(`r[${q(c)}]`, f, refs[c])}${sort} }`;
      });
      const filters = Object.entries(shape.filters ?? {}).flatMap(([n, f]) => {
        const item = f.type === 'list' ? f.of : f;
        const named = shape.fields[n]?.of ?? shape.fields[n];
        const values = item?.type === 'boolean' ? [true, false] : (item?.values ?? shapes.enums[item?.enum] ?? []);
        if (values.length === 0) return [];
        return [`{ key: ${q(n)}, label: ${label([`field.${Agg}.${n}`], n)}, options: [${values.map((v) => `{ value: ${q(String(v))}, label: ${item?.type === 'boolean' ? (v ? "t('ui.yes')" : "t('ui.no')") : label([`enum.${named?.enum}.${v}`], String(v))} }`).join(', ')}] }`];
      });
      const linkCell = (c) => {
        const via = copies[c];
        const target = refs[c] ? [c, refs[c]] : via && refs[via] ? [via, refs[via]] : undefined;
        if (target) {
          const d = detailOf(target[1]);
          return d ? `if column.key === ${q(c)}}<a href="#${d.route.replace(':id', `{String(row[${q(target[0])}])}`)}">{column.text?.(row)}</a>` : undefined;
        }
        return c === cols[0] && detail ? `if column.key === ${q(c)}}<a href="#${detail.route.replace(':id', "{String(row['id'])}")}">{column.text?.(row)}</a>` : undefined;
      };
      const cells = cols.map(linkCell).filter(Boolean);
      write(
        `pages/${pageName(read)}.svelte`,
        `<script lang="ts">
  import { Button, Dialog, getMessages } from '@clorat/tarol-design';
  import { ListScreen, type Column, type ListFilter } from '@clorat/tarol-components';
  import { list } from '@clorat/tarol-svelte';
  import { requests } from '../api.js';
  import { date, instant, may, num, plain } from '../support/format.js';
${creates.map((a) => `  import ${formName(a.request)} from '../forms/${formName(a.request)}.svelte';`).join('\n')}
  type Row = Record<string, unknown>;
  let { roles }: { roles: readonly string[] } = $props();
  const t = getMessages();
  void date; void instant; void num; void plain; void may;
  const columns: Column<Row>[] = [${columns.join(', ')}];
  const filters: ListFilter<Row>[] = [${filters.join(', ')}];
  let chosen = $state<Readonly<Record<string, string | null>>>({});
  let sort = $state<string | undefined>();
  let open = $state('');
  const rows = list<Row>(() => requests.${read.request}({ count: true, ...Object.fromEntries(Object.entries(chosen).filter(([, v]) => v !== null)), ...(sort ? { sort } : {}) } as never));
</script>
${creates.map((a) => `{#if ${may(a.request)}}<Button onclick={() => (open = ${q(a.request)})}>{${label([a.label], a.request)}}</Button>{/if}`).join('\n')}
<ListScreen title={${label([`read.${pascal(read.request)}`, s.title], read.request)}} {columns} {filters} list={rows} rowKey={(r) => String(r['id'])} bind:chosen bind:sort>
  {#snippet cell(row, column)}${cells.length ? `{#${cells.join('{:else ')}{:else}{column.text?.(row)}{/if}` : '{column.text?.(row)}'}{/snippet}
</ListScreen>
${creates
  .map(
    (a) => `<Dialog open={open === ${q(a.request)}} onclose={() => (open = '')} title={${label([a.label], a.request)}}>
  {#if open === ${q(a.request)}}<${formName(a.request)} onsuccess={(id) => { open = ''; ${detail ? `if (id) location.hash = \`${detail.route.replace(':id', '${id}')}\`;` : ''} }} />{/if}
</Dialog>`,
  )
  .join('\n')}
`,
      );
    } else {
      const param = Object.keys(shape.params)[0];
      const changes = s.actions.filter((a) => a.kind === 'change' && a.aggregate === Agg);
      const picker = ui.pickers[Agg];
      const fields = Object.keys(shape.fields).filter((k) => k !== 'id');
      const rows = fields.map((f) => {
        const sh = shape.fields[f];
        const ref = refs[f] ?? (sh?.type === 'id' ? sh.id : undefined);
        const d = ref ? detailOf(ref) : undefined;
        const value = d
          ? `<a href="#${d.route.replace(':id', `{String(v[${q(f)}])}`)}">{${format(`v[${q(f)}]`, sh, true)}}</a>`
          : `{${format(`v[${q(f)}]`, sh)}}`;
        return `<dt>{${label([`field.${Agg}.${f}`], f)}}</dt><dd>${value}</dd>`;
      });
      write(
        `pages/${pageName(read)}.svelte`,
        `<script lang="ts">
  import { Button, Dialog, getMessages, MenuButton } from '@clorat/tarol-design';
  import { DetailLayout } from '@clorat/tarol-components';
  import { query } from '@clorat/tarol-svelte';
  import { requests } from '../api.js';
  import { date, instant, may, num, plain } from '../support/format.js';
${changes.map((a) => `  import ${formName(a.request)} from '../forms/${formName(a.request)}.svelte';`).join('\n')}
  type View = Record<string, unknown>;
  let { id, roles }: { id: string; roles: readonly string[] } = $props();
  const t = getMessages();
  void date; void instant; void num; void plain; void may;
  // svelte-ignore state_referenced_locally
  const view = query<View>(() => requests.${read.request}(${param ? `{ ${param}: id as never }` : ''}));
  const items = [${changes.map((a) => `...(${may(a.request)} ? [{ id: ${q(a.request)}, label: ${label([a.label], a.request)} }] : [])`).join(', ')}];
  let open = $state('');
  void id;
</script>
<DetailLayout query={view} title={(v) => ${picker ? `String(v[${q(picker.label)}] ?? ${label([s.title], s.name)})` : label([s.title], s.name)}}>
  {#snippet children(v)}<dl>
    ${rows.join('\n    ')}
  </dl>{/snippet}
  {#snippet actions()}{#if items.length > 0}<MenuButton {items} onselect={(x) => (open = x)}>{t('ui.actions')}</MenuButton>{/if}{/snippet}
</DetailLayout>
${changes
  .map(
    (a) => `<Dialog open={open === ${q(a.request)}} onclose={() => (open = '')} title={${label([a.label], a.request)}}>
  {#if open === ${q(a.request)}}<${formName(a.request)} id={id} from={() => view.value} version={() => view.version} onsuccess={() => (open = '')}>
    {#snippet actions()}<Button variant="secondary" onclick={() => (open = '')}>{t('ui.cancel')}</Button>{/snippet}
  </${formName(a.request)}>{/if}
</Dialog>`,
  )
  .join('\n')}
`,
      );
    }
  }
}

// ---- the app: navigation by role, routes, not found ----
const routes = ui.screens.flatMap((s) => s.reads.map((r) => ({ s, r })));
const seen = new Set();
const unique = [...routes.filter((x) => !x.r.route.includes(':')), ...routes.filter((x) => x.r.route.includes(':'))].filter(
  (x) => !seen.has(x.r.route) && seen.add(x.r.route),
);
const pages = [...new Set(unique.map((x) => pageName(x.r)))];
const nav = ui.screens.filter((s) => !s.navigation.hidden);
write(
  'App.svelte',
  `<script lang="ts">
  import { AppShell } from '@clorat/tarol-components';
  import { getMessages } from '@clorat/tarol-design';
  import { may } from './support/format.js';
${pages.map((p) => `  import ${p} from './pages/${p}.svelte';`).join('\n')}
  let { roles }: { roles: readonly string[] } = $props();
  const t = getMessages();
  let path = $state(location.hash.replace(/^#/, '') || '/');
  $effect(() => {
    const f = () => (path = location.hash.replace(/^#/, '') || '/');
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  });
  const parts = $derived(path.split('/').filter(Boolean));
</script>
<AppShell title="App" navLabel="Screens">
  {#snippet nav()}<ul>
    ${nav.map((s) => `{#if ${`may(roles, ${q(s.roles)})`}}<li><a href="#${s.route}">{${label([s.title], s.name)}}</a></li>{/if}`).join('\n    ')}
  </ul>{/snippet}
  {#key path}
  {#${unique
    .map(({ r }) => {
      const segs = r.route.split('/').filter(Boolean);
      const cond = [`parts.length === ${segs.length}`, ...segs.map((g, i) => (g === ':id' ? '' : `parts[${i}] === ${q(g)}`)).filter(Boolean)].join(' && ');
      return `if ${cond}}<${pageName(r)} {roles}${r.route.includes(':id') ? ` id={decodeURIComponent(parts[${segs.indexOf(':id')}] ?? '')}` : r.kind === 'view' ? ' id=""' : ''} />`;
    })
    .join('{:else ')}{:else}<h1>{t('ui.notFound')}</h1>{/if}
  {/key}
</AppShell>
`,
);

mkdirSync(out, { recursive: true });
for (const [p, text] of files) {
  mkdirSync(join(out, p, '..'), { recursive: true });
  writeFileSync(join(out, p), text);
}
console.log(`${String(files.size)} files`);
