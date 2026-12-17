import type { ShippingTier } from './dhlPrices'

/**
 * Hermes tiers for private customers within Germany (Id 8): online label, handed in at a
 * PaketShop, delivered to the buyer's door. Hermes sorts parcels by their longest plus shortest
 * side, not by weight: up to 25 kg costs the same, which is what makes it attractive for heavy
 * things where DHL charges by the kilo.
 *
 * Source, checked 2026-11-29: myhermes.de/preise/paeckchen-paket (price list valid from
 * 2026-03-02). Päckchen: tracking, liability 50 EUR; Pakete: tracking, liability 500 EUR.
 * eBay service codes from GeteBayDetails on ebay.de, each accepted by VerifyAddItem the same
 * day. Only the Päckchen is listed with its own code; a Paket goes out as the carrier-neutral
 * "Paketversand" (Id 8, `listingShipping`). Left out: XXL (33,99 EUR, extra rule for the third side) and the bulky-goods surcharge.
 */

const hermes = (
  id: string,
  name: string,
  kind: ShippingTier['kind'],
  ebayService: string,
  maxLongPlusShortCm: number,
  maxKg: number,
  priceEur: number
): ShippingTier => ({
  id,
  name,
  carrier: 'Hermes',
  kind,
  ebayService,
  packaging: 'box',
  maxKg,
  // no limit per side beyond the sum of longest and shortest
  maxCm: [maxLongPlusShortCm, maxLongPlusShortCm, maxLongPlusShortCm],
  maxLongPlusShortCm,
  priceEur
})

export const HERMES_TIERS: ShippingTier[] = [
  hermes('hermes-paeckchen', 'Hermes Päckchen', 'cheap', 'DE_HermesPackchen', 37, 25, 5.19),
  hermes('hermes-s', 'Hermes S-Paket', 'insured', 'DE_HERMES_PAKET_NAT_SMALL', 50, 25, 5.79),
  hermes('hermes-m', 'Hermes M-Paket', 'insured', 'DE_HERMES_PAKET_NAT_MEDIUM', 80, 25, 6.99),
  hermes('hermes-l', 'Hermes L-Paket', 'insured', 'DE_HERMES_PAKET_NAT_LARGE', 120, 25, 10.99),
  hermes('hermes-xl', 'Hermes XL-Paket', 'insured', 'DE_HermesPaket', 150, 31.5, 28.99)
]
