/** What an application gets to send a picture. */
export interface Sending {
  /** The name of the file, for whoever sends it; empty for one from the clipboard. */
  readonly name: string;
  /** Ends it: the picture isn't wanted any more. */
  readonly signal: AbortSignal;
  /** Says how much of it is sent, 0 to 1. */
  readonly progress: (part: number) => void;
}

/**
 * Sends a picture and gives the id it is stored under. If it fails, the member `code` of what is thrown (`File.TooLarge`) says
 * why; without one it is the connection.
 */
export type SendPicture = (picture: Blob, how: Sending) => Promise<string>;

/** How large a picture may be that is sent. */
export interface PictureLimits {
  /** The most pixels on its longer side. 2,000 if missing. */
  readonly side?: number;
  /** The most bytes. 2,000,000 if missing. */
  readonly bytes?: number;
}

/** A picture on its way. It stands in the page, but not in the text: that gets it when it is stored. */
export interface Upload {
  /** Its name in the page. Not the id of the picture. */
  readonly id: string;
  /** The name of the file. */
  readonly name: string;
  /** `waiting` for its turn, being made smaller (`shrinking`), `sending`, or `failed`. */
  readonly state: 'waiting' | 'shrinking' | 'sending' | 'failed';
  /** How much is sent, 0 to 1; nothing while nobody knows. */
  readonly progress?: number;
  /**
   * Why it failed: `File.TypeNotAllowed` for what the browser can't read, `File.Missing` for the place of a picture that a paste
   * couldn't bring along, a code of the application, or `Network`.
   */
  readonly code?: string;
  /** The picture itself, to be shown while it is on its way. */
  readonly preview?: Picture;
  /** Sends it again. One that is missing needs a file first: `Editor.upload` with its id. */
  readonly retry: () => void;
  /** Takes it away. */
  readonly cancel: () => void;
}

/** What draws a picture on its way. */
export interface UploadDrawing {
  /** Something about it changed. */
  update(upload: Upload): void;
  /** Lets everything go. */
  destroy(): void;
  /** Puts the focus on its first control. */
  focus?(): void;
}

/** Draws a picture on its way into its element, which has the size that the picture will have. */
export type DrawUpload = (host: HTMLElement, upload: Upload) => UploadDrawing;

/** A picture that can be shown. */
export interface Picture {
  /** Where it is. */
  readonly url: string;
  /** Its width in pixels. */
  readonly width: number;
  /** Its height in pixels. */
  readonly height: number;
}
