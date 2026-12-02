import type Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { TokenUsage } from '@shared/ai/cost'
import type { AiModelId } from '@shared/ai/models'
import {
  PICTURES_SYSTEM_PROMPT,
  PictureSetSchema,
  normalizeProposal,
  picturesUserPrompt,
  type PictureProposal
} from '@shared/ai/pictures'
import { getClient, logUsage, modelParams } from './client'
import { imageBlocks } from '@shared/ai/draft'

/**
 * Asks the AI to compose the set of pictures for eBay from all selected pictures at once
 * (Id 24). One call, no conversation: the proposal depends only on the pictures.
 */
export async function requestPictureSet(
  imagesBase64: string[],
  title: string,
  model: AiModelId
): Promise<{ proposal: PictureProposal; usage: TokenUsage }> {
  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content: [
        ...imageBlocks(imagesBase64),
        { type: 'text', text: picturesUserPrompt(imagesBase64.length, title) }
      ]
    }
  ]
  const startedAt = Date.now()
  const response = await getClient().messages.parse({
    ...modelParams(model),
    // thinking counts towards this; the proposal itself is well below 1000 tokens
    max_tokens: 8000,
    system: PICTURES_SYSTEM_PROMPT,
    messages,
    // medium is what Opus does by itself; said aloud so every model works equally hard (Id 33)
    output_config: { effort: 'medium', format: zodOutputFormat(PictureSetSchema) }
  })
  if (response.stop_reason === 'refusal') {
    throw new Error('Die KI hat die Anfrage abgelehnt.')
  }
  if (!response.parsed_output) {
    throw new Error(`Keine verwertbare Antwort (stop_reason ${response.stop_reason}).`)
  }
  logUsage('pictures', model, startedAt, response.usage)
  return {
    proposal: normalizeProposal(response.parsed_output, imagesBase64.length),
    usage: response.usage
  }
}
