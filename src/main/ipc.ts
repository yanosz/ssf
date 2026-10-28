import { BrowserWindow, dialog, ipcMain } from 'electron'
import { IPC } from '@shared/api'
import type { AppConfig, Offer, Picture } from '@shared/types'
import { loadConfig, saveConfig } from './config'
import { requestDraft } from './ai/draft'
import { applyDraft } from '@shared/ai/draft'
import { downscaleForAi } from './pictures/downscale'
import { scanFolder, watchFolder } from './pictures/scanner'
import { getThumbnailDataUrl } from './pictures/thumbnails'
import * as store from './store'

let pictures = new Map<string, Picture>()
let stopWatching: (() => void) | undefined

async function rescan(folder: string | null): Promise<Picture[]> {
  if (!folder) {
    pictures = new Map()
    return []
  }
  let list: Picture[] = []
  try {
    list = await scanFolder(folder)
  } catch (error) {
    console.error('scan failed', folder, error)
  }
  pictures = new Map(list.map((p) => [p.id, p]))
  return list
}

function broadcast(list: Picture[]): void {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(IPC.picturesChanged, list)
  }
}

async function applyPictureFolder(folder: string | null): Promise<void> {
  stopWatching?.()
  stopWatching = undefined
  broadcast(await rescan(folder))
  if (folder) {
    stopWatching = watchFolder(folder, async () => broadcast(await rescan(folder)))
  }
}

export async function registerIpc(): Promise<void> {
  const config = await loadConfig()
  await applyPictureFolder(config.pictureFolder)

  ipcMain.handle(IPC.getConfig, (): Promise<AppConfig> => loadConfig())

  ipcMain.handle(IPC.choosePictureFolder, async (): Promise<AppConfig> => {
    const current = await loadConfig()
    const result = await dialog.showOpenDialog({
      title: 'Bilderordner wählen',
      defaultPath: current.pictureFolder ?? undefined,
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return current
    const next: AppConfig = { ...current, pictureFolder: result.filePaths[0] }
    await saveConfig(next)
    await applyPictureFolder(next.pictureFolder)
    return next
  })

  ipcMain.handle(IPC.listPictures, (): Picture[] => [...pictures.values()])

  ipcMain.handle(IPC.getThumbnail, async (_event, pictureId: string): Promise<string | null> => {
    const picture = pictures.get(pictureId)
    if (!picture) return null
    try {
      return await getThumbnailDataUrl(picture)
    } catch (error) {
      console.error('thumbnail failed', picture.path, error)
      return null
    }
  })

  ipcMain.handle(IPC.listOffers, (): Promise<Offer[]> => store.listOffers())
  ipcMain.handle(IPC.createOffer, (): Promise<Offer> => store.createOffer())
  ipcMain.handle(IPC.saveOffer, (_event, offer: Offer): Promise<Offer> => store.saveOffer(offer))
  ipcMain.handle(IPC.deleteOffer, (_event, id: string): Promise<void> => store.deleteOffer(id))

  ipcMain.handle(
    IPC.draftOffer,
    async (_event, id: string, feedback: string | null): Promise<Offer> => {
      const offer = await store.getOffer(id)
      const selected = offer.pictureIds.map((pid) => pictures.get(pid))
      if (selected.length === 0 || selected.some((p) => !p)) {
        throw new Error('Bilder fehlen oder sind nicht mehr im Ordner.')
      }
      const images = await Promise.all(selected.map((p) => downscaleForAi(p!)))
      const draft = await requestDraft(images, offer.drafts, feedback)
      const round = { createdAt: new Date().toISOString(), feedback, draft }
      return store.saveOffer(applyDraft(offer, round))
    }
  )
}

export function shutdownIpc(): void {
  stopWatching?.()
}
