import { describe, expect, it } from 'vitest'
import { exifOrientation, orientationForRotation, turnUpright } from './pictureOrientation'

/** A minimal JPEG start: SOI, optional JFIF block, an EXIF block with one Orientation entry. */
function jpegWithOrientation(value: number, little: boolean, withJfif = false): Uint8Array {
  const u16 = (n: number): number[] => (little ? [n & 255, n >> 8] : [n >> 8, n & 255])
  const u32 = (n: number): number[] => (little ? [...u16(n), 0, 0] : [0, 0, ...u16(n)])
  const tiff = [
    ...(little ? [0x49, 0x49] : [0x4d, 0x4d]),
    ...u16(42),
    ...u32(8),
    ...u16(1),
    ...u16(0x0112),
    ...u16(3),
    ...u32(1),
    ...u16(value),
    0,
    0,
    ...u32(0)
  ]
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]
  const jfif = withJfif ? [0xff, 0xe0, 0, 4, 1, 2] : []
  const app1 = [0xff, 0xe1, (exif.length + 2) >> 8, (exif.length + 2) & 255, ...exif]
  return Uint8Array.from([0xff, 0xd8, ...jfif, ...app1, 0xff, 0xda, 0, 2])
}

describe('exifOrientation', () => {
  it('reads the tag in both byte orders', () => {
    expect(exifOrientation(jpegWithOrientation(6, false))).toBe(6)
    expect(exifOrientation(jpegWithOrientation(8, true))).toBe(8)
  })
  it('finds the EXIF block behind other blocks', () => {
    expect(exifOrientation(jpegWithOrientation(3, false, true))).toBe(3)
  })
  it('is 1 without the tag, for other formats and for broken data', () => {
    expect(exifOrientation(Uint8Array.from([0xff, 0xd8, 0xff, 0xda, 0, 2]))).toBe(1)
    expect(exifOrientation(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]))).toBe(1)
    expect(exifOrientation(new Uint8Array(0))).toBe(1)
    expect(exifOrientation(jpegWithOrientation(6, false).subarray(0, 20))).toBe(1)
    expect(exifOrientation(jpegWithOrientation(99, false))).toBe(1)
  })
})

describe('turnUpright', () => {
  // a 3x2 picture, every pixel its own number:  1 2 3
  //                                            4 5 6
  const stored = (): Uint8Array => new Uint8Array(Uint32Array.from([1, 2, 3, 4, 5, 6]).buffer)
  const turned = (orientation: number): { values: number[]; width: number; height: number } => {
    const result = turnUpright(stored(), 3, 2, orientation)
    const words = new Uint32Array(result.pixels.buffer, result.pixels.byteOffset, 6)
    return { values: [...words], width: result.width, height: result.height }
  }

  it('leaves an upright picture alone', () => {
    expect(turned(1)).toEqual({ values: [1, 2, 3, 4, 5, 6], width: 3, height: 2 })
  })
  it('turns a quarter clockwise for orientation 6 (iPhone held upright)', () => {
    expect(turned(6)).toEqual({ values: [4, 1, 5, 2, 6, 3], width: 2, height: 3 })
  })
  it('turns a quarter counter-clockwise for orientation 8', () => {
    expect(turned(8)).toEqual({ values: [3, 6, 2, 5, 1, 4], width: 2, height: 3 })
  })
  it('turns upside down for orientation 3', () => {
    expect(turned(3)).toEqual({ values: [6, 5, 4, 3, 2, 1], width: 3, height: 2 })
  })
  it('handles the mirrored orientations', () => {
    expect(turned(2).values).toEqual([3, 2, 1, 6, 5, 4])
    expect(turned(4).values).toEqual([4, 5, 6, 1, 2, 3])
    expect(turned(5)).toEqual({ values: [1, 4, 2, 5, 3, 6], width: 2, height: 3 })
    expect(turned(7)).toEqual({ values: [6, 3, 5, 2, 4, 1], width: 2, height: 3 })
  })
  it('turns clockwise by the degrees the AI asks for', () => {
    expect([0, 90, 180, 270, 45].map(orientationForRotation)).toEqual([1, 6, 3, 8, 1])
    const result = turnUpright(stored(), 3, 2, orientationForRotation(90))
    expect([...new Uint32Array(result.pixels.buffer, 0, 6)]).toEqual([4, 1, 5, 2, 6, 3])
  })
  it('copes with pixel bytes that do not start on a word boundary', () => {
    const shifted = new Uint8Array(25)
    shifted.set(stored(), 1)
    const result = turnUpright(shifted.subarray(1), 3, 2, 3)
    expect([...new Uint32Array(result.pixels.buffer, 0, 6)]).toEqual([6, 5, 4, 3, 2, 1])
  })
})
