/** A euro amount the German way, e.g. "4,95 €". */
export function eur(value: number): string {
  return `${value.toFixed(2).replace('.', ',')} €`
}

/** A day the German way, e.g. "Mi., 2. Dezember". */
export function formatDay(date: Date): string {
  return date.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' })
}

/** Day and time in one short piece for a table, e.g. "03.12.26, 23:01". */
export function shortDateTime(iso: string): string {
  return new Date(iso).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}
