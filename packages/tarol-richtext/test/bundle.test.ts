import { svelte } from '@sveltejs/vite-plugin-svelte';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const src = fileURLToPath(new URL('../src/lib', import.meta.url));

/** What an application's bundler takes for a line of code: every module of the first load, and what it loads later. */
async function modules(code: string): Promise<{ first: string[]; later: string[]; outside: string[] }> {
  const dir = mkdtempSync(join(tmpdir(), 'richtext-'));
  try {
    const entry = join(dir, 'app.js');
    writeFileSync(entry, code);
    const outside = new Set<string>();
    const result = await build({
      configFile: false,
      logLevel: 'error',
      plugins: [svelte({ configFile: false, compilerOptions: { css: 'injected' } })],
      build: {
        write: false,
        lib: { entry, formats: ['es'], fileName: 'app' },
        rolldownOptions: {
          external: (id: string) => {
            const other = /^(svelte|@clorat)(\/|$)/.test(id);
            if (other)
              outside.add(
                id
                  .split('/')
                  .slice(0, id.startsWith('@') ? 2 : 1)
                  .join('/'),
              );
            return other;
          },
        },
      },
    });
    const files = (Array.isArray(result) ? result : [result]).flatMap((r) => ('output' in r ? r.output : []));
    const chunks = files.flatMap((f) => (f.type === 'chunk' ? [f] : []));
    const first = new Set<string>();
    const take = (name: string): void => {
      const chunk = chunks.find((c) => c.fileName === name);
      if (!chunk || first.has(name)) return;
      first.add(name);
      for (const other of chunk.imports) take(other);
    };
    for (const c of chunks) if (c.isEntry) take(c.fileName);
    const of = (yes: boolean): string[] =>
      chunks
        .filter((c) => first.has(c.fileName) === yes)
        .flatMap((c) => c.moduleIds.filter((id) => id.startsWith(src)).map((id) => relative(src, id)))
        .sort();
    return { first: of(true), later: of(false), outside: [...outside].sort() };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
/** What only writing needs; how two pieces of a line are put together is needed elsewhere too. */
const engine = (ids: readonly string[]) =>
  ids.filter((id) => /^(model\/(?!point|runs)|view\/(view|page)|clipboard|editor)/.test(id));

describe('what an application loads', () => {
  it.each(['index.ts', 'check.ts', 'editor.ts'])('%s needs neither Svelte nor the design system', async (file) => {
    const { outside } = await modules(`export * from ${JSON.stringify(join(src, file))};`);
    expect(outside).toEqual([]);
  });

  it('one that only reads or compares never loads the engine', async () => {
    for (const name of ['FormattedTextView', 'FormattedTextComparison']) {
      const { first, later } = await modules(
        `export { ${name} } from ${JSON.stringify(join(src, 'svelte/index.ts'))};`,
      );
      expect(first.length, name).toBeGreaterThan(5);
      expect([...engine(first), ...engine(later)], name).toEqual([]);
    }
  });

  it('one that writes loads the engine once the field is shown', async () => {
    const { first, later } = await modules(
      `export { FormattedTextEditor } from ${JSON.stringify(join(src, 'svelte/index.ts'))};`,
    );
    expect(engine(first)).toEqual([]);
    expect(engine(later)).toContain('editor.ts');
  });

  it('the names of the package say the same', () => {
    const { exports } = JSON.parse(readFileSync(join(src, '../../package.json'), 'utf8')) as { exports: object };
    expect(Object.keys(exports)).toEqual(expect.arrayContaining(['.', './check', './editor', './svelte']));
  });
});
