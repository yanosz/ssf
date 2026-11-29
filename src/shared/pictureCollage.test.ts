import { describe, expect, it } from 'vitest'
import { collageLayout, paste } from './pictureCollage'

const portrait = { width: 1200, height: 1600 }
const landscape = { width: 1600, height: 1200 }

describe('collageLayout', () => {
  it('puts two upright pictures beside each other, complete and undistorted', () => {
    const { width, height, rects } = collageLayout([portrait, portrait], 1600, 16)
    expect(width).toBe(1600)
    expect(rects[0]).toEqual({ x: 0, y: 0, width: 792, height: 1056 })
    expect(rects[1]).toEqual({ x: 808, y: 0, width: 792, height: 1056 })
    expect(height).toBe(1056)
    for (const r of rects) expect(r.width / r.height).toBeCloseTo(0.75, 2)
  })
  it('puts two wide pictures below each other', () => {
    const { width, height, rects } = collageLayout([landscape, landscape], 1600, 16)
    expect(rects[0].x).toBe(0)
    expect(rects[1].x).toBe(0)
    expect(rects[1].y).toBeGreaterThan(rects[0].height)
    expect(height).toBe(1600)
    expect(width).toBeLessThan(1600)
  })
  it('gives pictures of different shape the same height in a row', () => {
    const { rects } = collageLayout([portrait, landscape], 1600, 16)
    expect(rects[0].height).toBe(rects[1].height)
    expect(rects[1].width).toBeGreaterThan(rects[0].width)
    expect(rects[0].width / rects[0].height).toBeCloseTo(0.75, 2)
  })
  it('lays out three and four pictures in rows of two within the longest side', () => {
    for (const count of [3, 4]) {
      const sizes = Array.from({ length: count }, (_, i) => (i % 2 ? landscape : portrait))
      const { width, height, rects } = collageLayout(sizes, 1600, 16)
      expect(rects).toHaveLength(count)
      expect(Math.max(width, height)).toBeLessThanOrEqual(1600)
      expect(rects[2].y).toBeGreaterThan(0)
      // no two pictures overlap
      for (const a of rects) {
        for (const b of rects) {
          if (a === b) continue
          const apart =
            a.x + a.width <= b.x ||
            b.x + b.width <= a.x ||
            a.y + a.height <= b.y ||
            b.y + b.height <= a.y
          expect(apart).toBe(true)
        }
      }
    }
  })
  it('handles one and no picture', () => {
    expect(collageLayout([landscape], 1600).rects).toEqual([
      { x: 0, y: 0, width: 1600, height: 1200 }
    ])
    expect(collageLayout([], 1600)).toEqual({ width: 0, height: 0, rects: [] })
  })
})

describe('paste', () => {
  it('copies the pixels to their place and leaves the rest alone', () => {
    const canvas = new Uint8Array(4 * 3 * 4).fill(255)
    const pixels = new Uint8Array(2 * 2 * 4).fill(7)
    paste(canvas, 4, 3, pixels, { x: 1, y: 1, width: 2, height: 2 })
    const px = (x: number, y: number): number => canvas[(y * 4 + x) * 4]
    expect([px(0, 0), px(1, 1), px(2, 1), px(3, 1), px(1, 2), px(2, 2), px(0, 2)]).toEqual([
      255, 7, 7, 255, 7, 7, 255
    ])
  })
  it('cuts off what would fall outside the canvas', () => {
    const canvas = new Uint8Array(2 * 2 * 4).fill(255)
    paste(canvas, 2, 2, new Uint8Array(2 * 2 * 4).fill(9), { x: 1, y: 1, width: 2, height: 2 })
    expect([...canvas].filter((v) => v === 9)).toHaveLength(4)
  })
})
