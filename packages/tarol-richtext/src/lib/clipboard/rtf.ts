/** Groups whose pictures don't stand in the text, or stand in it a second time for older programs. */
const aside = /^(nonshppict|shprslt|listpicture|header[lrf]?|footer[lrf]?|bkgnd|background|template)$/;

/**
 * The pictures in RTF, in the order of the text: Word on a desktop puts them only there, its HTML names files of the other
 * computer. Nothing stands for a picture in a form that no browser shows.
 */
export function picturesOf(rtf: string): (File | undefined)[] {
  const out: (File | undefined)[] = [];
  /** A picture that is being read. */
  let open: { type: string | undefined; hex: string[]; depth: number } | undefined;
  let depth = 0;
  /** How deep the group stands that doesn't count. */
  let skip = 0;
  const pieces = /[{}]|\\([a-z]{1,32})(-?\d{1,10})? ?|\\[^a-z]|[^{}\\]+/g;
  for (let found = pieces.exec(rtf); found; found = pieces.exec(rtf)) {
    const [piece, word, count] = found;
    if (piece === '{') depth++;
    else if (piece === '}') {
      depth--;
      if (open && depth < open.depth) {
        out.push(open.type === undefined ? undefined : fileOf(open.hex.join(''), open.type));
        open = undefined;
      }
      if (depth < skip) skip = 0;
    } else if (word === 'bin') pieces.lastIndex += Math.max(0, Number(count));
    else if (skip) continue;
    else if (word === undefined) {
      // what stands in groups of its own within a picture is about it
      if (open?.depth === depth) open.hex.push(piece);
    } else if (aside.test(word)) skip = depth;
    else if (open && word === 'defshp')
      open = undefined; // only the place of a shape
    else if (word === 'pict') open = { type: undefined, hex: [], depth };
    else if (open && (word === 'pngblip' || word === 'jpegblip')) open.type = `image/${word.slice(0, -4)}`;
  }
  return out;
}

function fileOf(hex: string, type: string): File | undefined {
  const digits = hex.replace(/[^\da-f]+/gi, '');
  const bytes = new Uint8Array(digits.length >> 1);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(digits.slice(i * 2, i * 2 + 2), 16);
  return bytes.length ? new File([bytes], '', { type }) : undefined;
}
