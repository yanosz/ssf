import type { Lang } from './lang'

/**
 * What code all places share (AI client and tasks, pictures) can say during an AI call of an
 * offer's wizard, in the offer's language (Id 40): German for ebay.de and Kleinanzeigen,
 * Norwegian for finn.no. Both languages have every key. Names of the app's German screens stay
 * as they are ("Einstellungen > Schlüssel").
 */
export interface Messages {
  /** The per-offer cost cap is reached (Id 23); the amounts come formatted. */
  costCap(spent: string, cap: string): string
  picturesMissing: string
  /** A picture of the set is gone from the folder when it is rendered for the listing or ad. */
  pictureGone: string
  apiKeyMissing: string
  refused: string
  noUsableAnswer(stopReason: string): string
  pictureUnreadable(fileName: string): string
  heicUnsupported(fileName: string): string
  /** The title picture the AI composed (Id 24). */
  heroLabel: string
  /** Why a picture was left out of the set; `n` counts from 1 as the page shows the set. */
  sameAsPicture(n: number): string
  sameAsAnother: string
}

export const MESSAGES: Record<Lang, Messages> = {
  de: {
    costCap: (spent, cap) => `Kostenlimit erreicht: ${spent} von ${cap} für diesen Artikel.`,
    picturesMissing: 'Bilder fehlen oder sind nicht mehr im Ordner.',
    pictureGone: 'Ein Bild ist nicht mehr im Ordner.',
    apiKeyMissing: 'Anthropic API-Schlüssel fehlt (Einstellungen > Schlüssel).',
    refused: 'Die KI hat die Anfrage abgelehnt.',
    noUsableAnswer: (stopReason) => `Keine verwertbare Antwort (stop_reason ${stopReason}).`,
    pictureUnreadable: (fileName) => `Bild nicht lesbar: ${fileName}`,
    heicUnsupported: (fileName) =>
      `HEIC kann auf dieser Plattform nicht konvertiert werden: ${fileName}`,
    heroLabel: 'Titelbild',
    sameAsPicture: (n) => `Zeigt fast dasselbe wie Bild ${n}`,
    sameAsAnother: 'Zeigt fast dasselbe wie ein anderes Bild'
  },
  nb: {
    costCap: (spent, cap) => `Kostnadsgrensen er nådd: ${spent} av ${cap} for denne varen.`,
    picturesMissing: 'Bilder mangler eller ligger ikke lenger i mappen.',
    pictureGone: 'Et bilde ligger ikke lenger i mappen.',
    apiKeyMissing: 'Anthropic API-nøkkel mangler (Einstellungen > Schlüssel).',
    refused: 'KI-en avviste forespørselen.',
    noUsableAnswer: (stopReason) => `Ikke noe brukbart svar (stop_reason ${stopReason}).`,
    pictureUnreadable: (fileName) => `Bildet kan ikke leses: ${fileName}`,
    heicUnsupported: (fileName) => `HEIC kan ikke konverteres på denne plattformen: ${fileName}`,
    heroLabel: 'Forsidebilde',
    sameAsPicture: (n) => `Viser nesten det samme som bilde ${n}`,
    sameAsAnother: 'Viser nesten det samme som et annet bilde'
  }
}
