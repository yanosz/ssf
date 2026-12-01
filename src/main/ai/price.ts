import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'
import type { TokenUsage } from '@shared/ai/cost'
import type { AiModelId } from '@shared/ai/models'
import { compLine } from '@shared/comps'
import type { Comp, Offer, PriceProposal } from '@shared/types'

const ProposalSchema = z.object({
  marketValueEur: z
    .number()
    .describe(
      'Realistischer Gebrauchtpreis in EUR, zu dem solche Artikel tatsächlich verkauft werden: der Artikelpreis ohne Versandkosten.'
    ),
  startPriceEur: z
    .number()
    .describe(
      'Auktions-Startpreis in EUR: der niedrigste Preis, der für den Verkäufer noch akzeptabel ist und schnell Gebote bringt. Deutlich unter dem Marktwert, auf glatte Beträge gerundet (z.B. 1, 5, 10, 15, 20, 25, 30, 40, 50).'
    ),
  buyNowPriceEur: z
    .number()
    .describe(
      'Sofort-Kaufen-Preis in EUR: ein fairer Preis, zu dem ein Käufer die Auktion sofort beenden würde; etwa Marktwert, mindestens 30 % über dem Startpreis, auf glatte Beträge gerundet.'
    ),
  shippingWorthIt: z
    .boolean()
    .describe(
      'Lohnt sich Versand zusätzlich zur Abholung? false, wenn die Versandkosten im Verhältnis zum Wert unsinnig sind oder der Artikel unpraktisch zu verschicken ist.'
    ),
  reasoning: z
    .string()
    .describe(
      '2-3 kurze Sätze Begründung auf Deutsch, inkl. welche Vergleichsangebote relevant waren.'
    )
})

/** Price proposal (Id 7): minimal tolerable start price, not the market maximum. */
export async function proposePriceWithAi(
  offer: Offer,
  conditionName: string | null,
  comps: Comp[],
  shippingCostEur: number | null,
  model: AiModelId
): Promise<{ proposal: PriceProposal; usage: TokenUsage }> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('Anthropic API-Schlüssel fehlt (Einstellungen > Schlüssel).')
  }
  const client = new Anthropic()
  const compList = comps.length > 0 ? comps.map(compLine).join('\n') : '(keine gefunden)'
  const response = await client.messages.parse({
    model,
    // thinking counts towards this; a tight limit can end the answer before it starts
    max_tokens: 4000,
    output_config: { effort: 'low', format: zodOutputFormat(ProposalSchema) },
    system:
      'Du hilfst einer Privatperson, gebrauchte Dinge auf ebay.de per Auktion schnell loszuwerden. Ziel ist nicht der Höchstpreis, sondern ein minimal akzeptabler Startpreis, bei dem sicher geboten wird. Vergleichsangebote sind aktive Angebote (Wunschpreise, keine Verkaufspreise) und meist zu hoch angesetzt; nutze sie nur als Orientierung. Käufer vergleichen den Gesamtpreis aus Artikelpreis und Versand, und manche Verkäufer verlagern einen Teil des Preises in den Versand. Marktwert, Startpreis und Sofort-Kaufen-Preis sind Artikelpreise ohne Versand: der Käufer zahlt die unten genannten Versandkosten zusätzlich. Antworte auf Deutsch.',
    messages: [
      {
        role: 'user',
        content: `Artikel: ${offer.identification}
Titel: ${offer.title}
Details:
${offer.bullets.map((b) => `- ${b}`).join('\n')}
Zustand: ${conditionName ?? 'unbekannt'}${offer.conditionText ? ` – ${offer.conditionText}` : ''}
Versandkosten (zahlt der Käufer zusätzlich zum Preis): ${shippingCostEur !== null ? `${shippingCostEur.toFixed(2)} EUR` : 'Versand nicht möglich, nur Abholung'}

Aktive Vergleichsangebote auf ebay.de (Artikelpreis + Versand = Gesamtpreis, nach Gesamtpreis günstigste zuerst):
${compList}`
      }
    ]
  })
  if (!response.parsed_output) {
    throw new Error(`Keine Preisschätzung (stop_reason ${response.stop_reason}).`)
  }
  const p = response.parsed_output
  return {
    proposal: {
      marketValueEur: Math.max(0, p.marketValueEur),
      startPriceEur: Math.max(1, Math.round(p.startPriceEur)),
      buyNowPriceEur: Math.max(
        Math.ceil(Math.max(1, Math.round(p.startPriceEur)) * 1.3),
        Math.round(p.buyNowPriceEur)
      ),
      shippingWorthIt: p.shippingWorthIt,
      reasoning: p.reasoning.trim(),
      createdAt: new Date().toISOString()
    },
    usage: response.usage
  }
}
