import type { DetailsOutcome, DraftOutcome, PicturesOutcome, PriceOutcome } from './ai/outcomes'
import type { ReviseResult } from './ebay/revise'
import type { HandlingChange, HandlingTimesRead } from './handlingUpdate'
import type { Lang } from './lang'
import type { EbayPicture } from './pictureVariant'
import type { StatusRefresh } from './statusRefresh'
import type {
  AppConfig,
  CategoryAspect,
  ConditionOption,
  DurationDays,
  ListingFormat,
  EbayAuthStatus,
  EbayCategory,
  FinnHandover,
  ListingText,
  Offer,
  Picture,
  PhoneUploadInfo,
  PictureFolderStatus,
  Platform,
  SecretsStatus,
  TextReviewResult
} from './types'

/** API the preload script exposes to the renderer as window.api. */
export interface Api {
  getConfig(): Promise<AppConfig>
  /** Opens a native folder dialog; returns the (possibly unchanged) config. */
  choosePictureFolder(): Promise<AppConfig>
  /** Sets the picture folder to the Photos library originals (iCloud Photos, Id 21). */
  usePhotosLibrary(): Promise<AppConfig>
  pictureFolderStatus(): Promise<PictureFolderStatus>
  listPictures(): Promise<Picture[]>
  /** JPEG thumbnail as data URL, or null if the file cannot be decoded. */
  getThumbnail(pictureId: string): Promise<string | null>
  /** Preview of a picture as it goes to eBay (Id 24). */
  getEbayPictureThumbnail(spec: EbayPicture): Promise<string | null>
  /*
   * The AI calls return what the AI produced and its cost, and save nothing: the renderer applies
   * the outcome to the offer as it stands then (src/shared/ai/outcomes.ts, Id 37).
   */
  /** Has the AI compose the set of pictures for eBay from the offer's selection (Id 24). */
  proposePictures(offerId: string): Promise<PicturesOutcome>
  onPicturesChanged(listener: (pictures: Picture[]) => void): () => void
  listOffers(): Promise<Offer[]>
  /** A new offer for the platform of the view "Neues Angebot" was clicked in (Id 39). */
  createOffer(platform: Platform): Promise<Offer>
  saveOffer(offer: Offer): Promise<Offer>
  deleteOffer(offerId: string): Promise<void>
  /** Runs one AI identification round (Id 5, Id 19). */
  draftOffer(offerId: string, feedback: string | null): Promise<DraftOutcome>
  /**
   * Has the AI review description and bullets as they stand in the fields (Id 36). The proposal
   * comes back for my confirmation, with the cost of the call.
   */
  reviewText(offerId: string, text: ListingText): Promise<TextReviewResult>
  /** Opens the research browser window with a web search for the offer's item. */
  openResearch(offerId: string): Promise<void>
  /** State of the research window; null when it is closed. */
  onResearchChanged(listener: (state: ResearchState | null) => void): () => void
  /** Fired when the main process changed an offer (e.g. the Kleinanzeigen ad number). */
  onOfferUpdated(listener: (offer: Offer) => void): () => void
  /** Fired when a draft round started from the research toolbar ("Übernehmen") is there. */
  onDraftOutcome(listener: (offerId: string, outcome: DraftOutcome) => void): () => void
  /** Research toolbar: address bar input, history, and handing the page to the AI. */
  researchNavigate(input: string): Promise<void>
  researchBack(): Promise<void>
  researchForward(): Promise<void>
  researchTake(): Promise<void>
  /** eBay category suggestions for a product description, best first (Id 5). */
  searchCategories(query: string): Promise<EbayCategory[]>
  /** Condition values eBay allows in a category (Id 6). */
  getConditions(categoryId: string): Promise<ConditionOption[]>
  /** Item specifics eBay defines for a category, required ones marked (Id 5). */
  getCategoryAspects(categoryId: string): Promise<CategoryAspect[]>
  /** Has the AI fill eBay's specifics of the offer's category (Id 5). */
  fillAspects(offerId: string): Promise<DetailsOutcome>
  /** AI category (unless I picked one) plus its specifics for the current draft (Ids 5, 35). */
  proposeDetails(offerId: string): Promise<DetailsOutcome>
  /** Fetches comps and runs the AI price proposal (Id 7). */
  proposePrice(offerId: string): Promise<PriceOutcome>
  /** Remembers the auction duration for the next offer. */
  rememberDuration(days: DurationDays): Promise<AppConfig>
  /** Remembers auction or fixed price with Preisvorschlag for the next offer (Id 34). */
  rememberFormat(format: ListingFormat): Promise<AppConfig>
  /** Remembers pickup only or Fiks ferdig for the next finn.no offer (Id 40). */
  rememberFinnHandover(handover: FinnHandover): Promise<AppConfig>
  /** Remembers the ship-by date for the next offer. */
  rememberShipByDate(iso: string): Promise<AppConfig>
  /** eBay account (Id 10): login window, logout, status, my location. */
  ebayStatus(): Promise<EbayAuthStatus>
  ebayLogin(): Promise<EbayAuthStatus>
  /** Opens eBay's consent page in the system browser (passkeys, password managers). */
  ebayLoginInBrowser(): Promise<void>
  /** Completes the browser login from the pasted address of eBay's confirmation page. */
  ebayFinishBrowserLogin(pastedAddress: string): Promise<EbayAuthStatus>
  ebayLogout(): Promise<EbayAuthStatus>
  saveSeller(seller: AppConfig['seller']): Promise<AppConfig>
  /** The model of every AI task (Id 37); an unknown id is the default. */
  saveAiModel(model: string): Promise<AppConfig>
  /**
   * Listing (Id 9): create scheduled, put online now, discard. Each returns the saved offer.
   * publishNow on a scheduled offer whose listing eBay no longer has lists nothing and returns
   * it as "deleted"; on a deleted offer it lists it anew. discardListing says whether the
   * listing was already gone at eBay.
   */
  createListing(offerId: string): Promise<Offer>
  publishNow(offerId: string): Promise<Offer>
  discardListing(offerId: string): Promise<{ offer: Offer; alreadyGone: boolean }>
  /**
   * "Bei eBay ändern" (Id 9): sends what changed to the live or scheduled listing (ReviseItem).
   * Answers with eBay's refusal as a plain German `error` instead of throwing.
   */
  reviseListing(offerId: string): Promise<ReviseResult>
  /** Kleinanzeigen (Id 32): opens their form in a window and fills it; I publish it myself. */
  openKleinanzeigen(offerId: string): Promise<void>
  /** Kleinanzeigen session: logged in or not, the login window, forgetting the session. */
  kleinanzeigenStatus(): Promise<boolean>
  kleinanzeigenLogin(): Promise<boolean>
  kleinanzeigenLogout(): Promise<boolean>
  /**
   * finn.no (Id 40): opens FINN's form in a window and fills it, the offer's own draft there if
   * it has a FINN-kode, else a new one whose FINN-kode the offer keeps; I publish it myself.
   */
  openFinn(offerId: string): Promise<void>
  /** finn.no session: logged in or not, the login window, forgetting the session. */
  finnStatus(): Promise<boolean>
  finnLogin(): Promise<boolean>
  finnLogout(): Promise<boolean>
  openExternal(url: string): Promise<void>
  /** API keys for the packaged app (Id 15): status per key and saving new values. */
  secretsStatus(): Promise<SecretsStatus>
  saveSecrets(values: Partial<Record<keyof SecretsStatus, string>>): Promise<SecretsStatus>
  /**
   * The start refresh (Id 9): asks eBay about scheduled, live and ended offers; returns all
   * offers, what changed and what could not be asked. A call while it runs gets the same run.
   */
  refreshListingStatuses(): Promise<StatusRefresh>
  /**
   * Bearbeitungszeiten (Id 41): the handling time eBay has for every running fixed-price
   * listing, and setting one. Both answer with a plain German `error` instead of throwing.
   * `shipByDate` is the post-office day `days` was counted to; the offer keeps it.
   */
  readHandlingTimes(): Promise<HandlingTimesRead>
  setHandlingTime(offerId: string, days: number, shipByDate: string): Promise<HandlingChange>
  /** URL for the phone upload page and why it may not work right now (Id 29), in `lang`. */
  phoneUploadInfo(lang?: Lang): Promise<PhoneUploadInfo>
  /** Fired after pictures arrived from the phone, with their ids (sent after picturesChanged). */
  onPhonePictures(listener: (pictureIds: string[]) => void): () => void
}

export interface ResearchState {
  url: string
  title: string
  canGoBack: boolean
  canGoForward: boolean
  /** An AI round with this page is running. */
  busy: boolean
  error: string | null
  /** Result of the last Übernehmen, e.g. "Übernommen"; null until then. */
  message: string | null
}

export const IPC = {
  getConfig: 'config:get',
  choosePictureFolder: 'config:choose-picture-folder',
  usePhotosLibrary: 'config:use-photos-library',
  pictureFolderStatus: 'pictures:folder-status',
  listPictures: 'pictures:list',
  getThumbnail: 'pictures:thumbnail',
  getEbayPictureThumbnail: 'pictures:ebay-thumbnail',
  proposePictures: 'offers:propose-pictures',
  picturesChanged: 'pictures:changed',
  listOffers: 'offers:list',
  createOffer: 'offers:create',
  saveOffer: 'offers:save',
  deleteOffer: 'offers:delete',
  draftOffer: 'offers:draft',
  reviewText: 'offers:review-text',
  openResearch: 'research:open',
  researchChanged: 'research:changed',
  researchNavigate: 'research:navigate',
  researchBack: 'research:back',
  researchForward: 'research:forward',
  researchTake: 'research:take',
  offerUpdated: 'offers:updated',
  draftOutcome: 'offers:draft-outcome',
  searchCategories: 'ebay:search-categories',
  getConditions: 'ebay:conditions',
  getCategoryAspects: 'ebay:category-aspects',
  fillAspects: 'offers:fill-aspects',
  proposeDetails: 'offers:propose-details',
  proposePrice: 'offers:propose-price',
  rememberDuration: 'config:remember-duration',
  rememberFormat: 'config:remember-format',
  rememberFinnHandover: 'config:remember-finn-handover',
  rememberShipByDate: 'config:remember-ship-by-date',
  ebayStatus: 'ebay:status',
  ebayLogin: 'ebay:login',
  ebayLoginInBrowser: 'ebay:login-browser',
  ebayFinishBrowserLogin: 'ebay:login-browser-finish',
  ebayLogout: 'ebay:logout',
  saveSeller: 'config:save-seller',
  saveAiModel: 'config:save-ai-model',
  createListing: 'offers:create-listing',
  publishNow: 'offers:publish-now',
  discardListing: 'offers:discard-listing',
  reviseListing: 'offers:revise-listing',
  openKleinanzeigen: 'offers:open-kleinanzeigen',
  kleinanzeigenStatus: 'kleinanzeigen:status',
  kleinanzeigenLogin: 'kleinanzeigen:login',
  kleinanzeigenLogout: 'kleinanzeigen:logout',
  openFinn: 'offers:open-finn',
  finnStatus: 'finn:status',
  finnLogin: 'finn:login',
  finnLogout: 'finn:logout',
  openExternal: 'shell:open-external',
  secretsStatus: 'secrets:status',
  saveSecrets: 'secrets:save',
  refreshListingStatuses: 'offers:refresh-statuses',
  readHandlingTimes: 'offers:read-handling-times',
  setHandlingTime: 'offers:set-handling-time',
  phoneUploadInfo: 'phone:info',
  phonePictures: 'phone:pictures'
} as const
