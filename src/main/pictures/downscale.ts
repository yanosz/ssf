import type { Lang } from '@shared/lang'
import type { Picture } from '@shared/types'
import { loadUpright } from './upright'

const MAX_SIDE = 1024
const JPEG_QUALITY = 80

/**
 * Upright JPEG with the longest side <= 1024 px, as base64; what we send to the AI (Id 13). An
 * error speaks the language of the offer (Id 40).
 */
export async function downscaleForAi(picture: Picture, lang: Lang = 'de'): Promise<string> {
  return (await loadUpright(picture, MAX_SIDE, lang)).toJPEG(JPEG_QUALITY).toString('base64')
}
