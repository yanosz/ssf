import type { DraftRound } from './ai/draft'
import type { CropBox } from './pictureVariant'
import type { PictureTone } from './pictureTone'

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

/** Per selected picture: whether it is optimised for eBay, plus what the AI found (Id 24). */
export interface PictureVariant {
  /**
   * The eBay variant (turned, cut to the article) is used instead of the original. On by default
   * once the AI looked at the picture; "Optimieren" on the picture switches it.
   */
  enabled: boolean
  /** Article bounds proposed by the AI; null until a round ran or if the article fills the picture. */
  crop: CropBox | null
  /** Id of the better picture showing the same thing; null otherwise. */
  duplicateOf: string | null
  /** Turn the AI asks for so the article stands upright (phone held flat); absent means none. */
  rotate?: Rotation
  /** The AI's judgement of light and colour cast; absent means nothing to correct. */
  tone?: PictureTone
}

/** A close-up the AI proposes to cut out of a selected picture as a picture of its own (Id 24). */
export interface PictureDetail {
  pictureId: string
  crop: CropBox
  /** What it shows, one to three words, e.g. "Typenschild". */
  label: string
  /** The title picture the AI composed: goes first instead of last. */
  hero?: boolean
}

/** An ebay.de leaf category. */
export interface EbayCategory {
  id: string
  /** Full path, e.g. "Heimwerker > Werkzeuge > Elektrowerkzeuge > Akkuschrauber". */
  path: string
}

/** An item condition eBay allows in a category, e.g. 3000 "Gebraucht". */
export interface ConditionOption {
  id: string
  name: string
}

/** A comparable active listing on ebay.de (Browse API), for the price step (Id 7). */
export interface Comp {
  title: string
  priceEur: number
  url: string
  condition: string | null
}

/** The AI's price proposal (Id 7): market value and a start price that sells fast. */
export interface PriceProposal {
  marketValueEur: number
  startPriceEur: number
  /** Sofort-Kaufen price; eBay requires at least 30 % above the start price. */
  buyNowPriceEur: number
  reasoning: string
  /** Whether offering DHL shipping makes sense at the estimated shipping cost. */
  shippingWorthIt: boolean
  createdAt: string
}

export const DURATIONS = [1, 3, 5, 7, 10] as const
export type DurationDays = (typeof DURATIONS)[number]

/** eBay side of an offer (Id 9). */
export interface EbayListing {
  itemId: string | null
  url: string | null
  /** ISO timestamp of the scheduled start while status is "scheduled". */
  scheduledFor: string | null
  liveSince: string | null
  /** eBay-hosted picture URLs from the upload, reused for "Jetzt online stellen". */
  pictureUrls: string[]
}

export interface EbayAuthStatus {
  env: 'sandbox' | 'production'
  loggedIn: boolean
  refreshExpiresAt: string | null
}

/** Result of the one-time account setup (Id 10), stored in the config. */
export interface EbaySetup {
  env: 'sandbox' | 'production'
  paymentPolicyId: string
  returnPolicyId: string
}

/** Which API keys are set and where they come from (Id 15). */
export type SecretsStatus = Record<
  | 'ANTHROPIC_API_KEY'
  | 'EBAY_ENV'
  | 'EBAY_SANDBOX_CLIENT_ID'
  | 'EBAY_SANDBOX_CLIENT_SECRET'
  | 'EBAY_SANDBOX_RUNAME'
  | 'EBAY_PROD_CLIENT_ID'
  | 'EBAY_PROD_CLIENT_SECRET'
  | 'EBAY_PROD_RUNAME',
  'env' | 'stored' | 'missing'
>

export type OfferStatus = 'draft' | 'scheduled' | 'live' | 'sold' | 'ended' | 'discarded'

/** One offer = one wizard run. Grows with each wizard step. */
export interface Offer {
  id: string
  status: OfferStatus
  createdAt: string
  updatedAt: string
  /** Selected pictures in display order (hero picture first). */
  pictureIds: string[]
  /** Which pictures get an eBay variant, with the AI's crop and duplicate hints (Id 24). */
  pictureVariants: Record<string, PictureVariant>
  /** Close-ups cut out of selected pictures, appended after them on eBay; absent in old offers. */
  pictureDetails?: PictureDetail[]
  /** Editable item fields; filled from the AI draft, then edited by me. */
  identification: string
  title: string
  bullets: string[]
  description: string
  categoryPath: string
  aspects: { name: string; value: string }[]
  dimensionsCm: { length: number; width: number; height: number } | null
  weightKg: number | null
  /** Every AI round so far (Id 19); the last one produced the current fields. */
  drafts: DraftRound[]
  /** Wizard page I was on last time, so the wizard resumes there (Id 3). */
  lastStep: string
  /** ebay.de category; set from eBay's suggestions after a round unless I picked one myself. */
  ebayCategory: EbayCategory | null
  ebayCategoryPickedByMe: boolean
  /** eBay condition id (e.g. "3000"); the allowed values depend on the category (Id 6). */
  conditionId: string | null
  /** Price & shipping (Ids 7, 8). */
  comps: Comp[]
  priceProposal: PriceProposal | null
  startPriceEur: number | null
  /** Sofort-Kaufen (Id 7); null = auction without it. */
  buyNowPriceEur: number | null
  durationDays: DurationDays
  /** The day I plan to hand the parcel to DHL (ISO date); drives eBay's handling time (Id 26). */
  shipByDate: string | null
  /**
   * Shipping options besides pickup (Id 8): the cheap uninsured one and the insured DHL Paket.
   * null = automatic (cheapest fitting tier), a tier id = my choice, 'none' = not offered.
   */
  shippingCheapTierId: string | null
  shippingInsuredTierId: string | null
  ebay: EbayListing
  /** Accumulated AI spend for this offer in USD, capped by AI_COST_CAP_USD (Id 23). */
  aiCostUsd: number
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
  /** Ship-by date of the last offer (ISO date), preselected while it is still in the future (Id 26). */
  lastShipByDate: string | null
  /** Self-hosted LanguageTool server for spellchecking (Id 27); null = system spellchecker. */
  languageToolUrl: string | null
  /** My location for the listing (Item.Location / PostalCode). */
  seller: { postalCode: string; city: string }
  ebaySetup: EbaySetup | null
  /** Last window size and position, restored on start. */
  windowBounds: { x: number; y: number; width: number; height: number } | null
  /**
   * Secret part of the phone upload URL (Id 29), 128 bit, generated on first start and kept, so
   * the bookmark on the phone keeps working. Never shown except inside that URL.
   */
  phoneUploadToken: string | null
}

/** What "Handy verbinden" shows (Id 29). */
export interface PhoneUploadInfo {
  /** URL the phone opens; null when the Mac has no network address at all. */
  url: string | null
  /** Why the phone cannot connect right now, in plain German; null if all is well. */
  error: string | null
}
