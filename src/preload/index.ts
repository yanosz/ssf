import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import { IPC, type Api } from '@shared/api'
import type { DraftOutcome } from '@shared/ai/outcomes'

/** Subscribes to a message from the main process; returns the unsubscribe function. */
function on<T>(channel: string, listener: (payload: T) => void): () => void {
  const handler = (_event: IpcRendererEvent, payload: T): void => listener(payload)
  ipcRenderer.on(channel, handler)
  return () => {
    ipcRenderer.removeListener(channel, handler)
  }
}

const api: Api = {
  getConfig: () => ipcRenderer.invoke(IPC.getConfig),
  choosePictureFolder: () => ipcRenderer.invoke(IPC.choosePictureFolder),
  usePhotosLibrary: () => ipcRenderer.invoke(IPC.usePhotosLibrary),
  pictureFolderStatus: () => ipcRenderer.invoke(IPC.pictureFolderStatus),
  listPictures: () => ipcRenderer.invoke(IPC.listPictures),
  getThumbnail: (pictureId) => ipcRenderer.invoke(IPC.getThumbnail, pictureId),
  getEbayPictureThumbnail: (spec) => ipcRenderer.invoke(IPC.getEbayPictureThumbnail, spec),
  proposePictures: (offerId) => ipcRenderer.invoke(IPC.proposePictures, offerId),
  onPicturesChanged: (listener) => on(IPC.picturesChanged, listener),
  listOffers: () => ipcRenderer.invoke(IPC.listOffers),
  createOffer: (platform) => ipcRenderer.invoke(IPC.createOffer, platform),
  saveOffer: (offer) => ipcRenderer.invoke(IPC.saveOffer, offer),
  deleteOffer: (offerId) => ipcRenderer.invoke(IPC.deleteOffer, offerId),
  draftOffer: (offerId, feedback) => ipcRenderer.invoke(IPC.draftOffer, offerId, feedback),
  reviewText: (offerId, text) => ipcRenderer.invoke(IPC.reviewText, offerId, text),
  openResearch: (offerId) => ipcRenderer.invoke(IPC.openResearch, offerId),
  onResearchChanged: (listener) => on(IPC.researchChanged, listener),
  onOfferUpdated: (listener) => on(IPC.offerUpdated, listener),
  onDraftOutcome: (listener) =>
    on<{ offerId: string; outcome: DraftOutcome }>(IPC.draftOutcome, (payload) =>
      listener(payload.offerId, payload.outcome)
    ),
  researchNavigate: (input) => ipcRenderer.invoke(IPC.researchNavigate, input),
  researchBack: () => ipcRenderer.invoke(IPC.researchBack),
  researchForward: () => ipcRenderer.invoke(IPC.researchForward),
  researchTake: () => ipcRenderer.invoke(IPC.researchTake),
  searchCategories: (query) => ipcRenderer.invoke(IPC.searchCategories, query),
  getConditions: (categoryId) => ipcRenderer.invoke(IPC.getConditions, categoryId),
  getCategoryAspects: (categoryId) => ipcRenderer.invoke(IPC.getCategoryAspects, categoryId),
  fillAspects: (offerId) => ipcRenderer.invoke(IPC.fillAspects, offerId),
  proposeDetails: (offerId) => ipcRenderer.invoke(IPC.proposeDetails, offerId),
  proposePrice: (offerId) => ipcRenderer.invoke(IPC.proposePrice, offerId),
  rememberDuration: (days) => ipcRenderer.invoke(IPC.rememberDuration, days),
  rememberFormat: (format) => ipcRenderer.invoke(IPC.rememberFormat, format),
  rememberFinnHandover: (handover) => ipcRenderer.invoke(IPC.rememberFinnHandover, handover),
  rememberShipByDate: (iso) => ipcRenderer.invoke(IPC.rememberShipByDate, iso),
  ebayStatus: () => ipcRenderer.invoke(IPC.ebayStatus),
  ebayLogin: () => ipcRenderer.invoke(IPC.ebayLogin),
  ebayLoginInBrowser: () => ipcRenderer.invoke(IPC.ebayLoginInBrowser),
  ebayFinishBrowserLogin: (pasted) => ipcRenderer.invoke(IPC.ebayFinishBrowserLogin, pasted),
  ebayLogout: () => ipcRenderer.invoke(IPC.ebayLogout),
  saveSeller: (seller) => ipcRenderer.invoke(IPC.saveSeller, seller),
  saveAiModel: (model) => ipcRenderer.invoke(IPC.saveAiModel, model),
  createListing: (offerId) => ipcRenderer.invoke(IPC.createListing, offerId),
  publishNow: (offerId) => ipcRenderer.invoke(IPC.publishNow, offerId),
  discardListing: (offerId) => ipcRenderer.invoke(IPC.discardListing, offerId),
  reviseListing: (offerId) => ipcRenderer.invoke(IPC.reviseListing, offerId),
  openKleinanzeigen: (offerId) => ipcRenderer.invoke(IPC.openKleinanzeigen, offerId),
  kleinanzeigenStatus: () => ipcRenderer.invoke(IPC.kleinanzeigenStatus),
  kleinanzeigenLogin: () => ipcRenderer.invoke(IPC.kleinanzeigenLogin),
  kleinanzeigenLogout: () => ipcRenderer.invoke(IPC.kleinanzeigenLogout),
  openFinn: (offerId) => ipcRenderer.invoke(IPC.openFinn, offerId),
  finnStatus: () => ipcRenderer.invoke(IPC.finnStatus),
  finnLogin: () => ipcRenderer.invoke(IPC.finnLogin),
  finnLogout: () => ipcRenderer.invoke(IPC.finnLogout),
  openExternal: (url) => ipcRenderer.invoke(IPC.openExternal, url),
  secretsStatus: () => ipcRenderer.invoke(IPC.secretsStatus),
  saveSecrets: (values) => ipcRenderer.invoke(IPC.saveSecrets, values),
  refreshListingStatuses: () => ipcRenderer.invoke(IPC.refreshListingStatuses),
  readHandlingTimes: () => ipcRenderer.invoke(IPC.readHandlingTimes),
  setHandlingTime: (offerId, days, shipByDate) =>
    ipcRenderer.invoke(IPC.setHandlingTime, offerId, days, shipByDate),
  phoneUploadInfo: (lang) => ipcRenderer.invoke(IPC.phoneUploadInfo, lang),
  onPhonePictures: (listener) => on(IPC.phonePictures, listener)
}

try {
  contextBridge.exposeInMainWorld('api', api)
} catch (error) {
  console.error(error)
}
