const signs = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** A new id for a part, a row or a column: 8 letters and digits nobody can guess, so it never meets another. */
export function newId(): string {
  let id = '';
  while (id.length < 8)
    // 252 is 7 times 36: what is above would make some signs more likely
    for (const byte of crypto.getRandomValues(new Uint8Array(12)))
      if (byte < 252 && id.length < 8) id += signs.charAt(byte % 36);
  return id;
}
