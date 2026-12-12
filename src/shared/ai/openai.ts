import type Anthropic from '@anthropic-ai/sdk'
import type {
  EasyInputMessage,
  ResponseCreateParamsNonStreaming,
  ResponseFormatTextJSONSchemaConfig,
  ResponseInputContent,
  ResponseUsage
} from 'openai/resources/responses/responses'
import type { TokenUsage } from './cost'

/**
 * An AI request for an OpenAI model (Id 33): what askAi gets, translated into the Responses
 * API. Pure, so it is unit-tested; the call itself is in src/main/ai/openai.ts.
 */
export interface OpenAiRequestParts {
  model: string
  effort: 'low' | 'medium' | 'high'
  maxTokens: number
  system: string
  messages: Anthropic.MessageParam[]
  /** The strict JSON schema format from the SDK's zodTextFormat. */
  format: ResponseFormatTextJSONSchemaConfig
}

type Block = Anthropic.ContentBlockParam

/** One Anthropic content block as OpenAI input content; pictures as data URLs at full detail. */
function inputContent(block: Block): ResponseInputContent {
  if (block.type === 'text') return { type: 'input_text', text: block.text }
  if (block.type === 'image' && block.source.type === 'base64') {
    return {
      type: 'input_image',
      // "high" keeps the 1024 px the app sends (Id 13); "auto" may scale it down
      detail: 'high',
      image_url: `data:${block.source.media_type};base64,${block.source.data}`
    }
  }
  throw new Error(`OpenAI: Inhalt vom Typ ${block.type} wird nicht unterstützt.`)
}

/**
 * The conversation as Responses input: user turns keep text and pictures, an assistant turn
 * (an earlier draft round, Id 19) becomes its text.
 */
export function openAiInput(messages: Anthropic.MessageParam[]): EasyInputMessage[] {
  return messages.map(({ role, content }) => {
    if (typeof content === 'string') return { role, content }
    if (role === 'assistant') {
      return {
        role,
        content: content
          .map((block) => (block.type === 'text' ? block.text : ''))
          .filter(Boolean)
          .join('\n')
      }
    }
    return { role, content: content.map(inputContent) }
  })
}

/**
 * The request body: system prompt as instructions, effort as reasoning effort (the same words),
 * max tokens as max_output_tokens (reasoning counts towards it, as thinking does at Anthropic).
 * No prompt caching (Id 37 rejected it; "explicit" without breakpoints writes no cache, which
 * would cost 1.25 times the input) and nothing stored at OpenAI.
 */
export function openAiRequest(parts: OpenAiRequestParts): ResponseCreateParamsNonStreaming {
  return {
    model: parts.model,
    instructions: parts.system,
    input: openAiInput(parts.messages),
    max_output_tokens: parts.maxTokens,
    reasoning: { effort: parts.effort },
    text: { format: parts.format },
    prompt_cache_options: { mode: 'explicit' },
    store: false
  }
}

/**
 * OpenAI's usage in the app's terms, so costUsd (Id 23) prices it: input_tokens there includes
 * cached reads and cache writes, here it is the uncached rest. Reasoning tokens are part of
 * output_tokens and bill as output. A 12-hour cache write costs twice the 30-minute one, so it
 * counts twice.
 */
export function openAiUsage(usage: ResponseUsage | null | undefined): TokenUsage {
  if (!usage) return { input_tokens: 0, output_tokens: 0 }
  const details = usage.input_tokens_details
  const cached = details?.cached_tokens ?? 0
  const written = details?.cache_write_tokens ?? 0
  const twelveHours = details?.cache_write_tokens_details?.ttl_12h_tokens ?? 0
  return {
    input_tokens: Math.max(0, usage.input_tokens - cached - written),
    output_tokens: usage.output_tokens,
    cache_creation_input_tokens: written + twelveHours,
    cache_read_input_tokens: cached
  }
}

/** The parts of a response that decide the outcome. */
export interface OpenAiResponseShape {
  status?: string | null
  incomplete_details?: { reason?: string | null } | null
  output: { type: string; content?: { type: string }[] }[]
}

/**
 * How a response ended, in the terms askAi has for Anthropic: "refusal" when the model refused,
 * otherwise the status or, for an incomplete answer, its reason (e.g. max_output_tokens), which
 * goes into the "no usable answer" message.
 */
export function openAiStopReason(response: OpenAiResponseShape): string {
  const refused = response.output.some(
    (item) => item.type === 'message' && item.content?.some((part) => part.type === 'refusal')
  )
  if (refused) return 'refusal'
  if (response.status === 'incomplete') {
    return response.incomplete_details?.reason ?? 'incomplete'
  }
  return response.status ?? 'unknown'
}
