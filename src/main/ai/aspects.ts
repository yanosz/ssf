import {
  ASPECTS_SYSTEM_PROMPT,
  AspectFillSchema,
  aspectsUserPrompt,
  normalizeAspectFill
} from '@shared/ai/aspects'
import type { TokenUsage } from '@shared/ai/cost'
import type { AiModelId } from '@shared/ai/models'
import type { CategoryAspect, Offer } from '@shared/types'
import { askAi } from './client'

/**
 * Lets the AI fill eBay's own item specifics of the offer's category (Id 5). Text only: the
 * article is already identified, the pictures would only add cost.
 */
export async function fillAspectsWithAi(
  offer: Offer,
  aspects: CategoryAspect[],
  model: AiModelId
): Promise<{ filled: Offer['aspects']; usage: TokenUsage }> {
  const { output, usage } = await askAi({
    what: 'aspects',
    model,
    effort: 'low',
    // the answer itself is a few hundred tokens
    maxTokens: 4000,
    system: ASPECTS_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: aspectsUserPrompt(offer, aspects) }],
    schema: AspectFillSchema
  })
  return { filled: normalizeAspectFill(output, aspects), usage }
}
