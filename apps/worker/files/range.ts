export type ByteRange = { offset: number; length: number }

/**
 * Reads a Range header, such as "bytes=0-99", "bytes=100-" or "bytes=-100" (the last 100).
 * Returns null if there's no range to use, and 'invalid' if it's outside the file.
 */
export function parseRange(header: string | undefined, size: number): ByteRange | 'invalid' | null {
  const [, first, last] = header?.match(/^bytes=(\d*)-(\d*)$/) ?? []
  if (!first && !last) return null // Missing, or a kind we don't support, such as several ranges at once.

  const start = first ? Number(first) : Math.max(0, size - Number(last))
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1
  if (start > end) return 'invalid'
  return { offset: start, length: end - start + 1 }
}
