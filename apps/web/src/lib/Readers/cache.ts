// Physical pixels, independent of CSS zoom. RGBA costs four bytes per pixel.
const maxPixels = 4_000_000
export function density(width: number, height: number, dpr: number) {
  return Math.min(dpr, Math.sqrt(maxPixels / (width * height)), 8192 / Math.max(width, height))
}

export class BitmapCache {
  private entries = new Map<string, ImageBitmap>()
  private pixels = 0
  constructor(private budget = 12_000_000) {}
  get(key: string) {
    const bitmap = this.entries.get(key)
    if (bitmap) {
      this.entries.delete(key)
      this.entries.set(key, bitmap)
    }
    return bitmap
  }
  private remove(key: string) {
    const old = this.entries.get(key)
    if (!old) return
    this.entries.delete(key)
    this.pixels -= old.width * old.height
    old.close()
  }
  set(key: string, bitmap: ImageBitmap) {
    this.remove(key)
    this.entries.set(key, bitmap)
    this.pixels += bitmap.width * bitmap.height
    for (const k of this.entries.keys()) {
      if (this.pixels <= this.budget) break
      this.remove(k)
    }
  }
  clear() {
    for (const k of this.entries.keys()) this.remove(k)
  }
}
