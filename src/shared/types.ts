import type { AiModelId, AiProvider } from './ai/models'
import type { DraftRound } from './ai/draft'
import type { EbayPicture } from './pictureVariant'

/** A picture file in the watched folder. Keyed by a hash of its absolute path. */
export interface Picture {
  id: string
  path: string
  fileName: string
  /** File modification time, ISO 8601. Changes when the file does, so it keys the caches. */
  modifiedAt: string
  /**
   * When the picture was taken (from its metadata), ISO 8601; the file modification time where
   * the picture carries no date. iCloud Photos stamps every file with its download time, so the
   * file dates alone say nothing about a picture's age (Id 4).
   */
  takenAt: string
  sizeBytes: number
}

/** How far a picture has to be turned clockwise to stand upright, in degrees. */
export type Rotation = 0 | 90 | 180 | 270

/**
 * The set of pictures for eBay that the AI proposed in the Zusammenfassung (Id 24): one coherent
 * set made from all selected pictures, not picture by picture.
 */
export interface EbaySet {
  /** Ids of the selected pictures (sorted) the proposal was made for; another selection makes it stale. */
  basedOn: string[]
  /** The proposed pictures in eBay order, title picture first. I can remove entries. */
  pictures: EbayPicture[]
  /** Pictures the AI left out and why; I can take them back in. */
  leftOut: { picture: EbayPicture; reason: string }[]
  /** false: I chose my original pictures instead of the proposal. */
  use: boolean
}

/** An ebay.de leaf category. */
export interface EbayCategory {
  id: string
  /** Full path, e.g. "Heimwerker > Werkzeuge > Elektrowerkzeuge > Akkuschrauber". */
  path: string
}

/**
 * An item specific ebay.de defines for a category (Taxonomy API get_item_aspects_for_category,
 * Id 5). Only specifics with exactly these names count; eBay refuses a listing without the
 * required ones.
 */
export interface CategoryAspect {
  name: string
  required: boolean
  recommended: boolean
  /** Only the listed values are accepted; otherwise they are examples and free text is fine. */
  selectionOnly: boolean
  /** Several values are allowed. */
  multi: boolean
  values: string[]
}

/** An item condition eBay allows in a category, e.g. 3000 "Gebraucht". */
export interface ConditionOption {
  id: string
  name: string
}

/** A comparable active listing on ebay.de (Browse API), for the price step (Id 7). */
export interface Comp {
  title: string
  /** The item price, without shipping. */
  priceEur: number
  /** The cheapest shipping eBay names for the listing; absent when it names none (pickup only). */
  shippingEur?: number
  url: string
  condition: string | null
}

/**
 * Result of looking for a product barcode on the selected pictures (Id 31): read locally, then
 * looked up on eBay.
 */
export interface BarcodeCheck {
  /** Ids of the selected pictures (sorted, joined) that were checked; another selection is checked again. */
  checkedFor: string
  /** The product number (EAN/UPC), null if no picture carries a readable one. */
  ean: string | null
  /** The picture it was read from. */
  pictureId: string | null
  /** Active ebay.de listings that mention this number. */
  matches: Comp[]
  /**
   * Further product numbers on the pictures. With any, the offer is a bundle of several
   * products and none of the numbers stands for all of it.
   */
  more?: { ean: string; pictureId: string; matches: Comp[] }[]
}

/** The AI's price proposal (Id 7): market value and a start price that sells fast. */
export interface PriceProposal {
  marketValueEur: number
  /** The least I should accept: auction start price, or smallest Preisvorschlag (Id 34). */
  startPriceEur: number
  /** Sofort-Kaufen price, about market value; at least 30 % above the start price. */
  buyNowPriceEur: number
  reasoning: string
  /** Whether offering DHL shipping makes sense at the estimated shipping cost. */
  shippingWorthIt: boolean
  createdAt: string
}

/**
 * The AI's editorial review of the listing text (Id 36): a proposal for the description and the
 * bullet points, a short note on what changed, and remarks that do not belong in the text
 * (missing facts, doubts, questions, suggestions). Shown for my confirmation, never stored.
 */
export interface TextReview {
  description: string
  bullets: string[]
  note: string
  /** Never part of the listing; may be empty. */
  comments: string[]
}

/** The text as it stands in the Artikel fields right now, including unsaved edits. */
export type ListingText = Pick<Offer, 'title' | 'description' | 'bullets'>

export interface TextReviewResult {
  review: TextReview
  /** The model that answered and what the call cost at its prices (Id 23, Id 33). */
  model: AiModelId
  cost: AiCostByProvider
}

export const DURATIONS = [1, 3, 5, 7, 10] as const
export type DurationDays = (typeof DURATIONS)[number]

/**
 * How a thing is sold (Id 34): as an auction (start price, optional Sofort-Kaufen, a duration),
 * or at a fixed price that takes Preisvorschläge and runs until sold.
 */
export type ListingFormat = 'auction' | 'fixedPrice'

/** eBay side of an offer (Id 9). */
interface EbayListing {
  itemId: string | null
  url: string | null
  /** ISO timestamp of the scheduled start while status is "scheduled". */
  scheduledFor: string | null
  liveSince: string | null
  /** eBay-hosted picture URLs from the upload, reused for "Jetzt online stellen". */
  pictureUrls: string[]
  /**
   * What was last sent to eBay (AddItem, ReviseItem): the offer is compared with it to show what
   * is only in the app so far (Id 9). Absent in offers listed before this was kept.
   */
  sent?: SentListing | null
}

/**
 * The listing as it was last sent to eBay, in the parts ReviseItem sends
 * (src/shared/ebay/revise.ts). Prices as the offer keeps them (Id 34).
 */
export interface SentListing {
  sentAt: string
  title: string
  /** The composed description (Id 6). */
  description: string
  categoryId: string | null
  conditionId: string | null
  conditionText: string
  format: ListingFormat
  startPriceEur: number | null
  buyNowPriceEur: number | null
  /** Auction only. */
  durationDays: number | null
  shipping: { service: string; costEur: number }[]
  /** The post-office day the handling time was counted to (Id 26). */
  shipByDate: string | null
  aspects: { name: string; value: string }[]
  /** The pictures as `ebayPictures` listed them, as JSON; null = not known. */
  pictures: string | null
}

export interface EbayAuthStatus {
  env: 'sandbox' | 'production'
  loggedIn: boolean
  refreshExpiresAt: string | null
}

/** Which API keys are set and where they come from (Id 15). */
export type SecretsStatus = Record<
  | 'ANTHROPIC_API_KEY'
  | 'OPENAI_API_KEY'
  | 'EBAY_ENV'
  | 'EBAY_SANDBOX_CLIENT_ID'
  | 'EBAY_SANDBOX_CLIENT_SECRET'
  | 'EBAY_SANDBOX_RUNAME'
  | 'EBAY_PROD_CLIENT_ID'
  | 'EBAY_PROD_CLIENT_SECRET'
  | 'EBAY_PROD_RUNAME',
  'env' | 'stored' | 'missing'
>

/**
 * Where the offer stands on eBay (Id 9). "deleted": eBay no longer has the listing (removed by
 * hand on ebay.de); it can be created again like an ended one.
 */
export type OfferStatus =
  'draft' | 'scheduled' | 'live' | 'sold' | 'ended' | 'discarded' | 'deleted'

/**
 * Where an offer is sold (Id 39), chosen with "Neues Angebot": it decides the wizard's steps,
 * the language of its wizard (src/shared/lang.ts) and the view of the offer list it shows in.
 */
export type Platform = 'ebay' | 'kleinanzeigen' | 'finn'

/** How a finn.no offer is handed over (Id 40): pickup only, or pickup and FINN's "Fiks ferdig". */
export type FinnHandover = 'pickup' | 'fiksFerdig'

/** FINN's package sizes for Fiks ferdig (Id 40, src/shared/finn.ts). */
export type FinnPackageSize = 'liten' | 'litenPluss' | 'medium' | 'stor' | 'ekstraStor'

/**
 * The AI's estimate for finn.no (Id 40): what the thing sells for used in Norway, without comps,
 * and which of FINN's package sizes it fits packed. The AI judges the package (a hoodie folds).
 */
export interface NokPriceProposal {
  /** Whole NOK. */
  marketValueNok: number
  /** null = it fits none of them: pickup only. */
  packageSize: FinnPackageSize | null
  reasoning: string
  createdAt: string
}

/** One offer = one wizard run. Grows with each wizard step. */
export interface Offer {
  id: string
  /** Offers from before the views are eBay offers. */
  platform: Platform
  /**
   * Where the offer stands on eBay; a Kleinanzeigen or finn.no offer stays "draft" (see
   * `kleinanzeigen`, `finn`).
   */
  status: OfferStatus
  createdAt: string
  updatedAt: string
  /** Selected pictures in display order (hero picture first). */
  pictureIds: string[]
  /** What the barcode check of the selected pictures found (Id 31); absent until it ran. */
  barcodeCheck?: BarcodeCheck | null
  /** The AI's proposal for the eBay pictures; absent until the Zusammenfassung asked for one. */
  ebaySet?: EbaySet | null
  /** Editable item fields; filled from the AI draft, then edited by me. */
  identification: string
  title: string
  bullets: string[]
  description: string
  categoryPath: string
  aspects: { name: string; value: string }[]
  /**
   * Names of the item specifics eBay requires in the category with this id (Id 5); a list for
   * another category is stale. Absent in offers from before this check.
   */
  requiredAspects?: { categoryId: string; names: string[] } | null
  dimensionsCm: { length: number; width: number; height: number } | null
  weightKg: number | null
  /** Every AI round so far (Id 19); the last one produced the current fields. */
  drafts: DraftRound[]
  /** Wizard page I was on last time, so the wizard resumes there (Id 3). */
  lastStep: string
  /** ebay.de category; proposed by the AI among eBay's suggestions unless I picked one myself. */
  ebayCategory: EbayCategory | null
  ebayCategoryPickedByMe: boolean
  /**
   * Number of draft rounds when the category and specifics were last chosen (Id 35); a later
   * round makes them outdated. Absent until then, and in offers from before this mark.
   */
  detailsForRound?: number
  /**
   * eBay condition id (e.g. "3000"); the allowed values depend on the category (Id 6). A finn.no
   * offer holds the value of FINN's own "Tilstand" select instead ("1" to "5", Id 40).
   */
  conditionId: string | null
  /** Price & shipping (Ids 7, 8). */
  comps: Comp[]
  /** The words the comps were searched with: the beginning of the title that found enough. */
  compsQuery: string
  priceProposal: PriceProposal | null
  /** Auction, or fixed price with Preisvorschlag (Id 34). */
  format: ListingFormat
  /**
   * The least I accept (Id 7). Auction: the start price. Fixed price: the smallest
   * Preisvorschlag, lower ones are declined by eBay itself; null there = I answer every one.
   */
  startPriceEur: number | null
  /**
   * The price to buy at once. Auction: Sofort-Kaufen, null = without. Fixed price: the price of
   * the listing.
   */
  buyNowPriceEur: number | null
  /** Auction only; a fixed-price listing runs until it is sold or I end it. */
  durationDays: DurationDays
  /** The day I plan to hand the parcel to DHL (ISO date); drives eBay's handling time (Id 26). */
  shipByDate: string | null
  /**
   * Shipping slots besides pickup (Id 8): the low-cost one, a DHL Paket and a Hermes Paket. The
   * buyer does not choose the carrier: the parcels are listed as one "Paketversand"
   * (`listingShipping`). null = automatic (cheapest fitting tier), a tier id = my choice,
   * 'none' = not offered. The Hermes field is absent in offers from before Hermes.
   */
  shippingCheapTierId: string | null
  shippingInsuredTierId: string | null
  shippingHermesTierId?: string | null
  ebay: EbayListing
  /** The ad on Kleinanzeigen (Id 32), once I published the form the app filled. */
  kleinanzeigen?: { adId: string; publishedAt: string } | null
  /** finn.no (Id 40): the price in whole NOK; null = I type it into FINN's form (allowed there). */
  priceNok: number | null
  /** The AI's estimate for finn.no (Id 40); null until the Pris step asked for it. */
  priceProposalNok: NokPriceProposal | null
  /** finn.no: pickup only or Fiks ferdig (Id 40); a new offer gets the last one I chose. */
  finnHandover: FinnHandover
  /** finn.no with Fiks ferdig: null = the size the AI proposed, a value = my choice (Id 40). */
  finnPackageSize: FinnPackageSize | null
  /**
   * The ad on FINN (Id 40). It exists as a draft there from the first "Legg ut på finn.no …" and
   * keeps its FINN-kode; every later fill opens the same ad. `publishedAt` stays null until the
   * app can tell that the ad is online (open in Id 40).
   */
  finn?: { finnkode: string; openedAt: string; publishedAt: string | null } | null
  /** Accumulated AI spend for this offer in USD, capped by AI_COST_CAP_USD (Id 23). */
  aiCostUsd: number
  /**
   * The same spend per provider (Id 23); always adds up to aiCostUsd. An offer from before
   * OpenAI (2026-12-12) gets its whole aiCostUsd as Anthropic's when it is read.
   */
  aiCostByProvider: AiCostByProvider
  conditionText: string
}

/** What Einstellungen shows about the picture folder: suggestion, result of the last scan. */
export interface PictureFolderStatus {
  /** `originals` folder of the macOS Photos library (iCloud Photos), null if there is none. */
  photosLibrary: string | null
  pictureCount: number
  /** Why the last scan failed, in plain German; null if it worked. */
  error: string | null
}

export interface AppConfig {
  /** Folder the app watches for new pictures. null until configured. */
  pictureFolder: string | null
  /** Auction duration of the last offer, preselected for the next one (Id 7). */
  lastDurationDays: DurationDays
  /** Format of the last offer, preselected for the next one (Id 34). */
  lastFormat: ListingFormat
  /** Handing over of the last finn.no offer, preselected for the next one (Id 40). */
  lastFinnHandover: FinnHandover
  /** Ship-by date of the last offer (ISO date), preselected while it is still in the future (Id 26). */
  lastShipByDate: string | null
  /** My location for the listing (Item.Location / PostalCode). */
  seller: { postalCode: string; city: string }
  /** Last window size and position, restored on start. */
  windowBounds: { x: number; y: number; width: number; height: number } | null
  /**
   * Secret part of the phone upload URL (Id 29), 128 bit, generated on first start and kept, so
   * the bookmark on the phone keeps working. Never shown except inside that URL.
   */
  phoneUploadToken: string | null
  /** The model of every AI task, chosen in Einstellungen (Ids 33, 37). */
  aiModel: AiModelId
  /** What all AI calls cost so far per provider (Id 23); null until the first call is counted. */
  aiCostTotals: AiCostTotals | null
}

/** AI cost in USD at list prices, per provider of the model that answered (Id 23). */
export type AiCostByProvider = Record<AiProvider, number>

/**
 * The running AI cost per provider in USD at list prices, to compare with each provider's
 * billing (Id 23). `since` is when the first call was counted (ISO time); there is no reset.
 */
export type AiCostTotals = AiCostByProvider & { since: string }

/** What "Handy verbinden" shows (Id 29). */
export interface PhoneUploadInfo {
  /** URL the phone opens; null when the Mac has no network address at all. */
  url: string | null
  /** Why the phone cannot connect right now, in plain German; null if all is well. */
  error: string | null
}
