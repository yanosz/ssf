import type { DraftRound } from './ai/draft'

/** A picture file in the watched folder. Keyed by a hash of its absolute path. */
export interface Picture {
  id: string
  path: string
  fileName: string
  /** File modification time, ISO 8601. Best available proxy for "taken at". */
  modifiedAt: string
  sizeBytes: number
}

export type OfferStatus = 'draft' | 'scheduled' | 'live' | 'sold' | 'ended' | 'discarded'

/** One offer = one wizard run. Grows with each wizard step. */
export interface Offer {
  id: string
  status: OfferStatus
  createdAt: string
  updatedAt: string
  /** Selected pictures in display order (hero picture first). */
  pictureIds: string[]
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
  /** Accumulated AI spend for this offer in USD, capped by AI_COST_CAP_USD (Id 23). */
  aiCostUsd: number
  conditionText: string
}

export interface AppConfig {
  /** Folder the app watches for new pictures. null until configured. */
  pictureFolder: string | null
}
