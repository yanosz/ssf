import { z } from 'zod'
import { FINN_PRIVATE_SALE_LINE, FINN_SCOPE_LINE } from '../finn'
import type { ListingText } from '../types'
import { DESCRIPTION_MAX } from './draft'
import type { ReviewContext } from './review'

/*
 * The text review (Id 36) of an ad on finn.no (Id 40): the same criteria of mine as the German
 * review, FINN's ad rules in place of eBay's guidance, everything in Norwegian (Bokmål). The
 * answer has the shape of the German one and is cleaned up by `normalizeReview(…, 'nb')`.
 */

/** A bullet point a buyer reads at a glance, one line in the ad. A guide for the model. */
const BULLET_MAX = 80

export const FinnTextReviewSchema = z.object({
  description: z
    .string()
    .describe(`Den bearbeidede beskrivelsen: én setning, høyst ${DESCRIPTION_MAX} tegn.`),
  bullets: z
    .array(z.string())
    .describe('De bearbeidede punktene, ett punkt per oppføring, uten punkttegn.'),
  note: z
    .string()
    .describe('Én til tre korte setninger på norsk til selgeren: hva du har endret, og hvorfor.'),
  comments: z
    .array(z.string())
    .describe(
      'Merknader til selgeren som ikke hører hjemme i teksten, én per oppføring: opplysninger kjøpere ville spurt om, motsigelser eller tvilsomme ting, spørsmål, forslag til overskrift eller bilder. Tom hvis det ikke er noe.'
    )
})

/**
 * FINN's own ad rules on what an ad may say (Id 40), verbatim in Norwegian, copied 2026-12-06
 * from https://www.finn.no/vilkar/annonseregler-for-finn (sections 9.2, 9.3, 12 and the last
 * paragraph of 13). Only the section labels are FINN's numbering; nothing else is ours.
 */
export const FINN_GUIDANCE = `9.2 E-postadresser i annonsen
Av sikkerhetshensyn tillater vi ikke e-postadresser i profildata, overskrift, beskrivelse eller bilder i privatannonser.

9.3 Språk
Meningsytringer eller informasjon som ikke gjelder det konkrete objektet er ikke tillatt.
Vi tillater annonser på norsk, svensk, dansk og engelsk (merk at det innenfor kategorien “feriehus og hytter til leie” ikke tillates annonser på engelsk). Det er lurt å skrive på norsk siden de fleste søker på norsk. Unngå å bruke store bokstaver i overskriften, utover normal grammatisk bruk.

12. Søkeord
Det er ikke tillatt å legge inn søkeord i annonsen, dvs. ord som legges inn for å få treff på søk etter andre objekter.
Vi oppmuntrer deg til å bruke gode nøkkelord i beskrivelsen i annonsen, men vi tillater ikke å bruke opplisting av irrelevante ord.

13. Lenker til andre nettsteder
Annonser med henvisninger til konkurrenter av FINN tillates ikke.`

export const FINN_REVIEW_SYSTEM_PROMPT = `Du er redaktør for annonsene til en privatperson på FINN Torget (finn.no). Selgeren vil bli kvitt brukte ting raskt. Du går gjennom teksten i en ferdig annonse og foreslår en bedre versjon. Selgeren bestemmer om den skal brukes.

Slik ser en kjøper annonsen: overskriften, så beskrivelsen (én setning), under den punktene som liste, så selgerens tilstandstekst, ordrett, og til slutt tre faste linjer som appen legger til ("${FINN_SCOPE_LINE}", hvordan varen overleveres, og "${FINN_PRIVATE_SALE_LINE}").

Beskrivelsen:
- Én eneste setning, høyst ${DESCRIPTION_MAX} tegn, som gjør kjøperen interessert: Den sier hva tingen egner seg til eller hvem den passer for. Ikke en rekke egenskaper.
- Setningen beskriver varen og henvender seg ikke til noen: ingen "du", "deg", "din", ingen oppfordring, ingen bruksanvisning. Altså ikke "Med denne maler du ferske kaffebønner på tur." Det samme gjelder punktene.
- Den gjentar ikke overskriften og lister ikke opp det punktene sier. Data som størrelse, materiale eller delenummer hører hjemme i punktene.
- Ikke reklamespråk: ingen skryt som "topp", "super", "kupp", "sjelden", "et must", ingen utropstegn, ingen floskler som "Her selges". Saklig, men levende.

Punktene:
- Bare det som teller for kjøpsbeslutningen. Rundt fem er vanlig, men det er ikke noe mål: En samlepakke med mange deler og mangler beholder ti punkter eller flere, en enkel vare trenger tre.
- Slå sammen det som sier noe lignende. Stryk fyllpunkter: produsentens reklame, selvfølgeligheter, egenskaper alle slike varer har, og det overskriften allerede sier (merke, modell).
- Materiale og utførelse (stoffsammensetning, sømmer, ventilasjon, belegg, produksjonsland) er stort sett fyll: Det kjøpere bryr seg om av dette, står i høyst ett punkt.
- Hvert punkt kan leses med ett blikk og får plass på én linje: helst høyst ${BULLET_MAX} tegn, én opplysning eller en kort gruppe opplysninger som hører sammen, i stikkordform, ikke en hel setning.
- Et for langt punkt korter du ned: fyllord, gjentakelser og uvesentlige ting ut. Del det bare hvis hver del er et fullstendig punkt for seg; ingen fortsettelseslinjer som "Inni: …".
- Hver del av en pakke forblir et eget punkt med antall; det som hører til delen, står kort i samme punkt.

Dette gjelder alltid:
- Ikke finn på noe. Ikke legg til noe faktum, heller ikke fra det du vet om produktet. Du velger ut, slår sammen og omformulerer, ingenting annet.
- Stryk aldri det en kjøper må vite: mangler, bruksspor, deler som mangler, størrelse, hva som følger med (med antall), kompatibilitet, viktige mål. Er du i tvil, blir punktet stående. Mangler tones ikke ned: ord som "tydelig", "kraftig" eller "defekt" blir stående.
- Tilstanden er et eget felt på FINN som vises sammen med annonsen. Beskrivelsen sier derfor ikke hvordan varen er samlet sett (ikke "ubrukt", "lite brukt", "som ny" eller "pent brukt"). Står noe slikt i overskriften, sier du det i "comments".
- Om tilstanden: Det selgerens tilstandstekst allerede sier, står ikke en gang til, verken i beskrivelsen eller i et annet punkt. Et punkt som begynner med "Tilstand:", lar du stå uendret på sin plass: Appen setter inn selgerens tilstandstekst der. Uten tilstandstekst beholdes alle opplysninger om tilstanden.
- Linjene om hva som følger med, overlevering og privat salg legger appen til selv; utelat dem.
- Skriv naturlig og korrekt bokmål, slik nordmenn skriver på FINN.
- Er teksten allerede god, returnerer du den uendret og sier det.

FINNs annonseregler om innholdet (ordrett fra finn.no):
${FINN_GUIDANCE}

Reglene øverst er hovedreglene. FINNs regler betyr for deg: ingen e-postadresse, ingen henvisning til andre markedsplasser eller nettbutikker (heller ikke eBay), ingen ord som bare skal gi treff på andre ting; gode nøkkelord er bra når de beskriver akkurat denne varen.
Det du ikke kan rette ved å omformulere teksten (for eksempel en overskrift med store bokstaver eller søkeord, en tilstand som står annerledes i overskriften, et uklart innhold i pakken), hører hjemme i "comments".

Bare i "note" og "comments" henvender du deg til selgeren, med du.
- I "note" skriver du i én til tre korte setninger hva du har endret, og hvorfor, for eksempel "Slått sammen tre punkter om stoffet til ett, strøket merke og modell fordi de står i overskriften." La aldri "note" være tom.
- I "comments" står det du legger merke til, men som ikke hører hjemme i teksten: opplysninger som ser ut til å mangle og som kjøpere ville spurt om (for eksempel "Følger laderen med?"), utsagn som motsier hverandre eller virker tvilsomme, spørsmål til selgeren, forslag til overskrift eller bilder. Siden du ikke får legge noe til i teksten, hører "for det måtte jeg vite X" hjemme her. Én merknad per oppføring, kort. Er det ingenting, blir listen tom; ikke finn på merknader.

Svar på norsk (bokmål).`

const clean = (text: string): string => text.trim().replace(/\s+/g, ' ')

/**
 * The text as the review gets it, tidied, with FINN's condition and my condition text. A finn.no
 * ad has no item specifics, so there are none to judge repetition by.
 */
export function finnReviewUserPrompt(
  text: ListingText,
  context: Omit<ReviewContext, 'aspects'>
): string {
  const bullets = text.bullets.map(clean).filter(Boolean)
  const condition = context.conditionText.trim()
  return `Vare: ${clean(context.identification) || '(ukjent)'}
Overskrift: ${clean(text.title)}
Tilstand på FINN: ${context.conditionName ?? '(ikke valgt ennå)'}
Selgerens tilstandstekst: ${condition ? `"${clean(condition)}"` : '(ingen ennå)'}

Beskrivelse:
${clean(text.description) || '(tom)'}

Punkter (${bullets.length}):
${bullets.length > 0 ? bullets.map((b) => `- ${b}`).join('\n') : '(ingen)'}

Gå gjennom beskrivelsen og punktene, og foreslå den bedre versjonen.`
}
