import type { Part } from '../form/types.js';

/** Lines of plain text with tabs between their columns, as a table: what a keyboard's clipboard has of Excel. */
export const readTabs: (lines: readonly string[]) => Part | undefined = () => undefined;
