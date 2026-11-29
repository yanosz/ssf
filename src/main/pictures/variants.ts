import { app, nativeImage } from 'electron'
import { createHash } from 'crypto'
import { promises as fs } from 'fs'
import { join } from 'path'
import { orientationForRotation, turnUpright } from '@shared/pictureOrientation'
import { applyTone, toneTables } from '@shared/pictureTone'
import { VARIANT_MAX_SIDE, variantRect, type EbayPicture } from '@shared/pictureVariant'
import type { Picture } from '@shared/types'
import { fitInto, loadUpright } from './upright'

const JPEG_QUALITY = 85
const THUMB_SIDE = 400

function variantsDir(): string {
  return join(app.getPath('userData'), 'variants')
}

/**
 * A picture as it goes to eBay (Id 24), JPEG with the longest side at most 1600 px. Optimised:
 * cut to the box, light and colour corrected, then turned the way the AI asked; cached per
 * picture, box, correction, turn and file version. Not optimised: the original, only scaled
 * down.
 */
export async function renderEbayPicture(picture: Picture, spec: EbayPicture): Promise<Buffer> {
  if (!spec.optimized) {
    return fitInto(await loadUpright(picture, VARIANT_MAX_SIDE), VARIANT_MAX_SIDE).toJPEG(
      JPEG_QUALITY
    )
  }
  const dir = variantsDir()
  await fs.mkdir(dir, { recursive: true })
  const key = createHash('sha1')
    .update(
      `3|${picture.id}|${picture.modifiedAt}|${JSON.stringify([spec.crop, spec.rotate, spec.tone])}`
    )
    .digest('hex')
    .slice(0, 16)
  const file = join(dir, `${key}.jpg`)
  try {
    return await fs.readFile(file)
  } catch {
    // not cached yet
  }
  const image = await loadUpright(picture)
  const { width, height } = image.getSize()
  // the box refers to the picture as the AI saw it: cut first, turn afterwards
  const cut = fitInto(image.crop(variantRect(width, height, spec.crop)), VARIANT_MAX_SIDE)
  const size = cut.getSize()
  const pixels = cut.toBitmap()
  const tables = toneTables(pixels, spec.tone)
  if (tables) applyTone(pixels, tables)
  const turned = turnUpright(pixels, size.width, size.height, orientationForRotation(spec.rotate))
  const out = nativeImage.createFromBitmap(
    Buffer.from(turned.pixels.buffer, turned.pixels.byteOffset, turned.pixels.byteLength),
    { width: turned.width, height: turned.height }
  )
  const jpeg = out.toJPEG(JPEG_QUALITY)
  await fs.writeFile(file, jpeg)
  return jpeg
}

/** Small preview of a picture as it goes to eBay, as data URL. */
export async function ebayPictureThumbnail(picture: Picture, spec: EbayPicture): Promise<string> {
  const full = nativeImage.createFromBuffer(await renderEbayPicture(picture, spec))
  return `data:image/jpeg;base64,${fitInto(full, THUMB_SIDE).toJPEG(80).toString('base64')}`
}

/** Pixel size of a JPEG buffer. */
export function imageSize(jpeg: Buffer): { width: number; height: number } {
  return nativeImage.createFromBuffer(jpeg).getSize()
}
