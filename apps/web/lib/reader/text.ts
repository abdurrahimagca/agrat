// Turning a plain text file into chapters of paragraphs.
import { htmlBook } from './html-book'

export type Chapter = { title: string | null; html: string }

const LONGEST_CHAPTER = 60_000 // Longer ones are split, because laying out a whole book at once is slow.
const LONGEST_HEADING = 80

const NUMBER = String.raw`(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on)`
const HEADING = new RegExp(
  String.raw`^(?:(?:chapter|bölüm)\s+\S+|(?:part|book|kısım|kitap)\s+${NUMBER}|\S+\s+(?:bölüm|kısım)|prologue|epilogue|introduction|preface|foreword|önsöz|sonsöz|giriş)(?=$|[\s.:–—-])`,
  'iu',
)

const isHeading = (paragraph: string) => paragraph.length <= LONGEST_HEADING && HEADING.test(paragraph)

export function textBook(text: string) {
  const chapters = chaptersOf(text)
  const toc = chapters.flatMap(({ title }, i) => (title ? [{ label: title, href: String(i) }] : []))
  return htmlBook(chapters.map(({ html }) => html), toc)
}

export function chaptersOf(text: string): Chapter[] {
  const chapters: Chapter[] = []
  let length = 0
  for (const paragraph of paragraphsOf(text)) {
    const heading = isHeading(paragraph)
    if (heading || !chapters.length || length > LONGEST_CHAPTER) {
      chapters.push({ title: heading ? paragraph : null, html: '' })
      length = 0
    }
    const tag = heading ? 'h2' : 'p'
    chapters.at(-1)!.html += `<${tag}>${escapeHtml(paragraph)}</${tag}>`
    length += paragraph.length
  }
  return chapters
}

/** Paragraphs are separated by empty lines if the lines were wrapped by hand. Otherwise every line is one. */
function paragraphsOf(text: string): string[] {
  const blocks = text.split(/\n\s*\n/).map((block) => block.split('\n').map((line) => line.trim()).filter(Boolean))
  const paragraphs = isHardWrapped(blocks) ? blocks.map((lines) => lines.join(' ')) : blocks.flat()
  return paragraphs.filter(Boolean)
}

/** Whether the lines were broken at a fixed width, as in Project Gutenberg's books. */
function isHardWrapped(blocks: string[][]): boolean {
  const inner = blocks.flatMap((lines) => lines.slice(0, -1)) // The last line of a paragraph can be any length.
  if (blocks.length === 1 || inner.length < blocks.length / 5) return false
  const wide = inner.filter((line) => line.length >= 45 && line.length <= 100)
  return wide.length > inner.length / 2
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/** Reads text as UTF-8 or UTF-16. Older files that are neither are read as Windows Turkish, which includes Latin. */
export function decodeText(bytes: ArrayBuffer): string {
  const [a, b] = new Uint8Array(bytes)
  const decode = (encoding: string, fatal = false) => new TextDecoder(encoding, { fatal }).decode(bytes)
  if (a === 0xff && b === 0xfe) return decode('utf-16le')
  if (a === 0xfe && b === 0xff) return decode('utf-16be')
  try {
    return decode('utf-8', true)
  } catch {
    return decode('windows-1254')
  }
}

/** Ends every line with \n, whichever system the text came from. */
export const unixLines = (text: string) => text.replace(/\r\n?/g, '\n')
