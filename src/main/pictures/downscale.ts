import { app, nativeImage } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { isHeic } from '@shared/pictures'
import type { Picture } from '@shared/types'
import { convertHeicToJpeg } from '../platform/heic'

const MAX_SIDE = 1024
const JPEG_QUALITY = 80

/** JPEG with the longest side <= 1024 px, as base64; what we send to the AI (Id 13). */
export async function downscaleForAi(picture: Picture): Promise<string> {
  let source = picture.path
  if (isHeic(picture.fileName)) {
    const dir = join(app.getPath('userData'), 'thumbs')
    await fs.mkdir(dir, { recursive: true })
    const converted = join(dir, `${picture.id}-full.jpg`)
    if (!(await convertHeicToJpeg(picture.path, converted))) {
      throw new Error(
        `HEIC kann auf dieser Plattform nicht konvertiert werden: ${picture.fileName}`
      )
    }
    source = converted
  }
  const image = nativeImage.createFromPath(source)
  if (image.isEmpty()) throw new Error(`Bild nicht lesbar: ${picture.fileName}`)
  const { width, height } = image.getSize()
  const scaled =
    Math.max(width, height) <= MAX_SIDE
      ? image
      : width >= height
        ? image.resize({ width: MAX_SIDE })
        : image.resize({ height: MAX_SIDE })
  return scaled.toJPEG(JPEG_QUALITY).toString('base64')
}
