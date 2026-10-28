import { z } from 'zod'
import type { Offer } from '../types'

export const TITLE_MAX = 80

/** What the model returns for one identification round. Validated, never trusted blindly. */
export const ItemDraftSchema = z.object({
  identification: z
    .string()
    .describe('Was es ist: Art, Marke, Modell/Variante, soweit erkennbar. Ein Satz, Deutsch.'),
  title: z
    .string()
    .describe(`eBay-Titel, max. ${TITLE_MAX} Zeichen, Deutsch, Suchbegriffe zuerst.`),
  bullets: z
    .array(z.string())
    .describe(
      '3-8 Stichpunkte mit den wichtigsten Produktdaten (Marke, Modell, Größe, Material, ...).'
    ),
  description: z
    .string()
    .describe('1-3 kurze, sachliche Sätze. Keine Werbesprache. Ohne Lieferumfang/Privatverkauf.'),
  categoryPath: z
    .string()
    .describe('Passende ebay.de-Kategorie als Pfad, z.B. "Sport > Wassersport > Neoprenanzüge".'),
  aspects: z
    .array(z.object({ name: z.string(), value: z.string() }))
    .describe('eBay-Artikelmerkmale, z.B. Marke, Modell, Größe, Farbe, Material.'),
  dimensionsCm: z
    .object({ length: z.number(), width: z.number(), height: z.number() })
    .nullable()
    .describe('Geschätzte Maße des Artikels (nicht der Verpackung) in cm, null wenn unbekannt.'),
  weightKg: z.number().nullable().describe('Geschätztes Gewicht in kg, null wenn unbekannt.'),
  pictureOrder: z
    .array(z.number().int())
    .describe('Indizes der Bilder (0-basiert) in sinnvoller Reihenfolge, Titelbild zuerst.'),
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
 * Cleans up a parsed draft: title length, trimmed strings, valid picture order.
 * pictureCount is the number of pictures that were sent, for validating pictureOrder.
 */
export function normalizeDraft(draft: ItemDraft, pictureCount: number): ItemDraft {
  const seen = new Set<number>()
  const order = draft.pictureOrder.filter(
    (i) => i >= 0 && i < pictureCount && !seen.has(i) && seen.add(i)
  )
  for (let i = 0; i < pictureCount; i++) if (!seen.has(i)) order.push(i)
  return {
    ...draft,
    identification: draft.identification.trim(),
    title: draft.title.trim().slice(0, TITLE_MAX),
    bullets: draft.bullets.map((b) => b.trim()).filter(Boolean),
    description: draft.description.trim(),
    aspects: draft.aspects.filter((a) => a.name.trim() && a.value.trim()),
    pictureOrder: order
  }
}

/** Copies the draft into the editable offer fields and reorders the pictures as proposed. */
export function applyDraft(offer: Offer, round: DraftRound): Offer {
  const { draft } = round
  return {
    ...offer,
    pictureIds: draft.pictureOrder.map((i) => offer.pictureIds[i]),
    identification: draft.identification,
    title: draft.title,
    bullets: draft.bullets,
    description: draft.description,
    categoryPath: draft.categoryPath,
    aspects: draft.aspects,
    dimensionsCm: draft.dimensionsCm,
    weightKg: draft.weightKg,
    drafts: [...offer.drafts, round]
  }
}

export const DRAFT_SYSTEM_PROMPT = `Du hilfst einer Privatperson, gebrauchte Dinge auf ebay.de zu verkaufen. Ziel ist, die Sachen schnell loszuwerden, nicht den Höchstpreis.

Du bekommst Fotos eines Artikels. Identifiziere den Artikel so genau wie möglich: Art, Marke, Modell, Variante, Größe. Lies Etiketten, Typenschilder und Aufdrucke genau. Nutze dein Wissen über Herstellerdaten (Maße, Gewicht, Material), wenn du den Artikel erkennst.

Antworte auf Deutsch. Titel: knapp, Suchbegriffe zuerst (Marke, Modell, Art, Größe), keine Füllwörter, keine Werbung. Stichpunkte: nur Fakten. Beschreibung: 1-3 sachliche Sätze; die Zeilen zu Lieferumfang und Privatverkauf fügt die App selbst hinzu, lass sie weg. Erfinde nichts: Was nicht erkennbar ist, lässt du weg oder stellst eine Rückfrage. Bei Unsicherheit über Marke oder Modell sag das in "questions".

Die Bilder sind 0-basiert nummeriert in der Reihenfolge, in der du sie bekommst. Schlage in pictureOrder eine Reihenfolge vor: zuerst das Bild, das den ganzen Artikel am besten zeigt.`

export function draftUserPrompt(pictureCount: number): string {
  return `Hier sind ${pictureCount} Fotos eines Artikels (Bild 0 bis ${pictureCount - 1}). Identifiziere den Artikel und erstelle den Entwurf.`
}

export function pagePrompt(page: PageContext): string {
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
