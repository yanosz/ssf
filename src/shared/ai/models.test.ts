import { describe, expect, it } from 'vitest'
import { costUsd } from './cost'
import {
  AI_MODELS,
  DEFAULT_AI_MODEL,
  aiModelLabel,
  aiProvider,
  apiModelParams,
  resolveAiModel
} from './models'

describe('resolveAiModel', () => {
  it('is Opus at standard speed without a stored choice (Id 37)', () => {
    expect(DEFAULT_AI_MODEL).toBe('claude-opus-5-5')
    for (const stored of [undefined, null, 'x', {}, 42]) {
      expect(resolveAiModel(stored)).toBe(DEFAULT_AI_MODEL)
    }
  })
  it('keeps a known model and replaces an unknown one by the default', () => {
    expect(resolveAiModel('gpt-6.2-sol')).toBe('gpt-6.2-sol')
    expect(resolveAiModel('claude-haiku-5-5')).toBe('claude-haiku-5-5')
    expect(resolveAiModel('gpt-6.3-astra')).toBe(DEFAULT_AI_MODEL)
  })
})

describe('aiProvider', () => {
  it('sends Claude ids to Anthropic and gpt ids to OpenAI (Id 33)', () => {
    expect(aiProvider('claude-opus-5-5')).toBe('anthropic')
    expect(aiProvider('claude-opus-5-5-fast')).toBe('anthropic')
    expect(aiProvider('gpt-6.2-sol')).toBe('openai')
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
