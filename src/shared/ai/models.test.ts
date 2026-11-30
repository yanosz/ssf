import { describe, expect, it } from 'vitest'
import { AI_MODELS, AI_TASKS, DEFAULT_AI_MODEL, aiModelLabel, resolveAiModels } from './models'

describe('resolveAiModels', () => {
  it('is Opus for every task without a stored choice', () => {
    for (const stored of [undefined, null, 'x', {}]) {
      const models = resolveAiModels(stored)
      expect(Object.keys(models).sort()).toEqual([...AI_TASKS].sort())
      expect(new Set(Object.values(models))).toEqual(new Set(['claude-opus-5-5']))
    }
    expect(DEFAULT_AI_MODEL).toBe('claude-opus-5-5')
  })
  it('keeps known choices and replaces unknown ones by the default', () => {
    expect(
      resolveAiModels({
        draft: 'claude-sonnet-5-5',
        price: 'claude-haiku-5-5',
        pictures: 'gpt',
        x: 1
      })
    ).toEqual({
      draft: 'claude-sonnet-5-5',
      details: 'claude-opus-5-5',
      price: 'claude-haiku-5-5',
      pictures: 'claude-opus-5-5'
    })
  })
})

describe('aiModelLabel', () => {
  it('names the known models and passes unknown ids through', () => {
    expect(AI_MODELS.map((model) => aiModelLabel(model.id))).toEqual(['Opus', 'Sonnet', 'Haiku'])
    expect(aiModelLabel('claude-old')).toBe('claude-old')
  })
})
