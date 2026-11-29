import { describe, expect, it } from 'vitest'
import {
  ebayPictures,
  isCurrentSet,
  isUsableCrop,
  joinParts,
  originalPicture,
  overlap,
  variantRect,
  type EbayPicture
} from './pictureVariant'

describe('isUsableCrop', () => {
  it('accepts boxes inside the picture and rejects tiny or broken ones', () => {
    expect(isUsableCrop({ x: 0.1, y: 0.2, width: 0.5, height: 0.6 })).toBe(true)
    expect(isUsableCrop({ x: 0.1, y: 0.2, width: 0.05, height: 0.6 })).toBe(false)
    expect(isUsableCrop({ x: 0.8, y: 0.2, width: 0.5, height: 0.6 })).toBe(false)
    expect(isUsableCrop({ x: NaN, y: 0, width: 1, height: 1 })).toBe(false)
    expect(isUsableCrop(null)).toBe(false)
  })
})

describe('variantRect', () => {
  it('cuts the article box with a margin, keeping its shape and centre', () => {
    // portrait 3000x4000, article in the middle 1000 wide, 2000 tall
    const r = variantRect(3000, 4000, { x: 1 / 3, y: 0.25, width: 1 / 3, height: 0.5 })
    expect(r).toEqual({ x: 950, y: 900, width: 1100, height: 2200 })
  })
  it('keeps a long article whole instead of squaring it', () => {
    // the box that a square cut used to behead: 40 % wide, 95 % tall
    const r = variantRect(3024, 4032, { x: 0.3, y: 0.02, width: 0.4, height: 0.95 })
    expect(r.height).toBe(4032)
    expect(r.y).toBe(0)
    expect(r.width).toBe(1331) // 0.4 * 3024 * 1.1
  })
  it('clamps to the picture when the margin would stick out', () => {
    const r = variantRect(3000, 4000, { x: 0.8, y: 0, width: 0.2, height: 0.9 })
    expect(r).toEqual({ x: 2340, y: 0, width: 660, height: 3960 })
  })
  it('never goes below the eBay minimum when the picture is big enough', () => {
    const r = variantRect(3000, 4000, { x: 0.45, y: 0.45, width: 0.1, height: 0.1 })
    expect(r).toEqual({ x: 1250, y: 1750, width: 500, height: 500 })
  })
  it('uses the whole picture without a box', () => {
    expect(variantRect(4000, 3000, null)).toEqual({ x: 0, y: 0, width: 4000, height: 3000 })
    expect(variantRect(480, 640, null)).toEqual({ x: 0, y: 0, width: 480, height: 640 })
  })
})

describe('overlap', () => {
  it('is 1 for the same box, 0 for boxes apart, in between otherwise', () => {
    const box = { x: 0.1, y: 0.1, width: 0.4, height: 0.4 }
    expect(overlap(box, box)).toBeCloseTo(1)
    expect(overlap(box, { x: 0.6, y: 0.6, width: 0.2, height: 0.2 })).toBe(0)
    expect(overlap(box, { x: 0.1, y: 0.1, width: 0.2, height: 0.4 })).toBeCloseTo(0.5)
  })
})

describe('ebayPictures', () => {
  const tone = { light: 'too_dark' as const, colorCast: 'warm' as const }
  const cut = {
    pictureId: 'b',
    optimized: true,
    crop: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 },
    rotate: 180 as const,
    tone,
    detail: null
  }
  const set = { basedOn: ['a', 'b'], pictures: [cut], leftOut: [], use: true }

  it('uses the proposed set while it fits the selection', () => {
    expect(ebayPictures({ pictureIds: ['b', 'a'], ebaySet: set })).toEqual([cut])
    expect(isCurrentSet(set, ['b', 'a'])).toBe(true)
  })
  it('falls back to the selected originals', () => {
    const originals = [originalPicture('b'), originalPicture('a')]
    // no proposal yet, switched off, emptied, or made for another selection
    expect(ebayPictures({ pictureIds: ['b', 'a'] })).toEqual(originals)
    expect(ebayPictures({ pictureIds: ['b', 'a'], ebaySet: { ...set, use: false } })).toEqual(
      originals
    )
    expect(ebayPictures({ pictureIds: ['b', 'a'], ebaySet: { ...set, pictures: [] } })).toEqual(
      originals
    )
    expect(ebayPictures({ pictureIds: ['b', 'a', 'c'], ebaySet: set })).toHaveLength(3)
    expect(isCurrentSet(set, ['a'])).toBe(false)
    expect(isCurrentSet(null, [])).toBe(false)
  })
  it('caps at the 24 pictures eBay takes', () => {
    const many = Array.from({ length: 30 }, (_, i) => `p${i}`)
    expect(ebayPictures({ pictureIds: many })).toHaveLength(24)
  })
})

describe('joinParts', () => {
  const pic = (pictureId: string, part?: string, detail: string | null = null): EbayPicture => ({
    ...originalPicture(pictureId),
    detail,
    ...(part ? { part } : {})
  })
  const shape = (set: EbayPicture[]): string[] =>
    set.map((p) => [p.pictureId, ...(p.beside ?? []).map((b) => b.pictureId)].join('+'))

  it('leaves a set that fits exactly as it is', () => {
    const set = [pic('all'), pic('box', 'Auto'), pic('car', 'Auto')]
    expect(joinParts(set, 3)).toEqual(set)
    expect(joinParts(set)).toEqual(set)
  })
  it('joins pictures of the same part until the set fits, from the end', () => {
    const set = [
      pic('all'),
      pic('box1', 'Auto 1'),
      pic('car1', 'Auto 1'),
      pic('box2', 'Auto 2'),
      pic('car2', 'Auto 2'),
      pic('rails')
    ]
    expect(shape(joinParts(set, 5))).toEqual(['all', 'box1', 'car1', 'box2+car2', 'rails'])
    expect(shape(joinParts(set, 4))).toEqual(['all', 'box1+car1', 'box2+car2', 'rails'])
    // nothing more to join: the rest is up to the limit of the list
    expect(shape(joinParts(set, 2))).toEqual(['all', 'box1+car1', 'box2+car2', 'rails'])
    expect(set[3].beside).toBeUndefined()
  })
  it('never joins into the title picture and never a cut-out', () => {
    const set = [
      pic('box', 'Auto'),
      pic('car', 'Auto'),
      pic('side', 'Auto'),
      pic('car', 'Auto', 'Typenschild')
    ]
    expect(shape(joinParts(set, 1))).toEqual(['box', 'car+side', 'car'])
  })
  it('puts at most four pictures into one image', () => {
    const set = [pic('all'), ...Array.from({ length: 6 }, (_, i) => pic(`a${i}`, 'Schienen'))]
    expect(shape(joinParts(set, 2))).toEqual(['all', 'a0+a1', 'a2+a3+a4+a5'])
    expect(shape(joinParts(set, 4))).toEqual(['all', 'a0+a1', 'a2+a3', 'a4+a5'])
    expect(shape(joinParts(set, 5))).toEqual(['all', 'a0', 'a1', 'a2+a3', 'a4+a5'])
  })
})
