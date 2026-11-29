import { describe, expect, it } from 'vitest'
import { startBounds } from './windowBounds'

const laptop = { x: 0, y: 38, width: 1512, height: 944 }
const external = { x: -1920, y: 0, width: 1920, height: 1175 }

describe('startBounds', () => {
  it('takes the full height and up to 1400 px width, centred, without a saved window', () => {
    expect(startBounds(laptop, null)).toEqual({ x: 56, y: 38, width: 1400, height: 944 })
    expect(startBounds({ x: 0, y: 25, width: 1280, height: 775 }, null)).toEqual({
      x: 0,
      y: 25,
      width: 1280,
      height: 775
    })
  })
  it('restores a window I sized myself', () => {
    const saved = { x: -1800, y: 100, width: 1100, height: 1000 }
    expect(startBounds(external, saved)).toEqual(saved)
  })
  it('replaces the old fixed 960x800 start size, on the display the window was on', () => {
    expect(startBounds(external, { x: -1446, y: 195, width: 960, height: 800 })).toEqual({
      x: -1660,
      y: 0,
      width: 1400,
      height: 1175
    })
  })
  it('ignores a saved window that is no longer on the display', () => {
    const saved = { x: -1800, y: 100, width: 1100, height: 1000 }
    expect(startBounds(laptop, saved)).toEqual({ x: 56, y: 38, width: 1400, height: 944 })
  })
})
