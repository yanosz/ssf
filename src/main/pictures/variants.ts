import { app, nativeImage } from 'electron'
import { createHash } from 'crypto'
import { promises as fs } from 'fs'
import { join } from 'path'
import { isHeic } from '@shared/pictures'
import { VARIANT_MAX_SIDE, variantRect, type CropBox } from '@shared/pictureVariant'
import type { Picture, PictureVariant } from '@shared/types'
import { convertHeicToJpeg } from '../platform/heic'

const JPEG_QUALITY = 85
const THUMB_WIDTH = 400

function variantsDir(): string {
  return join(app.getPath('userData'), 'variants')
}

async function loadFull(picture: Picture): Promise<Electron.NativeImage> {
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
  return image
}

/**
 * The eBay variant of a picture (Id 24): square cut around the article, longest side 1600 px,
 * JPEG. Cached per picture, crop and file version. This is what gets uploaded to eBay.
 */
export async function renderVariant(picture: Picture, crop: CropBox | null): Promise<Buffer> {
  const dir = variantsDir()
  await fs.mkdir(dir, { recursive: true })
  const key = createHash('sha1')
    .update(`${picture.id}|${picture.modifiedAt}|${JSON.stringify(crop)}`)
    .digest('hex')
    .slice(0, 16)
  const file = join(dir, `${key}.jpg`)
  try {
    return await fs.readFile(file)
  } catch {
    // not cached yet
  }
  const image = await loadFull(picture)
  const { width, height } = image.getSize()
  const rect = variantRect(width, height, crop)
  let out = image.crop(rect)
  if (rect.width > VARIANT_MAX_SIDE) out = out.resize({ width: VARIANT_MAX_SIDE })
  const jpeg = out.toJPEG(JPEG_QUALITY)
  await fs.writeFile(file, jpeg)
  return jpeg
}

/** Small preview of the variant for the Bilder step, as data URL. */
export async function variantThumbnailDataUrl(
  picture: Picture,
  crop: CropBox | null
): Promise<string> {
  const full = nativeImage.createFromBuffer(await renderVariant(picture, crop))
  const small = full.getSize().width > THUMB_WIDTH ? full.resize({ width: THUMB_WIDTH }) : full
  return `data:image/jpeg;base64,${small.toJPEG(80).toString('base64')}`
}

/**
 * What goes to eBay for a picture: the variant when "Optimieren" is on, otherwise the original
 * as JPEG with the longest side capped at VARIANT_MAX_SIDE (Id 11, Id 24).
 */
export async function renderUpload(
  picture: Picture,
  variant: PictureVariant | null
): Promise<Buffer> {
  if (variant?.enabled) return renderVariant(picture, variant.crop)
  const image = await loadFull(picture)
  const { width, height } = image.getSize()
  const scaled =
    Math.max(width, height) <= VARIANT_MAX_SIDE
      ? image
      : width >= height
        ? image.resize({ width: VARIANT_MAX_SIDE })
        : image.resize({ height: VARIANT_MAX_SIDE })
  return scaled.toJPEG(JPEG_QUALITY)
}

/** Pixel size of a JPEG buffer. */
export function imageSize(jpeg: Buffer): { width: number; height: number } {
  return nativeImage.createFromBuffer(jpeg).getSize()
}
