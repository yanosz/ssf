import type Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import type { BarcodeCheck, Offer } from '../types'
import type { AiModelId } from './models'

export const TITLE_MAX = 80
/**
 * What a good title looks like on ebay.de (measured 2026-11-29, docs/reqs.txt Id 5): eBay
 * advises using the 80 characters, real listings do (median 74 to 79 in three searches), and
 * result lists and phones cut a title after about 55 characters.
 */
const TITLE_GOOD_FROM = 65
const TITLE_VISIBLE = 55
/**
 * The text above the bullet points is a lead, not a second list (Id 5): one sentence a buyer
 * takes in at a glance. A guide for the model, not enforced; I can write more by hand.
 */
export const DESCRIPTION_MAX = 160

/** What the model returns for one identification round. Validated, never trusted blindly. */
export const ItemDraftSchema = z.object({
  identification: z
    .string()
    .describe('Was es ist: Art, Marke, Modell/Variante, soweit erkennbar. Ein Satz, Deutsch.'),
  title: z
    .string()
    .describe(
      `eBay-Titel, Deutsch: ${TITLE_GOOD_FROM} bis ${TITLE_MAX} Zeichen, das Wichtigste in den ersten ${TITLE_VISIBLE} Zeichen.`
    ),
  bullets: z
    .array(z.string())
    .describe(
      'Stichpunkte mit allen Details: Produktdaten (Marke, Modell, Größe, Material, ...), jedes Teil des Pakets, sichtbare Gebrauchsspuren. Je Punkt eine Angabe.'
    ),
  description: z
    .string()
    .describe(
      `Ein Satz, höchstens ${DESCRIPTION_MAX} Zeichen, steht im Angebot vor den Stichpunkten: was es ist und die zwei, drei Eigenschaften, die für Käufer am meisten zählen. Keine Werbesprache. Ohne Lieferumfang/Privatverkauf.`
    ),
  categoryPath: z
    .string()
    .describe('Passende ebay.de-Kategorie als Pfad, z.B. "Sport > Wassersport > Neoprenanzüge".'),
  categorySearchTerms: z
    .array(z.string())
    .describe(
      '2-4 kurze Suchbegriffe (je 1-3 Wörter, Deutsch), mit denen man die eBay-Kategorie für diesen Artikel findet, z.B. ["Eisschnelllaufanzug", "Skinsuit Herren", "Wintersport Bekleidung"].'
    ),
  aspects: z
    .array(z.object({ name: z.string(), value: z.string() }))
    .describe(
      'eBay-Artikelmerkmale, z.B. Marke, Modell, Größe, Farbe, Material. Jeder Wert kurz, höchstens 65 Zeichen; mehrere Eigenschaften mit Komma trennen.'
    ),
  dimensionsCm: z
    .object({ length: z.number(), width: z.number(), height: z.number() })
    .nullable()
    .describe('Geschätzte Maße des Artikels (nicht der Verpackung) in cm, null wenn unbekannt.'),
  weightKg: z.number().nullable().describe('Geschätztes Gewicht in kg, null wenn unbekannt.'),
  confidence: z.enum(['low', 'medium', 'high']).describe('Wie sicher ist die Identifikation.'),
  questions: z
    .array(z.string())
    .describe('Rückfragen an den Verkäufer, wenn etwas unklar ist. Leer wenn nichts offen ist.')
})

export type ItemDraft = z.infer<typeof ItemDraftSchema>

/** One AI round: the feedback that triggered it (null for the first) and what came back. */
export interface DraftRound {
  createdAt: string
  /** My free-text correction that triggered this round, null for the first round. */
  feedback: string | null
  /** Product page I found in the research window and handed over, if any. */
  pageUrl: string | null
  /** The model that wrote this round (Id 33); rounds from before the choice existed have none. */
  model?: AiModelId
  draft: ItemDraft
}

/** Text of a product page, trimmed to what the AI needs; keeps tokens and cost down. */
export const PAGE_TEXT_MAX_CHARS = 12000

export interface PageContext {
  url: string
  title: string
  text: string
}

/**
 * A title within eBay's limit. The model cannot count characters exactly and overshoots now and
 * then; a title that is too long loses its last words, never half a word ("… Lightbar Gam").
 */
export function fitTitle(title: string, max = TITLE_MAX): string {
  const clean = title.trim().replace(/\s+/g, ' ')
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max + 1)
  const end = cut.lastIndexOf(' ')
  return (end > 0 ? cut.slice(0, end) : clean.slice(0, max)).trim()
}

/** Cleans up a parsed draft: title length, trimmed strings, no empty entries. */
export function normalizeDraft(draft: ItemDraft): ItemDraft {
  return {
    ...draft,
    identification: draft.identification.trim(),
    title: fitTitle(draft.title),
    bullets: draft.bullets.map((b) => b.trim()).filter(Boolean),
    description: draft.description.trim(),
    aspects: draft.aspects.filter((a) => a.name.trim() && a.value.trim()),
    categorySearchTerms: draft.categorySearchTerms
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 4)
  }
}

/**
 * Copies the draft into the editable offer fields. The pictures are not touched here: the set
 * for eBay is composed in the Zusammenfassung (Id 24, src/shared/ai/pictures.ts).
 */
export function applyDraft(offer: Offer, round: DraftRound): Offer {
  const { draft } = round
  const isEan = (aspect: { name: string }): boolean => aspect.name.trim().toLowerCase() === 'ean'
  // The product number read off the barcode goes into the listing, whatever the AI returned: it
  // takes the place of the AI's first EAN, any further one is dropped (Id 31). A bundle of
  // several products gets none: no number stands for all of it.
  const ean = offer.barcodeCheck?.ean
  const first = draft.aspects.findIndex(isEan)
  const aspects = isBundle(offer.barcodeCheck)
    ? draft.aspects.filter((aspect) => !isEan(aspect))
    : !ean
      ? draft.aspects
      : first < 0
        ? [...draft.aspects, { name: 'EAN', value: ean }]
        : draft.aspects.flatMap((aspect, i) =>
            !isEan(aspect) ? [aspect] : i === first ? [{ name: 'EAN', value: ean }] : []
          )
  return {
    ...offer,
    identification: draft.identification,
    title: draft.title,
    bullets: draft.bullets,
    description: draft.description,
    categoryPath: draft.categoryPath,
    aspects,
    dimensionsCm: draft.dimensionsCm,
    weightKg: draft.weightKg,
    drafts: [...offer.drafts, round]
  }
}

/**
 * Whether I changed title, description or bullets since the last draft round (by hand or by
 * taking over the text review): a new round would replace them, so it asks first (Id 38).
 */
export function textEditedSinceDraft(
  offer: Pick<Offer, 'title' | 'description' | 'bullets' | 'drafts'>
): boolean {
  const last = offer.drafts.at(-1)?.draft
  if (!last) return false
  const lines = (list: string[]): string =>
    list
      .map((b) => b.trim())
      .filter(Boolean)
      .join('\n')
  return (
    offer.title.trim() !== last.title.trim() ||
    offer.description.trim() !== last.description.trim() ||
    lines(offer.bullets) !== lines(last.bullets)
  )
}

export const DRAFT_SYSTEM_PROMPT = `Du hilfst einer Privatperson, gebrauchte Dinge auf ebay.de zu verkaufen. Ziel ist, die Sachen schnell loszuwerden, nicht den Höchstpreis.

Du bekommst Fotos eines Artikels. Identifiziere den Artikel so genau wie möglich: Art, Marke, Modell, Variante, Größe. Lies Etiketten, Typenschilder und Aufdrucke genau. Nutze dein Wissen über Herstellerdaten (Maße, Gewicht, Material), wenn du den Artikel erkennst.

Zeigen die Fotos mehrere Dinge, die zusammen verkauft werden (Set, Konvolut, Gerät mit Zubehör), dann ist das ganze Paket der Artikel: Der Titel nennt das Hauptprodukt und dass es ein Set oder Konvolut ist, die Stichpunkte zählen jedes Teil mit Stückzahl auf, Maße und Gewicht gelten für alles zusammen verpackt. Mehrere Fotos zeigen oft dasselbe Teil, etwa eines die Verpackung und ein anderes den Inhalt: Ordne sie einander zu und zähle das Teil nur einmal. Teile ohne Verpackung oder Strichcode bestimmst du aus dem, was zu sehen ist.

Antworte auf Deutsch.

Der Titel entscheidet, ob das Angebot gefunden und angeklickt wird. Er besteht aus den Wörtern, nach denen Käufer suchen, und aus dem, was genau dieses Exemplar attraktiv macht:
- Nutze den Platz: ${TITLE_GOOD_FROM} bis ${TITLE_MAX} Zeichen. Ein kurzer Titel verschenkt Suchtreffer.
- Die ersten ${TITLE_VISIBLE} Zeichen müssen für sich stehen können, denn Trefferlisten und Handys schneiden danach ab: Marke, Art des Artikels, Modell, bei Kleidung und Ähnlichem die Größe.
- Danach die stärksten Kaufargumente, soweit sie stimmen und auf den Fotos erkennbar sind: wichtige Leistungsdaten und Funktionen, Zubehör, und der Zustand, wenn er für den Artikel spricht (neu, unbenutzt, OVP, komplett).
- Auch die Begriffe, unter denen Käufer so etwas sonst noch suchen (gängiger Oberbegriff, andere Schreibweise), wenn noch Platz ist.
- Wörter nur durch Leerzeichen trennen, keine Kommas, keine Aufzählungsstriche, keine durchgehenden Großbuchstaben. Keine Füllwörter und keine Anpreisungen wie "top", "super", "wow", "selten": Das überzeugt niemanden und kostet Platz.

Das Angebot zeigt zuerst die Beschreibung, darunter die Stichpunkte:
- Beschreibung: ein einziger sachlicher Satz, höchstens ${DESCRIPTION_MAX} Zeichen. Er sagt, was es ist, und nennt die zwei, drei Eigenschaften, die für Käufer am meisten zählen. Wer nur diesen Satz liest, weiß, ob der Artikel für ihn in Frage kommt. Keine Aufzählung aller Daten, keine Wiederholung des Titels Wort für Wort.
- Stichpunkte: alle Details, nur Fakten, je Punkt eine Angabe. Alles, was die Beschreibung nennt, steht auch hier, und dazu alles Weitere: Produktdaten, jedes Teil des Pakets, sichtbare Gebrauchsspuren. Nichts steht nur in der Beschreibung.
- Die Zeilen zu Lieferumfang und Privatverkauf fügt die App selbst hinzu, lass sie weg.

Artikelmerkmale: kurze Werte, höchstens 65 Zeichen. Erfinde nichts: Was nicht erkennbar ist, lässt du weg oder stellst eine Rückfrage. Bei Unsicherheit über Marke oder Modell sag das in "questions".`

export function draftUserPrompt(pictureCount: number, barcode?: BarcodeCheck | null): string {
  return `Hier sind ${pictureCount} Fotos eines Artikels (Bild 0 bis ${pictureCount - 1}). Identifiziere den Artikel und erstelle den Entwurf.${barcodePrompt(barcode)}`
}

/** Several product numbers on the pictures: several products sold together (Id 31). */
export function isBundle(barcode?: BarcodeCheck | null): boolean {
  return !!barcode?.ean && (barcode.more?.length ?? 0) > 0
}

/** What the barcode on the pictures says about the article (Id 31); empty without a barcode. */
export function barcodePrompt(barcode?: BarcodeCheck | null): string {
  if (!barcode?.ean) return ''
  if (isBundle(barcode)) {
    const parts = [{ ean: barcode.ean, matches: barcode.matches }, ...(barcode.more ?? [])]
    return `\n\nAuf den Fotos wurden ${parts.length} verschiedene Strichcodes gelesen. Es werden also mehrere Produkte zusammen verkauft:\n${parts
      .map(
        (part) =>
          `- EAN ${part.ean}: ${
            part.matches.length > 0
              ? `auf ebay.de z. B. "${part.matches[0].title}" (${part.matches[0].priceEur.toFixed(2)} EUR)`
              : 'auf ebay.de nennt gerade kein Angebot diese Nummer'
          }`
      )
      .join(
        '\n'
      )}\nNutze das, um jedes Teil genau zu benennen. Trage keine EAN als Merkmal ein: Keine der Nummern steht für das ganze Paket. Was auf den Fotos zu sehen ist, hat Vorrang.`
  }
  const found =
    barcode.matches.length > 0
      ? `Aktuelle Angebote auf ebay.de, die diese Nummer nennen:\n${barcode.matches
          .map((match) => `- ${match.title} (${match.priceEur.toFixed(2)} EUR)`)
          .join(
            '\n'
          )}\nDas ist sehr wahrscheinlich dasselbe Produkt: Nutze es für Identifikation, Titel und Merkmale.`
      : 'Auf ebay.de nennt gerade kein Angebot diese Nummer.'
  return `\n\nAuf einem der Fotos wurde ein Strichcode gelesen: EAN ${barcode.ean}. ${found} Die EAN trägt die App selbst als Merkmal ein. Was auf den Fotos zu sehen ist, hat Vorrang, etwa eine andere Farbe oder Variante.`
}

function pagePrompt(page: PageContext): string {
  return `Der Verkäufer hat online diese Produktseite gefunden, die den Artikel (oder ein sehr ähnliches Produkt) zeigt:
URL: ${page.url}
Titel: ${page.title}
Seitentext (gekürzt):
${page.text.slice(0, PAGE_TEXT_MAX_CHARS)}

Erstelle den Entwurf neu und nutze die Daten der Seite (Produktname, Verwendungszweck, Maße, Gewicht, Material, Kategorie). Was auf den Fotos sichtbar ist, hat Vorrang vor der Seite.`
}

export function feedbackPrompt(feedback: string): string {
  return `Korrektur des Verkäufers zum letzten Entwurf: ${feedback}\n\nErstelle den Entwurf neu und berücksichtige die Korrektur. Behalte, was richtig war.`
}

/**
 * A new round without a correction ("Neu erstellen lassen" in Artikel, Id 38): the API needs a
 * user turn after the last draft, and the round is replayed with it later.
 */
export const REDRAFT_PROMPT =
  'Erstelle den Entwurf bitte noch einmal neu, aus denselben Fotos und nach denselben Regeln. Frühere Korrekturen des Verkäufers gelten weiter.'

/** What the seller asked for in a draft round: a correction, a product page, or just anew. */
export type DraftInput = { feedback: string } | { page: PageContext } | null

/**
 * The turns of a draft conversation in the language of the offer's place (Id 40): the German
 * ones for ebay.de and Kleinanzeigen, finn.no has its own (src/shared/ai/finnDraft.ts).
 */
export interface DraftTurns {
  user(pictureCount: number, barcode: BarcodeCheck | null): string
  feedback(feedback: string): string
  page(page: PageContext): string
  /** How a round made from a product page is replayed; the page text is not stored. */
  pageTaken(url: string): string
  redraft: string
  /** A stored round's draft as the assistant turn that produced it. */
  replay(draft: ItemDraft): string
}

export const GERMAN_DRAFT_TURNS: DraftTurns = {
  user: draftUserPrompt,
  feedback: feedbackPrompt,
  page: pagePrompt,
  pageTaken: (url) => `Produktseite übernommen: ${url}`,
  redraft: REDRAFT_PROMPT,
  replay: (draft) => JSON.stringify(draft)
}

/** The user turn that asked for a stored round, as it is replayed. */
function askedFor(round: DraftRound, turns: DraftTurns): string | null {
  if (round.feedback) return turns.feedback(round.feedback)
  // the page text is not stored; the round's draft carries what was taken from it
  if (round.pageUrl) return turns.pageTaken(round.pageUrl)
  return null
}

export function imageBlocks(imagesBase64: string[]): Anthropic.ImageBlockParam[] {
  return imagesBase64.map((data) => ({
    type: 'image',
    source: { type: 'base64', media_type: 'image/jpeg', data }
  }))
}

/**
 * The conversation of a draft round (Id 19): pictures and the task, then every earlier round as
 * the turn that asked for it followed by the draft it produced, then what is asked now. It
 * always ends on a user turn. Fixed 2026-12-02 (Id 38): before, a round's correction was replayed
 * after the draft it produced instead of before it.
 */
export function draftMessages(
  imagesBase64: string[],
  previousRounds: DraftRound[],
  input: DraftInput,
  barcode: BarcodeCheck | null,
  turns: DraftTurns = GERMAN_DRAFT_TURNS
): Anthropic.MessageParam[] {
  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content: [
        ...imageBlocks(imagesBase64),
        { type: 'text', text: turns.user(imagesBase64.length, barcode) }
      ]
    }
  ]
  previousRounds.forEach((round, i) => {
    // every round after the first was asked for; a round without correction or page asked anew
    const asked = askedFor(round, turns) ?? (i > 0 ? turns.redraft : null)
    if (asked) messages.push({ role: 'user', content: asked })
    messages.push({ role: 'assistant', content: turns.replay(round.draft) })
  })
  const now =
    input && 'feedback' in input
      ? turns.feedback(input.feedback)
      : input && 'page' in input
        ? turns.page(input.page)
        : previousRounds.length > 0
          ? turns.redraft
          : null
  if (now) messages.push({ role: 'user', content: now })
  return messages
}
