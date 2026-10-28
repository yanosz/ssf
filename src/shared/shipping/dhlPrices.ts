/**
 * DHL Paket Germany, domestic, online franking prices (Id 8). Plain configuration: update the
 * numbers when DHL changes prices (usually in January). Dimensions are the maximum
 * length x width x height in cm; tiers are ordered cheapest first.
 *
 * Source: porto-rechner24.de and paketda.de DHL price tables, status October 2026.
 * Checked 2026-10-28.
 */
export interface DhlTier {
  id: string
  name: string
  maxKg: number
  /** Maximum [length, width, height] in cm, longest first. */
  maxCm: [number, number, number]
  priceEur: number
}

export const DHL_PRICES_VALID_FROM = '2026-01-01'

export const DHL_TIERS: DhlTier[] = [
  { id: 'paeckchen-s', name: 'DHL Päckchen S', maxKg: 2, maxCm: [35, 25, 10], priceEur: 4.19 },
  { id: 'paeckchen-m', name: 'DHL Päckchen M', maxKg: 2, maxCm: [60, 30, 15], priceEur: 5.19 },
  { id: 'paket-2', name: 'DHL Paket 2 kg', maxKg: 2, maxCm: [60, 30, 15], priceEur: 6.19 },
  { id: 'paket-5', name: 'DHL Paket 5 kg', maxKg: 5, maxCm: [120, 60, 60], priceEur: 7.69 },
  { id: 'paket-10', name: 'DHL Paket 10 kg', maxKg: 10, maxCm: [120, 60, 60], priceEur: 10.49 },
  { id: 'paket-20', name: 'DHL Paket 20 kg', maxKg: 20, maxCm: [120, 60, 60], priceEur: 18.99 },
  { id: 'paket-31', name: 'DHL Paket 31,5 kg', maxKg: 31.5, maxCm: [120, 60, 60], priceEur: 23.99 }
]
