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

/** A file an operation made (Tarol-Net `FileAnswer`): `run`'s value for a request with `file: true`. */
export interface FileAnswer {
  /** The content; its `type` is the answer's content type. */
  readonly blob: Blob;
  /** The name the backend gave it (`Content-Disposition`), if any. */
  readonly name?: string;
}

/** Reads an OK answer as a {@link FileAnswer}, a problem with `decode`. */
export const fileOr =
  (decode: (response: Response) => Promise<unknown>) =>
  async (response: Response): Promise<unknown> => {
    if (!response.ok) return decode(response);
    const name = fileName(response.headers.get('content-disposition') ?? '');
    return { blob: await response.blob(), ...(name ? { name } : {}) } satisfies FileAnswer;
  };

/** The name of a `Content-Disposition`: `filename*` (UTF-8) before `filename`. */
function fileName(disposition: string): string | undefined {
  const encoded = /filename\*=utf-8''([^;]+)/i.exec(disposition)?.[1];
  if (encoded)
    try {
      return decodeURIComponent(encoded.trim());
    } catch {
      // not percent-encoded: the plain name
    }
  const m = /filename=(?:"([^"]*)"|([^;]+))/i.exec(disposition);
  return m?.[1] ?? m?.[2]?.trim();
}

/** Saves a file an operation made, as a click on a download link does; without a name of its own it is called `name`. */
export function saveFile(file: FileAnswer, name = 'download'): void {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name ?? name;
  link.click();
  // the browser has read the URL by then; revoking it at once stops the download in some
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}
