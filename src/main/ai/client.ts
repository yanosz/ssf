import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { z } from 'zod'
import type { TokenUsage } from '@shared/ai/cost'
import { apiModelParams, type AiModelId } from '@shared/ai/models'
import type { Lang } from '@shared/lang'
import { MESSAGES } from '@shared/messages'
import { bridgedAi, bridgeOn } from '../debug/bridge'

export interface AiRequest<S extends z.ZodType> {
  /** Name of the call in the log, e.g. "draft". */
  what: string
  model: AiModelId
  effort: 'low' | 'medium'
  /** Thinking counts towards this. */
  maxTokens: number
  system: string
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

/**
 * One AI request with a structured answer; every AI call goes through this. Throws when the API
 * key is missing, the AI refuses or (unless optional) the answer does not fit the schema. Logs one
 * line per call: what, model, seconds, input and output tokens. With the debug bridge on (Id 42)
 * an agent in the shell answers instead.
 */
export function askAi<S extends z.ZodType>(
  request: AiRequest<S> & { optional: true }
): Promise<AiAnswer<z.infer<S> | null>>
export function askAi<S extends z.ZodType>(request: AiRequest<S>): Promise<AiAnswer<z.infer<S>>>
export async function askAi<S extends z.ZodType>(
  request: AiRequest<S>
): Promise<AiAnswer<z.infer<S> | null>> {
  if (bridgeOn()) return bridgedAi(request)
  const say = MESSAGES[request.lang ?? 'de']
  if (!process.env.ANTHROPIC_API_KEY) throw new Error(say.apiKeyMissing)
  const startedAt = Date.now()
  const response = await new Anthropic().messages.parse({
    // model and speed of the app's model id (Id 37)
    ...apiModelParams(request.model),
    max_tokens: request.maxTokens,
    system: request.system,
    messages: request.messages,
    output_config: { effort: request.effort, format: zodOutputFormat(request.schema) }
  })
  if (response.stop_reason === 'refusal') throw new Error(say.refused)
  if (!response.parsed_output && !request.optional) {
    throw new Error(say.noUsableAnswer(String(response.stop_reason)))
  }
  const { usage } = response
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
  console.log(
    `ai ${request.what}`,
    request.model,
    `${seconds} s`,
    usage.input_tokens,
    usage.output_tokens
  )
  return { output: response.parsed_output ?? null, usage }
}
