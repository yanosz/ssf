export const STEPS = [
  { key: 'pictures', label: 'Bilder' },
  { key: 'item', label: 'Artikel' },
  { key: 'details', label: 'Kategorie & Merkmale' },
  { key: 'condition', label: 'Zustand' },
  { key: 'price', label: 'Preis' },
  { key: 'shipping', label: 'Versand' },
  { key: 'summary', label: 'Zusammenfassung' }
] as const

export type StepKey = (typeof STEPS)[number]['key']
