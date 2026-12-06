import { app, nativeImage } from 'electron'
import { randomBytes } from 'crypto'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { Lang } from '@shared/lang'
import { MESSAGES } from '@shared/messages'
import { exifOrientation, turnUpright } from '@shared/pictureOrientation'
import { isHeic } from '@shared/pictures'
import type { Picture } from '@shared/types'
import { convertHeicToJpeg } from '../platform/heic'

/**
 * The picture as it is meant to be seen: decoded (HEIC via the platform converter) and turned
 * by its EXIF orientation, which nativeImage ignores. Thumbnails, the pictures for the AI and
 * the uploads to eBay all start here, so a crop box means the same thing everywhere.
 * With `maxSide` the result is scaled down to that longest side, and big HEICs are never decoded
 * in full. Its errors speak the language of the offer it is loaded for (Id 40).
 */
export async function loadUpright(
  picture: Picture,
  maxSide?: number,
  lang: Lang = 'de'
): Promise<Electron.NativeImage> {
  const data = isHeic(picture.fileName)
    ? await heicAsJpeg(picture, maxSide, lang)
    : await fs.readFile(picture.path)
  let image = nativeImage.createFromBuffer(data)
  if (image.isEmpty()) throw new Error(MESSAGES[lang].pictureUnreadable(picture.fileName))
  if (maxSide) image = fitInto(image, maxSide)
  const orientation = exifOrientation(data)
  if (orientation === 1) return image
  const { width, height } = image.getSize()
  return turnedImage(image.toBitmap(), width, height, orientation)
}

/** An image from BGRA pixels, turned by an EXIF orientation. */
export function turnedImage(
  pixels: Uint8Array,
  width: number,
  height: number,
  orientation: number
): Electron.NativeImage {
  const turned = turnUpright(pixels, width, height, orientation)
  return nativeImage.createFromBitmap(
    Buffer.from(turned.pixels.buffer, turned.pixels.byteOffset, turned.pixels.byteLength),
    { width: turned.width, height: turned.height }
  )
}

/** Scaled down so the longest side is at most `maxSide`; never scaled up. */
export function fitInto(image: Electron.NativeImage, maxSide: number): Electron.NativeImage {
  const { width, height } = image.getSize()
  if (Math.max(width, height) <= maxSide) return image
  return width >= height ? image.resize({ width: maxSide }) : image.resize({ height: maxSide })
}

async function heicAsJpeg(
  picture: Picture,
  maxSide: number | undefined,
  lang: Lang
): Promise<Buffer> {
  const dir = join(app.getPath('temp'), 'ssf-heic')
  await fs.mkdir(dir, { recursive: true })
  const target = join(dir, `${picture.id}-${randomBytes(4).toString('hex')}.jpg`)
  try {
    if (!(await convertHeicToJpeg(picture.path, target, maxSide))) {
      throw new Error(MESSAGES[lang].heicUnsupported(picture.fileName))
    }
    return await fs.readFile(target)
  } finally {
    await fs.rm(target, { force: true })
  }
}
