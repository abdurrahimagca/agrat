export type Point = [number, number, number]
export type Stroke = { points: Point[]; width: number; surface: 'page' | 'sketch' }
export type Mark = { id: string; page: number; stroke: Stroke }
export type Box = { page: number; left: number; top: number; width: number; height: number }

const clamp = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 100000) / 100000

export function sample(e: PointerEvent, box: DOMRect): Point {
  return [clamp((e.clientX - box.left) / box.width), clamp((e.clientY - box.top) / box.height),
    clamp(e.pressure || 0.5)]
}

// Hit test the whole segment, even when pointer events arrived far apart.
export function touches(stroke: Stroke, point: Point, box: Box) {
  return stroke.points.some(([x, y], i, points) => {
    const [x0, y0] = points[i - 1] ?? points[i]
    const dx = (x - x0) * box.width, dy = (y - y0) * box.height
    const px = (point[0] - x0) * box.width, py = (point[1] - y0) * box.height
    const t = Math.max(0, Math.min(1, (dx * px + dy * py) / (dx * dx + dy * dy || 1)))
    return Math.hypot(px - dx * t, py - dy * t) <= 8 + stroke.width * box.width
  })
}

export function draw(ctx: CanvasRenderingContext2D, stroke: Stroke, box: Box) {
  ctx.lineCap = 'round'
  stroke.points.forEach(([x, y, pressure], i, points) => {
    const [x0, y0, p0] = points[i - 1] ?? points[i]
    ctx.beginPath()
    ctx.lineWidth = box.width * stroke.width * (0.25 + (pressure + p0) * 0.75)
    ctx.moveTo(x0 * box.width, y0 * box.height)
    ctx.lineTo(x * box.width, y * box.height)
    ctx.stroke()
  })
}
