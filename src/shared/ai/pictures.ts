import { z } from 'zod'
import type { Lang } from '../lang'
import { MESSAGES } from '../messages'
import { isUsableCrop, joinParts, overlap, type CropBox, type EbayPicture } from '../pictureVariant'
import type { EbaySet, Rotation } from '../types'

const Box = z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() })

/**
 * What the model returns when it composes the pictures for eBay (Id 24). It does not edit
 * pictures; it says what to do with them, the app does the pixel work.
 */
export const PictureSetSchema = z.object({
  order: z
    .array(z.number().int())
    .describe('Indizes der Bilder (0-basiert) in der Reihenfolge für eBay, bestes Bild zuerst.'),
  pictures: z
    .array(
      z.object({
        index: z.number().int().describe('Bildindex, 0-basiert.'),
        crop: Box.nullable().describe(
          'Rechteck um den ganzen Artikel als Anteile der Bildbreite/-höhe (0 bis 1), im Bild so wie du es bekommst (vor dem Drehen). null, wenn der Artikel das Bild ohnehin füllt.'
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
            'Index des besseren Bildes, wenn dieses Bild praktisch dasselbe zeigt. Sonst null.'
          ),
        part: z
          .string()
          .describe(
            'Nur bei einem Angebot aus mehreren Teilen: welches Teil das Bild zeigt, 1-4 Wörter. Bilder desselben Teils (Verpackung, Inhalt, andere Seite) bekommen exakt dieselbe Bezeichnung. Leer, wenn das Bild mehrere Teile zeigt oder das Angebot ein einzelner Artikel ist.'
          )
      })
    )
    .describe('Ein Eintrag pro Bild.'),
  hero: z
    .object({
      index: z.number().int().describe('Index des Bildes, aus dem das Titelbild geschnitten wird.'),
      crop: Box.describe('Ausschnitt für das Titelbild als Anteile der Bildbreite/-höhe (0 bis 1).')
    })
    .nullable()
    .describe(
      'Eigens komponiertes Titelbild. null, wenn der normale Zuschnitt des ersten Bildes schon ein attraktives Titelbild ohne Umgebung ergibt.'
    ),
  details: z
    .array(
      z.object({
        index: z.number().int().describe('Index des Bildes, aus dem der Ausschnitt stammt.'),
        crop: Box.describe('Rechteck des Details als Anteile der Bildbreite/-höhe (0 bis 1).'),
        label: z.string().describe('Was der Ausschnitt zeigt, 1-3 Wörter, z.B. "Typenschild".')
      })
    )
    .describe(
      'Höchstens zwei Detailausschnitte, die als zusätzliche Bilder angehängt werden. Leer, wenn keiner einem Käufer etwas Wichtiges zeigt.'
    )
})

export type PictureProposal = z.infer<typeof PictureSetSchema>

/** Close-ups per offer; more would crowd out the real pictures. */
const MAX_DETAILS = 2
/** Above this overlap a cut-out shows practically what its source picture shows anyway. */
const SAME_VIEW = 0.7
const WHOLE: CropBox = { x: 0, y: 0, width: 1, height: 1 }

export const PICTURES_SYSTEM_PROMPT = `Du hilfst einer Privatperson, gebrauchte Dinge auf ebay.de zu verkaufen. Du bekommst alle Fotos, die der Verkäufer für ein Angebot ausgewählt hat, und stellst daraus den Bildersatz für eBay zusammen. Du bearbeitest keine Bilder; du gibst an, was die App mit ihnen tun soll: Reihenfolge, Zuschnitt, Drehung, Korrektur von Licht und Farbe, welche Bilder wegfallen und welche Ausschnitte dazukommen.

Betrachte die Fotos als Ganzes, nicht eines nach dem anderen. Der fertige Satz soll einem Käufer mit wenigen Bildern alles zeigen: zuerst den ganzen Artikel, dann die anderen Seiten, dann was er sonst wissen will (Zubehör, Typenschild, Mängel). Jedes Bild muss etwas zeigen, das die anderen nicht zeigen. Käufer entscheiden nach dem ersten Bild, ob sie das Angebot überhaupt anklicken.

Die Bilder sind 0-basiert nummeriert in der Reihenfolge, in der du sie bekommst.

order: zuerst das Bild, das den ganzen Artikel am besten und attraktivsten zeigt, danach die Bilder, die am meisten Neues zeigen.

Für jedes Bild in pictures:
- crop = das Rechteck um den ganzen Artikel (Anteile der Bildbreite und -höhe, 0 bis 1), so eng, dass der Artikel das Bild füllt und Umgebung wie Schreibtisch, Boden, Schrank oder Hände wegfällt. Der Artikel muss vollständig drin bleiben: Das ist kein Detailausschnitt, sondern das ganze Motiv des Fotos ohne Drumherum. Lange Artikel bekommen ein langes Rechteck. Die Koordinaten beziehen sich auf das Bild, wie du es bekommst, also vor dem Drehen. null, wenn der Artikel das Bild ohnehin füllt.
- rotate = um wie viel Grad im Uhrzeigersinn das Bild gedreht werden muss, damit der Artikel aufrecht steht und Schrift lesbar ist. Fotos von oben auf einen Tisch stehen oft auf dem Kopf oder liegen quer, weil das Handy flach gehalten wurde. Orientiere dich an Schrift und Logos, sonst an der natürlichen Lage des Artikels.
- light und colorCast = dein Urteil über Belichtung und Farbstich. Die App korrigiert danach behutsam Helligkeit, Kontrast und Weißabgleich; wie stark, misst sie selbst. Melde nur, was ein Käufer als Mangel des Fotos wahrnehmen würde; die echten Farben des Artikels sollen erhalten bleiben.
- duplicateOf = Index des besseren Bildes, wenn zwei Bilder praktisch dasselbe zeigen (gleiche Seite des Artikels, ähnliche Perspektive, kein zusätzliches Detail erkennbar); das bessere Bild ist das schärfere, besser beleuchtete, vollständigere. Die App lässt Doppelte weg. Verschiedene Seiten oder deutlich andere Perspektiven sind keine Doppelten, ebenso wenig die Verpackung eines Teils und sein Inhalt.
- part = nur wenn mehrere Dinge zusammen verkauft werden (Set, Konvolut, Gerät mit Zubehör): welches Teil das Bild zeigt, in 1-4 Wörtern, etwa "Auto Ferrari rot" oder "Schienen-Erweiterung". Finde heraus, welche Bilder zusammengehören: Zeigt ein Bild die Verpackung und ein anderes den Inhalt desselben Teils, oder zeigen mehrere Bilder dasselbe Teil von verschiedenen Seiten, dann bekommen sie exakt dieselbe Bezeichnung. Sind es mehr Bilder, als eBay annimmt, legt die App Bilder mit derselben Bezeichnung nebeneinander in ein Bild; vergib eine gemeinsame Bezeichnung deshalb nur, wenn die Bilder wirklich dasselbe Teil zeigen. Leer (""), wenn das Bild mehrere Teile oder alles zusammen zeigt, und immer bei einem einzelnen Artikel.

hero: Das Titelbild ist das wichtigste Bild. Es soll den Artikel groß und ohne Umgebung zeigen, auf den ersten Blick erkennbar und einladend. Meist leistet das schon der Zuschnitt des ersten Bildes; dann ist hero null. Zeigt aber kein Foto den Artikel so (viel Schreibtisch oder anderes im Bild, der Artikel klein, der interessante Teil nur ein kleiner Bereich), dann komponiere das Titelbild selbst: Wähle das Foto und den Ausschnitt, der am meisten Lust auf den Artikel macht. Das darf ein herangezoomter Teil sein, etwa die Produktabbildung auf einer Verpackung oder die schönste Partie des Artikels; den ganzen Artikel sieht der Käufer dann im nächsten Bild. Der Ausschnitt muss sich deutlich vom normalen Zuschnitt desselben Fotos unterscheiden, sonst lass hero weg.

details: höchstens zwei Ausschnitte, die die App aus einem Foto herausvergrößert und als eigenes Bild anhängt. Nur für etwas, das ein Käufer wirklich sehen will und das im Gesamtbild zu klein ist: Typenschild, technische Daten, Etikett, ein Mangel. Nicht für Nebensächliches wie Strichcodes, Logos, Entsorgungshinweise oder Kleingedrucktes. Nur wenn das Detail im Foto scharf ist und kein anderes Bild es schon groß zeigt, und nie aus einem Bild, das du als Doppeltes markierst. Im Zweifel leer lassen.`

export function picturesUserPrompt(pictureCount: number, title: string, lang: Lang = 'de'): string {
  const what = title.trim() ? ` Der Artikel: ${title.trim()}.` : ''
  const intro = `Hier sind ${pictureCount} Fotos für ein Angebot (Bild 0 bis ${pictureCount - 1}).${what}`
  if (lang === 'de') return `${intro} Stelle den Bildersatz für eBay zusammen.`
  // finn.no (Id 40): the same rules for the set, but what Jan reads of it is Norwegian
  return `${intro} Die Bilder sind für eine Anzeige auf finn.no in Norwegen. Stelle den Bildersatz dafür zusammen. Schreib "part" und "label" auf Norwegisch (Bokmål), z. B. "Typeskilt", "Riper på lokket", "Lader".`
}

/**
 * Cleans up a parsed proposal: every sent picture exactly once and in a valid order, broken
 * boxes and references dropped, at most two close-ups.
 */
export function normalizeProposal(raw: PictureProposal, pictureCount: number): PictureProposal {
  const inRange = (index: number): boolean => index >= 0 && index < pictureCount
  const seen = new Set<number>()
  const order = raw.order.filter((i) => inRange(i) && !seen.has(i) && seen.add(i))
  for (let i = 0; i < pictureCount; i++) if (!seen.has(i)) order.push(i)
  const byIndex = new Map(raw.pictures.map((p) => [p.index, p]))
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
        duplicateOf !== null && duplicateOf !== index && inRange(duplicateOf) ? duplicateOf : null,
      part: (p?.part ?? '').trim()
    }
  })
  return {
    order,
    pictures,
    hero: raw.hero && inRange(raw.hero.index) && isUsableCrop(raw.hero.crop) ? raw.hero : null,
    details: raw.details
      .filter((d) => inRange(d.index) && isUsableCrop(d.crop))
      .slice(0, MAX_DETAILS)
      .map((d) => ({ ...d, label: d.label.trim() }))
  }
}

/**
 * Indices of the pictures that stay after leaving out duplicates, in the proposed order. A
 * picture goes when the better one it duplicates stays, so of two pictures naming each other
 * exactly one is kept.
 */
export function withoutDuplicates(pictures: PictureProposal['pictures']): number[] {
  const dropped = new Set<number>()
  for (const p of pictures) {
    if (p.duplicateOf !== null && !dropped.has(p.duplicateOf)) dropped.add(p.index)
  }
  return pictures.map((p) => p.index).filter((index) => !dropped.has(index))
}

/**
 * The set of eBay pictures from a normalised proposal for the selected pictures (the proposal's
 * indices refer to `pictureIds`): composed title picture first, then the pictures that stay,
 * then the close-ups. A cut-out that shows practically what its source picture already shows is
 * dropped, so the pictures differ. Duplicates go to `leftOut` with the reason. If that is more
 * than eBay takes, pictures of the same part of a bundle are joined into one image (joinParts).
 * Labels and reasons are in the offer's language (Id 40).
 */
export function buildEbaySet(
  pictureIds: readonly string[],
  proposal: PictureProposal,
  lang: Lang = 'de'
): EbaySet {
  const say = MESSAGES[lang]
  const whole = new Map<number, EbayPicture>()
  for (const p of proposal.pictures) {
    whole.set(p.index, {
      pictureId: pictureIds[p.index],
      optimized: true,
      crop: p.crop,
      rotate: Number(p.rotate) as Rotation,
      tone: { light: p.light, colorCast: p.colorCast },
      detail: null,
      ...(p.part ? { part: p.part } : {})
    })
  }
  const kept = withoutDuplicates(proposal.pictures)
  const cutOut = (index: number, crop: CropBox, label: string): EbayPicture | null => {
    const source = whole.get(index)
    if (!source || !kept.includes(index)) return null
    if (overlap(crop, source.crop ?? WHOLE) > SAME_VIEW) return null
    return { ...source, crop, detail: label }
  }
  const hero = proposal.hero ? cutOut(proposal.hero.index, proposal.hero.crop, say.heroLabel) : null
  const details = proposal.details
    .map((d) => cutOut(d.index, d.crop, d.label))
    .filter((d): d is EbayPicture => d !== null)
  const pictures = joinParts([
    ...(hero ? [hero] : []),
    ...kept.map((i) => whole.get(i)!),
    ...details
  ])
  const leftOut = proposal.pictures
    .filter((p) => !kept.includes(p.index))
    .map((p) => {
      const better = pictures.findIndex(
        (entry) => entry.detail === null && entry.pictureId === pictureIds[p.duplicateOf ?? -1]
      )
      return {
        picture: whole.get(p.index)!,
        reason: better >= 0 ? say.sameAsPicture(better + 1) : say.sameAsAnother
      }
    })
  return { basedOn: [...pictureIds].sort(), pictures, leftOut, use: true }
}

/** The set without its n-th picture. */
export function removeFromSet(set: EbaySet, index: number): EbaySet {
  return { ...set, pictures: set.pictures.filter((_, i) => i !== index) }
}

/** The set with the n-th left-out picture taken back in, at the end. */
export function takeBackIn(set: EbaySet, index: number): EbaySet {
  const entry = set.leftOut[index]
  if (!entry) return set
  return {
    ...set,
    pictures: [...set.pictures, entry.picture],
    leftOut: set.leftOut.filter((_, i) => i !== index)
  }
}
