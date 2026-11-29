import { z } from 'zod'
import { isUsableCrop } from '../pictureVariant'
import type { Offer, PictureDetail, PictureVariant, Rotation } from '../types'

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
  categorySearchTerms: z
    .array(z.string())
    .describe(
      '2-4 kurze Suchbegriffe (je 1-3 Wörter, Deutsch), mit denen man die eBay-Kategorie für diesen Artikel findet, z.B. ["Eisschnelllaufanzug", "Skinsuit Herren", "Wintersport Bekleidung"].'
    ),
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
  pictures: z
    .array(
      z.object({
        index: z.number().int().describe('Bildindex, 0-basiert.'),
        crop: z
          .object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() })
          .nullable()
          .describe(
            'Rechteck um den Artikel als Anteile der Bildbreite/-höhe (0 bis 1), im Bild so wie du es bekommst (vor dem Drehen), etwas Rand inklusive. null, wenn der Artikel das Bild ohnehin füllt.'
          ),
        rotate: z
          .enum(['0', '90', '180', '270'])
          .describe(
            'Um wie viel Grad im Uhrzeigersinn das Bild gedreht werden muss, damit der Artikel aufrecht steht und Schrift lesbar ist. "0", wenn es schon stimmt.'
          ),
        light: z
          .enum(['ok', 'too_dark', 'too_bright'])
          .describe('Belichtung des Artikels im Bild: zu dunkel, zu hell oder in Ordnung.'),
        colorCast: z
          .enum(['none', 'warm', 'cool'])
          .describe(
            'Farbstich des ganzen Bildes: warm = gelblich/orange (Kunstlicht), cool = bläulich, none = neutral.'
          ),
        duplicateOf: z
          .number()
          .int()
          .nullable()
          .describe(
            'Index des besseren Bildes, wenn dieses Bild praktisch dasselbe zeigt (gleicher Ausschnitt, gleiche Perspektive). Sonst null.'
          )
      })
    )
    .describe('Ein Eintrag pro Bild: Zuschnitt auf den Artikel, Drehung und Doppelte.'),
  hero: z
    .object({
      index: z.number().int().describe('Index des Bildes, aus dem das Titelbild geschnitten wird.'),
      crop: z
        .object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() })
        .describe('Ausschnitt für das Titelbild als Anteile der Bildbreite/-höhe (0 bis 1).')
    })
    .nullable()
    .describe(
      'Eigens komponiertes Titelbild. null, wenn der normale Zuschnitt des ersten Bildes schon ein attraktives Titelbild ohne Umgebung ergibt.'
    ),
  details: z
    .array(
      z.object({
        index: z.number().int().describe('Index des Bildes, aus dem der Ausschnitt stammt.'),
        crop: z
          .object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() })
          .describe('Rechteck des Details als Anteile der Bildbreite/-höhe (0 bis 1).'),
        label: z.string().describe('Was der Ausschnitt zeigt, 1-3 Wörter, z.B. "Typenschild".')
      })
    )
    .describe(
      'Höchstens zwei Detailausschnitte, die als zusätzliche Bilder angehängt werden. Leer, wenn keiner einen Mehrwert hat.'
    ),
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
  const byIndex = new Map(draft.pictures.map((p) => [p.index, p]))
  const pictures = order.map((index) => {
    const p = byIndex.get(index)
    const duplicateOf = p?.duplicateOf ?? null
    return {
      index,
      crop: isUsableCrop(p?.crop ?? null) ? p!.crop : null,
      rotate: p?.rotate ?? '0',
      light: p?.light ?? 'ok',
      colorCast: p?.colorCast ?? 'none',
      duplicateOf:
        duplicateOf !== null &&
        duplicateOf !== index &&
        duplicateOf >= 0 &&
        duplicateOf < pictureCount
          ? duplicateOf
          : null
    }
  })
  return {
    ...draft,
    identification: draft.identification.trim(),
    title: draft.title.trim().slice(0, TITLE_MAX),
    bullets: draft.bullets.map((b) => b.trim()).filter(Boolean),
    description: draft.description.trim(),
    aspects: draft.aspects.filter((a) => a.name.trim() && a.value.trim()),
    categorySearchTerms: draft.categorySearchTerms
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 4),
    pictureOrder: order,
    pictures,
    // rounds stored before composed pictures existed have neither hero nor details
    hero:
      draft.hero &&
      draft.hero.index >= 0 &&
      draft.hero.index < pictureCount &&
      isUsableCrop(draft.hero.crop)
        ? draft.hero
        : null,
    details: (draft.details ?? [])
      .filter((d) => d.index >= 0 && d.index < pictureCount && isUsableCrop(d.crop))
      .slice(0, MAX_DETAILS)
      .map((d) => ({ ...d, label: d.label.trim() }))
  }
}

/** Shown on the title picture the AI composed. */
export const HERO_LABEL = 'Titelbild'

/** Close-ups per offer; more would crowd out the real pictures. */
export const MAX_DETAILS = 2

/**
 * Indices of the pictures that stay after leaving out duplicates, in the proposed order. A
 * picture goes when the better one it duplicates stays, so of two pictures naming each other
 * exactly one is kept.
 */
export function withoutDuplicates(pictures: ItemDraft['pictures']): number[] {
  const dropped = new Set<number>()
  for (const p of pictures) {
    if (p.duplicateOf !== null && !dropped.has(p.duplicateOf)) dropped.add(p.index)
  }
  return pictures.map((p) => p.index).filter((index) => !dropped.has(index))
}

/**
 * Copies the draft into the editable offer fields and arranges the pictures as proposed (Id 24):
 * best picture first, near-identical pictures deselected so the pictures differ, every picture
 * the AI looked at optimised for eBay unless I switched that off, close-ups appended.
 */
export function applyDraft(offer: Offer, round: DraftRound): Offer {
  const { draft } = round
  const pictureVariants: Record<string, PictureVariant> = { ...offer.pictureVariants }
  for (const p of draft.pictures) {
    const id = offer.pictureIds[p.index]
    if (!id) continue
    const before = pictureVariants[id]
    pictureVariants[id] = {
      // My own "Optimieren" choice is kept across rounds. A variant without `rotate` was written
      // before optimising became the default; its "off" was that old default, not my choice.
      enabled: before?.rotate !== undefined ? before.enabled : true,
      crop: p.crop,
      duplicateOf: p.duplicateOf !== null ? (offer.pictureIds[p.duplicateOf] ?? null) : null,
      rotate: Number(p.rotate ?? 0) as Rotation,
      tone: { light: p.light ?? 'ok', colorCast: p.colorCast ?? 'none' }
    }
  }
  const kept = withoutDuplicates(draft.pictures)
  const cut = [
    ...(draft.hero ? [{ ...draft.hero, label: HERO_LABEL, hero: true }] : []),
    ...(draft.details ?? []).map((d) => ({ ...d, hero: false }))
  ]
  const pictureDetails: PictureDetail[] = cut
    .filter((d) => kept.includes(d.index) && offer.pictureIds[d.index])
    .map((d) => ({
      pictureId: offer.pictureIds[d.index],
      crop: d.crop,
      label: d.label,
      ...(d.hero ? { hero: true } : {})
    }))
  return {
    ...offer,
    pictureIds: kept.map((i) => offer.pictureIds[i]).filter(Boolean),
    pictureVariants,
    pictureDetails,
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

/** Toggles "Optimieren" for a picture; keeps the AI hints if there are any. */
export function toggleOptimize(offer: Offer, pictureId: string): Offer {
  const current = offer.pictureVariants[pictureId]
  return {
    ...offer,
    pictureVariants: {
      ...offer.pictureVariants,
      [pictureId]: {
        ...current,
        enabled: !(current?.enabled ?? false),
        crop: current?.crop ?? null,
        duplicateOf: current?.duplicateOf ?? null
      }
    }
  }
}

export const DRAFT_SYSTEM_PROMPT = `Du hilfst einer Privatperson, gebrauchte Dinge auf ebay.de zu verkaufen. Ziel ist, die Sachen schnell loszuwerden, nicht den Höchstpreis.

Du bekommst Fotos eines Artikels. Identifiziere den Artikel so genau wie möglich: Art, Marke, Modell, Variante, Größe. Lies Etiketten, Typenschilder und Aufdrucke genau. Nutze dein Wissen über Herstellerdaten (Maße, Gewicht, Material), wenn du den Artikel erkennst.

Antworte auf Deutsch. Titel: knapp, Suchbegriffe zuerst (Marke, Modell, Art, Größe), keine Füllwörter, keine Werbung. Stichpunkte: nur Fakten. Beschreibung: 1-3 sachliche Sätze; die Zeilen zu Lieferumfang und Privatverkauf fügt die App selbst hinzu, lass sie weg. Erfinde nichts: Was nicht erkennbar ist, lässt du weg oder stellst eine Rückfrage. Bei Unsicherheit über Marke oder Modell sag das in "questions".

Die Bilder sind 0-basiert nummeriert in der Reihenfolge, in der du sie bekommst. Aus deinen Angaben macht die App die Bilder für eBay: Sie dreht, schneidet zu, lässt Doppelte weg und hängt Detailausschnitte an. Käufer entscheiden nach dem ersten Bild, ob sie das Angebot überhaupt anklicken.

pictureOrder: zuerst das Bild, das den ganzen Artikel am besten und attraktivsten zeigt, danach die Bilder, die am meisten Neues zeigen (andere Seite, Zubehör, Typenschild, Mängel).

Für jedes Bild in pictures:
- crop = das Rechteck um den Artikel (Anteile der Bildbreite und -höhe, 0 bis 1), so eng, dass der Artikel das Bild füllt und Umgebung wie Schreibtisch, Boden, Schrank oder Hände wegfällt. Der ganze Artikel muss drin bleiben; lange Artikel bekommen ein langes Rechteck. Die Koordinaten beziehen sich auf das Bild, wie du es bekommst, also vor dem Drehen. null, wenn der Artikel das Bild ohnehin füllt. Detailaufnahmen (Etikett, Typenschild) nicht enger zuschneiden als das Detail selbst.
- rotate = um wie viel Grad im Uhrzeigersinn das Bild gedreht werden muss, damit der Artikel aufrecht steht und Schrift lesbar ist. Fotos von oben auf einen Tisch stehen oft auf dem Kopf oder liegen quer, weil das Handy flach gehalten wurde. Orientiere dich an Schrift und Logos, sonst an der natürlichen Lage des Artikels.
- light und colorCast = dein Urteil über Belichtung und Farbstich. Die App korrigiert danach behutsam Helligkeit, Kontrast und Weißabgleich; wie stark, misst sie selbst. Melde nur, was ein Käufer als Mangel des Fotos wahrnehmen würde; die echten Farben des Artikels sollen erhalten bleiben.
- duplicateOf = Index des besseren Bildes, wenn zwei Bilder praktisch dasselbe zeigen (gleiche Seite des Artikels, ähnliche Perspektive, kein zusätzliches Detail erkennbar); das bessere Bild ist das schärfere, besser beleuchtete, vollständigere. Die App lässt Doppelte weg, damit sich die Bilder unterscheiden. Verschiedene Seiten oder deutlich andere Perspektiven sind keine Doppelten.

hero: Das Titelbild ist das wichtigste Bild. Es soll den Artikel groß und ohne Umgebung zeigen, auf den ersten Blick erkennbar und einladend. Meist leistet das schon der Zuschnitt des ersten Bildes; dann ist hero null. Zeigt aber kein Foto den Artikel so (viel Schreibtisch oder anderes im Bild, der Artikel klein, der interessante Teil nur ein kleiner Bereich), dann komponiere das Titelbild selbst: Wähle das Foto und den Ausschnitt, der am meisten Lust auf den Artikel macht. Das darf ein herangezoomter Teil sein, etwa die Produktabbildung auf einer Verpackung oder die schönste Partie des Artikels; den ganzen Artikel sieht der Käufer dann im nächsten Bild. Der Ausschnitt muss sich deutlich vom normalen Zuschnitt desselben Fotos unterscheiden, sonst lass hero weg.

details: höchstens zwei Ausschnitte, die die App aus einem Foto herausvergrößert und als eigenes Bild anhängt. Sinnvoll, wenn ein Käufer etwas sehen will, das im Gesamtbild zu klein ist: Typenschild, technische Daten, Etikett, Lieferumfang-Abbildung, ein Mangel. Nur wenn das Detail im Foto scharf ist und kein anderes Bild es schon groß zeigt, und nie aus einem Bild, das du als Doppeltes markierst. Sonst leer lassen.`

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
