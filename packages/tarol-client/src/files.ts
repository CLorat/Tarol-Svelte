import type { ReadOptions, TarolClient } from './client.js';
import type { Result } from './result.js';

/** A signed link to a stored file: the answer of a file view's `?link` (Tarol-Net step FI-D). */
export interface FileLink {
  /**
   * The URL that serves the file without a token until `expiresAt`, for `<img src>` or a download. The backend answers a
   * path on its own origin (`/tarol/files/…`); it is resolved against the client's base URL when that is absolute, else
   * it stays a path on the page's origin (a proxy in front of the backend forwards `/tarol/files` too).
   */
  readonly url: string;
  /** When the link stops working (ISO 8601); ask for a new one after it. */
  readonly expiresAt: string;
}

/**
 * Asks a file view (`x-tarol-kind: file`, e.g. `GET /bikes/{bike}/photo`) for a signed link to its file. The view's
 * authorization runs with the client's token; the link itself needs none. A view without a file answers 404
 * `File.NotFound`. Not cached: every call signs a new link.
 */
export async function fileLink(
  client: TarolClient,
  path: string,
  options: Omit<ReadOptions, 'query'> = {},
): Promise<Result<FileLink>> {
  const r = await client.read<FileLink>(path, { ...options, query: { link: '' } });
  if (!r.ok) return r;
  const base = client.url('/');
  const url = /^[a-z][a-z\d+.-]*:/i.test(base) ? new URL(r.value.url, base).href : r.value.url;
  return { ...r, value: { url, expiresAt: r.value.expiresAt } };
}
