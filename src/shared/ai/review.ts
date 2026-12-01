import { z } from 'zod'
import { PRIVATE_SALE_LINE, SCOPE_LINE } from '../listingText'
import type { ListingText, Offer, TextReview } from '../types'
import { DESCRIPTION_MAX } from './draft'

/**
 * The editorial review of the listing text (docs/reqs.txt Id 36): on my click the AI checks the
 * description and the bullet points against the criteria below and proposes a better version.
 * Text only: the review selects, merges and rewords, it never adds facts, so it needs no pictures.
 */

/** A bullet point a buyer reads at a glance, one line in the listing. A guide for the model. */
export const BULLET_MAX = 80

export const TextReviewSchema = z.object({
  description: z
    .string()
    .describe(`Die überarbeitete Beschreibung: ein Satz, höchstens ${DESCRIPTION_MAX} Zeichen.`),
  bullets: z
    .array(z.string())
    .describe('Die überarbeiteten Stichpunkte, je Eintrag ein Punkt, ohne Aufzählungszeichen.'),
  note: z
    .string()
    .describe(
      'Ein bis drei kurze Sätze auf Deutsch an den Verkäufer: was du geändert hast und warum.'
    ),
  comments: z
    .array(z.string())
    .describe(
      'Hinweise an den Verkäufer, die nicht in den Text gehören, je Eintrag einer: fehlende Angaben, nach denen Käufer fragen würden, Widersprüche oder Zweifelhaftes, Fragen, Vorschläge zu Titel, Bildern oder Merkmalen. Leer, wenn es nichts gibt.'
    )
})

/**
 * eBay's own recommendations for listing descriptions, distilled, with their sources (Id 36).
 * Part of the review prompt when not empty.
 */
export const EBAY_GUIDANCE: string = ''

/** What the review needs to know about the offer besides the text in the fields. */
export interface ReviewContext {
  identification: string
  /** eBay's condition value, e.g. "Gebraucht"; null when not chosen yet or unknown. */
  conditionName: string | null
  /** My own condition text; the listing shows it verbatim (Id 6). */
  conditionText: string
  aspects: Offer['aspects']
}

export const REVIEW_SYSTEM_PROMPT = `Du bist Redakteur für die Angebote einer Privatperson auf ebay.de. Sie will gebrauchte Sachen schnell loswerden. Du prüfst den Text eines fertigen Angebots und schlägst eine bessere Fassung vor. Der Verkäufer entscheidet, ob er sie übernimmt.

So sieht ein Käufer das Angebot: den Titel, bei eBay die Artikelmerkmale als Tabelle, dann die Beschreibung (ein Satz), darunter die Stichpunkte als Liste, dann den Zustandstext des Verkäufers, wörtlich, und zwei feste Zeilen der App ("${SCOPE_LINE}" und den Hinweis zum Privatverkauf).

Die Beschreibung:
- Ein einziger Satz, höchstens ${DESCRIPTION_MAX} Zeichen, der Lust auf den Artikel macht: Er sagt dem Käufer, was er davon hat, etwa wofür oder für wen das Ding taugt. Keine Reihe von Eigenschaften.
- Sie wiederholt nicht den Titel und zählt nicht auf, was die Stichpunkte sagen. Daten wie Größe, Material oder Teilenummern gehören in die Stichpunkte.
- Keine Werbesprache: keine Anpreisungen wie "top", "super", "Schnäppchen", "selten", "ein Muss", keine Ausrufezeichen, keine Floskeln wie "Hier bieten wir". Sachlich, aber lebendig.

Die Stichpunkte:
- Nur, was für die Kaufentscheidung zählt. Etwa fünf sind üblich, aber das ist kein Ziel: Ein Konvolut mit vielen Teilen und Mängeln behält zehn oder mehr Punkte, ein einfacher Artikel braucht drei.
- Fasse zusammen, was Ähnliches sagt. Streiche Füllpunkte: Herstellerwerbung, Allgemeinplätze, Eigenschaften, die jeder solche Artikel hat, und was der Titel schon sagt (Marke, Modell).
- Material und Verarbeitung (Stoffanteile, Nähte, Belüftung, Beschichtung, Herstellungsland) sind meist Füllstoff: Was davon für Käufer zählt, steht in höchstens einem Punkt.
- Jeder Punkt ist auf einen Blick lesbar und passt in eine Zeile: möglichst höchstens ${BULLET_MAX} Zeichen, eine Angabe oder eine kurze Gruppe zusammengehöriger Angaben in Stichworten, kein ganzer Satz.
- Einen zu langen Punkt kürzt du: Füllwörter, Wiederholungen und Nebensächliches raus. Teile ihn nur, wenn jeder Teil für sich ein vollständiger Punkt ist; keine Fortsetzungszeilen wie "Darin: …".
- Jedes Teil eines Pakets bleibt ein eigener Punkt mit Stückzahl; was zu diesem Teil gehört, steht knapp im selben Punkt.

Was immer gilt:
- Erfinde nichts. Füge keine Tatsache hinzu, auch nicht aus deinem Wissen über das Produkt und nicht aus den Artikelmerkmalen. Du wählst aus, fasst zusammen und formulierst um, sonst nichts.
- Streiche nie, was ein Käufer wissen muss: Mängel, Gebrauchsspuren, fehlende Teile, Größe, was dabei ist (mit Stückzahlen), Kompatibilität, wichtige Maße. Im Zweifel bleibt ein Punkt.
- Zum Zustand: Was der Zustandstext des Verkäufers schon sagt, steht weder in der Beschreibung noch in einem anderen Stichpunkt noch einmal. Einen Stichpunkt, der mit "Zustand:" beginnt, lässt du unverändert an seinem Platz: Die App setzt dort den Zustandstext des Verkäufers ein. Ohne Zustandstext bleiben alle Angaben zum Zustand erhalten.
- Lieferumfang-Zeile und Privatverkauf fügt die App selbst hinzu, lass sie weg.
- Ist der Text schon gut, gib ihn unverändert zurück und sag das.${
  EBAY_GUIDANCE ? `\n\nEmpfehlungen von eBay für Artikelbeschreibungen:\n${EBAY_GUIDANCE}` : ''
}

Du sprichst den Verkäufer mit du an.
- In "note" schreibst du in ein bis drei kurzen Sätzen, was du geändert hast und warum, z. B. "Drei Punkte zum Stoff zu einem zusammengefasst, Marke und Modell gestrichen, weil sie im Titel stehen." Lass "note" nie leer.
- In "comments" steht, was dir auffällt, aber nicht in den Text gehört: Angaben, die zu fehlen scheinen und nach denen Käufer fragen würden (z. B. "Passt das Netzteil zu 230 V?"), Aussagen, die sich widersprechen oder zweifelhaft wirken, Fragen an den Verkäufer, Vorschläge zu Titel, Bildern oder Artikelmerkmalen. Weil du dem Text nichts hinzufügen darfst, gehört "dafür müsste ich X wissen" hierher. Je Eintrag ein Hinweis, kurz. Gibt es nichts, bleibt die Liste leer; erfinde keine Hinweise.

Antworte auf Deutsch.`

const clean = (text: string): string => text.trim().replace(/\s+/g, ' ')

/** The text as the review gets it: tidied, without empty lines. */
export function reviewUserPrompt(text: ListingText, context: ReviewContext): string {
  const bullets = text.bullets.map(clean).filter(Boolean)
  const aspects = context.aspects.filter((a) => a.name.trim() && a.value.trim())
  const condition = context.conditionText.trim()
  return `Artikel: ${clean(context.identification) || '(unbekannt)'}
Titel: ${clean(text.title)}
eBay-Zustand: ${context.conditionName ?? '(noch nicht gewählt)'}
Zustandstext des Verkäufers: ${condition ? `"${clean(condition)}"` : '(noch keiner)'}
Artikelmerkmale (nur zur Orientierung, keine Quelle für neue Angaben): ${
    aspects.length > 0
      ? aspects.map((a) => `${clean(a.name)}: ${clean(a.value)}`).join('; ')
      : '(keine)'
  }

Beschreibung:
${clean(text.description) || '(leer)'}

Stichpunkte (${bullets.length}):
${bullets.length > 0 ? bullets.map((b) => `- ${b}`).join('\n') : '(keine)'}

Prüfe Beschreibung und Stichpunkte und schlag die bessere Fassung vor.`
}

const BULLET_MARK = /^\s*(?:[-–•*·]|\d+[.)])\s+/
/** The app adds these lines itself (Id 11); a bullet that repeats one would say it twice. */
const FIXED_LINES = [SCOPE_LINE, PRIVATE_SALE_LINE].map((line) =>
  line.toLowerCase().replace(/\.$/, '')
)

const unmark = (line: string): string => line.replace(BULLET_MARK, '').trim()

/** Cleans up the parsed answer: no bullet marks, no empty points, no lines the app adds itself. */
export function normalizeReview(review: TextReview): TextReview {
  return {
    description: review.description.trim(),
    bullets: review.bullets
      .map(unmark)
      .filter((b) => b && !FIXED_LINES.includes(b.toLowerCase().replace(/\.$/, ''))),
    note: review.note.trim(),
    comments: review.comments.map(unmark).filter(Boolean)
  }
}

/** "Übernehmen": the proposal replaces description and bullet points, nothing else. */
export function applyReview<T extends ListingText>(offer: T, review: TextReview): T {
  return { ...offer, description: review.description, bullets: [...review.bullets] }
}
