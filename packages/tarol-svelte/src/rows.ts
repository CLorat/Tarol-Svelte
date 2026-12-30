/**
 * The rows with the next page's: a row that is in both (it moved between the two reads) stays in its place with its newer
 * value. The same key twice inside one page is a mistake in the key, so both rows stay for the table to report.
 */
export function append<T>(rows: readonly T[], page: readonly T[], key?: (row: T) => string): readonly T[] {
  const all = [...rows];
  const places = new Map(key ? rows.map((row, i) => [key(row), i]) : []);
  for (const row of page) {
    const k = key?.(row) ?? '';
    all[places.get(k) ?? all.length] = row;
    places.delete(k);
  }
  return all;
}
