import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * The rentals host: TAROL_SCREENS_API when it runs (default http://127.0.0.1:5090), else started from a Tarol-Language
 * checkout (TAROL_LANGUAGE, default the sibling folder `../Tarol-Language`) with `dotnet run` in Development, which
 * turns on its development sign-in (`Bearer dev:<user>:<roles>`).
 */
export const host = {
  api: process.env['TAROL_SCREENS_API'] ?? 'http://127.0.0.1:5090',
  project: join(
    resolve(process.env['TAROL_LANGUAGE'] ?? join(import.meta.dirname, '../../../../Tarol-Language')),
    'examples/rentals/net/Rentals.Host',
  ),
};
// in the app's own (ignored) test-results folder, not the shared temp folder another user could write to
const pidDir = join(import.meta.dirname, '..', 'test-results');
const pidFile = join(pidDir, 'host.pid');

async function up(): Promise<boolean> {
  try {
    return (await fetch(`${host.api}/openapi/v1.json`)).ok;
  } catch {
    return false;
  }
}

/** Starts the host unless it runs; remembers the process it started for {@link stopHost}. */
export async function startHost(): Promise<void> {
  if (await up()) return;
  if (!existsSync(host.project)) {
    throw new Error(
      `the rentals host is not running at ${host.api} and ${host.project} does not exist (set TAROL_LANGUAGE)`,
    );
  }
  const child = spawn('dotnet', ['run', '--project', host.project, '--urls', host.api], {
    env: { ...process.env, ASPNETCORE_ENVIRONMENT: 'Development' },
    stdio: 'ignore',
    detached: true,
  });
  child.unref();
  mkdirSync(pidDir, { recursive: true });
  writeFileSync(pidFile, String(child.pid));
  for (let i = 0; i < 240; i++) {
    if (await up()) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`the rentals host did not answer at ${host.api}`);
}

/** Stops the host this run started (none when it ran before). */
export function stopHost(): void {
  if (!existsSync(pidFile)) return;
  const pid = Number(readFileSync(pidFile, 'utf8'));
  rmSync(pidFile);
  try {
    process.kill(-pid);
  } catch {
    // already gone
  }
}
