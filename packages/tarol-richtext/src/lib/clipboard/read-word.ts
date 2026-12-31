import type { Style } from './read-style.js';

const roman: Readonly<Record<string, number>> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };

function romanOf(letters: string): number {
  const each = Array.from(letters, (c) => roman[c] ?? 0);
  return each.reduce((sum, n, i) => sum + (n < (each[i + 1] ?? 0) ? -n : n), 0);
}

/** The number that the sign of an item says: 3 for `3.`, `1.3.`, `c)` and `iii.`; 0 if it says none. */
function numberOf(sign: string, format: string): number {
  const digits = /(\d+)\D*$/.exec(sign)?.[1];
  if (digits) return Number(digits.slice(0, 6));
  const letters = /([a-z]{1,8})[^a-z]*$/.exec(sign.toLowerCase())?.[1] ?? '';
  if (!letters) return 0;
  if (format.startsWith('roman') || (!format.startsWith('alpha') && /^(i|[ivxlc]{2,})$/.test(letters)))
    return romanOf(letters);
  return Array.from(letters).reduce((n, c) => n * 26 + c.charCodeAt(0) - 96, 0);
}

/**
 * What an item of Word is: its sign as Word shows it (`1.`, `·`, `o`), and the rule of its list, which may be missing.
 * Its number is what Word shows, 0 for a bullet.
 */
export function signOf(sign: string, rule: Style | undefined): number {
  const format = rule?.get('mso-level-number-format') ?? (rule ? 'arabic' : '');
  if (/bullet|image|none/.test(format)) return 0;
  // without a rule an "o" is a bullet, an "o." a letter
  if (!format && !/\d|[.)]$/.test(sign)) return 0;
  return numberOf(sign, format) || (sign ? 0 : 1);
}

const table = (signs: string): ReadonlyMap<string, string> =>
  new Map(signs.split(' ').map((two) => [two.slice(0, 1), two.slice(1)]));

// Letters that are signs in the fonts of Office. In another font they would be letters again: the arrow that Word makes
// of "-->" is an "à" of Wingdings.
const wingdings = table('à→ ß← á↑ â↓ è➔ ð⇨ ü✓ û✗ þ☑ ý☒ ¨☐ o☐ q❑ J☺ K😐 L☹ l● n■ §▪ Ø➢ v❖ u◆ ã↖ ä↗ å↙ æ↘ (☎ *✉ !✏');
const symbol = table(
  '·• °° ±± ´× ¸÷ £≤ ³≥ ¹≠ »≈ ¥∞ Ö√ å∑ ®→ ¬← ¯↓ «↔ Þ⇒ Ü⇐ Û⇔ aα bβ gγ dδ eε zζ hη qθ kκ lλ mμ nν xξ pπ rρ sσ tτ fφ cχ yψ wω DΔ GΓ QΘ LΛ PΠ SΣ FΦ YΨ WΩ',
);

/** The signs that a font of Office has in the place of letters. */
export const signsOf = (font: string): ReadonlyMap<string, string> | undefined =>
  /^["']?wingdings["']?(,|$)/.test(font) ? wingdings : /^["']?symbol["']?(,|$)/.test(font) ? symbol : undefined;

/** Writes a text of such a font. Some programs write its signs 0xF000 higher, where nobody else has letters. */
export const readable = (text: string, signs: ReadonlyMap<string, string>): string =>
  text.replace(/\S/gu, (c) => {
    const code = c.charCodeAt(0);
    return signs.get(code >= 0xf000 && code < 0xf100 ? String.fromCharCode(code - 0xf000) : c) ?? c;
  });

const signs = (from: string, to: string): ReadonlyMap<string, string> =>
  new Map(Array.from(from, (c, i) => [c, to.charAt(i)]));
const raised = signs('0123456789+-−=()n', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁼⁽⁾ⁿ');
const lowered = signs('0123456789+-−=()', '₀₁₂₃₄₅₆₇₈₉₊₋₋₌₍₎');

/** Raised or lowered letters with signs of their own: m² is something else than m2. Nothing if one of them has none. */
export function raise(text: string, up: boolean): string | undefined {
  const all = up ? raised : lowered;
  const out = Array.from(text.trim(), (c) => all.get(c));
  return out.includes(undefined) ? undefined : text.replace(text.trim(), out.join(''));
}
