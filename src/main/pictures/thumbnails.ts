import { app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { Picture } from '@shared/types'
import { loadUpright } from './upright'

const THUMB_SIDE = 400
const JPEG_QUALITY = 80

function cacheDir(): string {
  return join(app.getPath('userData'), 'thumbs')
}

function toDataUrl(jpeg: Buffer): string {
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`
}

/** Returns a cached JPEG thumbnail (upright) as data URL, generating it on first use. */
export async function getThumbnailDataUrl(picture: Picture): Promise<string | null> {
  const dir = cacheDir()
  await fs.mkdir(dir, { recursive: true })
  // "u": upright; thumbnails cached before that were stored as the camera sensor saw them
  const cacheFile = join(dir, `${picture.id}-${Date.parse(picture.modifiedAt)}-u.jpg`)
  try {
    return toDataUrl(await fs.readFile(cacheFile))
  } catch {
    // not cached yet
  }
  try {
    const jpeg = (await loadUpright(picture, THUMB_SIDE)).toJPEG(JPEG_QUALITY)
    await fs.writeFile(cacheFile, jpeg)
    return toDataUrl(jpeg)
  } catch {
    return null
  }
}
