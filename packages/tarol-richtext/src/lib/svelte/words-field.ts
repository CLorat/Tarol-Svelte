import type { Words } from './say.js';

/** What the field says before the editor is loaded. */
export const fieldWords: Words = {
  en: {
    'richtext.loading.failed': 'The editor couldn’t be loaded.',
    'richtext.newerText.write': 'This text was written with a newer version. It can’t be changed here.',
  },
  de: {
    'richtext.loading.failed': 'Der Editor konnte nicht geladen werden.',
    'richtext.newerText.write':
      'Dieser Text wurde mit einer neueren Version geschrieben. Er kann hier nicht geändert werden.',
  },
};
