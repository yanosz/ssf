import OpenAI from 'openai'
import { zodTextFormat } from 'openai/helpers/zod'
import type { z } from 'zod'
import { openAiRequest, openAiStopReason, openAiUsage } from '@shared/ai/openai'
import { MESSAGES } from '@shared/messages'
import type { AiRequest, ProviderAnswer } from './client'

/**
 * askAi for an OpenAI model (Id 33): one Responses API call with a strict JSON schema built by
 * the SDK from the zod schema. Fails like the Anthropic path: refusal, and an answer that is
 * incomplete or does not fit the schema (null instead when optional).
 */
export async function askOpenAi<S extends z.ZodType>(
  request: AiRequest<S>
): Promise<ProviderAnswer<z.infer<S> | null>> {
  const say = MESSAGES[request.lang ?? 'de']
  if (!process.env.OPENAI_API_KEY) throw new Error(say.openAiKeyMissing)
  const format = zodTextFormat(request.schema, request.what.replace(/[^\w-]/g, '_'))
  const response = await new OpenAI().responses.create(
    openAiRequest({
      model: request.model,
      effort: request.effort,
      maxTokens: request.maxTokens,
      system: request.system,
      messages: request.messages,
      format
    })
  )
  const stopReason = openAiStopReason(response)
  if (stopReason === 'refusal') throw new Error(say.refused)
  let output: z.infer<S> | null = null
  if (stopReason === 'completed') {
    try {
      const parsed = request.schema.safeParse(JSON.parse(response.output_text))
      if (parsed.success) output = parsed.data
    } catch {
      // not JSON: an unusable answer like any other
    }
  }
  if (output === null && !request.optional) throw new Error(say.noUsableAnswer(stopReason))
  return { output, usage: openAiUsage(response.usage), stopReason, text: response.output_text }
}
