import { readFileSync } from 'fs'
import { describe, expect, it } from 'vitest'
import { configFromFile } from '../config'
import { costUsd } from './cost'
import {
  AI_MODELS,
  AI_TASKS,
  DEFAULT_AI_MODELS,
  aiModelLabel,
  aiProvider,
  apiModelParams,
  resolveAiModels
} from './models'

describe('resolveAiModels', () => {
  it('is the default per task without a stored choice', () => {
    for (const stored of [undefined, null, 'x', {}]) {
      const models = resolveAiModels(stored)
      expect(Object.keys(models).sort()).toEqual([...AI_TASKS].sort())
      expect(models).toEqual(DEFAULT_AI_MODELS)
    }
    expect(DEFAULT_AI_MODELS).toEqual({
      draft: 'claude-opus-5-5',
      details: 'claude-opus-5-5',
      price: 'claude-opus-5-5',
      pictures: 'claude-opus-5-5',
      review: 'claude-opus-5-5'
    })
  })
  it("keeps known choices and replaces unknown ones by the task's default", () => {
    expect(
      resolveAiModels({
        draft: 'claude-sonnet-5-5',
        price: 'claude-haiku-5-5',
        pictures: 'gpt',
        review: 'gpt-6.2-sol',
        x: 1
      })
    ).toEqual({
      draft: 'claude-sonnet-5-5',
      details: 'claude-opus-5-5',
      price: 'claude-haiku-5-5',
      pictures: 'claude-opus-5-5',
      review: 'gpt-6.2-sol'
    })
  })
})

describe('aiProvider', () => {
  it('sends Claude ids to Anthropic and gpt ids to OpenAI (Id 33)', () => {
    expect(aiProvider('claude-opus-5-5')).toBe('anthropic')
    expect(aiProvider('claude-opus-5-5-fast')).toBe('anthropic')
    expect(aiProvider('gpt-6.3-astra')).toBe('openai')
    expect(aiProvider('gpt-6.2-sol')).toBe('openai')
  })
})

describe('ai-models.json', () => {
  it('names a known model for every task and equals the defaults', () => {
    const file = JSON.parse(
      readFileSync(new URL('../../../ai-models.json', import.meta.url), 'utf8')
    )
    // a typo in the file would silently fall back to the default, so compare with the raw content
    expect(resolveAiModels(file)).toEqual(file)
    expect(resolveAiModels(file)).toEqual(DEFAULT_AI_MODELS)
  })
})

describe('configFromFile', () => {
  it('keeps the stored settings and fills in defaults for the rest', () => {
    const config = configFromFile({ pictureFolder: '/p' })
    expect(config.pictureFolder).toBe('/p')
    expect(configFromFile(null).lastFormat).toBe('auction')
  })
})

describe('apiModelParams', () => {
  it('sends the fast entry as Opus in fast mode and the others as they are', () => {
    expect(apiModelParams('claude-opus-5-5-fast')).toEqual({
      model: 'claude-opus-5-5',
      speed: 'fast'
    })
    expect(apiModelParams('claude-opus-5-5')).toEqual({ model: 'claude-opus-5-5' })
    expect(apiModelParams('claude-sonnet-5-5')).toEqual({ model: 'claude-sonnet-5-5' })
  })
  it('prices fast mode at twice the standard price', () => {
    const usage = { input_tokens: 1_000_000, output_tokens: 1_000_000 }
    expect(costUsd(usage, 'claude-opus-5-5-fast')).toBe(48)
    expect(
      costUsd(
        {
          input_tokens: 0,
          output_tokens: 0,
          cache_creation_input_tokens: 1_000_000,
          cache_read_input_tokens: 1_000_000
        },
        'claude-opus-5-5-fast'
      )
    ).toBe(10.4)
  })
})

describe('aiModelLabel', () => {
  it('names the known models and passes unknown ids through', () => {
    expect(AI_MODELS.map((model) => aiModelLabel(model.id))).toEqual([
      'Opus',
      'Opus schnell',
      'Sonnet',
      'Haiku',
      'GPT-6.3 Astra',
      'GPT-6.2 Sol'
    ])
    expect(aiModelLabel('claude-old')).toBe('claude-old')
  })
  it('names fast mode in Norwegian for finn.no (Id 40)', () => {
    expect(aiModelLabel('claude-opus-5-5-fast', 'nb')).toBe('Opus rask')
    expect(aiModelLabel('claude-opus-5-5', 'nb')).toBe('Opus')
    expect(aiModelLabel('claude-old', 'nb')).toBe('claude-old')
  })
})
