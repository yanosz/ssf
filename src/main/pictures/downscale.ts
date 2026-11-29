import type { Picture } from '@shared/types'
import { loadUpright } from './upright'

const MAX_SIDE = 1024
const JPEG_QUALITY = 80

/** Upright JPEG with the longest side <= 1024 px, as base64; what we send to the AI (Id 13). */
export async function downscaleForAi(picture: Picture): Promise<string> {
  return (await loadUpright(picture, MAX_SIDE)).toJPEG(JPEG_QUALITY).toString('base64')
}
