import type { PDFDocumentProxy } from "pdfjs-dist";

type Destination = string | unknown[] | null;
type Item = Awaited<ReturnType<PDFDocumentProxy["getOutline"]>>[number];
export type Heading = {
  label: string;
  depth: number;
  page?: number;
  destination: Destination;
};

/** The table of contents a PDF comes with, if any. */
export async function outlineOf(pdf: PDFDocumentProxy): Promise<Heading[]> {
  const read = async (items: Item[], depth: number): Promise<Heading[]> =>
    (
      await Promise.all(
        items.map(async ({ title, dest, items }) => [
          { label: title, depth, destination: dest, page: await pageOf(pdf, dest) },
          ...(await read(items, depth + 1)),
        ]),
      )
    ).flat();
  return read((await pdf.getOutline()) ?? [], 0);
}

/** The page something points at, or nothing if the PDF is broken there. */
async function pageOf(pdf: PDFDocumentProxy, destination: Destination) {
  try {
    const found =
      typeof destination === "string" ? await pdf.getDestination(destination) : destination;
    const [target] = found ?? [];
    if (typeof target === "number") return target + 1;
    if (target)
      return (await pdf.getPageIndex(target as Parameters<typeof pdf.getPageIndex>[0])) + 1;
  } catch {
    return;
  }
}
