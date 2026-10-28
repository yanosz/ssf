import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { IPC, type Api } from '@shared/api'
import type { Offer, Picture } from '@shared/types'

const api: Api = {
  getConfig: () => ipcRenderer.invoke(IPC.getConfig),
  choosePictureFolder: () => ipcRenderer.invoke(IPC.choosePictureFolder),
  listPictures: () => ipcRenderer.invoke(IPC.listPictures),
  getThumbnail: (pictureId) => ipcRenderer.invoke(IPC.getThumbnail, pictureId),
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
  draftOffer: (offerId, feedback) => ipcRenderer.invoke(IPC.draftOffer, offerId, feedback)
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
