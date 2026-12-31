// A value in the words of the input that edits it, for "changed meanwhile".
import type { Translate } from '@clorat/tarol-design';

/** A choice of an input: the backend's value and its text. */
interface Option {
  readonly value: unknown;
  readonly label: string;
}

/**
 * The value of an input of this type (FormField's `type`, a shape's): a choice's text, a date in the app's language, a number with every
 * digit the input has; `''` for nothing.
 */
export function words(v: unknown, type: string, options: readonly Option[], t: Translate): string {
  const choice = options.find((o) => o.value === v);
  if (choice) return choice.label;
  if (typeof v === 'boolean') return t(v ? 'ui.yes' : 'ui.no');
  if (typeof v === 'number') return v.toLocaleString(t.locale, { maximumFractionDigits: 20, useGrouping: false });
  if (!v) return '';
  const text = v as string;
  if (type === 'datetime') return new Date(text).toLocaleString(t.locale);
  if (type === 'date') return new Date(text).toLocaleDateString(t.locale, { timeZone: 'UTC' });
  return text;
}
