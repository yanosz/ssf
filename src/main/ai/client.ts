import type Anthropic from '@anthropic-ai/sdk'
import type { z } from 'zod'
import { costUsd, type TokenUsage } from '@shared/ai/cost'
import { aiProvider, type AiModelId } from '@shared/ai/models'
import type { Lang } from '@shared/lang'
import { countAiCost } from '../config'
import { askAnthropic } from './anthropic'
import { askOpenAi } from './openai'

export interface AiRequest<S extends z.ZodType> {
  /** Name of the call in the log, e.g. "draft". */
  what: string
  model: AiModelId
  effort: 'low' | 'medium' | 'high'
  /** Thinking counts towards this. */
  maxTokens: number
  system: string
  /** Anthropic's message format; the OpenAI path converts it (src/shared/ai/openai.ts). */
  messages: Anthropic.MessageParam[]
  /** The structured answer the AI has to give. */
  schema: S
  /** An answer that does not fit the schema comes back as null instead of failing. */
  optional?: boolean
  /** The language of the offer's place, for the errors (Id 40); German by default. */
  lang?: Lang
}

export interface AiAnswer<T> {
  output: T
  usage: TokenUsage
}

/** What a provider's call returns: the answer plus how it ended and its raw text. */
export interface ProviderAnswer<T> extends AiAnswer<T> {
  stopReason: string
  text: string
}

/**
 * One AI request with a structured answer; every AI call goes through this. The model's
 * provider answers: Anthropic, or OpenAI (Id 33). Throws when the provider's API key is missing,
 * the AI refuses or (unless optional) the answer does not fit the schema. Logs one line per call:
 * what, model, seconds, input and output tokens. Its cost goes into the provider's running total.
 */
export function askAi<S extends z.ZodType>(
  request: AiRequest<S> & { optional: true }
): Promise<AiAnswer<z.infer<S> | null>>
export function askAi<S extends z.ZodType>(request: AiRequest<S>): Promise<AiAnswer<z.infer<S>>>
export async function askAi<S extends z.ZodType>(
  request: AiRequest<S>
): Promise<AiAnswer<z.infer<S> | null>> {
  const startedAt = Date.now()
  const provider = aiProvider(request.model)
  const ask = provider === 'openai' ? askOpenAi : askAnthropic
  const { output, usage } = await ask(request)
  // the running total per provider in Einstellungen (Id 23); a failed write only costs the count
  void countAiCost(provider, costUsd(usage, request.model)).catch((error) =>
    console.error('AI cost not counted', error)
  )
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
  console.log(
    `ai ${request.what}`,
    request.model,
    `${seconds} s`,
    usage.input_tokens,
    usage.output_tokens
  )
  return { output, usage }
}
