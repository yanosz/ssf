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

describe('costUsd per model', () => {
  const usage = { input_tokens: 1_000_000, output_tokens: 1_000_000 }
  it("is Opus without a model and uses each model's own prices", () => {
    expect(costUsd(usage)).toBe(24)
    expect(costUsd(usage, 'claude-opus-5-5')).toBe(24)
    expect(costUsd(usage, 'claude-sonnet-5-5')).toBe(12)
    expect(costUsd({ input_tokens: 50_000, output_tokens: 2_000 }, 'claude-haiku-5-5')).toBeCloseTo(
      0.006,
      6
    )
  })
  it('charges Haiku five times as much for a prompt over 100,000 tokens', () => {
    const at = (input: number, cacheRead = 0): number =>
      costUsd(
        { input_tokens: input, output_tokens: 0, cache_read_input_tokens: cacheRead },
        'claude-haiku-5-5'
      )
    expect(at(100_000)).toBeCloseTo(0.01, 6)
    expect(at(100_001)).toBeCloseTo(0.05, 4)
    // cache reads count towards the length of the prompt
    expect(at(60_000, 50_000)).toBeCloseTo((60_000 * 0.5 + 50_000 * 0.05) / 1_000_000, 8)
    // the other Anthropic models have one price at any length
    expect(costUsd({ input_tokens: 200_000, output_tokens: 0 }, 'claude-sonnet-5-5')).toBeCloseTo(
      0.4,
      6
    )
  })
})

describe('costUsd for OpenAI (Id 33)', () => {
  it('uses the list prices of GPT-6.3 Astra and GPT-6.2 Sol', () => {
    // 100,000 tokens each: below the long-prompt threshold
    const usage = { input_tokens: 100_000, output_tokens: 100_000 }
    expect(costUsd(usage, 'gpt-6.3-astra')).toBeCloseTo(4.8, 9)
    expect(costUsd(usage, 'gpt-6.2-sol')).toBeCloseTo(1.2, 9)
    const cache = {
      input_tokens: 0,
      output_tokens: 0,
      cache_creation_input_tokens: 100_000,
      cache_read_input_tokens: 100_000
    }
    expect(costUsd(cache, 'gpt-6.3-astra')).toBeCloseTo(1.04, 9)
    expect(costUsd(cache, 'gpt-6.2-sol')).toBeCloseTo(0.26, 9)
  })
  it('charges twice the input and 1.5 times the output for a prompt over 272,000 tokens', () => {
    expect(costUsd({ input_tokens: 272_000, output_tokens: 0 }, 'gpt-6.2-sol')).toBeCloseTo(
      0.544,
      9
    )
    expect(costUsd({ input_tokens: 272_001, output_tokens: 10_000 }, 'gpt-6.2-sol')).toBeCloseTo(
      (272_001 * 2 * 2 + 10_000 * 10 * 1.5) / 1_000_000,
      9
    )
  })
})

describe('formatUsd', () => {
  it('uses a German decimal comma, with tenths of a cent below one dollar', () => {
    expect(formatUsd(0.0434)).toBe('0,043 USD')
    expect(formatUsd(0.003)).toBe('0,003 USD')
    expect(formatUsd(0)).toBe('0,000 USD')
    expect(formatUsd(1.234)).toBe('1,23 USD')
    expect(formatUsd(5)).toBe('5,00 USD')
  })
})
