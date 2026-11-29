import { NEUTRAL_TONE, type PictureTone } from './pictureTone'
import type { EbaySet, Offer, Rotation } from './types'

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

/**
 * eBay takes at most 24 pictures per listing (Id 11): its validation accepted 24 and refused 25
 * ("mehr Bilder als die zulässige Anzahl") on 2026-11-29.
 */
export const EBAY_MAX_PICTURES = 24
/** How many pictures of one part go into one joined image: more and each gets too small. */
export const JOINED_MAX = 4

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
  /**
   * In a bundle: which part the picture shows, in the AI's words; the picture of a part's
   * packaging and the one of its content carry the same. Absent or '' for a single article.
   */
  part?: string
  /**
   * Further pictures of the same part, shown beside this one in a single image. Only there when
   * the set would not fit into eBay's picture limit otherwise (Id 24).
   */
  beside?: EbayPicture[]
}

/**
 * A set that fits into `max` pictures where it can: while there are too many, pictures showing
 * the same part of a bundle are joined into one image. Small images first (two pictures before
 * three or four), and from the end of the set, so the first pictures stay as they are longest.
 * Never the first picture (it is the title picture), never a cut-out, at most JOINED_MAX
 * pictures per image. A set that fits is returned unchanged.
 */
export function joinParts(pictures: EbayPicture[], max = EBAY_MAX_PICTURES): EbayPicture[] {
  const set = [...pictures]
  const members = (p: EbayPicture): number => 1 + (p.beside?.length ?? 0)
  const joinable = (p: EbayPicture): boolean => p.detail === null && !!p.part
  while (set.length > max) {
    let best: { from: number; to: number; size: number } | null = null
    for (let from = set.length - 1; from > 1; from--) {
      if (!joinable(set[from])) continue
      // the nearest earlier picture of the same part, so the pictures keep their order
      for (let to = from - 1; to > 0; to--) {
        const size = members(set[to]) + members(set[from])
        if (!joinable(set[to]) || set[to].part !== set[from].part || size > JOINED_MAX) continue
        if (!best || size < best.size) best = { from, to, size }
        break
      }
    }
    if (!best) break
    const { beside, ...single } = set[best.from]
    const target = set[best.to]
    set[best.to] = { ...target, beside: [...(target.beside ?? []), single, ...(beside ?? [])] }
    set.splice(best.from, 1)
  }
  return set
}

/** How much two boxes cover the same area: 0 (apart) to 1 (identical). */
export function overlap(a: CropBox, b: CropBox): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  if (width <= 0 || height <= 0) return 0
  const shared = width * height
  return shared / (a.width * a.height + b.width * b.height - shared)
}

/** A selected picture as it is, only scaled down for eBay. */
export function originalPicture(pictureId: string): EbayPicture {
  return { pictureId, optimized: false, crop: null, rotate: 0, tone: NEUTRAL_TONE, detail: null }
}

/** True when the proposal was made for exactly the pictures that are selected now. */
export function isCurrentSet(
  set: EbaySet | null | undefined,
  pictureIds: readonly string[]
): boolean {
  if (!set) return false
  const selected = [...pictureIds].sort()
  return selected.length === set.basedOn.length && selected.every((id, i) => id === set.basedOn[i])
}

/**
 * The pictures meant for eBay, however many: the AI's proposed set while it fits the selection
 * and I did not switch to the originals; otherwise the selected pictures as they are.
 */
export function wantedEbayPictures(offer: Pick<Offer, 'pictureIds' | 'ebaySet'>): EbayPicture[] {
  const set = offer.ebaySet
  return set && set.use && set.pictures.length > 0 && isCurrentSet(set, offer.pictureIds)
    ? set.pictures
    : offer.pictureIds.map(originalPicture)
}

/**
 * What goes to eBay, in order, at most as many as eBay takes. The Zusammenfassung and the
 * upload both use this one list, so I see exactly what the buyer will. More than that is named
 * as a problem before the listing can be created (listingProblems).
 */
export function ebayPictures(offer: Pick<Offer, 'pictureIds' | 'ebaySet'>): EbayPicture[] {
  return wantedEbayPictures(offer).slice(0, EBAY_MAX_PICTURES)
}
