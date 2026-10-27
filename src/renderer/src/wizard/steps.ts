export const STEPS = [
  { key: 'pictures', label: 'Bilder' },
  { key: 'item', label: 'Artikel' },
  { key: 'condition', label: 'Zustand' },
  { key: 'price', label: 'Preis & Versand' },
  { key: 'summary', label: 'Zusammenfassung' }
] as const

export type StepKey = (typeof STEPS)[number]['key']
