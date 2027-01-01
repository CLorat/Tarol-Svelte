import { defineMessages, type Catalogue } from '@clorat/tarol-design';
import { comparisonWords } from './words-comparison.js';
import { editorWords } from './words-editor.js';
import { fieldWords } from './words-field.js';
import { viewWords } from './words-view.js';

/**
 * The English words of the components, by their ids (`richtext.bold`). They count without being passed: an application puts
 * its own into its messages to change one, and `richtext.style.<key>`, `richtext.target.<kind>`, `richtext.kind.<kind>` for
 * the names of its own.
 */
export const richtextEn: Catalogue = defineMessages(viewWords.en, fieldWords.en, editorWords.en, comparisonWords.en);
/** The German words of the components. */
export const richtextDe: Catalogue = defineMessages(viewWords.de, fieldWords.de, editorWords.de, comparisonWords.de);
