/** Outer dimensions of an item or box in centimetres. */
export interface Dimensions {
  lengthCm: number
  widthCm: number
  heightCm: number
}

/** Padding added on each dimension when picking a box for an item (reqs Id 8). */
export const BOX_PADDING_CM = 10
/** Padding for a padded envelope (Warensendung), which hugs the item. */
export const ENVELOPE_PADDING_CM = 2

/**
 * Box size for an item: item dimensions plus a fixed padding on every dimension,
 * sorted so that length >= width >= height, as DHL tiers are defined that way.
 */
export function boxSizeFor(item: Dimensions, paddingCm = BOX_PADDING_CM): Dimensions {
  const [lengthCm, widthCm, heightCm] = [item.lengthCm, item.widthCm, item.heightCm]
    .map((v) => {
      if (!Number.isFinite(v) || v <= 0) throw new RangeError(`invalid dimension ${v}`)
      return v + paddingCm
    })
    .sort((a, b) => b - a)
  return { lengthCm, widthCm, heightCm }
}
