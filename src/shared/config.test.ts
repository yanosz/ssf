import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, addToCostTotals, configFromFile } from './config'

describe('configFromFile', () => {
  it('keeps the stored settings and fills in defaults for the rest', () => {
    const config = configFromFile({ pictureFolder: '/p' })
    expect(config.pictureFolder).toBe('/p')
    expect(configFromFile(null).lastFormat).toBe('auction')
    expect(configFromFile(null)).toEqual(DEFAULT_CONFIG)
  })
  it('reads the AI model, an unknown one as Opus (Id 37)', () => {
    expect(configFromFile({ aiModel: 'gpt-6.2-sol' }).aiModel).toBe('gpt-6.2-sol')
    expect(configFromFile({ aiModel: 'gpt-9' }).aiModel).toBe('claude-opus-5-5')
    expect(configFromFile({}).aiModel).toBe('claude-opus-5-5')
  })
  it('ignores and drops the stale models key of older versions', () => {
    const config = configFromFile({
      models: { draft: 'claude-opus-5-5-fast', price: 'claude-sonnet-5-5' }
    })
    expect(config.aiModel).toBe('claude-opus-5-5')
    expect('models' in config).toBe(false)
  })
  it('reads the cost counter, without a start date as none (Id 23)', () => {
    const totals = { anthropic: 1.5, openai: 0.25, since: '2026-12-12T10:00:00.000Z' }
    expect(configFromFile({ aiCostTotals: totals }).aiCostTotals).toEqual(totals)
    expect(
      configFromFile({ aiCostTotals: { anthropic: 'x', since: totals.since } }).aiCostTotals
    ).toEqual({ anthropic: 0, openai: 0, since: totals.since })
    expect(configFromFile({ aiCostTotals: { anthropic: 1 } }).aiCostTotals).toBeNull()
    expect(configFromFile({}).aiCostTotals).toBeNull()
  })
})

describe('addToCostTotals', () => {
  it('starts the counter with the first call and adds to its provider only', () => {
    const first = addToCostTotals(null, 'openai', 0.02, '2026-12-12T10:00:00.000Z')
    expect(first).toEqual({ anthropic: 0, openai: 0.02, since: '2026-12-12T10:00:00.000Z' })
    const second = addToCostTotals(first, 'anthropic', 0.1, '2026-12-13T10:00:00.000Z')
    expect(second).toEqual({ anthropic: 0.1, openai: 0.02, since: '2026-12-12T10:00:00.000Z' })
    const third = addToCostTotals(second, 'openai', 0.03, '2026-12-14T10:00:00.000Z')
    expect(third.openai).toBeCloseTo(0.05, 10)
    expect(third.since).toBe('2026-12-12T10:00:00.000Z')
  })
})
