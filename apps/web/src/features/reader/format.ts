import type { Entry } from "@/features/files/entries";

export type Format = "pdf" | "epub";

/** What the reader opens a file as. Not every system knows the type of an EPUB, so its name counts too. */
export function formatOf({ kind, name, mime }: Entry): Format | undefined {
  if (kind !== "attachment") return;
  if (mime === "application/pdf" || /\.pdf$/i.test(name)) return "pdf";
  if (mime === "application/epub+zip" || /\.epub$/i.test(name)) return "epub";
}
