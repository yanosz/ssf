/** Where one picture goes inside a joined image, in pixels. */
export interface CollageRect {
  x: number
  y: number
  width: number
  height: number
}

export interface CollageLayout {
  width: number
  height: number
  rects: CollageRect[]
}

/** White space between the pictures of a joined image, in pixels at full size. */
export const COLLAGE_GAP = 16

/**
 * Layout of several pictures in one image (Id 24): rows of up to two, every picture complete and
 * undistorted, the pictures of a row at the same height, all rows equally wide. Two wide
 * pictures go below each other instead of beside each other, so neither becomes a stripe. The
 * longest side of the result is `maxSide`.
 */
export function collageLayout(
  sizes: readonly { width: number; height: number }[],
  maxSide: number,
  gap = COLLAGE_GAP
): CollageLayout {
  if (sizes.length === 0) return { width: 0, height: 0, rects: [] }
  const aspects = sizes.map((s) => s.width / s.height)
  const perRow = sizes.length === 2 && aspects.every((a) => a > 1.2) ? 1 : 2
  const rows: number[][] = []
  for (let i = 0; i < sizes.length; i += perRow) {
    rows.push(sizes.slice(i, i + perRow).map((_, k) => i + k))
  }
  // at a working width of 1000 every row gets the height at which its pictures fill the width
  const base = 1000
  const baseGap = (gap * base) / maxSide
  const heights = rows.map(
    (row) => (base - baseGap * (row.length - 1)) / row.reduce((sum, i) => sum + aspects[i], 0)
  )
  const total = heights.reduce((sum, h) => sum + h, 0) + baseGap * (rows.length - 1)
  const scale = maxSide / Math.max(base, total)
  const rects: CollageRect[] = []
  let y = 0
  rows.forEach((row, r) => {
    let x = 0
    for (const i of row) {
      const width = heights[r] * aspects[i]
      rects[i] = {
        x: Math.round(x * scale),
        y: Math.round(y * scale),
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(heights[r] * scale))
      }
      x += width + baseGap
    }
    y += heights[r] + baseGap
  })
  return {
    width: Math.max(...rects.map((r) => r.x + r.width)),
    height: Math.max(...rects.map((r) => r.y + r.height)),
    rects
  }
}

/**
 * Copies BGRA pixels of a picture into a canvas at a position; both are rows of 4 bytes per
 * pixel. What would fall outside the canvas is left out.
 */
export function paste(
  canvas: Uint8Array,
  canvasWidth: number,
  canvasHeight: number,
  pixels: Uint8Array,
  rect: CollageRect
): void {
  const width = Math.min(rect.width, canvasWidth - rect.x)
  const height = Math.min(rect.height, canvasHeight - rect.y)
  for (let row = 0; row < height; row++) {
    const from = row * rect.width * 4
    canvas.set(pixels.subarray(from, from + width * 4), ((rect.y + row) * canvasWidth + rect.x) * 4)
  }
}
