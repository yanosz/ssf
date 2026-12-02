import {
  DRAFT_SYSTEM_PROMPT,
  ItemDraftSchema,
  draftMessages,
  normalizeDraft,
  type DraftInput,
  type DraftRound,
  type ItemDraft
} from '@shared/ai/draft'
import type { TokenUsage } from '@shared/ai/cost'
import type { AiModelId } from '@shared/ai/models'
import type { BarcodeCheck } from '@shared/types'
import { askAi } from './client'

/**
 * One identification round. Previous rounds are replayed as conversation turns so feedback
 * builds on the earlier draft (Id 19) instead of starting over; without feedback or a page the
 * round asks for the draft anew (Id 38).
 */
export async function requestDraft(
  imagesBase64: string[],
  previousRounds: DraftRound[],
  input: DraftInput,
  barcode: BarcodeCheck | null,
  model: AiModelId
): Promise<{ draft: ItemDraft; usage: TokenUsage }> {
  const { output, usage } = await askAi({
    what: 'draft',
    model,
    // medium is what Opus does by itself; said aloud so every model works equally hard (Id 33)
    effort: 'medium',
    // the draft itself is about 1300 tokens
    maxTokens: 8000,
    system: DRAFT_SYSTEM_PROMPT,
    messages: draftMessages(imagesBase64, previousRounds, input, barcode),
    schema: ItemDraftSchema
  })
  return { draft: normalizeDraft(output), usage }
}
