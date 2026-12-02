/** A euro amount the German way, e.g. "4,95 €". */
export function eur(value: number): string {
  return `${value.toFixed(2).replace('.', ',')} €`
}

/** A day the German way, e.g. "Mi., 2. Dezember". */
export function formatDay(date: Date): string {
  return date.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' })
}
