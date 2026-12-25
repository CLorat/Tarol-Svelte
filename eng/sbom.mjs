#!/usr/bin/env node
// The software bill of materials of a release: CycloneDX 1.6, JSON (docs/migration/release.md "The SBOM").
//   node eng/sbom.mjs <folder with the .tgz files> <version>     print the SBOM to stdout
// It is read from what was packed: one component per tarball, with the SHA-512 of the file `publish` pushes and the
// dependencies of the package.json inside. The other packages are what the lockfile resolved, with its integrity hashes.
// Peer dependencies (svelte) are the application's and not listed. The same commit and tarballs give the same bytes.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { registry, versionOf } from './release.mjs';

const purl = (name, version) => `pkg:npm/${name.replaceAll('@', '%40')}@${version}`;

/** The SHA-512 (hex) of `name@version` in pnpm-lock.yaml. */
export function lockedHash(lock, name, version) {
  const key = `${name}@${version}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`^ {2}'?${key}'?:\\n {4}resolution: \\{integrity: sha512-([^,}]+)`, 'm').exec(lock);
  if (!m) throw new Error(`${name}@${version} has no sha512 integrity in pnpm-lock.yaml`);
  return Buffer.from(m[1], 'base64').toString('hex');
}

const component = (json, sha512) => ({
  type: 'library',
  'bom-ref': purl(json.name, json.version),
  name: json.name,
  version: json.version,
  hashes: [{ alg: 'SHA-512', content: sha512 }],
  ...(json.license
    ? { licenses: [/^[\w.+-]+$/.test(json.license) ? { license: { id: json.license } } : { expression: json.license }] }
    : {}),
  purl: purl(json.name, json.version),
});

/**
 * The SBOM of the release. `tarballs`: `{ json, sha512 }` of each; `tree`: what `pnpm list -r --prod --json` prints;
 * `manifest(path)`: the package.json in an installed package's folder.
 */
export function sbom({ tarballs, tree, lock, manifest, version, timestamp }) {
  if (tarballs.length === 0) throw new Error('no .tgz file');
  const ours = new Map(tarballs.map((t) => [t.json.name, t]));
  const components = new Map();
  const edges = new Map();
  const add = (json, hash) => {
    const ref = purl(json.name, json.version);
    if (!components.has(ref)) components.set(ref, component(json, hash()));
    if (!edges.has(ref)) edges.set(ref, new Set());
    return ref;
  };
  const walk = (parent, names, resolved, seen) => {
    for (const name of names) {
      const own = ours.get(name);
      if (own) {
        edges.get(parent).add(purl(name, own.json.version));
        continue;
      }
      const found = resolved?.[name];
      if (!found?.path) throw new Error(`${parent} needs ${name}, which pnpm did not resolve`);
      const json = manifest(found.path);
      const ref = add(json, () => lockedHash(lock, json.name, json.version));
      edges.get(parent).add(ref);
      if (seen.has(ref)) continue;
      seen.add(ref);
      walk(ref, Object.keys(found.dependencies ?? {}), found.dependencies, seen);
    }
  };
  for (const { json, sha512 } of tarballs) {
    if (json.version !== version) throw new Error(`${json.name} is ${json.version}, the release is ${version}`);
    const ref = add(json, () => sha512);
    components.get(ref).externalReferences = [{ type: 'distribution', url: registry }];
    const project = tree.find((p) => p.name === json.name);
    if (!project) throw new Error(`${json.name} is not in the workspace`);
    walk(ref, Object.keys(json.dependencies ?? {}), project.dependencies, new Set());
  }
  const top = `pkg:github/clorat/tarol-svelte@v${version}`;
  edges.set(top, new Set(tarballs.map((t) => purl(t.json.name, version))));
  const byKey = ([a], [b]) => (a < b ? -1 : 1);
  const body = {
    metadata: {
      timestamp,
      component: {
        type: 'framework',
        'bom-ref': top,
        name: 'tarol-svelte',
        version,
        licenses: [{ license: { id: 'AGPL-3.0-only' } }],
        purl: top,
        externalReferences: [{ type: 'vcs', url: 'https://github.com/CLorat/Tarol-Svelte' }],
      },
    },
    components: [...components].sort(byKey).map(([, c]) => c),
    dependencies: [...edges].sort(byKey).map(([ref, on]) => ({ ref, dependsOn: [...on].sort() })),
  };
  // a UUID (version 8, "custom") of the content: the same content, the same serial number
  const h = createHash('sha256').update(JSON.stringify(body)).digest('hex');
  const serial = `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
  return {
    $schema: 'http://cyclonedx.org/schema/bom-1.6.schema.json',
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    serialNumber: `urn:uuid:${serial}`,
    version: 1,
    ...body,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const [folder, wanted] = process.argv.slice(2);
    if (!folder || !wanted) throw new Error('usage: sbom.mjs <folder with the .tgz files> <version>');
    const root = new URL('..', import.meta.url).pathname;
    const run = (command, ...args) => execFileSync(command, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
    const tarballs = readdirSync(folder)
      .filter((f) => f.endsWith('.tgz'))
      .sort()
      .map((f) => ({
        json: JSON.parse(execFileSync('tar', ['-xOzf', join(folder, f), 'package/package.json'], { encoding: 'utf8' })),
        sha512: createHash('sha512')
          .update(readFileSync(join(folder, f)))
          .digest('hex'),
      }));
    const bom = sbom({
      tarballs,
      tree: JSON.parse(
        run('pnpm', 'list', '-r', '--prod', '--depth', 'Infinity', '--json', '--filter', './packages/**'),
      ),
      lock: readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8'),
      manifest: (path) => JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')),
      version: versionOf(wanted),
      timestamp: new Date(Number(run('git', 'log', '-1', '--format=%ct')) * 1000).toISOString().replace('.000', ''),
    });
    process.stdout.write(`${JSON.stringify(bom, null, 2)}\n`);
  } catch (e) {
    console.error(`::error::sbom: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}
