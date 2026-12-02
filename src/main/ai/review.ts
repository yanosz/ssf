import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { TokenUsage } from '@shared/ai/cost'
import type { AiModelId } from '@shared/ai/models'
import {
  REVIEW_SYSTEM_PROMPT,
  TextReviewSchema,
  normalizeReview,
  reviewUserPrompt,
  type ReviewContext
} from '@shared/ai/review'
import type { ListingText, TextReview } from '@shared/types'
import { getClient, logUsage, modelParams } from './client'

/** The editorial review of the listing text (Id 36); text only, no pictures. */
export async function requestTextReview(
  text: ListingText,
  context: ReviewContext,
  model: AiModelId
): Promise<{ review: TextReview; usage: TokenUsage }> {
  const startedAt = Date.now()
  const response = await getClient().messages.parse({
    ...modelParams(model),
    // thinking counts towards this; the answer itself is a few hundred tokens
    max_tokens: 6000,
    system: REVIEW_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: reviewUserPrompt(text, context) }],
    // the same effort as the draft it reviews, so the step's models work equally hard (Id 33)
    output_config: { effort: 'medium', format: zodOutputFormat(TextReviewSchema) }
  })
  if (response.stop_reason === 'refusal') {
    throw new Error('Die KI hat die Anfrage abgelehnt.')
  }
  if (!response.parsed_output) {
    throw new Error(`Keine verwertbare Antwort (stop_reason ${response.stop_reason}).`)
  }
  logUsage('review', model, startedAt, response.usage)
  return { review: normalizeReview(response.parsed_output), usage: response.usage }
}
