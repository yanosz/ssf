import { describe, expect, it } from 'vitest'
import { NEUTRAL_TONE, applyTone, toneTables } from './pictureTone'

/** A picture from grey levels (or [blue, green, red] triples), one pixel each. */
function picture(values: (number | [number, number, number])[]): Uint8Array {
  return Uint8Array.from(
    values.flatMap((v) => (typeof v === 'number' ? [v, v, v, 255] : [...v, 255]))
  )
}
const ramp = (from: number, to: number, steps = 256): number[] =>
  Array.from({ length: steps }, (_, i) => Math.round(from + ((to - from) * i) / (steps - 1)))

describe('toneTables', () => {
  it('leaves a well exposed, neutral picture alone', () => {
    expect(toneTables(picture(ramp(0, 255)), NEUTRAL_TONE)).toBeNull()
    expect(toneTables(new Uint8Array(0), NEUTRAL_TONE)).toBeNull()
  })
  it('stretches a flat picture to the full range', () => {
    const tables = toneTables(picture(ramp(20, 235)), NEUTRAL_TONE)!
    expect(tables[0][20]).toBeLessThanOrEqual(2)
    expect(tables[0][235]).toBeGreaterThanOrEqual(253)
    expect(tables[0]).toEqual(tables[2])
  })
  it('stretches a very flat picture by a quarter at most', () => {
    const tables = toneTables(picture(ramp(100, 150)), NEUTRAL_TONE)!
    const spread = tables[1][150] - tables[1][100]
    expect(spread).toBeGreaterThan(55)
    expect(spread).toBeLessThanOrEqual(64)
  })
  it('brightens a dark picture only when the AI calls it too dark', () => {
    const dark = picture(ramp(0, 255).map((v) => Math.round((v * v) / 255)))
    expect(toneTables(dark, NEUTRAL_TONE)).toBeNull()
    const tables = toneTables(dark, { light: 'too_dark', colorCast: 'none' })!
    expect(tables[1][64]).toBeGreaterThan(64)
    expect(tables[1][0]).toBe(0)
    expect(tables[1][255]).toBe(255)
    // never darker, even if the AI is wrong about a bright picture
    const bright = picture(ramp(0, 255).map((v) => Math.round(Math.sqrt(v / 255) * 255)))
    expect(toneTables(bright, { light: 'too_dark', colorCast: 'none' })).toBeNull()
  })
  it('darkens an overexposed picture when asked', () => {
    const bright = picture(ramp(0, 255).map((v) => Math.round(Math.sqrt(v / 255) * 255)))
    const tables = toneTables(bright, { light: 'too_bright', colorCast: 'none' })!
    expect(tables[1][200]).toBeLessThan(200)
  })
  it('takes out part of a warm cast, mildly', () => {
    const warm = picture(ramp(0, 255).map((v): [number, number, number] => [v * 0.7, v * 0.9, v]))
    const tables = toneTables(warm, { light: 'ok', colorCast: 'warm' })!
    // blue up, red down, relative to green; by 8 % each at most
    expect(tables[0][128]).toBeGreaterThan(tables[1][128])
    expect(tables[2][128]).toBeLessThan(tables[1][128])
    expect(tables[0][128] / tables[2][128]).toBeLessThanOrEqual(1.08 / 0.92 + 0.02)
  })
  it('ignores a cast the measurement does not confirm', () => {
    const bluish = picture(ramp(0, 255).map((v): [number, number, number] => [v, v * 0.9, v * 0.7]))
    const tables = toneTables(bluish, { light: 'ok', colorCast: 'warm' })
    // only the levels may have been stretched, the same for every channel
    expect(
      tables === null || (tables[0][128] === tables[1][128] && tables[1][128] === tables[2][128])
    ).toBe(true)
  })
})

describe('applyTone', () => {
  it('maps the colour channels and keeps alpha', () => {
    const pixels = Uint8Array.from([10, 20, 30, 200])
    const plus = (n: number): Uint8Array => Uint8Array.from({ length: 256 }, (_, i) => i + n)
    applyTone(pixels, [plus(1), plus(2), plus(3)])
    expect([...pixels]).toEqual([11, 22, 33, 200])
  })
})
