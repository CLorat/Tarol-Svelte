// What a browser does with a drawing before it is sent: it looks at it, makes it as large as a server takes, and a small one.
import type { PlanSize } from './stored.js';

/** What a server takes (Tarol.Plans). */
export const limits = {
  sheets: 50,
  name: 80,
  bytes: 10 * 1024 * 1024,
  pixels: 25_000_000,
  small: { side: 1600, bytes: 1024 * 1024 },
} as const;
/** The size that a larger picture gets. */
const fewer = 24_000_000;

/** Why a file can't be a sheet. `code` is the id of the words. */
export class Refused extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** A drawing that somebody chose. */
export interface Drawing extends PlanSize {
  readonly file: File;
  readonly type: 'image/jpeg' | 'image/png' | 'image/webp';
  /** Where it can be seen, until `forget`. */
  readonly url: string;
  /** Whether it has to be drawn anew: a camera wrote into it that it is turned, or it is several pictures that follow each other. */
  readonly anew: boolean;
}

const starts = (bytes: Uint8Array, text: string, from = 0): boolean =>
  Array.from(text, (c) => c.charCodeAt(0)).every((c, i) => bytes[from + i] === c);

/** Whether these letters stand somewhere in it. */
const has = (bytes: Uint8Array, text: string): boolean => new TextDecoder('latin1').decode(bytes).includes(text);

/** What the file is, whatever its name says. */
function typeOf(bytes: Uint8Array): Drawing['type'] | undefined {
  if (starts(bytes, '\xff\xd8\xff')) return 'image/jpeg';
  if (starts(bytes, '\x89PNG\r\n\x1a\n')) return 'image/png';
  return starts(bytes, 'RIFF') && starts(bytes, 'WEBP', 8) ? 'image/webp' : undefined;
}

/** Whether what a camera wrote (Exif, tag 274) says that the picture stands on its side or its head. */
function isTurned(bytes: Uint8Array): boolean {
  for (let i = 0; i < bytes.length - 20; i++) {
    if (bytes[i + 1] !== 0x78 && bytes[i + 1] !== 0x58) continue;
    const jpeg = starts(bytes, 'Exif\0\0', i);
    if (!jpeg && !starts(bytes, 'eXIf', i)) continue;
    const exif = new DataView(bytes.buffer, bytes.byteOffset + i + (jpeg ? 6 : 4));
    try {
      const little = exif.getUint8(0) === 0x49;
      const first = exif.getUint32(4, little);
      for (let n = exif.getUint16(first, little), at = first + 2; n > 0; n--, at += 12)
        if (exif.getUint16(at, little) === 274) return exif.getUint16(at + 8, little) !== 1;
      return false;
    } catch {
      // it ends before what it says: drawn anew, it says nothing any more
      return true;
    }
  }
  return false;
}

/** Looks at a file: what it is, and how large. */
export async function look(file: File, doc: Document): Promise<Drawing> {
  if (file.size === 0) throw new Refused('File.Empty');
  const bytes = new Uint8Array(await file.slice(0, 128 * 1024).arrayBuffer());
  const type = typeOf(bytes);
  if (!type) throw new Refused(starts(bytes, '%PDF') || /\.pdf$/i.test(file.name) ? 'plan.pdf' : 'plan.noKind');
  const url = URL.createObjectURL(file);
  const img = doc.createElement('img');
  try {
    await new Promise((done, failed) => {
      img.onload = done;
      img.onerror = failed;
      img.src = url;
    });
    const { naturalWidth: width, naturalHeight: height } = img;
    // a server counts the pixels of all the pictures in a moving one, and a plan stands still
    const anew =
      type === 'image/webp' ? has(bytes, 'ANIM') : isTurned(bytes) || (type === 'image/png' && has(bytes, 'acTL'));
    return { file, type, url, width, height, anew };
  } catch {
    URL.revokeObjectURL(url);
    throw new Refused('plan.broken');
  }
}

export const forget = ({ url }: Drawing): void => {
  URL.revokeObjectURL(url);
};

/** One way to write a picture: what it is, and how good. */
type Way = readonly [type: string, quality?: number];
const lossy: readonly Way[] = [
  ['image/webp', 0.9],
  ['image/webp', 0.75],
  // a browser that can't write WebP
  ['image/jpeg', 0.85],
  ['image/jpeg', 0.65],
];

/** Draws a picture anew, upright, at most this large: in the first way that is small enough, or else smaller. */
async function draw(
  from: Drawing,
  pixels: number,
  ways: readonly Way[],
  most: number,
  side = Infinity,
): Promise<PlanSize & { blob: Blob }> {
  const less = Math.min(1, Math.sqrt(pixels / (from.width * from.height)));
  let width = Math.max(1, Math.floor(from.width * less));
  for (; ; width = Math.floor(width * 0.8)) {
    // the other side follows from this one: the proportions stay as near as whole pixels come
    // one that is hardly wider than a pixel can't get narrower
    const height = Math.min(side, Math.max(1, Math.round((from.height * width) / from.width)));
    // a small one is drawn as it is, but none is made that small
    if (width < 1 || (width < from.width && width < 200 && height < 200)) throw new Refused('Plan.PictureTooLarge');
    // the browser makes it smaller while it reads it, beside the page
    const drawn = await createImageBitmap(from.file, {
      resizeWidth: width,
      resizeHeight: height,
      resizeQuality: 'high',
    });
    const canvas = new OffscreenCanvas(width, height);
    const on = canvas.getContext('2d');
    if (!on) throw new Refused('plan.broken');
    on.drawImage(drawn, 0, 0);
    drawn.close();
    for (const [type, quality] of ways) {
      if (type === 'image/jpeg') {
        // where one can see through, paper is white
        on.globalCompositeOperation = 'destination-over';
        on.fillStyle = 'white';
        on.fillRect(0, 0, width, height);
      }
      const blob = await canvas.convertToBlob({ type, ...(quality === undefined ? {} : { quality }) });
      if (blob.type === type && blob.size <= most) return { blob, width, height };
    }
  }
}

/** What is sent for a sheet. */
export interface Prepared extends PlanSize {
  readonly picture: Blob;
  /** Only for one that isn't small itself. */
  readonly small: Blob | undefined;
}

/**
 * Makes a drawing ready. It is sent as it is if the server takes it and it stands upright; else it is drawn anew, a drawing of
 * lines without loss while that is small enough. The small one is what a phone shows first.
 */
export async function prepare(from: Drawing): Promise<Prepared> {
  const { file, width, height, type } = from;
  const fine = !from.anew && width * height <= limits.pixels && file.size <= limits.bytes;
  const { blob: picture, ...size } = fine
    ? // what it is, whatever its name says: a server compares the two
      { blob: file.type === type ? file : file.slice(0, file.size, type), width, height }
    : await draw(
        from,
        fewer,
        type === 'image/jpeg' ? [['image/jpeg', 0.92], ...lossy] : [['image/png'], ...lossy],
        limits.bytes,
      );
  const side = Math.max(width, height);
  if (side <= limits.small.side) return { picture, ...size, small: undefined };
  // as many pixels as there are when the longer side has 1,600; rounded down, so that it never has one more
  const pixels = width * height * (limits.small.side / side) ** 2;
  return { picture, ...size, small: (await draw(from, pixels, lossy, limits.small.bytes, limits.small.side)).blob };
}

/** A name for a sheet from that of its file: "ground_floor.png" is "ground floor". */
export function nameOf(file: string): string {
  return file
    .replace(/\.[^.]{1,5}$/, '')
    .replace(/_+/g, ' ')
    .trim();
}

/** What makes two names the same for the server, which ignores capitals letter by letter. */
export const sameName = (name: string): string =>
  Array.from(name, (c) => (c.toUpperCase().length === c.length ? c.toUpperCase() : c)).join('');

/** A name that no other sheet has: "Plan", "Plan 2". */
export function freeName(name: string, others: readonly string[]): string {
  const taken = new Set(others.map(sameName));
  for (let n = 1; ; n++) {
    const end = n === 1 ? '' : ` ${String(n)}`;
    // not in the middle of a character
    const free =
      name
        .slice(0, limits.name - end.length)
        .replace(/[\ud800-\udbff]$/, '')
        .trimEnd() + end;
    if (!taken.has(sameName(free))) return free;
  }
}
