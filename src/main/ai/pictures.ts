import type { TokenUsage } from '@shared/ai/cost'
import type { AiModelId } from '@shared/ai/models'
import {
  PICTURES_SYSTEM_PROMPT,
  PictureSetSchema,
  normalizeProposal,
  picturesUserPrompt,
  type PictureProposal
} from '@shared/ai/pictures'
import { imageBlocks } from '@shared/ai/draft'
import type { Lang } from '@shared/lang'
import { askAi } from './client'

/**
 * Asks the AI to compose the set of pictures for eBay from all selected pictures at once
 * (Id 24). One call, no conversation: the proposal depends only on the pictures. For a finn.no
 * offer (Id 40) the same prompt asks for the labels in Norwegian.
 */
export async function requestPictureSet(
  imagesBase64: string[],
  title: string,
  model: AiModelId,
  lang: Lang = 'de'
): Promise<{ proposal: PictureProposal; usage: TokenUsage }> {
  const { output, usage } = await askAi({
    what: 'pictures',
    model,
    // medium is what Opus does by itself; said aloud so every model works equally hard (Id 33)
    effort: 'medium',
    // the proposal itself is well below 1000 tokens
    maxTokens: 8000,
    system: PICTURES_SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: [
          ...imageBlocks(imagesBase64),
          { type: 'text', text: picturesUserPrompt(imagesBase64.length, title, lang) }
        ]
      }
    ],
    schema: PictureSetSchema,
    lang
  })
  return { proposal: normalizeProposal(output, imagesBase64.length), usage }
}
