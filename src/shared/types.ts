/** A picture file in the watched folder. Keyed by a hash of its absolute path. */
export interface Picture {
  id: string
  path: string
  fileName: string
  /** File modification time, ISO 8601. Best available proxy for "taken at". */
  modifiedAt: string
  sizeBytes: number
}

export type OfferStatus = 'draft' | 'published' | 'sold' | 'ended'

/** One offer = one wizard run. Grows with each wizard step. */
export interface Offer {
  id: string
  status: OfferStatus
  createdAt: string
  updatedAt: string
  /** Selected pictures in display order (hero picture first). */
  pictureIds: string[]
  title: string
  description: string
  conditionText: string
}

export interface AppConfig {
  /** Folder the app watches for new pictures. null until configured. */
  pictureFolder: string | null
}
