import type { ReaderSettings, Theme } from '../api'
import { fontOf } from './fonts'
import { isDark } from './themes'

/** The CSS that gives a document the reader's look. Most of it is !important, to win over the document's own. */
export function documentStyles(settings: Required<ReaderSettings>, theme: Theme): string {
  const font = fontOf(settings.font)
  return `
    ${font?.css ?? ''}
    :root {
      color-scheme: ${isDark(theme) ? 'dark' : 'light'};
      font-size: ${settings.size}px !important;
    }
    html, body {
      color: ${theme.text} !important;
      background: none !important; /* The theme's background is behind the document. */
    }
    body {
      font-size: 1rem !important;
      font-weight: ${settings.weight};
      letter-spacing: ${settings.letter_spacing}em;
    }
    body *:not(svg, svg *) { color: inherit !important; background-color: transparent !important; }
    a:any-link, a:any-link * { color: ${theme.link} !important; }
    ${font ? `body, body *:not(pre, pre *, code, kbd, samp) { font-family: ${font.family} !important; }` : ''}

    p, li, blockquote, dd {
      line-height: ${settings.line_height} !important;
      hyphens: ${settings.hyphens ? 'auto' : 'manual'} !important;
      hanging-punctuation: allow-end last;
      widows: 2;
      orphans: 2;
    }
    ${settings.align === 'original' ? '' : `p, li, blockquote, dd { text-align: ${settings.align} !important; }`}
    p {
      margin-block: 0 ${settings.paragraph_gap}em !important;
      text-indent: ${settings.indent}em !important;
    }
    :is(h1, h2, h3, h4, h5, h6) { line-height: 1.25; text-wrap: balance; break-after: avoid; }
    :is(h1, h2, h3, h4, h5, h6) + p { text-indent: 0 !important; }
    pre { white-space: pre-wrap !important; }
  `
}
