import { describe, expect, it } from 'vitest'
import { costUsd, formatUsd } from './cost'

describe('costUsd', () => {
  it('prices input and output tokens', () => {
    expect(costUsd({ input_tokens: 1_000_000, output_tokens: 0 })).toBe(4)
    expect(costUsd({ input_tokens: 4259, output_tokens: 1317 })).toBeCloseTo(0.0434, 4)
  })
  it('counts cache tokens at their own rates', () => {
    expect(
      costUsd({
        input_tokens: 0,
        output_tokens: 0,
        cache_creation_input_tokens: 1_000_000,
        cache_read_input_tokens: 1_000_000
      })
    ).toBe(5.2)
  })
})

describe('formatUsd', () => {
  it('uses a German decimal comma', () => {
    expect(formatUsd(0.0434)).toBe('0,04 USD')
  })
})
