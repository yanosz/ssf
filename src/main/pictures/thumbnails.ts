import { app, nativeImage } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { isHeic } from '@shared/pictures'
import type { Picture } from '@shared/types'
import { convertHeicToJpeg } from '../platform/heic'

const THUMB_WIDTH = 400
const JPEG_QUALITY = 80

function cacheDir(): string {
  return join(app.getPath('userData'), 'thumbs')
}

function toDataUrl(jpeg: Buffer): string {
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`
}

/** Returns a cached JPEG thumbnail as data URL, generating it on first use. */
export async function getThumbnailDataUrl(picture: Picture): Promise<string | null> {
  const dir = cacheDir()
  await fs.mkdir(dir, { recursive: true })
  const cacheFile = join(dir, `${picture.id}-${Date.parse(picture.modifiedAt)}.jpg`)
  try {
    return toDataUrl(await fs.readFile(cacheFile))
  } catch {
    // not cached yet
  }

  let source = picture.path
  if (isHeic(picture.fileName)) {
    const converted = join(dir, `${picture.id}-full.jpg`)
    if (!(await convertHeicToJpeg(picture.path, converted))) return null
    source = converted
  }
  const image = nativeImage.createFromPath(source)
  if (image.isEmpty()) return null
  const jpeg = image.resize({ width: THUMB_WIDTH }).toJPEG(JPEG_QUALITY)
  await fs.writeFile(cacheFile, jpeg)
  return toDataUrl(jpeg)
}
