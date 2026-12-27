import { fontFaces, fonts } from "../fonts";
import type { Settings } from "../settings";
import { isDark, type Theme } from "../themes";

/** The look of a book's text. Most of it is !important, to win over the book's own. */
export function bookStyles(settings: Settings, { text, link, ...theme }: Theme) {
  const { font, size, leading, align } = settings;
  const face = font === "original" ? undefined : fonts[font];
  const paragraphs = "p, li, blockquote, dd";
  return `
    ${face ? fontFaces(face) : ""}
    :root {
      color-scheme: ${isDark({ background: theme.background }) ? "dark" : "light"};
      font-size: ${size}px !important;
    }
    /* The background is behind the book. */
    html, body { color: ${text} !important; background: none !important; }
    body { font-size: 1rem !important; }
    body *:not(svg, svg *) { color: inherit !important; background-color: transparent !important; }
    a:any-link, a:any-link * { color: ${link} !important; }
    ${face ? `body, body *:not(pre, pre *, code, kbd, samp) { font-family: ${face.family} !important; }` : ""}
    ${paragraphs} {
      line-height: ${leading} !important;
      hyphens: auto;
      widows: 2;
      orphans: 2;
    }
    ${align === "original" ? "" : `${paragraphs} { text-align: ${align} !important; }`}
    :is(h1, h2, h3, h4, h5, h6) { line-height: 1.25; text-wrap: balance; break-after: avoid; }
    pre { white-space: pre-wrap !important; }
  `;
}
