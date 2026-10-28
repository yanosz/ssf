/** Article bounds in a picture as fractions of width/height (0..1), as the AI reports them. */
export interface CropBox {
  x: number
  y: number
  width: number
  height: number
}

export interface PixelRect {
  x: number
  y: number
  width: number
  height: number
}

/** eBay shows square thumbnails; longest side is capped on upload, 500 px is eBay's minimum. */
export const VARIANT_MAX_SIDE = 1600
export const VARIANT_MIN_SIDE = 500
const MARGIN = 0.05

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** True for a box that is plausible: inside the picture and not tiny. */
export function isUsableCrop(crop: CropBox | null): crop is CropBox {
  if (!crop) return false
  const ok = (n: number): boolean => Number.isFinite(n) && n >= 0 && n <= 1
  return (
    ok(crop.x) &&
    ok(crop.y) &&
    ok(crop.width) &&
    ok(crop.height) &&
    crop.width >= 0.1 &&
    crop.height >= 0.1 &&
    crop.x + crop.width <= 1.001 &&
    crop.y + crop.height <= 1.001
  )
}

/**
 * The square (where the picture allows) pixel rectangle to cut out: the article box plus a
 * margin, widened to 1:1 around its centre, at least VARIANT_MIN_SIDE, clamped to the picture.
 * Without a box the largest centred square of the picture is used.
 */
export function variantRect(
  imageWidth: number,
  imageHeight: number,
  crop: CropBox | null
): PixelRect {
  const maxSide = Math.min(imageWidth, imageHeight)
  let cx = imageWidth / 2
  let cy = imageHeight / 2
  let side = maxSide
  if (isUsableCrop(crop)) {
    const bw = crop.width * imageWidth
    const bh = crop.height * imageHeight
    cx = (crop.x + crop.width / 2) * imageWidth
    cy = (crop.y + crop.height / 2) * imageHeight
    side = Math.max(bw, bh) * (1 + 2 * MARGIN)
  }
  side = clamp(side, Math.min(VARIANT_MIN_SIDE, maxSide), maxSide)
  const x = clamp(cx - side / 2, 0, imageWidth - side)
  const y = clamp(cy - side / 2, 0, imageHeight - side)
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(side),
    height: Math.round(side)
  }
}
