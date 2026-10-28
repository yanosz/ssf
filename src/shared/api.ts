import type { AppConfig, Offer, Picture } from './types'

/** API the preload script exposes to the renderer as window.api. */
export interface Api {
  getConfig(): Promise<AppConfig>
  /** Opens a native folder dialog; returns the (possibly unchanged) config. */
  choosePictureFolder(): Promise<AppConfig>
  listPictures(): Promise<Picture[]>
  /** JPEG thumbnail as data URL, or null if the file cannot be decoded. */
  getThumbnail(pictureId: string): Promise<string | null>
  onPicturesChanged(listener: (pictures: Picture[]) => void): () => void
  listOffers(): Promise<Offer[]>
  createOffer(): Promise<Offer>
  saveOffer(offer: Offer): Promise<Offer>
  deleteOffer(offerId: string): Promise<void>
  /** Runs one AI identification round and returns the updated, saved offer (Id 5, Id 19). */
  draftOffer(offerId: string, feedback: string | null): Promise<Offer>
}

export const IPC = {
  getConfig: 'config:get',
  choosePictureFolder: 'config:choose-picture-folder',
  listPictures: 'pictures:list',
  getThumbnail: 'pictures:thumbnail',
  picturesChanged: 'pictures:changed',
  listOffers: 'offers:list',
  createOffer: 'offers:create',
  saveOffer: 'offers:save',
  deleteOffer: 'offers:delete',
  draftOffer: 'offers:draft'
} as const
