import { app, nativeImage } from 'electron'
import { createHash } from 'crypto'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { Lang } from '@shared/lang'
import { MESSAGES } from '@shared/messages'
import { orientationForRotation } from '@shared/pictureOrientation'
import { collageLayout, paste } from '@shared/pictureCollage'
import { applyTone, toneTables } from '@shared/pictureTone'
import { VARIANT_MAX_SIDE, variantRect, type EbayPicture } from '@shared/pictureVariant'
import type { Picture } from '@shared/types'
import { fitInto, loadUpright, turnedImage } from './upright'

const JPEG_QUALITY = 85
const THUMB_SIDE = 400
/** Longest side of a joined image: larger than a single picture, so each part keeps its detail. */
const JOINED_MAX_SIDE = 2400

function variantsDir(): string {
  return join(app.getPath('userData'), 'variants')
}

/**
 * A picture as it goes to eBay (Id 24), JPEG with the longest side at most 1600 px. Optimised:
 * cut to the box, light and colour corrected, then turned the way the AI asked; cached per
 * picture, box, correction, turn and file version. Not optimised: the original, only scaled
 * down.
 */
async function renderEbayPicture(picture: Picture, spec: EbayPicture, lang: Lang): Promise<Buffer> {
  if (!spec.optimized) {
    return fitInto(await loadUpright(picture, VARIANT_MAX_SIDE, lang), VARIANT_MAX_SIDE).toJPEG(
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
  const image = await loadUpright(picture, undefined, lang)
  const { width, height } = image.getSize()
  // the box refers to the picture as the AI saw it: cut first, turn afterwards
  const cut = fitInto(image.crop(variantRect(width, height, spec.crop)), VARIANT_MAX_SIDE)
  const size = cut.getSize()
  const pixels = cut.toBitmap()
  const tables = toneTables(pixels, spec.tone)
  if (tables) applyTone(pixels, tables)
  const turned = turnedImage(pixels, size.width, size.height, orientationForRotation(spec.rotate))
  const jpeg = turned.toJPEG(JPEG_QUALITY)
  await fs.writeFile(file, jpeg)
  return jpeg
}

/**
 * One image as it goes to eBay: the picture of the spec, or, when the spec has pictures
 * `beside` it, all of them joined into one image on white (Id 24), each rendered as on its own
 * first so crop, turn, tone and the cache apply to every one of them. Errors speak the language
 * of the offer (Id 40).
 */
export async function renderEbayImage(
  spec: EbayPicture,
  pictures: Map<string, Picture>,
  lang: Lang = 'de'
): Promise<Buffer> {
  const rendered: Buffer[] = []
  for (const member of [spec, ...(spec.beside ?? [])]) {
    const picture = pictures.get(member.pictureId)
    if (!picture) throw new Error(MESSAGES[lang].pictureGone)
    rendered.push(await renderEbayPicture(picture, member, lang))
  }
  if (rendered.length === 1) return rendered[0]
  const images = rendered.map((jpeg) => nativeImage.createFromBuffer(jpeg))
  const layout = collageLayout(
    images.map((image) => image.getSize()),
    JOINED_MAX_SIDE
  )
  const canvas = Buffer.alloc(layout.width * layout.height * 4, 255)
  images.forEach((image, i) => {
    const rect = layout.rects[i]
    const resized = image.resize({ width: rect.width, height: rect.height, quality: 'best' })
    // resize may miss the asked size by a pixel; paste what it really made
    const { width, height } = resized.getSize()
    paste(canvas, layout.width, layout.height, resized.toBitmap(), { ...rect, width, height })
  })
  return nativeImage
    .createFromBitmap(canvas, { width: layout.width, height: layout.height })
    .toJPEG(JPEG_QUALITY)
}

/** Small preview of an image as it goes to eBay, as data URL. */
export async function ebayPictureThumbnail(
  spec: EbayPicture,
  pictures: Map<string, Picture>
): Promise<string> {
  const full = nativeImage.createFromBuffer(await renderEbayImage(spec, pictures))
  return `data:image/jpeg;base64,${fitInto(full, THUMB_SIDE).toJPEG(80).toString('base64')}`
}

/** Pixel size of a JPEG buffer. */
export function imageSize(jpeg: Buffer): { width: number; height: number } {
  return nativeImage.createFromBuffer(jpeg).getSize()
}
