import type { PasteRule } from '../extension.js';
import { limits, type TextRules } from '../form/check.js';
import { partJson } from '../form/normal.js';
import type { Part } from '../form/types.js';
import { nothingLost, type Lost } from '../model/allowed.js';
import { has, readHtml, says, type Tag } from './read-html.js';
import { altOf, Reader, type Program } from './read-lines.js';
import { picturesOf } from './rtf.js';
import type { Slice } from './slice.js';
import { readTabs } from './tabs.js';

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

const incoming = (
  parts: readonly Part[],
  lost: Partial<Lost>,
  pictures: readonly File[] = [],
  open = false,
): Incoming => ({
  slice: { parts, open: [open, open && parts.length === 1] },
  pictures,
  lost,
});

const fits = (parts: readonly Part[]): boolean => {
  let bytes = 0;
  // the ids are still missing
  for (const p of parts) bytes += new TextEncoder().encode(partJson(p)).length + 9;
  return parts.length <= limits.parts && bytes <= limits.bytes;
};
const tooLong = incoming([], { tooLong: 1 });

/** Which program it comes from, as it says itself. */
function programOf(html: string): Program {
  if (/docs-internal-guid|google-sheets-html/.test(html)) return 'google';
  if (/office:excel|content="?Excel/.test(html) && !html.includes('office:word')) return 'excel';
  if (/office:word|class="?Mso|style=['"][^'"]{0,500}mso-/.test(html)) return 'word';
  return /content="(Libre|Open)Office/.test(html) ? 'office' : 'web';
}

/** The same elements for the applications that want to read them. They stand in no page, so they load and run nothing. */
function elementsOf(body: Tag): Map<Tag, Element> {
  const page = document.implementation.createHTMLDocument('');
  const out = new Map<Tag, Element>([[body, page.body]]);
  const add = (tag: Tag, into: Element): void => {
    for (const inner of tag.inner) {
      if (typeof inner === 'string') {
        into.append(inner);
        continue;
      }
      const element = page.createElement(/^[a-z][\w:-]*$/.test(inner.name) ? inner.name : 'span');
      for (const [name, value] of inner.attributes)
        // a page that forbids styles would tell its server about each
        if (/^[a-z_][\w:.-]*$/.test(name) && !name.startsWith('on') && name !== 'style' && name !== 'srcdoc')
          element.setAttribute(name, value);
      into.append(element);
      out.set(inner, element);
      add(inner, element);
    }
  };
  add(body, page.body);
  return out;
}

/** Pictures alone: a photo, a part of the screen, or one copied out of a page, which brings a piece of HTML along. */
function alone(files: readonly File[], { images }: TextRules, body?: Tag): Incoming {
  if (!images) return incoming([], { pictures: files.length });
  const named: Tag[] = [];
  if (body) has(body, (t) => typeof t !== 'string' && t.name === 'img' && !named.push(t));
  const alt = files.length === 1 && named.length === 1 && named[0] ? altOf(named[0]) : {};
  return incoming(
    files.map((_, i) => ({ id: '', kind: 'image', image: `~${String(i)}`, ...alt })),
    {},
    files,
  );
}

/** Plain text that nobody could store. A large table of Excel is there all the same, as far as it goes. */
function largeText(text: string): Incoming {
  const lost = nothingLost();
  const table = readTabs(text.replace(/\r\n?/g, '\n').split('\n'), lost);
  return table && fits([table]) ? incoming([table], { cut: lost.cut }) : tooLong;
}

const words = (text: string): string => text.normalize('NFC').replace(/\s+/g, ' ').trim();

/** Reads what comes from outside. Nothing if there is only plain text in it, or nothing that can be used. */
export function readOutside({ html, text, rtf, files }: Outside, { rules, paste }: Reading): Incoming | undefined {
  const pictures = files.filter((f) => f.type.startsWith('image/'));
  const read = html ? readHtml(html) : undefined;
  if (!read) {
    if (text.length > limits.bytes) return largeText(text);
    return html ? (text ? undefined : tooLong) : !text && pictures.length ? alone(pictures, rules) : undefined;
  }
  const { body } = read;
  // Excel adds a picture of the cells, which nobody wants beside the cells
  if (pictures.length && !says(body) && !has(body, (t) => typeof t !== 'string' && t.name === 'table'))
    return alone(pictures, rules, body);

  const elements = paste.length && typeof document !== 'undefined' ? elementsOf(body) : new Map<Tag, Element>();
  const reader = new Reader(read, programOf(html), rules, paste, elements, rtf ? picturesOf(rtf) : []);
  const parts = reader.read();
  if (reader.tooLong || !fits(parts)) return tooLong;
  const lost = Object.fromEntries(Object.entries(reader.lost).filter(([, n]) => n > 0));
  const nothing = Object.keys(lost).length === 0;
  if (!parts.length) return nothing ? undefined : incoming([], lost);
  const [only] = parts;
  const line = parts.length === 1 && only?.kind === 'paragraph' && !only.level && !only.style;
  // the words alone take the look of the place they come to
  const [run, more] = only?.runs ?? [];
  if (line && nothing && !more && run && Object.keys(run).length === 1 && words(run.text ?? '') === words(text))
    return undefined;
  return incoming(parts, lost, reader.pictures, line || reader.inline);
}
