import { z } from 'zod'
import type { TokenUsage } from '@shared/ai/cost'
import {
  FINN_PRICE_SYSTEM_PROMPT,
  NokPriceSchema,
  finnPriceUserPrompt,
  nokProposal
} from '@shared/ai/finnPrice'
import type { AiModelId } from '@shared/ai/models'
import { compLine } from '@shared/comps'
import type { Comp, NokPriceProposal, Offer, PriceProposal } from '@shared/types'
import { askAi } from './client'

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
  const compList = comps.length > 0 ? comps.map(compLine).join('\n') : '(keine gefunden)'
  const { output: p, usage } = await askAi({
    what: 'price',
    model,
    effort: 'low',
    // a tight limit can end the answer before it starts
    maxTokens: 4000,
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
    ],
    schema: ProposalSchema
  })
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
    usage
  }
}

/**
 * The estimate for finn.no (Id 40): what the thing sells for used in Norway in whole NOK, with
 * FINN's package size it fits; no comps. Same model, effort and limit as the euro proposal.
 */
export async function proposeNokPriceWithAi(
  offer: Offer,
  conditionName: string | null,
  model: AiModelId
): Promise<{ proposal: NokPriceProposal; usage: TokenUsage }> {
  const { output, usage } = await askAi({
    what: 'price',
    model,
    effort: 'low',
    // a tight limit can end the answer before it starts
    maxTokens: 4000,
    system: FINN_PRICE_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: finnPriceUserPrompt(offer, conditionName) }],
    schema: NokPriceSchema,
    lang: 'nb'
  })
  return { proposal: nokProposal(output, new Date().toISOString()), usage }
}
