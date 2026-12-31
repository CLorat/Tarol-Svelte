import type { FormattedText, Lost, Names, On, Part, TextSelection, TextError, TextRules } from '../src/lib/editor.js';

/** What a test may ask the lab (docs/migration/richtext.md). It relies on nothing else in the page but the marked elements. */
export interface Lab {
  /** Fulfilled when the page can be used. */
  ready: Promise<void>;
  load(
    text: FormattedText,
    o?: { rules?: TextRules; kinds?: 'demo' | 'none'; names?: Names; readOnly?: boolean; scope?: string },
  ): void;
  stored(): FormattedText;
  parts(): readonly Part[];
  /** `null` if nobody was ever in the text. */
  selection(): TextSelection | null;
  /** Selects something and takes the focus. */
  select(selection: TextSelection): void;
  run(command: string, arg?: unknown): boolean;
  can(command: string, arg?: unknown): boolean;
  on(command: string, arg?: unknown): On;
  rules(rules: TextRules): void;
  saved(): void;
  readOnly(yes: boolean): void;
  /** What the last paste left out. */
  lost(): Lost | null;
  toDos(): TextError[];
  asked(): { target: string; words: string } | null;
  /** How long the next picture takes: comes with the pictures. */
  upload(ms: number, fails?: boolean): void;
  /** What was drawn since the last call. */
  drawn(): { parts: number; lines: number };
  /** Fulfilled when nothing waits: read back, drawn, selected. */
  settled(): Promise<void>;
  /** Exceptions, refusals by the policy, repairs that gave up. */
  problems(): string[];
}
declare global {
  interface Window {
    lab: Lab;
    lab2?: Lab;
  }
}
