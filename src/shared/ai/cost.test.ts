import { describe, expect, it } from 'vitest'
import {
  addCosts,
  callCost,
  costUsd,
  formatAiCost,
  formatUsd,
  storedCostByProvider,
  totalUsd
} from './cost'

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
  it('uses the list prices of GPT-6.2 Sol', () => {
    // 100,000 tokens each: below the long-prompt threshold
    const usage = { input_tokens: 100_000, output_tokens: 100_000 }
    expect(costUsd(usage, 'gpt-6.2-sol')).toBeCloseTo(1.2, 9)
    const cache = {
      input_tokens: 0,
      output_tokens: 0,
      cache_creation_input_tokens: 100_000,
      cache_read_input_tokens: 100_000
    }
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

describe('cost per provider (Id 23)', () => {
  // under OpenAI's long-prompt threshold, so both are at their plain list prices
  const usage = { input_tokens: 200_000, output_tokens: 100_000 }
  it('puts a call under the provider of the model that answered', () => {
    expect(callCost(usage, 'claude-sonnet-5-5')).toEqual({ anthropic: 1.4, openai: 0 })
    expect(callCost(usage, 'gpt-6.2-sol')).toEqual({ anthropic: 0, openai: 1.4 })
  })
  it('adds per provider, and the total is the sum of the split', () => {
    const both = addCosts(callCost(usage, 'claude-opus-5-5'), callCost(usage, 'gpt-6.2-sol'))
    expect(both.anthropic).toBeCloseTo(2.8, 10)
    expect(both.openai).toBeCloseTo(1.4, 10)
    expect(totalUsd(both)).toBeCloseTo(4.2, 10)
  })
  it("counts an older offer's whole cost as Anthropic's", () => {
    expect(storedCostByProvider(undefined, 0.3623)).toEqual({ anthropic: 0.3623, openai: 0 })
    expect(storedCostByProvider(null, 0)).toEqual({ anthropic: 0, openai: 0 })
  })
  it('keeps a stored split and repairs broken amounts', () => {
    const stored = { anthropic: 0.3623, openai: 0.0107 }
    expect(storedCostByProvider(stored, 0.373)).toEqual(stored)
    expect(storedCostByProvider({ anthropic: 0.1, openai: 'x' }, 0.1)).toEqual({
      anthropic: 0.1,
      openai: 0
    })
  })
})

describe('formatAiCost', () => {
  it('is the total alone while only Anthropic has cost', () => {
    expect(
      formatAiCost({ aiCostUsd: 0.3623, aiCostByProvider: { anthropic: 0.3623, openai: 0 } })
    ).toBe('0,362 USD')
  })
  it('shows the split once OpenAI has cost', () => {
    expect(
      formatAiCost({ aiCostUsd: 0.373, aiCostByProvider: { anthropic: 0.3623, openai: 0.0107 } })
    ).toBe('0,373 USD (Anthropic 0,362, OpenAI 0,011)')
    expect(
      formatAiCost({ aiCostUsd: 1.5, aiCostByProvider: { anthropic: 1.2, openai: 0.3 } })
    ).toBe('1,50 USD (Anthropic 1,20, OpenAI 0,300)')
  })
})
