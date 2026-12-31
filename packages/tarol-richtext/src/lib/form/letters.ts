// Characters that nobody sees can't stand in a text (contract 1.3): the page takes them out, the check refuses them.
const never =
  /\u034f|\u17b4|\u17b5|[\p{VS}\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}\u115f\u1160\u2065\u2800\u3164\uffa0\ufff0-\ufff8\ufffc\ufdd0-\ufdef\u{e0000}-\u{e0fff}]/u;
const maybe = /[^\t\n\x20-\x7e\xa1-\xac\xae-\u02ff]/;

function bad(sign: string, code: number, before: number, breaks: boolean): boolean {
  if (breaks && (sign === '\n' || sign === '\t')) return false;
  if (!never.test(sign) && (code & 0xfffe) !== 0xfffe) return false;
  if (code === 0x200c || code === 0x200d) return before < 0x590 || before === 0x200c || before === 0x200d;
  if (code === 0xfe0e || code === 0xfe0f)
    return (
      before === 0xfe0e ||
      before === 0xfe0f ||
      (before < 0x2000 && !/[#*0-9\xa9\xae]/.test(String.fromCodePoint(before)))
    );
  return true;
}

/** The first character of a text that nobody would see, as `U+200B`; `breaks` allows line breaks and tabs. */
export function refused(text: string, breaks: boolean): string | undefined {
  if (breaks && !maybe.test(text)) return undefined;
  let before = 0;
  for (const sign of text) {
    const code = sign.codePointAt(0) ?? 0;
    if (bad(sign, code, before, breaks)) return `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
    before = code;
  }
  return undefined;
}

/** The text without the characters that nobody would see. */
export function clean(text: string, breaks = true): string {
  if (refused(text, breaks) === undefined) return text;
  let out = '';
  let before = 0;
  for (const sign of text) {
    const code = sign.codePointAt(0) ?? 0;
    if (bad(sign, code, before, breaks)) continue;
    out += sign;
    before = code;
  }
  return out;
}
