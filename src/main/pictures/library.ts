import { IPC } from '@shared/api'
import { scanErrorText, sortNewestFirst } from '@shared/pictures'
import type { Picture, PictureFolderStatus } from '@shared/types'
import { broadcast } from '../broadcast'
import { phoneUploadFolder } from '../phone'
import { photosLibraryOriginals } from '../platform/photosLibrary'
import { pictureId, scanFolder, watchFolder } from './scanner'

/**
 * The pictures to choose from: the configured picture folder (optional, e.g. iCloud Photos) plus
 * the phone uploads (Id 29), kept up to date by a folder watcher.
 */
let pictures = new Map<string, Picture>()
let stopWatching: (() => void) | undefined
/** Why the last scan failed (plain German), shown in Einstellungen. */
let scanError: string | null = null
/** Pictures in the configured folder alone, for Einstellungen. */
let folderPictureCount = 0

let pictureFolder: string | null = null
/** Rescans run one after the other, so a slow older one never overwrites a newer result. */
let scanning: Promise<Picture[]> = Promise.resolve([])

/** All pictures by id, as of the last scan. */
export function currentPictures(): Map<string, Picture> {
  return pictures
}

/** Scans the picture folder and the phone upload folder (Id 29) and tells all windows. */
function rescan(): Promise<Picture[]> {
  scanning = scanning
    .catch(() => [])
    .then(async () => {
      const folder = pictureFolder
      scanError = null
      let list: Picture[] = []
      if (folder) {
        try {
          list = await scanFolder(folder)
        } catch (error) {
          console.error('scan failed', folder, error)
          scanError = scanErrorText((error as NodeJS.ErrnoException).code)
        }
      }
      const phone = await scanFolder(phoneUploadFolder(), { readCaptureDates: false }).catch(
        () => []
      )
      const all = sortNewestFirst([...new Map([...list, ...phone].map((p) => [p.id, p])).values()])
      pictures = new Map(all.map((p) => [p.id, p]))
      folderPictureCount = list.length
      broadcast(IPC.picturesChanged, all)
      return all
    })
  return scanning
}

/** Scans the given picture folder (null: phone uploads only) and watches it from now on. */
export async function applyPictureFolder(folder: string | null): Promise<void> {
  stopWatchingFolder()
  pictureFolder = folder
  await rescan()
  // an unreadable folder cannot be watched either (fs.watch throws); the error is in scanError
  if (folder && !scanError) {
    stopWatching = watchFolder(folder, () => void rescan())
  }
}

export function stopWatchingFolder(): void {
  stopWatching?.()
  stopWatching = undefined
}

/** A picture arrived from the phone: show it, then let an open Bilder step select it. */
export async function phonePictureArrived(path: string): Promise<void> {
  await rescan()
  broadcast(IPC.phonePictures, [pictureId(path)])
}

export async function pictureFolderStatus(): Promise<PictureFolderStatus> {
  return {
    photosLibrary: await photosLibraryOriginals(),
    pictureCount: folderPictureCount,
    error: scanError
  }
}
