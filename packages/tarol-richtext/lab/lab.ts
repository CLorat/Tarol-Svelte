import type {
  BoxOf,
  FormattedText,
  Lost,
  Names,
  On,
  Part,
  TextSelection,
  TextError,
  TextRules,
  Upload,
  Point,
} from '../src/lib/editor.js';

/** What a test may ask the lab (docs/migration/richtext.md). It relies on nothing else in the page but the marked elements. */
export interface Lab {
  /** Fulfilled when the page can be used. */
  ready: Promise<void>;
  load(
    text: FormattedText,
    o?: {
      rules?: TextRules;
      kinds?: 'demo' | 'none';
      names?: Names;
      readOnly?: boolean;
      scope?: string;
      /** How the search of the component's lab answers. */
      search?: 'slow' | 'fails';
    },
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
  lost(): Partial<Lost> | null;
  toDos(): TextError[];
  asked(): { targets: readonly string[]; words: string } | null;
  /** How long each picture takes from now on, and whether it fails: `true` for the connection, else a code. */
  upload(ms: number, fails?: boolean | string): void;
  /** Sends pictures as the toolbar does: where the caret is, at a place, or in the place of another. */
  send(files: File[], where?: { at?: Point } | { replace: string }): string[];
  /** The pictures on their way. */
  uploads(): { id: string; name: string; state: Upload['state']; progress?: number; code?: string }[];
  retry(id: string): void;
  cancel(id: string): void;
  /** What was sent and stored, in its order: what became of a picture before it was sent. */
  sent(): Sent[];
  /** Makes a picture to send. */
  picture(width: number, height: number, type?: string, name?: string): Promise<File>;
  /** Pastes, with a real event, what another program would put on the clipboard. */
  paste(what: Outside): void;
  /** Drops the same at a place, with real events. `over` leaves it hanging there. */
  drop(what: Outside, at: Point, o?: { over?: boolean; copy?: boolean }): void;
  /** Where the marker of a drop stands: the place it will come to. */
  marker(): Point | null;
  /** Where something is in the window. */
  box(of: BoxOf): { x: number; y: number; width: number; height: number } | null;
  /** What somebody asked for by a key since the last call: `link`, `toolbar`, `picture`, `table`. */
  opened(): string[];
  /** Objects that were told to a screen reader since the last call: `selected image`, `removed table`. */
  told(): string[];
  /** What was drawn since the last call. */
  drawn(): { parts: number; lines: number };
  /** Fulfilled when nothing waits: read back, drawn, selected. */
  settled(): Promise<void>;
  /** Exceptions, refusals by the policy, repairs that gave up. */
  problems(): string[];
}
/** A picture that was sent. */
export interface Sent {
  id: string;
  name: string;
  type: string;
  bytes: number;
  width: number;
  height: number;
  file: Blob;
}
/** What is on a clipboard. */
export interface Outside {
  html?: string;
  text?: string;
  rtf?: string;
  files?: File[];
}
declare global {
  interface Window {
    lab: Lab;
    lab2?: Lab;
  }
}
