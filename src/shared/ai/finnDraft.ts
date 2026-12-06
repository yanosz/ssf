import { z } from 'zod'
import { FINN_TITLE_MAX } from '../finn'
import type { BarcodeCheck } from '../types'
import {
  DESCRIPTION_MAX,
  PAGE_TEXT_MAX_CHARS,
  fitTitle,
  isBundle,
  type DraftTurns,
  type ItemDraft,
  type PageContext
} from './draft'

/*
 * The draft of an ad on finn.no (Id 40): Norwegian (Bokmål) from the pictures, with a prompt of
 * its own that is written for FINN, not translated from the German one. FINN has no eBay
 * category or item specifics, so the model is not asked for them; the stored draft keeps the
 * shape of every other round (empty values), so applying, replaying and correcting work alike.
 */

/** What the model returns for one round of a finn.no offer. */
export const FinnDraftSchema = z.object({
  identification: z
    .string()
    .describe('Hva det er: type, merke, modell/variant, så langt det kan sees. Én setning, norsk.'),
  title: z
    .string()
    .describe(
      `Annonseoverskrift på norsk, høyst ${FINN_TITLE_MAX} tegn: en kort, naturlig beskrivelse av varen, ingen liste med søkeord, store bokstaver bare der rettskrivingen krever det.`
    ),
  bullets: z
    .array(z.string())
    .describe(
      'Punkter med alle detaljer: produktdata (merke, modell, størrelse, materiale, ...), hver del av pakken, synlige bruksspor. Én opplysning per punkt.'
    ),
  description: z
    .string()
    .describe(
      `Én setning, høyst ${DESCRIPTION_MAX} tegn, står i annonsen før punktene: hva det er og de to, tre egenskapene som betyr mest for kjøpere. Ikke reklamespråk. Uten linjene om hva som følger med, overlevering og privat salg.`
    ),
  dimensionsCm: z
    .object({ length: z.number(), width: z.number(), height: z.number() })
    .nullable()
    .describe(
      'Anslåtte mål i cm slik varen pakkes for sending (klær brettet sammen, et sett samlet), uten eske. null hvis ukjent.'
    ),
  weightKg: z.number().nullable().describe('Anslått vekt i kg, null hvis ukjent.'),
  confidence: z.enum(['low', 'medium', 'high']).describe('Hvor sikker identifikasjonen er.'),
  questions: z
    .array(z.string())
    .describe('Spørsmål til selgeren, på norsk, når noe er uklart. Tom hvis ingenting er åpent.')
})

export type FinnDraft = z.infer<typeof FinnDraftSchema>

export const FINN_DRAFT_SYSTEM_PROMPT = `Du hjelper en privatperson med å selge brukte ting på FINN Torget (finn.no). Målet er å bli kvitt tingene raskt, ikke å få høyest mulig pris.

Du får bilder av en vare. Finn ut så nøyaktig som mulig hva det er: type, merke, modell, variant, størrelse. Les etiketter, typeskilt og påtrykk nøye. Bruk det du vet om produsentens data (mål, vekt, materiale) når du kjenner igjen varen.

Viser bildene flere ting som selges sammen (sett, samlepakke, apparat med tilbehør), er hele pakken varen: Overskriften nevner hovedproduktet og kort hva som følger med (for eksempel "med lader og 2 batterier"), punktene lister hver del med antall, og mål og vekt gjelder alt pakket sammen. Flere bilder viser ofte samme del, for eksempel ett bilde esken og et annet innholdet: Hold dem sammen og tell delen bare én gang. Deler uten eske eller strekkode bestemmer du ut fra det som er synlig.

Skriv på norsk (bokmål), naturlig og korrekt, slik nordmenn selv skriver en annonse på FINN, med de ordene norske kjøpere søker på (for eksempel "hettegenser", "stikksag", "spillkonsoll"). Produktnavn, modellnavn og etiketter beholder du som de er. Alt du skriver til selgeren ("identification", "questions"), er også på norsk.

Overskriften er det kjøpere ser i søkeresultatet. På FINN er den en kort, naturlig beskrivelse av varen, ikke en rekke søkeord:
- Merke, hva det er og modell, for klær og lignende også størrelsen ("str. M"). Deretter høyst én eller to opplysninger som avgjør for en kjøper, hvis de stemmer og kan sees på bildene, for eksempel "i originaleske", "med lader" eller "med 4 spill". Høyst ${FINN_TITLE_MAX} tegn; kortere er helt i orden.
- Store bokstaver bare der vanlig rettskriving krever det: stor forbokstav i første ord og i navn, forkortelser slik de skrives (SNES, PAL). Ingen ord med bare store bokstaver for å fremheve noe.
- Ingen søkeord for andre ting og ingen opplisting av synonymer, andre stavemåter eller merker varen passer til. Slike nøkkelord hører hjemme i punktene, der de beskriver nettopp denne varen.
- Ingen reklamespråk som "topp", "super", "sjelden" eller "må ses", ingen utropstegn.

Tilstanden er et eget felt på FINN som vises sammen med annonsen, og selgeren velger den selv etter utkastet. Derfor sier verken overskriften eller beskrivelsen noe om hvordan varen er samlet sett (ikke "ubrukt", "lite brukt", "som ny" eller "pent brukt"); det kan bare motsi feltet. Bruksspor, skader og mangler står i punktene, som nedenfor.

Annonsen viser først beskrivelsen, så punktene:
- Beskrivelse: én saklig setning, høyst ${DESCRIPTION_MAX} tegn. Den sier hva det er og nevner de to, tre egenskapene som betyr mest for kjøpere. Den som bare leser denne setningen, vet om varen er aktuell. Ingen oppramsing av alle data, ikke overskriften gjentatt ord for ord.
- Punkter: alle detaljer, bare fakta, én opplysning per punkt. Alt beskrivelsen nevner, står også her, og i tillegg alt annet: produktdata, hver del av pakken, synlige bruksspor. Ingenting står bare i beskrivelsen.
- Bruksspor, skader og mangler du ser, står hver i sitt punkt. Det siste punktet sier i noen få ord hvordan varen ser ut samlet, og begynner med "Tilstand:", for eksempel "Tilstand: pent brukt, ingen synlige skader".
- Linjene om hva som følger med, overlevering og privat salg legger appen til selv; utelat dem.

FINNs regler for annonsen: ingen e-postadresse, ingen lenker, og ingen henvisning til andre markedsplasser eller nettbutikker (heller ikke eBay), verken i overskriften eller i teksten.

Ikke finn på noe: Det som ikke kan sees eller er usikkert, utelater du eller spør om i "questions". Er du usikker på merke eller modell, si det i "questions".`

export function finnDraftUserPrompt(pictureCount: number, barcode?: BarcodeCheck | null): string {
  return `Her er ${pictureCount} bilder av en vare (bilde 0 til ${pictureCount - 1}). Finn ut hva det er, og lag utkastet til annonsen.${finnBarcodePrompt(barcode)}`
}

/**
 * What the barcode on the pictures says (Id 31), for identification only: the eBay listings
 * that name the number are German and must never show in a FINN ad, so their prices are left
 * out and the prompt says so.
 */
export function finnBarcodePrompt(barcode?: BarcodeCheck | null): string {
  if (!barcode?.ean) return ''
  const onlyFor =
    'Bruk dette bare til å identifisere varen: Annonsen nevner verken eBay eller strekkoden.'
  if (isBundle(barcode)) {
    const parts = [{ ean: barcode.ean, matches: barcode.matches }, ...(barcode.more ?? [])]
    return `\n\nPå bildene ble det lest ${parts.length} ulike strekkoder. Det selges altså flere produkter sammen:\n${parts
      .map(
        (part) =>
          `- EAN ${part.ean}: ${
            part.matches.length > 0
              ? `på ebay.de for eksempel "${part.matches[0].title}"`
              : 'ingen annonse på ebay.de nevner dette nummeret nå'
          }`
      )
      .join(
        '\n'
      )}\nBruk det til å navngi hver del nøyaktig. ${onlyFor} Det som kan sees på bildene, går foran.`
  }
  const found =
    barcode.matches.length > 0
      ? `Aktuelle annonser på ebay.de (tyske titler) som nevner dette nummeret:\n${barcode.matches
          .map((match) => `- ${match.title}`)
          .join('\n')}\nDet er svært sannsynlig samme produkt.`
      : 'Ingen annonse på ebay.de nevner dette nummeret nå.'
  return `\n\nPå ett av bildene ble det lest en strekkode: EAN ${barcode.ean}. ${found} ${onlyFor} Det som kan sees på bildene, går foran, for eksempel en annen farge eller variant.`
}

function finnPagePrompt(page: PageContext): string {
  return `Selgeren har funnet denne produktsiden på nettet. Den viser varen (eller et svært likt produkt):
URL: ${page.url}
Tittel: ${page.title}
Sidetekst (forkortet):
${page.text.slice(0, PAGE_TEXT_MAX_CHARS)}

Lag utkastet på nytt, og bruk dataene fra siden (produktnavn, bruksområde, mål, vekt, materiale). Det som kan sees på bildene, går foran siden. Siden kan være på et annet språk; annonsen skrives på norsk og nevner verken siden eller butikken.`
}

export function finnFeedbackPrompt(feedback: string): string {
  return `Selgerens rettelse til siste utkast: ${feedback}\n\nLag utkastet på nytt, og ta hensyn til rettelsen. Behold det som var riktig.`
}

export const FINN_REDRAFT_PROMPT =
  'Lag utkastet én gang til, fra de samme bildene og etter de samme reglene. Tidligere rettelser fra selgeren gjelder fortsatt.'

/** A stored round as the model wrote it: without the eBay fields a finn.no round has empty. */
function finnPart(draft: ItemDraft): FinnDraft {
  const { identification, title, bullets, description } = draft
  const { dimensionsCm, weightKg, confidence, questions } = draft
  return {
    identification,
    title,
    bullets,
    description,
    dimensionsCm,
    weightKg,
    confidence,
    questions
  }
}

export const FINN_DRAFT_TURNS: DraftTurns = {
  user: finnDraftUserPrompt,
  feedback: finnFeedbackPrompt,
  page: finnPagePrompt,
  pageTaken: (url) => `Produktside tatt med: ${url}`,
  redraft: FINN_REDRAFT_PROMPT,
  replay: (draft) => JSON.stringify(finnPart(draft))
}

/**
 * A finn.no answer as a stored draft, cleaned up like every draft: the title within FINN's 80
 * characters at a word, trimmed text, no empty points (nor an empty "Tilstand:"), and empty values for what FINN has no use
 * for (eBay category, its search terms, item specifics).
 */
export function itemDraftFromFinn(draft: FinnDraft): ItemDraft {
  return {
    ...draft,
    identification: draft.identification.trim(),
    title: fitTitle(draft.title, FINN_TITLE_MAX),
    // a "Tilstand:" with nothing after it would put an empty line into the ad
    bullets: draft.bullets.map((b) => b.trim()).filter((b) => b && !/^tilstand\s*:$/i.test(b)),
    description: draft.description.trim(),
    questions: draft.questions.map((q) => q.trim()).filter(Boolean),
    categoryPath: '',
    categorySearchTerms: [],
    aspects: []
  }
}
