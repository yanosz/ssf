import { describe, expect, it } from 'vitest'
import { mapLimit } from './mapLimit'

describe('mapLimit', () => {
  it('runs at most `limit` at a time and keeps the order of the results', async () => {
    let open = 0
    let most = 0
    const results = await mapLimit([5, 1, 4, 2, 3, 1, 2], 3, async (ms, index) => {
      open++
      most = Math.max(most, open)
      await new Promise((resolve) => setTimeout(resolve, ms))
      open--
      return index * 10
    })
    expect(results).toEqual([0, 10, 20, 30, 40, 50, 60])
    expect(most).toBe(3)
  })
  it('handles no items and fails when one fails', async () => {
    expect(await mapLimit([], 4, async () => 1)).toEqual([])
    await expect(
      mapLimit([1, 2], 4, async (n) => {
        if (n === 2) throw new Error('kaputt')
        return n
      })
    ).rejects.toThrow('kaputt')
  })
})
