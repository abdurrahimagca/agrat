// Android PdfRenderer uses the system PDFium library. Send only the failed page request.
export async function renderAndroidPdf(file: Blob, page: number, width: number): Promise<string> {
  const bridge = (window as Window & {
    __TAURI_INTERNALS__?: { invoke: (name: string, args: object) => Promise<{png: string}> }
  }).__TAURI_INTERNALS__
  if (!bridge || !/Android/i.test(navigator.userAgent) || file.size > 18 * 1024 * 1024) {
    throw new Error('Native PDF rendering unavailable')
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1]!)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
  const result = await bridge.invoke('render_pdf', { data, page, width: Math.ceil(width) })
  return 'data:image/png;base64,' + result.png
}
