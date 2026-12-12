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
import {
  FINN_DRAFT_SYSTEM_PROMPT,
  FINN_DRAFT_TURNS,
  FinnDraftSchema,
  itemDraftFromFinn
} from '@shared/ai/finnDraft'
import type { AiModelId } from '@shared/ai/models'
import type { Lang } from '@shared/lang'
import type { BarcodeCheck } from '@shared/types'
import { askAi } from './client'

/**
 * One identification round. Previous rounds are replayed as conversation turns so feedback
 * builds on the earlier draft (Id 19) instead of starting over; without feedback or a page the
 * round asks for the draft anew (Id 38). An offer for finn.no gets a Norwegian draft from its own
 * prompt (Id 40), with the same model, effort and limit.
 */
export async function requestDraft(
  imagesBase64: string[],
  previousRounds: DraftRound[],
  input: DraftInput,
  barcode: BarcodeCheck | null,
  model: AiModelId,
  lang: Lang = 'de'
): Promise<{ draft: ItemDraft; usage: TokenUsage }> {
  const request = {
    what: 'draft',
    model,
    // high for every model, Opus and OpenAI alike (Id 37)
    effort: 'high' as const,
    // the draft itself is about 1300 tokens; thinking counts towards the limit and high effort
    // thinks more, so twice the limit of medium; only what is used is billed. Stays below the
    // SDK's non-streaming ceiling (about 21,000 tokens).
    maxTokens: 16000,
    lang
  }
  if (lang === 'nb') {
    const { output, usage } = await askAi({
      ...request,
      system: FINN_DRAFT_SYSTEM_PROMPT,
      messages: draftMessages(imagesBase64, previousRounds, input, barcode, FINN_DRAFT_TURNS),
      schema: FinnDraftSchema
    })
    return { draft: itemDraftFromFinn(output), usage }
  }
  const { output, usage } = await askAi({
    ...request,
    system: DRAFT_SYSTEM_PROMPT,
    messages: draftMessages(imagesBase64, previousRounds, input, barcode),
    schema: ItemDraftSchema
  })
  return { draft: normalizeDraft(output), usage }
}
