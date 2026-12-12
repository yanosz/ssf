import type Anthropic from '@anthropic-ai/sdk'
import { zodTextFormat } from 'openai/helpers/zod'
import type { ResponseUsage } from 'openai/resources/responses/responses'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { AspectFillSchema } from './aspects'
import { costUsd } from './cost'
import { ItemDraftSchema } from './draft'
import { FinnDraftSchema } from './finnDraft'
import { NokPriceSchema } from './finnPrice'
import { FinnTextReviewSchema } from './finnReview'
import { openAiInput, openAiRequest, openAiStopReason, openAiUsage } from './openai'
import { PictureSetSchema } from './pictures'
import { TextReviewSchema } from './review'

const picture: Anthropic.ImageBlockParam = {
  type: 'image',
  source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' }
}

describe('openAiInput', () => {
  it('turns text and pictures into input content, pictures as data URLs at full detail', () => {
    expect(
      openAiInput([
        { role: 'user', content: [picture, { type: 'text', text: 'Bild 0' }] },
        { role: 'assistant', content: '{"title":"x"}' },
        { role: 'user', content: 'Korrektur' }
      ])
    ).toEqual([
      {
        role: 'user',
        content: [
          { type: 'input_image', detail: 'high', image_url: 'data:image/jpeg;base64,QUJD' },
          { type: 'input_text', text: 'Bild 0' }
        ]
      },
      { role: 'assistant', content: '{"title":"x"}' },
      { role: 'user', content: 'Korrektur' }
    ])
  })
  it('keeps only the text of an assistant turn given as blocks', () => {
    expect(
      openAiInput([
        {
          role: 'assistant',
          content: [
            { type: 'text', text: 'a' },
            { type: 'text', text: 'b' }
          ]
        }
      ])
    ).toEqual([{ role: 'assistant', content: 'a\nb' }])
  })
  it('refuses content it cannot send', () => {
    expect(() =>
      openAiInput([
        { role: 'user', content: [{ type: 'image', source: { type: 'url', url: 'https://x' } }] }
      ])
    ).toThrow()
  })
})

describe('openAiRequest', () => {
  it('maps system, effort, max tokens and the schema; no prompt caching, nothing stored', () => {
    const format = zodTextFormat(TextReviewSchema, 'review')
    const body = openAiRequest({
      model: 'gpt-6.2-sol',
      effort: 'medium',
      maxTokens: 6000,
      system: 'Du bist Redakteur.',
      messages: [{ role: 'user', content: 'Text' }],
      format
    })
    expect(body).toEqual({
      model: 'gpt-6.2-sol',
      instructions: 'Du bist Redakteur.',
      input: [{ role: 'user', content: 'Text' }],
      max_output_tokens: 6000,
      reasoning: { effort: 'medium' },
      text: { format },
      prompt_cache_options: { mode: 'explicit' },
      store: false
    })
  })
})

type JsonSchema = {
  type?: string | string[]
  properties?: Record<string, JsonSchema>
  required?: string[]
  additionalProperties?: boolean
  items?: JsonSchema
  anyOf?: JsonSchema[]
}

/** Every object in the schema, depth first. */
function objects(schema: JsonSchema): JsonSchema[] {
  const inner = [
    ...Object.values(schema.properties ?? {}),
    ...(schema.items ? [schema.items] : []),
    ...(schema.anyOf ?? [])
  ]
  return [...(schema.type === 'object' ? [schema] : []), ...inner.flatMap(objects)]
}

describe('strict schemas for OpenAI', () => {
  const schemas = {
    ItemDraftSchema,
    FinnDraftSchema,
    AspectFillSchema,
    PictureSetSchema,
    TextReviewSchema,
    FinnTextReviewSchema,
    NokPriceSchema
  }
  it.each(Object.entries(schemas))(
    '%s: every property required, no additional ones',
    (name, schema) => {
      const format = zodTextFormat(schema, name)
      expect(format.strict).toBe(true)
      const found = objects(format.schema as JsonSchema)
      expect(found.length).toBeGreaterThan(0)
      for (const object of found) {
        expect(object.additionalProperties).toBe(false)
        expect([...(object.required ?? [])].sort()).toEqual(
          Object.keys(object.properties ?? {}).sort()
        )
      }
    }
  )
  it('rejects an optional field, which strict mode cannot express (use nullable)', () => {
    expect(() => zodTextFormat(z.object({ a: z.string().optional() }), 'x')).toThrow()
  })
})

function usage(input: number, cached: number, written: number, output: number): ResponseUsage {
  return {
    input_tokens: input,
    input_tokens_details: {
      cached_tokens: cached,
      cache_write_tokens: written,
      cache_write_tokens_details: { ttl_30m_tokens: written, ttl_12h_tokens: 0 }
    },
    output_tokens: output,
    output_tokens_details: { reasoning_tokens: Math.floor(output / 2) },
    total_tokens: input + output
  }
}

describe('openAiUsage', () => {
  it('splits input into uncached, cached and written; reasoning stays in output', () => {
    expect(openAiUsage(usage(12_000, 4_000, 7_000, 900))).toEqual({
      input_tokens: 1_000,
      output_tokens: 900,
      cache_creation_input_tokens: 7_000,
      cache_read_input_tokens: 4_000
    })
  })
  it('counts a 12-hour cache write twice (2.5 against 1.25 times input)', () => {
    const twelve = usage(10_000, 0, 6_000, 0)
    twelve.input_tokens_details.cache_write_tokens_details = {
      ttl_30m_tokens: 2_000,
      ttl_12h_tokens: 4_000
    }
    expect(openAiUsage(twelve).cache_creation_input_tokens).toBe(10_000)
  })
  it('is zero without usage', () => {
    expect(openAiUsage(undefined)).toEqual({ input_tokens: 0, output_tokens: 0 })
  })
  it('gives the cost at the list price of the model', () => {
    // 1000 uncached at 2, 4000 cached at 0.1, 7000 written at 2.5, 900 output at 10 per million
    expect(costUsd(openAiUsage(usage(12_000, 4_000, 7_000, 900)), 'gpt-6.2-sol')).toBeCloseTo(
      (1_000 * 2 + 4_000 * 0.1 + 7_000 * 2.5 + 900 * 10) / 1_000_000,
      12
    )
  })
})

describe('openAiStopReason', () => {
  const message = (type: string): { type: string; content: { type: string }[] } => ({
    type: 'message',
    content: [{ type }]
  })
  it('names a refusal, an incomplete answer and a completed one', () => {
    expect(openAiStopReason({ status: 'completed', output: [message('refusal')] })).toBe('refusal')
    expect(
      openAiStopReason({
        status: 'incomplete',
        incomplete_details: { reason: 'max_output_tokens' },
        output: [{ type: 'reasoning' }]
      })
    ).toBe('max_output_tokens')
    expect(openAiStopReason({ status: 'completed', output: [message('output_text')] })).toBe(
      'completed'
    )
  })
})
