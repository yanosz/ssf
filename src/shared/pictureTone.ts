/**
 * Light and colour correction for eBay pictures (Id 24). The AI only judges (too dark, too
 * bright, colour cast); how much to correct is measured from the picture itself and kept mild,
 * because a listing must show the article's real colours.
 */
export type Light = 'ok' | 'too_dark' | 'too_bright'
export type ColorCast = 'none' | 'warm' | 'cool'

export interface PictureTone {
  light: Light
  colorCast: ColorCast
}

export const NEUTRAL_TONE: PictureTone = { light: 'ok', colorCast: 'none' }

/** One lookup table per channel, in the pixel order blue, green, red. */
export type ToneTables = [Uint8Array, Uint8Array, Uint8Array]

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/** Value below which the given share of the counted pixels lies. */
function percentile(histogram: Uint32Array, total: number, share: number): number {
  let seen = 0
  for (let value = 0; value < 256; value++) {
    seen += histogram[value]
    if (seen >= total * share) return value
  }
  return 255
}

/**
 * Measures the picture (4 bytes per pixel: blue, green, red, alpha) and returns the correction,
 * or null when there is nothing to do:
 * - levels: a flat picture is stretched so its darkest and brightest half percent reach black
 *   and white, by at most a quarter;
 * - light: when the AI calls it too dark or too bright, a gamma curve moves the median
 *   brightness towards the middle (bounded, never the other way);
 * - colour cast: when the AI sees one, the channels are balanced halfway towards neutral grey,
 *   by at most 8 %, and only if the measurement agrees with the AI's direction.
 */
export function toneTables(pixels: Uint8Array, tone: PictureTone): ToneTables | null {
  const count = Math.floor(pixels.length / 4)
  if (count === 0) return null
  const luminance = new Uint32Array(256)
  const sums = [0, 0, 0]
  for (let i = 0; i < count * 4; i += 4) {
    const b = pixels[i]
    const g = pixels[i + 1]
    const r = pixels[i + 2]
    sums[0] += b
    sums[1] += g
    sums[2] += r
    luminance[Math.round(0.114 * b + 0.587 * g + 0.299 * r)]++
  }

  const low = percentile(luminance, count, 0.005)
  const high = percentile(luminance, count, 0.995)
  const scale = high - low >= 235 || high <= low ? 1 : Math.min(1.25, 255 / (high - low))
  // stretch around the range's own position, so a limited stretch does not darken the picture
  const offset = scale === 1 ? 0 : low * Math.min(1, (scale - 1) / (255 / (high - low) - 1 || 1))

  let gamma = 1
  if (tone.light !== 'ok') {
    const median = clamp(((percentile(luminance, count, 0.5) - offset) * scale) / 255, 0.02, 0.98)
    const wanted = Math.log(0.5) / Math.log(median)
    gamma = tone.light === 'too_dark' ? clamp(wanted, 0.6, 1) : clamp(wanted, 1, 1.5)
  }

  const gains = [1, 1, 1]
  if (tone.colorCast !== 'none') {
    const mean = (sums[0] + sums[1] + sums[2]) / 3
    const blue = mean / Math.max(1, sums[0])
    const red = mean / Math.max(1, sums[2])
    // warm = too much red, too little blue; cool the other way round
    const agrees = tone.colorCast === 'warm' ? red < 1 && blue > 1 : red > 1 && blue < 1
    if (agrees) {
      for (let c = 0; c < 3; c++) {
        gains[c] = clamp(1 + 0.5 * (mean / Math.max(1, sums[c]) - 1), 0.92, 1.08)
      }
    }
  }

  if (scale === 1 && gamma === 1 && gains.every((gain) => gain === 1)) return null
  const tables = gains.map((gain) => {
    const table = new Uint8Array(256)
    for (let value = 0; value < 256; value++) {
      const stretched = clamp(((value - offset) * scale) / 255, 0, 1)
      table[value] = Math.round(clamp(Math.pow(stretched, gamma) * gain, 0, 1) * 255)
    }
    return table
  })
  return tables as ToneTables
}

/** Applies the tables in place; alpha is left alone. */
export function applyTone(pixels: Uint8Array, tables: ToneTables): void {
  const [blue, green, red] = tables
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    pixels[i] = blue[pixels[i]]
    pixels[i + 1] = green[pixels[i + 1]]
    pixels[i + 2] = red[pixels[i + 2]]
  }
}
