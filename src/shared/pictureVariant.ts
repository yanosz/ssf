import { NEUTRAL_TONE, type PictureTone } from './pictureTone'
import type { Offer, Rotation } from './types'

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

/** Longest side is capped on upload; 500 px is eBay's minimum. */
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
 * The pixel rectangle to cut out: the box plus a margin on every side, each side at least
 * VARIANT_MIN_SIDE where the picture allows, clamped to the picture. The box keeps its shape:
 * forcing a square cut the ends off long articles, and eBay fits any shape into its square
 * frame anyway. Without a box the whole picture is used.
 */
export function variantRect(
  imageWidth: number,
  imageHeight: number,
  crop: CropBox | null
): PixelRect {
  if (!isUsableCrop(crop)) return { x: 0, y: 0, width: imageWidth, height: imageHeight }
  const side = (box: number, image: number): number =>
    clamp(box * image * (1 + 2 * MARGIN), Math.min(VARIANT_MIN_SIDE, image), image)
  const width = side(crop.width, imageWidth)
  const height = side(crop.height, imageHeight)
  const cx = (crop.x + crop.width / 2) * imageWidth
  const cy = (crop.y + crop.height / 2) * imageHeight
  return {
    x: Math.round(clamp(cx - width / 2, 0, imageWidth - width)),
    y: Math.round(clamp(cy - height / 2, 0, imageHeight - height)),
    width: Math.round(width),
    height: Math.round(height)
  }
}

/** eBay takes at most 12 pictures per listing (Id 11). */
export const EBAY_MAX_PICTURES = 12

/** One picture as it goes to eBay. */
export interface EbayPicture {
  pictureId: string
  /** false: the original, only scaled down. true: cut to `crop`, corrected and turned. */
  optimized: boolean
  crop: CropBox | null
  rotate: Rotation
  tone: PictureTone
  /** Set for a picture cut out of another one: what it shows ("Titelbild", "Typenschild"). */
  detail: string | null
}

/** How much two boxes cover the same area: 0 (apart) to 1 (identical). */
export function overlap(a: CropBox, b: CropBox): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  if (width <= 0 || height <= 0) return 0
  const shared = width * height
  return shared / (a.width * a.height + b.width * b.height - shared)
}

/**
 * What goes to eBay, in order: the title picture the AI composed (if any), the selected pictures
 * (optimised where that is switched on), then the close-ups, at most 12 in total. A composed
 * picture that shows nearly the same as its source picture already does is left out, so the
 * pictures differ. The Bilder step, the Zusammenfassung and the upload all use this one list, so
 * I see exactly what the buyer will.
 */
export function ebayPictures(
  offer: Pick<Offer, 'pictureIds' | 'pictureVariants' | 'pictureDetails'>
): EbayPicture[] {
  const regular: EbayPicture[] = offer.pictureIds.map((pictureId) => {
    const variant = offer.pictureVariants[pictureId]
    return variant?.enabled
      ? {
          pictureId,
          optimized: true,
          crop: variant.crop,
          rotate: variant.rotate ?? 0,
          tone: variant.tone ?? NEUTRAL_TONE,
          detail: null
        }
      : { pictureId, optimized: false, crop: null, rotate: 0, tone: NEUTRAL_TONE, detail: null }
  })
  const first: EbayPicture[] = []
  const last: EbayPicture[] = []
  for (const detail of offer.pictureDetails ?? []) {
    const source = regular.find((entry) => entry.pictureId === detail.pictureId)
    if (!source) continue
    const whole = { x: 0, y: 0, width: 1, height: 1 }
    if (overlap(detail.crop, source.optimized ? (source.crop ?? whole) : whole) > SAME_VIEW)
      continue
    const variant = offer.pictureVariants[detail.pictureId]
    ;(detail.hero ? first : last).push({
      pictureId: detail.pictureId,
      optimized: true,
      crop: detail.crop,
      rotate: variant?.rotate ?? 0,
      tone: variant?.tone ?? NEUTRAL_TONE,
      detail: detail.label
    })
  }
  return [...first, ...regular, ...last].slice(0, EBAY_MAX_PICTURES)
}

/** Above this overlap a cut-out shows practically what its source picture shows anyway. */
const SAME_VIEW = 0.7
