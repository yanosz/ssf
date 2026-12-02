import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { IPC, type Api, type ResearchState } from '@shared/api'
import type { DraftOutcome } from '@shared/ai/outcomes'
import type { Offer, Picture } from '@shared/types'

const api: Api = {
  getConfig: () => ipcRenderer.invoke(IPC.getConfig),
  choosePictureFolder: () => ipcRenderer.invoke(IPC.choosePictureFolder),
  usePhotosLibrary: () => ipcRenderer.invoke(IPC.usePhotosLibrary),
  pictureFolderStatus: () => ipcRenderer.invoke(IPC.pictureFolderStatus),
  listPictures: () => ipcRenderer.invoke(IPC.listPictures),
  getThumbnail: (pictureId) => ipcRenderer.invoke(IPC.getThumbnail, pictureId),
  getEbayPictureThumbnail: (spec) => ipcRenderer.invoke(IPC.getEbayPictureThumbnail, spec),
  proposePictures: (offerId) => ipcRenderer.invoke(IPC.proposePictures, offerId),
  onPicturesChanged: (listener) => {
    const handler = (_event: IpcRendererEvent, pictures: Picture[]): void => listener(pictures)
    ipcRenderer.on(IPC.picturesChanged, handler)
    return () => {
      ipcRenderer.removeListener(IPC.picturesChanged, handler)
    }
  },
  listOffers: () => ipcRenderer.invoke(IPC.listOffers),
  createOffer: () => ipcRenderer.invoke(IPC.createOffer),
  saveOffer: (offer: Offer) => ipcRenderer.invoke(IPC.saveOffer, offer),
  deleteOffer: (offerId) => ipcRenderer.invoke(IPC.deleteOffer, offerId),
  draftOffer: (offerId, feedback) => ipcRenderer.invoke(IPC.draftOffer, offerId, feedback),
  reviewText: (offerId, text) => ipcRenderer.invoke(IPC.reviewText, offerId, text),
  openResearch: (offerId) => ipcRenderer.invoke(IPC.openResearch, offerId),
  onResearchChanged: (listener) => {
    const handler = (_event: IpcRendererEvent, state: ResearchState | null): void => listener(state)
    ipcRenderer.on(IPC.researchChanged, handler)
    return () => {
      ipcRenderer.removeListener(IPC.researchChanged, handler)
    }
  },
  onOfferUpdated: (listener) => {
    const handler = (_event: IpcRendererEvent, offer: Offer): void => listener(offer)
    ipcRenderer.on(IPC.offerUpdated, handler)
    return () => {
      ipcRenderer.removeListener(IPC.offerUpdated, handler)
    }
  },
  onDraftOutcome: (listener) => {
    const handler = (
      _event: IpcRendererEvent,
      payload: { offerId: string; outcome: DraftOutcome }
    ): void => listener(payload.offerId, payload.outcome)
    ipcRenderer.on(IPC.draftOutcome, handler)
    return () => {
      ipcRenderer.removeListener(IPC.draftOutcome, handler)
    }
  },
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
  rememberShipByDate: (iso) => ipcRenderer.invoke(IPC.rememberShipByDate, iso),
  ebayStatus: () => ipcRenderer.invoke(IPC.ebayStatus),
  ebayLogin: () => ipcRenderer.invoke(IPC.ebayLogin),
  ebayLoginInBrowser: () => ipcRenderer.invoke(IPC.ebayLoginInBrowser),
  ebayFinishBrowserLogin: (pasted) => ipcRenderer.invoke(IPC.ebayFinishBrowserLogin, pasted),
  ebayLogout: () => ipcRenderer.invoke(IPC.ebayLogout),
  saveSeller: (seller) => ipcRenderer.invoke(IPC.saveSeller, seller),
  createListing: (offerId) => ipcRenderer.invoke(IPC.createListing, offerId),
  publishNow: (offerId) => ipcRenderer.invoke(IPC.publishNow, offerId),
  discardListing: (offerId) => ipcRenderer.invoke(IPC.discardListing, offerId),
  openKleinanzeigen: (offerId) => ipcRenderer.invoke(IPC.openKleinanzeigen, offerId),
  kleinanzeigenStatus: () => ipcRenderer.invoke(IPC.kleinanzeigenStatus),
  kleinanzeigenLogin: () => ipcRenderer.invoke(IPC.kleinanzeigenLogin),
  kleinanzeigenLogout: () => ipcRenderer.invoke(IPC.kleinanzeigenLogout),
  openExternal: (url) => ipcRenderer.invoke(IPC.openExternal, url),
  spellcheck: (text) => ipcRenderer.invoke(IPC.spellcheck, text),
  saveLanguageToolUrl: (url) => ipcRenderer.invoke(IPC.saveLanguageToolUrl, url),
  testLanguageTool: (url) => ipcRenderer.invoke(IPC.testLanguageTool, url),
  secretsStatus: () => ipcRenderer.invoke(IPC.secretsStatus),
  saveSecrets: (values) => ipcRenderer.invoke(IPC.saveSecrets, values),
  refreshListingStatuses: () => ipcRenderer.invoke(IPC.refreshListingStatuses),
  phoneUploadInfo: () => ipcRenderer.invoke(IPC.phoneUploadInfo),
  onPhonePictures: (listener) => {
    const handler = (_event: IpcRendererEvent, ids: string[]): void => listener(ids)
    ipcRenderer.on(IPC.phonePictures, handler)
    return () => {
      ipcRenderer.removeListener(IPC.phonePictures, handler)
    }
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
