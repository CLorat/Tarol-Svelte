// An exception of osv-scanner.toml names the package and version it is for. One whose version has left the lockfile would
// stay silent when the advisory comes back with another package.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('every exception of osv-scanner.toml is for a version that pnpm-lock.yaml still has', () => {
  const locked = read('pnpm-lock.yaml').split('\n');
  const reasons = read('osv-scanner.toml')
    .split('\n')
    .filter((line) => line.startsWith('reason = "'))
    .map((line) => line.slice('reason = "'.length));
  const gone = reasons.filter((reason) => {
    const [name, version] = reason.split(',')[0].split(' ');
    return !locked.some((line) => line.trim().replaceAll("'", '').startsWith(`${name}@${version}:`));
  });
  assert.deepEqual(gone, []);
});
