// What each file extension is. The type a file is served with comes from here and never from the uploader,
// so nobody can upload a page that runs as part of the app.
const formats: Record<string, { format: string; mime: string }> = {
  pdf: { format: 'pdf', mime: 'application/pdf' },
  epub: { format: 'epub', mime: 'application/epub+zip' },
  mobi: { format: 'mobi', mime: 'application/x-mobipocket-ebook' },
  azw: { format: 'mobi', mime: 'application/vnd.amazon.ebook' },
  azw3: { format: 'mobi', mime: 'application/vnd.amazon.ebook' },
  fb2: { format: 'fb2', mime: 'application/x-fictionbook+xml' },
  cbz: { format: 'cbz', mime: 'application/vnd.comicbook+zip' },
  docx: { format: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  html: { format: 'html', mime: 'text/html; charset=utf-8' },
  htm: { format: 'html', mime: 'text/html; charset=utf-8' },
  md: { format: 'md', mime: 'text/markdown; charset=utf-8' },
  markdown: { format: 'md', mime: 'text/markdown; charset=utf-8' },
  txt: { format: 'txt', mime: 'text/plain; charset=utf-8' },
  csv: { format: 'csv', mime: 'text/csv; charset=utf-8' },
  png: { format: 'png', mime: 'image/png' },
  jpg: { format: 'jpg', mime: 'image/jpeg' },
  jpeg: { format: 'jpg', mime: 'image/jpeg' },
  gif: { format: 'gif', mime: 'image/gif' },
  webp: { format: 'webp', mime: 'image/webp' },
  avif: { format: 'avif', mime: 'image/avif' },
  svg: { format: 'svg', mime: 'image/svg+xml' },
}

/** The format and content type for a file name. Any other file can be stored and downloaded, but has no format. */
export function formatOf(name: string): { format: string | null; mime: string } {
  const extension = name.match(/\.([^.]+)$/)?.[1].toLowerCase() ?? ''
  return Object.hasOwn(formats, extension) ? formats[extension] : { format: null, mime: 'application/octet-stream' }
}
