import { getMessages, translator, type Catalogue, type MessageParams, type Translate } from '@clorat/tarol-design';

/** The words of a component in both languages. */
export interface Words {
  readonly en: Catalogue;
  readonly de: Catalogue;
}

/** Says something by its name behind `richtext.`; of several things with their number `n`, of one with the form for one. */
export interface Say {
  (name: string, params?: MessageParams): string;
  /** Whether there are words for it. */
  has(name: string): boolean;
  /** The words of the application for one of its own keys (`richtext.style.note`), else the key as a word: `Note`. */
  own(sort: 'style' | 'target' | 'kind', key: string): string;
  /** The language: `de` or `en`. */
  readonly language: 'de' | 'en';
}

/**
 * What says the words of a component: those of the application if its messages have them, else the component's own, so
 * nobody has to know them to use it. Call it while the component is made.
 */
export function wordsOf(words: Words): Say {
  const t: Translate = getMessages();
  const own = { en: translator(words.en), de: translator(words.de) };
  const language = (): 'de' | 'en' => (t.locale?.startsWith('de') ? 'de' : 'en');
  const has = (name: string): boolean =>
    (t.has?.(`richtext.${name}`) ?? false) || own.en.has?.(`richtext.${name}`) === true;
  const say = (name: string, params: MessageParams = {}): string => {
    const one = `${name}.one`;
    const id = `richtext.${params['n'] === 1 && has(one) ? one : name}`;
    return t.has?.(id) ? t(id, params) : own[language()](id, params);
  };
  return Object.defineProperty(
    Object.assign(say, {
      has,
      own: (sort: string, key: string): string => {
        const id = `richtext.${sort}.${key}`;
        if (t.has?.(id)) return t(id);
        const word = (key.split('.').at(-1) ?? key).replaceAll('-', ' ');
        return word.charAt(0).toUpperCase() + word.slice(1);
      },
    }),
    'language',
    { get: language },
  ) as unknown as Say;
}
