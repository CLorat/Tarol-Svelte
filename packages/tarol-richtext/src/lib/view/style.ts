/** Styles of an application by their key: properties and their values, such as `{ note: { 'border-inline-start': '3px solid' } }`. */
export type Styles = Readonly<Record<string, Readonly<Record<string, string>>>>;

// Only what the editor needs to work, and what tells a thing from words without a colour alone. The rest is the application's.
const css = `
[data-richtext]{position:relative;white-space:break-spaces;overflow-wrap:break-word;-webkit-user-select:text;user-select:text}
[data-richtext] [data-ghost]{position:absolute;margin:0;inline-size:2px;overflow:clip;white-space:nowrap;pointer-events:none}
[data-richtext] [data-ghost=quiet]{opacity:0}
[data-richtext] [data-ghost=end]{position:static;inline-size:auto}
[data-richtext] [data-target],[data-richtext] [data-inline]{border:1px solid;border-radius:.25em;padding-inline:.2em;white-space:normal}
[data-richtext] [data-link]{text-decoration:underline dotted}
[data-richtext] [data-selected]{outline:2px solid Highlight;outline-offset:2px}
[data-richtext] figure[data-selected]{outline:none}
[data-richtext] figure[data-selected]>img{outline:2px solid Highlight;outline-offset:2px}
[data-richtext] :is([data-target],[data-inline])[data-selected]{outline-offset:0;background-color:Highlight;color:HighlightText;forced-color-adjust:none}
[data-richtext] div[data-kind]:has(>[data-host]){display:flex;align-items:baseline;gap:.4em}
[data-richtext] :is(td,th) ul:not([data-kind]){list-style-type:disc}
[data-richtext] :is(td,th) li ul:not([data-kind]){list-style-type:circle}
[data-richtext] :is(td,th) li li ul:not([data-kind]){list-style-type:square}
[data-richtext] [data-host]+p{flex:1;min-inline-size:0}
[data-richtext] [data-host]{-webkit-user-select:none;user-select:none}
[data-richtext] ul[data-kind]{list-style:none;padding-inline-start:0}
[data-richtext] ul[data-kind] ul,[data-richtext] ul[data-kind] ol{padding-inline-start:1.6em}
[data-richtext] div:has(>table){overflow-x:auto;animation:tarol-richtext-more linear both;animation-timeline:scroll(self inline)}
[data-richtext] table{border-collapse:collapse;inline-size:100%}
[data-richtext] :is(td,th){border:1px solid;padding:.2em .5em;text-align:start;vertical-align:top;min-inline-size:5rem;box-sizing:border-box}
[data-richtext] :is(td,th)>p{margin-block:0}
[data-richtext] :is(td,th)>:is(ul,ol){margin-block:0;padding-inline-start:1.6em}
[data-richtext] :is(td,th)[data-selected]{background-color:color-mix(in srgb,Highlight 25%,transparent);outline-width:1px;outline-offset:-1px}
[data-richtext][data-cells]{caret-color:transparent}
[data-richtext][data-cells] ::selection{background-color:transparent}
[data-richtext-layer]{position:absolute;inline-size:0;block-size:0;z-index:1}
[data-richtext-layer]>*{position:absolute}
[data-handle]{inline-size:44px;block-size:44px;margin:-22px;touch-action:none}
[data-handle]::after{content:"";position:absolute;inset:14px;border-radius:50%;background-color:Highlight;border:2px solid Canvas;forced-color-adjust:none}
[data-drop]{background-color:Highlight;pointer-events:none;forced-color-adjust:none}
@keyframes tarol-richtext-more{0%{box-shadow:inset -.7em 0 .5em -.5em}1%,99%{box-shadow:inset .7em 0 .5em -.5em,inset -.7em 0 .5em -.5em}to{box-shadow:inset .7em 0 .5em -.5em}}
@media (forced-colors:active){[data-richtext] :is(td,th)[data-selected]{outline:3px solid Highlight;outline-offset:-3px}}
@media print{[data-richtext] div:has(>table){overflow:visible;animation:none}}
[data-richtext] figure{margin-inline:0}
[data-richtext] figure>img{display:block}
[data-richtext] figure>img:not([width]){inline-size:var(--width,auto)}
[data-richtext] img{max-inline-size:100%}
[data-richtext] [data-replaced]{display:none}
[data-richtext] [data-upload]{position:relative;overflow:hidden;min-block-size:3rem;max-inline-size:100%;-webkit-user-select:none;user-select:none}
[data-richtext] [data-upload]>progress{position:absolute;inset-inline:0;inset-block-end:0;inline-size:100%}
[data-richtext] [data-upload]>span{position:absolute;inset:auto auto 0 0;background-color:Canvas;color:CanvasText}`;

const sheets = new WeakMap<Document, CSSStyleSheet>();
const sheetOf = (doc: Document): CSSStyleSheet => {
  // a sheet belongs to the window of its document: one of another window is refused
  const { CSSStyleSheet: Sheet } = doc.defaultView ?? globalThis;
  return new Sheet();
};

/**
 * Puts the editor's style into a page, as a constructed sheet: a strict policy refuses a `style` element. The styles of an
 * application count only in its own editor. Gives what takes them away again.
 */
export function style(root: HTMLElement, styles: Styles = {}): () => void {
  const doc = root.ownerDocument;
  let base = sheets.get(doc);
  if (!base) {
    base = sheetOf(doc);
    base.replaceSync(css);
    sheets.set(doc, base);
  }
  const own = sheetOf(doc);
  const name = root.dataset['richtext'] ?? '';
  for (const [key, properties] of Object.entries(styles)) {
    own.insertRule(`[data-richtext="${name}"] [data-style="${CSS.escape(key)}"]{}`);
    const rule = own.cssRules[0] as CSSStyleRule;
    for (const [property, value] of Object.entries(properties)) rule.style.setProperty(property, value);
  }
  const { adoptedStyleSheets: there } = doc;
  doc.adoptedStyleSheets = [...there, ...(there.includes(base) ? [] : [base]), own];
  return () => {
    doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s) => s !== own);
  };
}
