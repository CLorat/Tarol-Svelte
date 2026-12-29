/** The rows with each key once: in the place of its first row, as its last one says (a later page is newer). */
export function onceBy<T>(rows: readonly T[], key: ((row: T) => string) | undefined): readonly T[] {
  return key ? [...new Map(rows.map((row) => [key(row), row])).values()] : rows;
}
