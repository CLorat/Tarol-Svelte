// Bundle sizes of a model's screens, runtime from metadata (ScreenApp) against generated .svelte files (gen-svelte.mjs),
// with a baseline (ThemeRoot, the client and an empty AppShell). Each variant is a Vite production build (es2022,
// esbuild minify) of the workspace packages' dist, in a folder under apps/screens so that `@clorat/*` resolves; the main
// JS chunk and the CSS are measured raw, gzip level 9 and brotli quality 11 (Node's zlib), as measurements/README.md.
//
//   node measure.mjs <case>=<folder with tarol-ui.json, screens.ts, access.ts, messages.ts>,<api.ts> …
//
// Run `pnpm build` in the repository first (the variants import the packages' dist).
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { build } from 'vite';

const here = import.meta.dirname;
const work = resolve(here, '../../../../apps/screens/.measure');
const cases = process.argv.slice(2).map((a) => {
  const [name, paths] = a.split('=');
  const [ui, api] = paths.split(',');
  return { name, ui, api };
});

const main = `import '@clorat/tarol-design/tokens.css';
import { createClient } from '@clorat/tarol-client';
import { mount } from 'svelte';
import Root from './Root.svelte';
mount(Root, { target: document.body, props: { client: createClient({ baseUrl: '/api' }) } });
`;
const html = `<!doctype html><html lang="en"><body><script type="module" src="./main.ts"></script></body></html>`;
const head = `<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { en as ui, ThemeRoot } from '@clorat/tarol-design';
  import { setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  let { client }: { client: TarolClient } = $props();
  setTarol(untrack(() => client));
  const roles = ['staff'];
  void roles;
`;
const roots = {
  baseline: `${head}  import { AppShell } from '@clorat/tarol-components';
</script>
<ThemeRoot messages={ui}><AppShell title="App" navLabel="Screens"><h1>Home</h1></AppShell></ThemeRoot>
`,
  runtime: `${head}  import { ScreenApp } from '@clorat/tarol-components';
  import { requests, rules, shapes } from './api.js';
  import { en } from './messages.js';
  import { app } from './screens.js';
</script>
<ThemeRoot messages={[en, ui]}><ScreenApp {app} api={{ requests, rules, shapes }} {roles} texts={en} title="App" navLabel="Screens" /></ThemeRoot>
`,
  generated: `${head}  import { en } from './messages.js';
  import App from './App.svelte';
</script>
<ThemeRoot messages={[en, ui]}><App {roles} /></ThemeRoot>
`,
};

const size = (b) => ({
  raw: b.length,
  gzip: gzipSync(b, { level: 9 }).length,
  br: brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length,
});

const rows = [];
for (const c of cases) {
  for (const variant of ['baseline', 'runtime', 'generated']) {
    const dir = join(work, `${c.name}-${variant}`);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    for (const f of ['screens.ts', 'access.ts', 'messages.ts']) cpSync(join(c.ui, f), join(dir, f));
    cpSync(c.api, join(dir, 'api.ts'));
    if (variant === 'generated')
      execFileSync('node', [join(here, 'gen-svelte.mjs'), join(c.ui, 'tarol-ui.json'), c.api, join(c.ui, 'messages.ts'), dir]);
    writeFileSync(join(dir, 'main.ts'), main);
    writeFileSync(join(dir, 'index.html'), html);
    writeFileSync(join(dir, 'Root.svelte'), roots[variant]);
    await build({
      root: dir,
      logLevel: 'error',
      configFile: false,
      plugins: [svelte()],
      build: { target: 'es2022', outDir: join(dir, 'dist'), emptyOutDir: true },
    });
    const assets = join(dir, 'dist/assets');
    const files = readdirSync(assets);
    const js = files.filter((f) => f.endsWith('.js'));
    const css = files.filter((f) => f.endsWith('.css'));
    const all = (list) => Buffer.concat(list.map((f) => readFileSync(join(assets, f))));
    rows.push({ case: c.name, variant, chunks: js.length, js: size(all(js)), css: size(all(css)) });
  }
}
const pad = (s, n) => String(s).padStart(n);
const lines = [
  'case          variant     chunks   js raw  js gzip   js br  css gzip  total gzip  total br',
  ...rows.map(
    (r) =>
      `${r.case.padEnd(13)} ${r.variant.padEnd(10)} ${pad(r.chunks, 7)} ${pad(r.js.raw, 8)} ${pad(r.js.gzip, 8)} ${pad(r.js.br, 7)} ${pad(r.css.gzip, 9)} ${pad(r.js.gzip + r.css.gzip, 11)} ${pad(r.js.br + r.css.br, 9)}`,
  ),
];
console.log(lines.join('\n'));
rmSync(work, { recursive: true, force: true });
