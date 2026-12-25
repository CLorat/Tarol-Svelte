// node --test: the release's SBOM (eng/sbom.mjs) lists the tarballs and what the lockfile resolved, and refuses what it
// can't identify.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lockedHash, sbom } from '../sbom.mjs';

const hash = Buffer.from('a hash');
const lock = `packages:

  '@scope/lib@2.0.0':
    resolution: {integrity: sha512-${hash.toString('base64')}}

  deep@3.0.0:
    resolution: {integrity: sha512-${hash.toString('base64')}}
    engines: {node: '>=18'}
`;
const manifests = {
  '/lib': { name: '@scope/lib', version: '2.0.0', license: 'MIT' },
  '/deep': { name: 'deep', version: '3.0.0', license: 'MIT OR ISC' },
};
const input = () => ({
  tarballs: [
    { json: { name: '@clorat/a', version: '1.0.0', license: 'AGPL-3.0-only' }, sha512: 'aa' },
    {
      json: {
        name: '@clorat/b',
        version: '1.0.0',
        dependencies: { '@clorat/a': '1.0.0', '@scope/lib': '2.0.0' },
        peerDependencies: { svelte: '^5' },
      },
      sha512: 'bb',
    },
  ],
  tree: [
    { name: '@clorat/a' },
    {
      name: '@clorat/b',
      dependencies: {
        '@scope/lib': { path: '/lib', dependencies: { deep: { path: '/deep' } } },
        svelte: { path: '/s' },
      },
    },
  ],
  lock,
  manifest: (path) => manifests[path],
  version: '1.0.0',
  timestamp: '2026-12-25T00:00:00Z',
});

test('lists the tarballs and what the lockfile resolved, without peers', () => {
  const bom = sbom(input());
  assert.deepEqual(
    bom.components.map((c) => c.purl),
    ['pkg:npm/%40clorat/a@1.0.0', 'pkg:npm/%40clorat/b@1.0.0', 'pkg:npm/%40scope/lib@2.0.0', 'pkg:npm/deep@3.0.0'],
  );
  assert.equal(bom.components[1].hashes[0].content, 'bb');
  assert.equal(bom.components[2].hashes[0].content, hash.toString('hex'));
  assert.deepEqual(bom.components[3].licenses, [{ expression: 'MIT OR ISC' }]);
  const on = Object.fromEntries(bom.dependencies.map((d) => [d.ref, d.dependsOn]));
  assert.deepEqual(on['pkg:npm/%40clorat/b@1.0.0'], ['pkg:npm/%40clorat/a@1.0.0', 'pkg:npm/%40scope/lib@2.0.0']);
  assert.deepEqual(on['pkg:npm/%40scope/lib@2.0.0'], ['pkg:npm/deep@3.0.0']);
  assert.deepEqual(sbom(input()), bom);
});

test('refuses an unresolved dependency, a package without a hash, another version and an empty release', () => {
  const unresolved = input();
  unresolved.tree[1].dependencies = {};
  assert.throws(() => sbom(unresolved), /needs @scope\/lib, which pnpm did not resolve/);
  assert.throws(() => sbom({ ...input(), lock: '' }), /@scope\/lib@2.0.0 has no sha512 integrity/);
  assert.throws(() => lockedHash(lock, 'deep', '3.0'), /deep@3.0 has no sha512/);
  assert.throws(() => sbom({ ...input(), version: '1.0.1' }), /is 1.0.0, the release is 1.0.1/);
  assert.throws(() => sbom({ ...input(), tarballs: [] }), /no .tgz file/);
});
