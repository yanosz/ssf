import { z } from 'zod'
import { FINN_HANDOVER_LINE, FINN_PRIVATE_SALE_LINE, FINN_SCOPE_LINE } from '../finn'
import type { Lang } from '../lang'
import { PRIVATE_SALE_LINE, SCOPE_LINE } from '../listingText'
import { PARCEL_LINE } from '../shipping/dhl'
import type { ListingText, Offer, TextReview } from '../types'
import { DESCRIPTION_MAX } from './draft'

/**
 * The editorial review of the listing text (docs/reqs.txt Id 36): on my click the AI checks the
 * description and the bullet points against the criteria below and proposes a better version.
 * Text only: the review selects, merges and rewords, it never adds facts, so it needs no pictures.
 */

/** A bullet point a buyer reads at a glance, one line in the listing. A guide for the model. */
const BULLET_MAX = 80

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
 * eBay's own rules for the listing description (Id 36), verbatim in German as eBay writes them,
 * copied 2026-12-01 from:
 * - https://www.ebay.de/help/selling/listings/ein-angebot-erstellen?id=4105 (sections
 *   Artikelbeschreibung, Artikelzustand, Kurzbeschreibung für Mobilgeräte)
 * - https://www.ebay.de/help/policies/listing-policies/grundsatz-zur-artikelbeschreibung?id=4372
 * Only the labels naming page and section are ours. Neither page names a number of bullets, a
 * length or bullets versus prose. Jan's criteria in the prompt are the main rules.
 */
export const EBAY_GUIDANCE = `Aus „Ein Angebot erstellen“, Abschnitt „Artikelbeschreibung“:
Eine Artikelbeschreibung ist dann perfekt, wenn sie Ihren Käufern beim Überfliegen all das vermittelt, was diese über den Artikel wissen müssen, gleichzeitig aber so detailliert ist, dass keine Unklarheiten bleiben.
Folgendes sollte enthalten sein:
- die wichtigsten Argumente, die für Ihren Artikel sprechen
- genaue Angaben dazu, was Bestandteil Ihres Angebots ist (wenn Sie z.B. gebrauchte Elektronikartikel verkaufen, sollten Sie angeben, welche Kabel beiliegen)
- vollständige Sätze mit korrekter Rechtschreibung und Zeichensetzung

Abschnitt „Artikelzustand“:
Wichtig ist nur, dass Sie den Zustand Ihres Artikels ehrlich und wahrheitsgemäß beschreiben, damit Ihre Käufer genau wissen, was sie bekommen.

Abschnitt „Kurzbeschreibung für Mobilgeräte“:
Wir zeigen Käufern auf der Artikelseite für Mobilgeräte eine kurze Beschreibung Ihres Artikels an. Zu diesem Zweck wird ein eBay-Algorithmus eingesetzt, der den Abschnitt mit den relevantesten 250 Zeichen Ihrer Artikelbeschreibung auswählt. Der Text wird als Vorschau auf der Artikelseite für Mobilgeräte angezeigt.

Aus „Grundsatz zur Artikelbeschreibung“:
Die Artikelbeschreibung ist ein sehr wichtiger Teil Ihres Angebots. Sie hilft Käufern zu entscheiden, ob sie einen Artikel kaufen und was sie erwarten können, wenn sie diesen kaufen.
Was besagt der Grundsatz?
- Sämtliche Inhalte eines Angebots müssen sich direkt auf den Artikel oder die Verkaufsbedingungen des Verkäufers beziehen
- Artikelbeschreibungen müssen korrekt sein
- Der ausgewählte Artikelzustand muss dem tatsächlichen Zustand des Artikels entsprechen und er muss an allen Stellen des Angebots (also in der Artikelbezeichnung, in der Beschreibung und in den Artikelmerkmalen) einheitlich angegeben sein
- Folgendes ist nicht zulässig:
  - tiefgestellte oder hochgestellte Zeichen oder Sonderzeichen
  - Symbole anstelle von Begriffen (verwenden Sie z.B. anstelle von „©“ „Copyright“)
  - verwirrende oder uneindeutige Artikelbezeichnungen oder Untertitel
- Artikelbeschreibungen müssen in der Hauptsprache der eBay-Website verfasst werden, auf der der Artikel eingestellt wird`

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

So sieht ein Käufer das Angebot: den Titel, bei eBay die Artikelmerkmale als Tabelle, dann die Beschreibung (ein Satz), darunter die Stichpunkte als Liste, dann den Zustandstext des Verkäufers, wörtlich, und feste Zeilen der App ("${SCOPE_LINE}", je nach Versandart einen Hinweis zum Versand und den Hinweis zum Privatverkauf).

Die Beschreibung:
- Ein einziger Satz, höchstens ${DESCRIPTION_MAX} Zeichen, der Lust auf den Artikel macht: Er sagt, wofür oder für wen das Ding taugt. Keine Reihe von Eigenschaften.
- Der Satz beschreibt den Artikel und spricht niemanden an: kein "du", "dich", "dein", "Sie", "Ihr", keine Aufforderung, keine Anleitung, was man damit tut. Also nicht "Damit mahlst du dir unterwegs frischen Kaffee." Für die Stichpunkte gilt dasselbe.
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
- Streiche nie, was ein Käufer wissen muss: Mängel, Gebrauchsspuren, fehlende Teile, Größe, was dabei ist (mit Stückzahlen), Kompatibilität, wichtige Maße. Im Zweifel bleibt ein Punkt. Mängel schwächst du nicht ab: Wörter wie "deutlich", "stark" oder "defekt" bleiben stehen.
- Zum Zustand: Was der Zustandstext des Verkäufers schon sagt, steht weder in der Beschreibung noch in einem anderen Stichpunkt noch einmal. Einen Stichpunkt, der mit "Zustand:" beginnt, lässt du unverändert an seinem Platz: Die App setzt dort den Zustandstext des Verkäufers ein. Ohne Zustandstext bleiben alle Angaben zum Zustand erhalten.
- Lieferumfang-Zeile, Versandhinweis und Privatverkauf fügt die App selbst hinzu, lass sie weg.
- Ist der Text schon gut, gib ihn unverändert zurück und sag das.

eBays Vorgaben zur Artikelbeschreibung (wörtlich von ebay.de):
${EBAY_GUIDANCE}

Die Regeln oben sind die Hauptregeln und gehen vor, wo beides auseinandergeht. eBays „vollständige Sätze“ gelten für den Beschreibungssatz; die Stichpunkte bleiben kurze Stichworte. „So detailliert, dass keine Unklarheiten bleiben“ heißt: Es fehlt nichts, was ein Käufer wissen muss, nicht: mehr Stichpunkte. Die 250 Zeichen für Mobilgeräte heißen: Das Wichtigste steht früh und knapp.
Was du nicht durch Umformulieren beheben kannst (z. B. ein Zustand, der im Titel anders steht, ein unklarer Lieferumfang, ein Symbol im Titel), gehört in "comments".

Nur in "note" und "comments" sprichst du den Verkäufer an, mit du.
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
const fixedLine = (line: string): string => line.toLowerCase().replace(/\.$/, '')
/**
 * The app adds these lines itself (Ids 8, 11, 40); a bullet that repeats one would say it twice.
 * The parcel line and the finn.no private-sale line have two sentences, either of which may
 * come back as a bullet of its own. A finn.no ad has its own lines, in Norwegian.
 */
const FIXED_LINES: Record<Lang, string[]> = {
  de: [SCOPE_LINE, PARCEL_LINE, ...PARCEL_LINE.split(/(?<=\.)\s+/), PRIVATE_SALE_LINE].map(
    fixedLine
  ),
  nb: [
    FINN_SCOPE_LINE,
    ...Object.values(FINN_HANDOVER_LINE),
    FINN_PRIVATE_SALE_LINE,
    ...FINN_PRIVATE_SALE_LINE.split(/(?<=\.)\s+/)
  ].map(fixedLine)
}

const unmark = (line: string): string => line.replace(BULLET_MARK, '').trim()

/**
 * Cleans up the parsed answer: no bullet marks, no empty points, no lines the app adds itself in
 * the language of the offer's place.
 */
export function normalizeReview(review: TextReview, lang: Lang = 'de'): TextReview {
  return {
    description: review.description.trim(),
    bullets: review.bullets
      .map(unmark)
      .filter((b) => b && !FIXED_LINES[lang].includes(fixedLine(b))),
    note: review.note.trim(),
    comments: review.comments.map(unmark).filter(Boolean)
  }
}

/** "Übernehmen": the proposal replaces description and bullet points, nothing else. */
export function applyReview<T extends ListingText>(offer: T, review: TextReview): T {
  return { ...offer, description: review.description, bullets: [...review.bullets] }
}
