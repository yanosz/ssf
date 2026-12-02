import type { DetailsOutcome, DraftOutcome, PicturesOutcome, PriceOutcome } from './ai/outcomes'
import type { EbayPicture } from './pictureVariant'
import type { SpellMatch } from './spellcheck'
import type {
  AppConfig,
  CategoryAspect,
  ConditionOption,
  DurationDays,
  ListingFormat,
  EbayAuthStatus,
  EbayCategory,
  ListingText,
  Offer,
  Picture,
  PhoneUploadInfo,
  PictureFolderStatus,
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
  /** Thumbnail of the eBay variant (cropped, square) of a picture in an offer (Id 24). */
  /** Preview of a picture as it goes to eBay. */
  getEbayPictureThumbnail(spec: EbayPicture): Promise<string | null>
  /*
   * The AI calls return what the AI produced and its cost, and save nothing: the renderer applies
   * the outcome to the offer as it stands then (src/shared/ai/outcomes.ts, Id 37).
   */
  /** Has the AI compose the set of pictures for eBay from the offer's selection (Id 24). */
  proposePictures(offerId: string): Promise<PicturesOutcome>
  onPicturesChanged(listener: (pictures: Picture[]) => void): () => void
  listOffers(): Promise<Offer[]>
  createOffer(): Promise<Offer>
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
  /** Remembers the ship-by date for the next offer. */
  rememberShipByDate(iso: string): Promise<AppConfig>
  /** eBay account (Id 10): login window, logout, status, one-time setup, my location. */
  ebayStatus(): Promise<EbayAuthStatus>
  ebayLogin(): Promise<EbayAuthStatus>
  /** Opens eBay's consent page in the system browser (passkeys, password managers). */
  ebayLoginInBrowser(): Promise<void>
  /** Completes the browser login from the pasted address of eBay's confirmation page. */
  ebayFinishBrowserLogin(pastedAddress: string): Promise<EbayAuthStatus>
  ebayLogout(): Promise<EbayAuthStatus>
  saveSeller(seller: AppConfig['seller']): Promise<AppConfig>
  /** Listing (Id 9): create scheduled, put online now, discard. Each returns the saved offer. */
  createListing(offerId: string): Promise<Offer>
  publishNow(offerId: string): Promise<Offer>
  discardListing(offerId: string): Promise<Offer>
  /** Kleinanzeigen (Id 32): opens their form in a window and fills it; I publish it myself. */
  openKleinanzeigen(offerId: string): Promise<void>
  /** Kleinanzeigen session: logged in or not, the login window, forgetting the session. */
  kleinanzeigenStatus(): Promise<boolean>
  kleinanzeigenLogin(): Promise<boolean>
  kleinanzeigenLogout(): Promise<boolean>
  openExternal(url: string): Promise<void>
  /** Spellcheck (Id 27): findings for a text via the configured LanguageTool server. */
  spellcheck(text: string): Promise<SpellMatch[]>
  saveLanguageToolUrl(url: string | null): Promise<AppConfig>
  /** Tries the server; resolves with its name and version, rejects with the reason. */
  testLanguageTool(url: string): Promise<string>
  /** API keys for the packaged app (Id 15): status per key and saving new values. */
  secretsStatus(): Promise<SecretsStatus>
  saveSecrets(values: Partial<Record<keyof SecretsStatus, string>>): Promise<SecretsStatus>
  /** Asks eBay for the current state of scheduled/live offers; returns the updated offers. */
  refreshListingStatuses(): Promise<Offer[]>
  /** URL for the phone upload page and why it may not work right now (Id 29). */
  phoneUploadInfo(): Promise<PhoneUploadInfo>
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
  rememberShipByDate: 'config:remember-ship-by-date',
  ebayStatus: 'ebay:status',
  ebayLogin: 'ebay:login',
  ebayLoginInBrowser: 'ebay:login-browser',
  ebayFinishBrowserLogin: 'ebay:login-browser-finish',
  ebayLogout: 'ebay:logout',
  saveSeller: 'config:save-seller',
  createListing: 'offers:create-listing',
  publishNow: 'offers:publish-now',
  discardListing: 'offers:discard-listing',
  openKleinanzeigen: 'offers:open-kleinanzeigen',
  kleinanzeigenStatus: 'kleinanzeigen:status',
  kleinanzeigenLogin: 'kleinanzeigen:login',
  kleinanzeigenLogout: 'kleinanzeigen:logout',
  openExternal: 'shell:open-external',
  spellcheck: 'spellcheck:check',
  saveLanguageToolUrl: 'config:save-languagetool-url',
  testLanguageTool: 'spellcheck:test',
  secretsStatus: 'secrets:status',
  saveSecrets: 'secrets:save',
  refreshListingStatuses: 'offers:refresh-statuses',
  phoneUploadInfo: 'phone:info',
  phonePictures: 'phone:pictures'
} as const
