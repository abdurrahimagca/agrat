import type { PDFDocumentProxy } from 'pdfjs-dist'

export type Heading = { label: string; dest: Dest; page: number | null; subitems: Heading[] }
type Dest = string | unknown[] | null
type OutlineItem = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>[number]

/** The table of contents a PDF comes with, if any. */
export async function outlineOf(pdf: PDFDocumentProxy): Promise<Heading[]> {
  const read = (items: OutlineItem[]): Promise<Heading[]> =>
    Promise.all(
      items.map(async ({ title, dest, items }) => ({
        label: title,
        dest,
        page: await pageOf(pdf, dest),
        subitems: await read(items),
      })),
    )
  return read((await pdf.getOutline()) ?? [])
}

/** The page something points at, or null if the PDF is broken there. */
async function pageOf(pdf: PDFDocumentProxy, dest: Dest): Promise<number | null> {
  try {
    const [target] = (typeof dest === 'string' ? await pdf.getDestination(dest) : dest) ?? []
    if (typeof target === 'number') return target + 1
    return target ? (await pdf.getPageIndex(target as Parameters<typeof pdf.getPageIndex>[0])) + 1 : null
  } catch {
    return null
  }
}

/** The last heading at or before a page. */
export function headingAt(headings: Heading[], page: number): Heading | undefined {
  const all = (items: Heading[]): Heading[] => items.flatMap((item) => [item, ...all(item.subitems)])
  return all(headings).findLast((heading) => heading.page !== null && heading.page <= page)
}
