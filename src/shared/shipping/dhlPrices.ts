/**
 * Domestic shipping tiers (Id 8), online franking prices, cheapest first. Plain configuration:
 * update when Deutsche Post / DHL change prices (usually in January).
 *
 * Two kinds (Id 8): "cheap" = no tracking, no insurance (Warensendung, Päckchen), offered
 * first when it fits; "insured" = DHL Paket with tracking and liability up to 500 EUR. A Paket
 * is listed with the carrier-neutral code (EBAY_PARCEL_SERVICE), never its own (Id 8).
 *
 * Sources, checked 2026-10-28: porto-rechner24.de and paketda.de (DHL Paket/Päckchen),
 * monsterdealz.de and kartonplus.de (Warensendung 2,70 EUR bis 1 kg, 3,55 EUR bis 2 kg,
 * 35,3 x 25 x 5 cm). Verify on deutschepost.de before the first real listing. The prices are
 * valid from 2026-01-01.
 */
export type TierKind = 'cheap' | 'insured'

export type Carrier = 'DHL' | 'Hermes'

/** One shipping product of a carrier with its limits and price. */
export interface ShippingTier {
  id: string
  name: string
  carrier: Carrier
  kind: TierKind
  /**
   * eBay shipping service code for ebay.de (GeteBayDetails ShippingServiceDetails). Only the
   * low-cost tiers are listed with it; a Paket goes out as EBAY_PARCEL_SERVICE (Id 8).
   */
  ebayService: string
  /** Padded envelope (Warensendung) or a box: decides the padding added to the item. */
  packaging: 'envelope' | 'box'
  maxKg: number
  /** Maximum [length, width, height] in cm, longest first. */
  maxCm: [number, number, number]
  /** Hermes measures a parcel by its longest plus its shortest side; absent for DHL. */
  maxLongPlusShortCm?: number
  priceEur: number
}

export const DHL_TIERS: ShippingTier[] = [
  {
    id: 'warensendung-1',
    name: 'Warensendung bis 1 kg',
    carrier: 'DHL',
    kind: 'cheap',
    ebayService: 'DE_DPBuecherWarensendung',
    packaging: 'envelope',
    maxKg: 1,
    maxCm: [35.3, 25, 5],
    priceEur: 2.7
  },
  {
    id: 'warensendung-2',
    name: 'Warensendung bis 2 kg',
    carrier: 'DHL',
    kind: 'cheap',
    ebayService: 'DE_DPBuecherWarensendung',
    packaging: 'envelope',
    maxKg: 2,
    maxCm: [35.3, 25, 5],
    priceEur: 3.55
  },
  {
    id: 'paeckchen-s',
    name: 'DHL Päckchen S',
    carrier: 'DHL',
    kind: 'cheap',
    ebayService: 'DE_DHLPackchen',
    packaging: 'box',
    maxKg: 2,
    maxCm: [35, 25, 10],
    priceEur: 4.19
  },
  {
    id: 'paeckchen-m',
    name: 'DHL Päckchen M',
    carrier: 'DHL',
    kind: 'cheap',
    ebayService: 'DE_DHLPackchen',
    packaging: 'box',
    maxKg: 2,
    maxCm: [60, 30, 15],
    priceEur: 5.19
  },
  {
    id: 'paket-2',
    name: 'DHL Paket 2 kg',
    carrier: 'DHL',
    kind: 'insured',
    ebayService: 'DE_DHLPaket',
    packaging: 'box',
    maxKg: 2,
    maxCm: [60, 30, 15],
    priceEur: 6.19
  },
  {
    id: 'paket-5',
    name: 'DHL Paket 5 kg',
    carrier: 'DHL',
    kind: 'insured',
    ebayService: 'DE_DHLPaket',
    packaging: 'box',
    maxKg: 5,
    maxCm: [120, 60, 60],
    priceEur: 7.69
  },
  {
    id: 'paket-10',
    name: 'DHL Paket 10 kg',
    carrier: 'DHL',
    kind: 'insured',
    ebayService: 'DE_DHLPaket',
    packaging: 'box',
    maxKg: 10,
    maxCm: [120, 60, 60],
    priceEur: 10.49
  },
  {
    id: 'paket-20',
    name: 'DHL Paket 20 kg',
    carrier: 'DHL',
    kind: 'insured',
    ebayService: 'DE_DHLPaket',
    packaging: 'box',
    maxKg: 20,
    maxCm: [120, 60, 60],
    priceEur: 18.99
  },
  {
    id: 'paket-31',
    name: 'DHL Paket 31,5 kg',
    carrier: 'DHL',
    kind: 'insured',
    ebayService: 'DE_DHLPaket',
    packaging: 'box',
    maxKg: 31.5,
    maxCm: [120, 60, 60],
    priceEur: 23.99
  }
]

/** Pickup is always offered (Id 8). */
export const EBAY_PICKUP_SERVICE = 'DE_Pickup'

/**
 * Carrier-neutral parcel ("Paketversand" on ebay.de, Id 8): the one parcel option of a listing;
 * I pick DHL or Hermes after the sale. Sell Metadata API, 2026-12-17: no carrier, no
 * package limits, flat cost.
 */
export const EBAY_PARCEL_SERVICE = 'DE_Paket'
