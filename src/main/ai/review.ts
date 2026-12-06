import type { TokenUsage } from '@shared/ai/cost'
import {
  FINN_REVIEW_SYSTEM_PROMPT,
  FinnTextReviewSchema,
  finnReviewUserPrompt
} from '@shared/ai/finnReview'
import type { AiModelId } from '@shared/ai/models'
import {
  REVIEW_SYSTEM_PROMPT,
  TextReviewSchema,
  normalizeReview,
  reviewUserPrompt,
  type ReviewContext
} from '@shared/ai/review'
import type { Lang } from '@shared/lang'
import type { ListingText, TextReview } from '@shared/types'
import { askAi } from './client'

/**
 * The editorial review of the listing text (Id 36); text only, no pictures. An offer for finn.no
 * is reviewed in Norwegian against FINN's rules (Id 40), with the same model, effort and limit.
 */
export async function requestTextReview(
  text: ListingText,
  context: ReviewContext,
  model: AiModelId,
  lang: Lang = 'de'
): Promise<{ review: TextReview; usage: TokenUsage }> {
  const finn = lang === 'nb'
  const { output, usage } = await askAi({
    what: 'review',
    model,
    // the same effort as the draft it reviews, so the step's models work equally hard (Id 33)
    effort: 'medium',
    // the answer itself is a few hundred tokens
    maxTokens: 6000,
    system: finn ? FINN_REVIEW_SYSTEM_PROMPT : REVIEW_SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: finn ? finnReviewUserPrompt(text, context) : reviewUserPrompt(text, context)
      }
    ],
    schema: finn ? FinnTextReviewSchema : TextReviewSchema,
    lang
  })
  return { review: normalizeReview(output, lang), usage }
}
