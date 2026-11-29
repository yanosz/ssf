import { describe, expect, it } from 'vitest'
import { ebayPictures, isUsableCrop, overlap, variantRect } from './pictureVariant'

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
  const crop = { x: 0.1, y: 0.1, width: 0.5, height: 0.5 }
  const zoom = { x: 0.2, y: 0.2, width: 0.2, height: 0.2 }
  const tone = { light: 'too_dark' as const, colorCast: 'warm' as const }
  const neutral = { light: 'ok', colorCast: 'none' }
  const offer = {
    pictureIds: ['a', 'b'],
    pictureVariants: {
      a: { enabled: true, crop, duplicateOf: null, rotate: 180 as const, tone },
      b: { enabled: false, crop, duplicateOf: null, rotate: 90 as const, tone },
      gone: { enabled: true, crop, duplicateOf: 'a' }
    },
    pictureDetails: [
      { pictureId: 'a', crop: zoom, label: 'Typenschild' },
      { pictureId: 'gone', crop: zoom, label: 'Etikett' },
      { pictureId: 'b', crop: zoom, label: 'Titelbild', hero: true }
    ]
  }
  it('lists the composed title picture, the selected pictures, then the close-ups', () => {
    expect(ebayPictures(offer)).toEqual([
      { pictureId: 'b', optimized: true, crop: zoom, rotate: 90, tone, detail: 'Titelbild' },
      { pictureId: 'a', optimized: true, crop, rotate: 180, tone, detail: null },
      { pictureId: 'b', optimized: false, crop: null, rotate: 0, tone: neutral, detail: null },
      { pictureId: 'a', optimized: true, crop: zoom, rotate: 180, tone, detail: 'Typenschild' }
    ])
  })
  it('leaves out a cut-out that shows what its picture shows anyway', () => {
    const almost = { x: 0.12, y: 0.1, width: 0.5, height: 0.5 }
    const list = ebayPictures({
      ...offer,
      pictureDetails: [{ pictureId: 'a', crop: almost, label: 'Titelbild', hero: true }]
    })
    expect(list.map((p) => p.detail)).toEqual([null, null])
  })
  it('copes with offers from before close-ups and caps at 12', () => {
    expect(ebayPictures({ pictureIds: ['x'], pictureVariants: {} })).toEqual([
      { pictureId: 'x', optimized: false, crop: null, rotate: 0, tone: neutral, detail: null }
    ])
    const many = Array.from({ length: 11 }, (_, i) => `p${i}`)
    const details = many.slice(0, 3).map((pictureId) => ({ pictureId, crop: zoom, label: 'x' }))
    const list = ebayPictures({ pictureIds: many, pictureVariants: {}, pictureDetails: details })
    expect(list).toHaveLength(12)
    expect(list[11].detail).toBe('x')
  })
})
