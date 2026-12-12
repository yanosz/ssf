import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { z } from 'zod'
import { apiModelParams } from '@shared/ai/models'
import { MESSAGES } from '@shared/messages'
import type { AiRequest, ProviderAnswer } from './client'

/** askAi for an Anthropic model: messages.parse with the zod schema as output format. */
export async function askAnthropic<S extends z.ZodType>(
  request: AiRequest<S>
): Promise<ProviderAnswer<z.infer<S> | null>> {
  const say = MESSAGES[request.lang ?? 'de']
  if (!process.env.ANTHROPIC_API_KEY) throw new Error(say.apiKeyMissing)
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
  return {
    output: response.parsed_output ?? null,
    usage: response.usage,
    stopReason: String(response.stop_reason),
    text: response.content.map((block) => (block.type === 'text' ? block.text : '')).join('')
  }
}
