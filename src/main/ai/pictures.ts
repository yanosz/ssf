import type Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { TokenUsage } from '@shared/ai/cost'
import {
  PICTURES_SYSTEM_PROMPT,
  PictureSetSchema,
  normalizeProposal,
  picturesUserPrompt,
  type PictureProposal
} from '@shared/ai/pictures'
import { getClient, imageBlocks } from './draft'

const MODEL = 'claude-opus-5-5'

/**
 * Asks the AI to compose the set of pictures for eBay from all selected pictures at once
 * (Id 24). One call, no conversation: the proposal depends only on the pictures.
 */
export async function requestPictureSet(
  imagesBase64: string[],
  title: string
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
  const response = await getClient().messages.parse({
    model: MODEL,
    // thinking counts towards this; the proposal itself is well below 1000 tokens
    max_tokens: 8000,
    system: PICTURES_SYSTEM_PROMPT,
    messages,
    output_config: { format: zodOutputFormat(PictureSetSchema) }
  })
  if (response.stop_reason === 'refusal') {
    throw new Error('Die KI hat die Anfrage abgelehnt.')
  }
  if (!response.parsed_output) {
    throw new Error(`Keine verwertbare Antwort (stop_reason ${response.stop_reason}).`)
  }
  console.log('ai pictures usage', response.usage.input_tokens, response.usage.output_tokens)
  return {
    proposal: normalizeProposal(response.parsed_output, imagesBase64.length),
    usage: response.usage
  }
}
