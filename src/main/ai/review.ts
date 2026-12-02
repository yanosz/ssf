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
import { askAi } from './client'

/** The editorial review of the listing text (Id 36); text only, no pictures. */
export async function requestTextReview(
  text: ListingText,
  context: ReviewContext,
  model: AiModelId
): Promise<{ review: TextReview; usage: TokenUsage }> {
  const { output, usage } = await askAi({
    what: 'review',
    model,
    // the same effort as the draft it reviews, so the step's models work equally hard (Id 33)
    effort: 'medium',
    // the answer itself is a few hundred tokens
    maxTokens: 6000,
    system: REVIEW_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: reviewUserPrompt(text, context) }],
    schema: TextReviewSchema
  })
  return { review: normalizeReview(output), usage }
}
