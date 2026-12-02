import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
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
import { getClient, logUsage, modelParams } from './client'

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
  const messages = draftMessages(imagesBase64, previousRounds, input, barcode)
  const startedAt = Date.now()
  const response = await getClient().messages.parse({
    ...modelParams(model),
    // thinking counts towards this; the draft itself is about 1300 tokens
    max_tokens: 8000,
    system: DRAFT_SYSTEM_PROMPT,
    messages,
    // medium is what Opus does by itself; said aloud so every model works equally hard (Id 33)
    output_config: { effort: 'medium', format: zodOutputFormat(ItemDraftSchema) }
  })
  if (response.stop_reason === 'refusal') {
    throw new Error('Die KI hat die Anfrage abgelehnt.')
  }
  if (!response.parsed_output) {
    throw new Error(`Keine verwertbare Antwort (stop_reason ${response.stop_reason}).`)
  }
  logUsage('draft', model, startedAt, response.usage)
  return {
    draft: normalizeDraft(response.parsed_output),
    usage: response.usage
  }
}
