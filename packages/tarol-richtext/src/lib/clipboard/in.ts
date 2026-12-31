import type { PasteRule } from '../extension.js';
import type { TextRules } from '../form/check.js';
import type { Lost } from '../model/allowed.js';
import type { Slice } from './slice.js';

/** What another program put on the clipboard, or what somebody drops. */
export interface Outside {
  /** `text/html`, or nothing. */
  readonly html: string;
  /** `text/plain`, or nothing. */
  readonly text: string;
  /** `text/rtf`, or nothing: only there Word puts its pictures. */
  readonly rtf: string;
  /** Its files. */
  readonly files: readonly File[];
}

/** What decides how it is read. */
export interface Reading {
  /** What the field allows. */
  readonly rules: TextRules;
  /** Elements that an application reads itself, asked first. */
  readonly paste: readonly PasteRule[];
}

/** What was read. */
export interface Incoming {
  /** The parts. A picture that has to be sent first has `~0`, `~1`, … as its `image`: a place in `pictures`. */
  readonly slice: Slice;
  /** The pictures to send. */
  readonly pictures: readonly File[];
  /** What didn't come along. */
  readonly lost: Partial<Lost>;
}

/** Reads what comes from outside. Nothing if there is only plain text in it, or nothing that can be used. */
export function readOutside({ html, text, files }: Outside, { rules }: Reading): Incoming | undefined {
  const pictures = files.filter((f) => f.type.startsWith('image/'));
  if (html || text || !pictures.length) return undefined;
  if (!rules.images)
    return { slice: { parts: [], open: [false, false] }, pictures: [], lost: { pictures: pictures.length } };
  const parts = pictures.map((_, i) => ({ id: '', kind: 'image', image: `~${String(i)}` }));
  return { slice: { parts, open: [false, false] }, pictures, lost: {} };
}
