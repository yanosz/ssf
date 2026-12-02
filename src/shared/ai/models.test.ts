import { describe, expect, it } from 'vitest'
import { configFromFile } from '../config'
import { costUsd } from './cost'
import {
  AI_MODELS,
  AI_TASKS,
  DEFAULT_AI_MODELS,
  aiModelLabel,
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
      draft: 'claude-opus-5-5-fast',
      details: 'claude-opus-5-5',
      price: 'claude-opus-5-5-fast',
      pictures: 'claude-opus-5-5',
      review: 'claude-sonnet-5-5'
    })
  })
  it("keeps known choices and replaces unknown ones by the task's default", () => {
    expect(
      resolveAiModels({
        draft: 'claude-sonnet-5-5',
        price: 'claude-haiku-5-5',
        pictures: 'gpt',
        review: 'claude-opus-5-5-fast',
        x: 1
      })
    ).toEqual({
      draft: 'claude-sonnet-5-5',
      details: 'claude-opus-5-5',
      price: 'claude-haiku-5-5',
      pictures: 'claude-opus-5-5',
      review: 'claude-opus-5-5-fast'
    })
  })
})

describe('configFromFile', () => {
  it('drops the old radio button choices (aiModels), so the defaults apply', () => {
    const config = configFromFile({
      pictureFolder: '/p',
      aiModels: { draft: 'claude-haiku-5-5', details: 'claude-haiku-5-5' }
    })
    expect(config.models).toEqual(DEFAULT_AI_MODELS)
    expect(config.pictureFolder).toBe('/p')
    expect('aiModels' in config).toBe(false)
  })
  it('takes the models from the `models` key', () => {
    const config = configFromFile({
      aiModels: { draft: 'claude-haiku-5-5' },
      models: { draft: 'claude-opus-5-5', review: 'nonsense' }
    })
    expect(config.models.draft).toBe('claude-opus-5-5')
    expect(config.models.review).toBe('claude-sonnet-5-5')
  })
  it('still reads the old Preisvorschlag choice as fixed price', () => {
    expect(configFromFile({ lastBestOffer: true }).lastFormat).toBe('fixedPrice')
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
      'Haiku'
    ])
    expect(aiModelLabel('claude-old')).toBe('claude-old')
  })
})
