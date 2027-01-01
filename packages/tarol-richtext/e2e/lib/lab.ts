// The test interface of the engine's page (contract 5.12), and nothing else of it: the robot knows the editor only through this and the DOM
// that the contract promises.
export interface Run {
  text?: string;
  target?: string;
  id?: string;
  inline?: string;
  data?: Record<string, unknown>;
  alt?: string;
  bold?: boolean;
  italic?: boolean;
  style?: string;
  link?: string;
}
export interface Line {
  kind: string;
  level?: number;
  start?: number;
  style?: string;
  runs: Run[];
}
export interface Part {
  id: string;
  kind: string;
  level?: number;
  start?: number;
  style?: string;
  runs?: Run[];
  image?: string;
  alt?: string;
  width?: number;
  columns?: { id: string }[];
  head?: boolean;
  rows?: { id: string; cells: { lines: Line[] }[] }[];
  data?: Record<string, unknown>;
}
export interface FormattedText {
  v: number;
  parts: Part[];
}
export interface Rules {
  headings?: number[];
  lists?: boolean;
  tables?: boolean;
  images?: boolean;
  bold?: boolean;
  italic?: boolean;
  webLinks?: boolean;
  targets?: string[];
  paragraphStyles?: string[];
  textStyles?: string[];
  blocks?: string[];
  inlines?: string[];
  max?: number;
}
export interface Point {
  part: string;
  row?: string;
  column?: string;
  line?: number;
  at: number;
}
export type TextSelection =
  | { kind: 'text'; anchor: Point; head: Point }
  | { kind: 'part'; part: string }
  | { kind: 'cells'; part: string; anchor: { row: string; column: string }; head: { row: string; column: string } };

export interface Upload {
  id: string;
  name: string;
  state: 'waiting' | 'shrinking' | 'sending' | 'failed';
  progress?: number;
  code?: string;
}

export interface Lab {
  ready: Promise<void>;
  load(
    text: FormattedText,
    o?: {
      rules?: Rules;
      kinds?: 'demo' | 'none';
      names?: Record<string, Record<string, string>>;
      readOnly?: boolean;
      scope?: string;
      /** Only on the page of the component: how its search for targets behaves. */
      search?: 'slow' | 'fails';
    },
  ): void;
  stored(): FormattedText;
  parts(): Part[];
  selection(): TextSelection | null;
  select(s: TextSelection): void;
  run(command: string, arg?: unknown): boolean;
  can(command: string, arg?: unknown): boolean;
  on(command: string, arg?: unknown): boolean | 'mixed';
  rules(r: Rules): void;
  saved(): void;
  readOnly(yes: boolean): void;
  lost(): Record<string, number> | null;
  toDos(): unknown[];
  asked(): { targets: readonly string[]; words: string } | null;
  upload(ms: number, fails?: boolean | string): void;
  send(files: File[], where?: { at?: Point } | { replace: string }): string[];
  uploads(): Upload[];
  retry(id: string): void;
  cancel(id: string): void;
  sent(): { id: string; name: string; type: string; bytes: number; width: number; height: number; file: Blob }[];
  picture(width: number, height: number, type?: string, name?: string): Promise<File>;
  paste(what: { html?: string; text?: string; rtf?: string; files?: File[] }): void;
  drop(
    what: { html?: string; text?: string; rtf?: string; files?: File[] },
    at: Point,
    o?: { over?: boolean; copy?: boolean },
  ): void;
  marker(): Point | null;
  box(of: unknown): { x: number; y: number; width: number; height: number } | null;
  opened(): string[];
  told(): string[];
  drawn(): { parts: number; lines: number };
  settled(): Promise<void>;
  problems(): string[];
}
declare global {
  interface Window {
    lab: Lab;
    lab2?: Lab;
  }
}

/** The rules at the top of corpus/edit.json: everything is allowed. */
export const everything: Rules = {
  headings: [1, 2, 3],
  lists: true,
  tables: true,
  images: true,
  bold: true,
  italic: true,
  webLinks: true,
  targets: ['asset', 'role'],
  paragraphStyles: ['note', 'warning'],
  textStyles: ['term'],
  blocks: ['demo.check', 'demo.assets'],
  inlines: ['demo.formula'],
};
