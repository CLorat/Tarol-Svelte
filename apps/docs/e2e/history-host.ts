import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** The history host's URL: TAROL_HISTORY_URL, default :5090 (the page's VITE_TAROL_HISTORY_API default). */
export const historyApi = process.env['TAROL_HISTORY_URL'] ?? 'http://localhost:5090';
const pidFile = join(import.meta.dirname, '.history-host.pid');

const ready = async (): Promise<boolean> => {
  try {
    return (await fetch(`${historyApi}/health`)).ok;
  } catch {
    return false;
  }
};

/**
 * Starts e2e/history-host (built with `dotnet build apps/docs/e2e/history-host`, Tarol-Net from TAROL_NET or the sibling
 * checkout) unless TAROL_HISTORY_URL names a running one or one is up, and waits for /health (at most 60 s).
 */
export async function startHistoryHost(): Promise<void> {
  if (!process.env['TAROL_HISTORY_URL'] && !(await ready())) {
    const dll = join(import.meta.dirname, 'history-host/bin/Debug/net11.0/HistoryHost.dll');
    if (!existsSync(dll)) throw new Error('e2e: build the history host first: dotnet build apps/docs/e2e/history-host');
    const child = spawn('dotnet', [dll], {
      detached: true,
      stdio: 'ignore',
      env: { ...process.env, ASPNETCORE_URLS: historyApi },
    });
    child.unref();
    writeFileSync(pidFile, String(child.pid));
  }
  const until = Date.now() + 60_000;
  while (!(await ready())) {
    if (Date.now() > until) throw new Error(`e2e: ${historyApi}/health did not answer within 60 s`);
    await new Promise((r) => setTimeout(r, 500));
  }
}

/** Stops the host {@link startHistoryHost} started. */
export function stopHistoryHost(): void {
  if (!existsSync(pidFile)) return;
  const pid = Number(readFileSync(pidFile, 'utf8'));
  rmSync(pidFile);
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    // already gone
  }
}
