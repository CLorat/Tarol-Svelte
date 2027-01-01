// The few words about places that a page without a plan needs too: a cell of a list, a change history. The views of plans have
// the same ones under the same ids (plans/words.ts); they load with a plan, these don't wait for one.

/** tarol-design's translator, as far as it is needed here. */
export interface WordsFor {
  (id: string, params?: Readonly<Record<string, string | number | undefined>>): string;
  /** Whether the app's messages have an id. */
  readonly has?: (id: string) => boolean;
  /** Their language. */
  readonly locale?: string | undefined;
}

/** In English and in German. */
export const placeWords = {
  'plan.unplaced': ['Not placed yet', 'Noch nicht eingezeichnet'],
  'plan.somewhere': ['Placed on a plan', 'Auf einem Plan eingezeichnet'],
  'plan.otherSpot': ['another spot', 'eine andere Stelle'],
} as const;

/** One of them: the app's own, if its messages have it. */
export const placeWord = (t: WordsFor, id: keyof typeof placeWords): string =>
  t.has?.(id) ? t(id) : placeWords[id][t.locale?.startsWith('de') ? 1 : 0];
