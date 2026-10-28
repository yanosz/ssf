import { describe, expect, it } from 'vitest'
import { isUsableCrop, variantRect } from './pictureVariant'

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
  it('squares the article box with a margin, centred on the article', () => {
    // portrait 3000x4000, article in the middle 1000 wide, 2000 tall
    const r = variantRect(3000, 4000, { x: 1 / 3, y: 0.25, width: 1 / 3, height: 0.5 })
    expect(r.width).toBe(r.height)
    expect(r.width).toBe(2200) // 2000 * 1.1
    expect(r.x + r.width / 2).toBe(1500)
    expect(r.y + r.height / 2).toBe(2000)
  })
  it('clamps to the picture when the square would stick out', () => {
    const r = variantRect(3000, 4000, { x: 0.8, y: 0, width: 0.2, height: 0.9 })
    expect(r.width).toBe(3000)
    expect(r.x).toBe(0)
    expect(r.y).toBe(300) // centred on the box (centre y 1800), still inside the picture
  })
  it('never goes below the eBay minimum when the picture is big enough', () => {
    const r = variantRect(3000, 4000, { x: 0.45, y: 0.45, width: 0.1, height: 0.1 })
    expect(r.width).toBe(500)
  })
  it('uses the largest centred square without a box', () => {
    expect(variantRect(4000, 3000, null)).toEqual({ x: 500, y: 0, width: 3000, height: 3000 })
  })
  it('copes with pictures smaller than the minimum', () => {
    expect(variantRect(480, 640, null)).toEqual({ x: 0, y: 80, width: 480, height: 480 })
  })
})
