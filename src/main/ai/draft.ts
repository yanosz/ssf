import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import {
  DRAFT_SYSTEM_PROMPT,
  ItemDraftSchema,
  draftUserPrompt,
  feedbackPrompt,
  normalizeDraft,
  pagePrompt,
  type DraftRound,
  type ItemDraft,
  type PageContext
} from '@shared/ai/draft'
import type { TokenUsage } from '@shared/ai/cost'
import type { AiModelId } from '@shared/ai/models'
import type { BarcodeCheck } from '@shared/types'

export function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('Anthropic API-Schlüssel fehlt (Einstellungen > Schlüssel).')
  }
  return new Anthropic()
}

export function imageBlocks(imagesBase64: string[]): Anthropic.ImageBlockParam[] {
  return imagesBase64.map((data) => ({
    type: 'image',
    source: { type: 'base64', media_type: 'image/jpeg', data }
  }))
}

/**
 * One identification round. Previous rounds are replayed as conversation turns so feedback
 * builds on the earlier draft (Id 19) instead of starting over.
 */
export async function requestDraft(
  imagesBase64: string[],
  previousRounds: DraftRound[],
  input: { feedback: string } | { page: PageContext } | null,
  barcode: BarcodeCheck | null,
  model: AiModelId
): Promise<{ draft: ItemDraft; usage: TokenUsage }> {
  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content: [
        ...imageBlocks(imagesBase64),
        { type: 'text', text: draftUserPrompt(imagesBase64.length, barcode) }
      ]
    }
  ]
  for (const round of previousRounds) {
    messages.push({ role: 'assistant', content: JSON.stringify(round.draft) })
    if (round.feedback) messages.push({ role: 'user', content: feedbackPrompt(round.feedback) })
    else if (round.pageUrl) {
      messages.push({ role: 'user', content: `Produktseite übernommen: ${round.pageUrl}` })
    }
  }
  if (input && 'feedback' in input) {
    messages.push({ role: 'user', content: feedbackPrompt(input.feedback) })
  } else if (input && 'page' in input) {
    messages.push({ role: 'user', content: pagePrompt(input.page) })
  }

  const response = await getClient().messages.parse({
    model,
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
  console.log('ai draft usage', model, response.usage.input_tokens, response.usage.output_tokens)
  return {
    draft: normalizeDraft(response.parsed_output),
    usage: response.usage
  }
}
