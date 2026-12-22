import { expect, test } from 'bun:test'
import { parseMarkdown } from './markdown'

test('headings become nested contents, with the ids GitHub gives them', () => {
  const { sections, toc } = parseMarkdown('# My *big* plan\n\n## Giriş: ne, neden?\n\n### Deep\n\n## Giriş: ne, neden?\n\n# Next')
  expect(toc).toEqual([
    {
      label: 'My big plan',
      href: '#my-big-plan',
      subitems: [
        { label: 'Giriş: ne, neden?', href: '#giriş-ne-neden', subitems: [{ label: 'Deep', href: '#deep', subitems: [] }] },
        { label: 'Giriş: ne, neden?', href: '#giriş-ne-neden-1', subitems: [] },
      ],
    },
    { label: 'Next', href: '#next', subitems: [] },
  ])
  expect(sections).toHaveLength(1)
  expect(sections[0]).toContain('<h1 id="my-big-plan">My <em>big</em> plan</h1>')
})

test('front matter is not part of the text', () => {
  expect(parseMarkdown('---\ntitle: x\n---\nHello').sections).toEqual(['<p>Hello</p>\n'])
  expect(parseMarkdown('Hello\n\n---\n\nBye').sections[0]).toContain('<hr>')
})

test('links defined at the end of the file work', () => {
  expect(parseMarkdown('[a][1]\n\n[1]: https://example.com').sections[0]).toContain('href="https://example.com"')
})

test('a long file is split at headings', () => {
  const chapter = `# Chapter\n\n${'Some words. '.repeat(4000)}\n\n`
  expect(parseMarkdown(chapter.repeat(4)).sections).toHaveLength(2)
})
