import DOMPurify from 'dompurify'
import { htmlBook } from './html-book'
import { parseMarkdown } from './markdown'

export function markdownBook(text: string) {
  const { sections, toc } = parseMarkdown(text)
  return htmlBook(sections.map((html) => DOMPurify.sanitize(html)), toc)
}
