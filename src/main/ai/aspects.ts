import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import {
  ASPECTS_SYSTEM_PROMPT,
  AspectFillSchema,
  aspectsUserPrompt,
  normalizeAspectFill
} from '@shared/ai/aspects'
import type { TokenUsage } from '@shared/ai/cost'
import type { CategoryAspect, Offer } from '@shared/types'
import { getClient } from './draft'

const MODEL = 'claude-opus-5-5'

/**
 * Lets the AI fill eBay's own item specifics of the offer's category (Id 5). Text only: the
 * article is already identified, the pictures would only add cost.
 */
export async function fillAspectsWithAi(
  offer: Offer,
  aspects: CategoryAspect[]
): Promise<{ filled: Offer['aspects']; usage: TokenUsage }> {
  const response = await getClient().messages.parse({
    model: MODEL,
    // thinking counts towards this; the answer itself is a few hundred tokens
    max_tokens: 4000,
    output_config: { effort: 'low', format: zodOutputFormat(AspectFillSchema) },
    system: ASPECTS_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: aspectsUserPrompt(offer, aspects) }]
  })
  if (!response.parsed_output) {
    throw new Error(`Keine verwertbare Antwort (stop_reason ${response.stop_reason}).`)
  }
  console.log('ai aspects usage', response.usage.input_tokens, response.usage.output_tokens)
  return { filled: normalizeAspectFill(response.parsed_output, aspects), usage: response.usage }
}
