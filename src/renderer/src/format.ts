/** A euro amount the German way, e.g. "4,95 €". */
export function eur(value: number): string {
  return `${value.toFixed(2).replace('.', ',')} €`
}

/**
 * The message of an error from the main process without Electron's English wrapping
 * ("Error invoking remote method '…': Error: "), so only the plain sentence shows.
 */
export function errorText(e: unknown): string {
  const message = e instanceof Error ? e.message : String(e)
  return message.replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, '')
}

/** Whole kroner the Norwegian way, e.g. "1 200 kr" (finn.no, Id 40). */
export function kr(value: number): string {
  return `${Math.round(value).toLocaleString('nb-NO')} kr`
}

/** A day, e.g. "Mi., 2. Dezember"; in Norwegian with the locale "nb-NO". */
export function formatDay(date: Date, locale = 'de-DE'): string {
  return date.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'long' })
}

/** A day in one short piece for a table, e.g. "Mi., 23.12.". */
export function shortDay(date: Date): string {
  return date.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })
}

/** Day and time in one short piece for a table, e.g. "03.12.26, 23:01". */
export function shortDateTime(iso: string, locale = 'de-DE'): string {
  return new Date(iso).toLocaleString(locale, {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}
