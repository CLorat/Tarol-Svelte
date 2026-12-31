import type { Extension } from '../extension.js';
import type { TextError, TextRules } from '../form/check.js';
import type { TextComparison } from '../form/comparison.js';
import type { FormattedText, Names, Run } from '../form/types.js';
import type { Picture, PictureLimits, SendPicture } from '../pictures.js';
import type { Styles } from '../view/style.js';
import type { Search } from './found.svelte.js';

/** The props of FormattedTextEditor. */
export interface FormattedTextEditorProps {
  /** The text (bindable). It is set only when the text changes, in normal form. */
  value: FormattedText;
  /** What the field allows. */
  rules: TextRules;
  /** The visible label, already translated. */
  label: string;
  /** The text as it is saved: what it has may stay, although the rules no longer allow it. Missing: `value` as it was first. */
  stored?: FormattedText | undefined;
  /** What targets are called, and as `image` the pictures without a description. */
  names?: Names | undefined;
  /** Own kinds, commands and buttons of the application. They are read once. */
  kinds?: readonly Extension[] | undefined;
  /** What the styles look like, by their key. */
  styles?: Styles | undefined;
  /** The language of the text, for the spelling. */
  lang?: string | undefined;
  /** Where the ids of pictures count: a picture isn't pasted into an editor of another scope. */
  scope?: string | undefined;
  /** It can only be read now, for example while it is saved. */
  readOnly?: boolean | undefined;
  /** The same, and it looks so. */
  disabled?: boolean | undefined;
  /** Marks the field as required. */
  required?: boolean | undefined;
  /** Help text under the field. */
  description?: string | undefined;
  /** The error text, already translated. */
  error?: string | undefined;
  /** What the server refused in this text: it stands among the things to do, each leading to its place. */
  refused?: readonly TextError[] | undefined;
  /** Looks for what `@` can lead to. Without it there is no list and no button. */
  search?: Search | undefined;
  /** Where a picture is. */
  image?: ((id: string) => Promise<Picture>) | undefined;
  /** Stores a picture and gives its id. Without it no picture can come in. */
  upload?: SendPicture | undefined;
  /** How large a picture may be when it is sent. */
  pictures?: PictureLimits | undefined;
  /** The picture itself of an id from another `scope`, to be stored here anew. */
  pictureOf?: ((id: string, scope: string) => Promise<Blob>) | undefined;
  /** Words for the codes of the application, such as those of its `upload`. */
  problem?: ((code: string) => string | undefined) | undefined;
  /** Whether a picture is on its way (bindable). */
  busy?: boolean | undefined;
  /** Ctrl+click on a target or a link. Without it a link opens in a new tab. */
  onfollow?: ((run: Run) => void) | undefined;
}

/** The props of FormattedTextView. */
export interface FormattedTextViewProps {
  /** The text. */
  text: FormattedText;
  /** What the targets are called for this reader, and as `image` the pictures without a description. */
  names?: Names | undefined;
  /** The application's own kinds; one that isn't given shows its words. */
  kinds?: readonly Extension[] | undefined;
  /** What the styles look like, by their key. */
  styles?: Styles | undefined;
  /** The rank of the first heading, for a text below a heading of the page: 2 (the default) makes `h2` to `h4`. */
  rank?: 1 | 2 | 3 | 4 | undefined;
  /** Where a picture is. Without it only its description is shown. */
  image?: ((id: string) => Promise<Picture>) | undefined;
  /** Where a target leads (`#/assets/a1`); without an answer it is words. */
  href?: ((target: string, id: string) => string | undefined) | undefined;
  /** The language of the text. */
  lang?: string | undefined;
  /** Whether a picture opens as large as the window. Default: true. */
  enlarge?: boolean | undefined;
}

/** The props of FormattedTextComparison. */
export interface FormattedTextComparisonProps {
  /** The server's answer. */
  comparison: TextComparison;
  /** What the targets of both versions are called for this reader. */
  names?: Names | undefined;
  /** The application's own kinds. */
  kinds?: readonly Extension[] | undefined;
  /** What the styles look like, by their key. */
  styles?: Styles | undefined;
  /** Where a picture is. */
  image?: ((id: string) => Promise<Picture>) | undefined;
  /** Where a target leads. */
  href?: ((target: string, id: string) => string | undefined) | undefined;
  /** Whether what didn't change is folded (bindable). Default: true. */
  onlyChanges?: boolean | undefined;
  /** What the two versions are called, already translated. */
  labels?: { readonly before: string; readonly after: string } | undefined;
}
