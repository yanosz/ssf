import { describe, expect, it } from 'vitest'
import { BOX_PADDING_CM, boxSizeFor } from './boxSize'

describe('boxSizeFor', () => {
  it('adds the padding on every dimension', () => {
    expect(boxSizeFor({ lengthCm: 30, widthCm: 20, heightCm: 10 })).toEqual({
      lengthCm: 30 + BOX_PADDING_CM,
      widthCm: 20 + BOX_PADDING_CM,
      heightCm: 10 + BOX_PADDING_CM
    })
  })

  it('normalises to length >= width >= height', () => {
    expect(boxSizeFor({ lengthCm: 5, widthCm: 50, heightCm: 20 })).toEqual({
      lengthCm: 60,
      widthCm: 30,
      heightCm: 15
    })
  })

  it('rejects non-positive dimensions', () => {
    expect(() => boxSizeFor({ lengthCm: 0, widthCm: 1, heightCm: 1 })).toThrow(RangeError)
  })
})
