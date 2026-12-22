import atkinson from '@fontsource/atkinson-hyperlegible/index.css?inline'
import atkinsonBold from '@fontsource/atkinson-hyperlegible/700.css?inline'
import atkinsonItalic from '@fontsource/atkinson-hyperlegible/400-italic.css?inline'
import geist from '@fontsource-variable/geist/index.css?inline'
import literata from '@fontsource-variable/literata/index.css?inline'
import literataItalic from '@fontsource-variable/literata/wght-italic.css?inline'
import sourceSerif from '@fontsource-variable/source-serif-4/index.css?inline'
import sourceSerifItalic from '@fontsource-variable/source-serif-4/wght-italic.css?inline'

/** "original" keeps the fonts the document came with. */
export const ORIGINAL = 'original'

/** The fonts to choose from. The ones without css come with the device, so they may fall back to a similar one. */
const fonts: { id: string; name: string; family: string; css?: string }[] = [
  { id: 'literata', name: 'Literata', family: "'Literata Variable', serif", css: literata + literataItalic },
  { id: 'source-serif', name: 'Source Serif', family: "'Source Serif 4 Variable', serif", css: sourceSerif + sourceSerifItalic },
  { id: 'geist', name: 'Geist', family: "'Geist Variable', sans-serif", css: geist },
  {
    id: 'atkinson',
    name: 'Atkinson Hyperlegible',
    family: "'Atkinson Hyperlegible', sans-serif",
    css: atkinson + atkinsonBold + atkinsonItalic,
  },
  { id: 'georgia', name: 'Georgia', family: 'Georgia, serif' },
  { id: 'charter', name: 'Charter', family: "Charter, 'Bitstream Charter', serif" },
  { id: 'palatino', name: 'Palatino', family: "'Palatino Linotype', Palatino, serif" },
  { id: 'mono', name: 'Monospace', family: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace" },
  { id: 'verdana', name: 'Verdana', family: 'Verdana, sans-serif' },
]

export const fontChoices = [
  { value: ORIGINAL, label: 'Original' },
  ...fonts.map(({ id, name }) => ({ value: id, label: name })),
]

/** The font's family, and the CSS that loads it. A document in a frame has to load fonts by itself. */
export function fontOf(id: string): { family: string; css: string } | null {
  const font = fonts.find((f) => f.id === id)
  if (!font) return null
  // The frame's own address is a blob, so addresses like /assets/x.woff2 need the origin in front.
  return { family: font.family, css: (font.css ?? '').replaceAll('url(/', `url(${location.origin}/`) }
}
