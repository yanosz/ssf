import { z } from 'zod'
import { FINN_PACKAGE_SIZES } from '../finn'
import type { FinnPackageSize, NokPriceProposal, Offer } from '../types'

/*
 * The price of an ad on finn.no (Id 40): what the thing sells for used in Norway, in whole NOK,
 * and which of FINN's package sizes for Fiks ferdig it fits packed. There are no comps: the app
 * fetches nothing from finn.no, and the eBay comps in euros say nothing about Norway.
 */

const PACKAGE_IDS = FINN_PACKAGE_SIZES.map((p) => p.id) as [FinnPackageSize, ...FinnPackageSize[]]

export const NokPriceSchema = z.object({
  marketValueNok: z
    .number()
    .describe(
      'Realistisk bruktpris i hele norske kroner: det varen faktisk selges for på FINN, avrundet til et beløp folk ber om (for eksempel 100, 150, 200, 300, 450, 500, 750, 1000).'
    ),
  packageSize: z
    .enum(PACKAGE_IDS)
    .nullable()
    .describe(
      'Den minste av FINNs pakkestørrelser som varen får plass i, pakket for sending. null hvis den ikke passer i noen av dem.'
    ),
  reasoning: z
    .string()
    .describe(
      '2-3 korte setninger begrunnelse på norsk: hva prisen bygger på, at du ikke har sammenlignbare annonser, og hvorfor denne pakkestørrelsen.'
    )
})

export type NokPriceAnswer = z.infer<typeof NokPriceSchema>

const packageLines = FINN_PACKAGE_SIZES.map(
  (p) =>
    `- ${p.id} ("${p.label}"): høyst ${p.maxKg} kg, høyst ${p.cm.length} x ${p.cm.width} x ${p.cm.height} cm`
).join('\n')

export const FINN_PRICE_SYSTEM_PROMPT = `Du hjelper en privatperson med å bli kvitt brukte ting raskt på FINN Torget (finn.no). Målet er ikke høyest mulig pris, men at varen blir solgt snart: Anslå hva en vare som denne i denne tilstanden faktisk selges for brukt i Norge, heller i nedre del enn i øvre del av det den går for.

Du har ingen sammenlignbare annonser, verken fra FINN eller fra andre steder. Anslaget bygger bare på det du vet om varen, nyprisen og bruktmarkedet i Norge. Si det i begrunnelsen.

Prisen er for varen alene, i hele kroner, avrundet til et beløp folk faktisk ber om på FINN. Med Fiks ferdig betaler kjøperen frakten i tillegg.

Pakkestørrelse for Fiks ferdig: Velg den minste størrelsen som varen får plass i, pakket slik man sender den (klær brettet sammen, et sett samlet i én eske med litt emballasje), og som tåler vekten. Bruk de anslåtte målene og vekten og det du vet om varen. Målene er bare et anslag: Myke ting som klær og tekstiler kan brettes eller rulles slik at de får plass i en mindre pakke; harde ting og esker kan ikke det. null hvis varen ikke passer i noen av dem eller ikke bør sendes (for stor, for tung, for skjør). FINNs pakkestørrelser:
${packageLines}

Svar på norsk (bokmål).`

const orUnknown = (value: string | null): string => value ?? 'ukjent'

export function finnPriceUserPrompt(
  offer: Pick<
    Offer,
    'identification' | 'title' | 'bullets' | 'conditionText' | 'dimensionsCm' | 'weightKg'
  >,
  conditionName: string | null
): string {
  const dims = offer.dimensionsCm
  const condition = offer.conditionText.trim()
  return `Vare: ${offer.identification}
Overskrift: ${offer.title}
Detaljer:
${offer.bullets.map((b) => `- ${b}`).join('\n')}
Tilstand: ${conditionName ?? 'ukjent'}${condition ? ` – ${condition}` : ''}
Anslåtte mål pakket: ${orUnknown(dims && `${dims.length} x ${dims.width} x ${dims.height} cm`)}
Anslått vekt: ${orUnknown(offer.weightKg !== null ? `${offer.weightKg} kg` : null)}`
}

/**
 * An amount people ask on FINN: tens below 100 kr, fifties below 2000, hundreds below 10 000,
 * five hundreds above. 0 for nothing.
 */
export function askingNok(value: number): number {
  if (!(value > 0)) return 0
  const step = value < 100 ? 10 : value < 2000 ? 50 : value < 10000 ? 100 : 500
  return Math.max(step, Math.round(value / step) * step)
}

/** The answer as it is stored: whole NOK at an asking amount, the reasoning trimmed. */
export function nokProposal(answer: NokPriceAnswer, createdAt: string): NokPriceProposal {
  return {
    marketValueNok: askingNok(answer.marketValueNok),
    packageSize: answer.packageSize,
    reasoning: answer.reasoning.trim(),
    createdAt
  }
}
