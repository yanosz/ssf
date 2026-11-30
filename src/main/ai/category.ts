import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'
import type { TokenUsage } from '@shared/ai/cost'
import type { AiModelId } from '@shared/ai/models'
import type { EbayCategory } from '@shared/types'

const ChoiceSchema = z.object({
  categoryId: z
    .string()
    .nullable()
    .describe('Die id der passendsten Kategorie aus der Liste, oder null wenn keine passt.'),
  reason: z.string().describe('Ein kurzer Satz, warum.')
})

/**
 * Lets the AI pick the best ebay.de category among eBay's own suggestions (Id 5). eBay's
 * text matching is weak for niche items; the AI knows what the item is.
 */
export async function chooseCategory(
  item: { identification: string; title: string; categoryPath: string },
  candidates: EbayCategory[],
  model: AiModelId
): Promise<{ category: EbayCategory | null; usage: TokenUsage }> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('Anthropic API-Schlüssel fehlt (Einstellungen > Schlüssel).')
  }
  const client = new Anthropic()
  const list = candidates.map((c) => `- id ${c.id}: ${c.path}`).join('\n')
  const response = await client.messages.parse({
    model,
    // thinking counts towards this; a tight limit can end the answer before it starts
    max_tokens: 2000,
    output_config: { effort: 'low', format: zodOutputFormat(ChoiceSchema) },
    system:
      'Du ordnest einen gebrauchten Artikel der passendsten ebay.de-Kategorie zu. Wähle nur aus der Liste. Eine spezifische Kategorie schlägt eine allgemeine; eine allgemeine passende (z.B. "Sonstige" im richtigen Bereich) schlägt eine spezifische falsche. Wenn nichts passt, antworte mit null.',
    messages: [
      {
        role: 'user',
        content: `Artikel: ${item.identification}\nTitel: ${item.title}\nKategorie laut Vorschlag: ${item.categoryPath}\n\nKandidaten:\n${list}`
      }
    ]
  })
  const choice = response.parsed_output
  const category = candidates.find((c) => c.id === choice?.categoryId) ?? null
  console.log('ai category', model, category?.path, '|', choice?.reason)
  return { category, usage: response.usage }
}
