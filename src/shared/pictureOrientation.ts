/**
 * Cameras store the sensor's pixels as they come and note in the EXIF "Orientation" tag how to
 * turn them for viewing (an iPhone held upright stores a landscape picture with orientation 6).
 * Electron's nativeImage ignores the tag, so the app turns the pixels itself: everything the
 * user, the AI and eBay see is upright.
 */

/** EXIF orientation (1..8) of a JPEG; 1 (already upright) for anything without the tag. */
export function exifOrientation(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return 1
  let offset = 2
  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) return 1
    const marker = view.getUint8(offset + 1)
    // picture data starts: no EXIF block before it
    if (marker === 0xda || marker === 0xd9) return 1
    const length = view.getUint16(offset + 2)
    if (marker === 0xe1 && length >= 8 && offset + 2 + length <= view.byteLength) {
      const found = orientationInExif(view, offset + 4, length - 2)
      if (found !== null) return found
    }
    offset += 2 + length
  }
  return 1
}

function orientationInExif(view: DataView, start: number, length: number): number | null {
  // "Exif\0\0", then a TIFF header: byte order, 42, offset of the first directory
  if (length < 14 || view.getUint32(start) !== 0x45786966 || view.getUint16(start + 4) !== 0) {
    return null
  }
  const tiff = start + 6
  const end = start + length
  const order = view.getUint16(tiff)
  if (order !== 0x4949 && order !== 0x4d4d) return null
  const little = order === 0x4949
  const directory = tiff + view.getUint32(tiff + 4, little)
  if (directory + 2 > end) return null
  const entries = view.getUint16(directory, little)
  for (let index = 0; index < entries; index++) {
    const entry = directory + 2 + index * 12
    if (entry + 12 > end) return null
    if (view.getUint16(entry, little) === 0x0112) {
      const value = view.getUint16(entry + 8, little)
      return value >= 1 && value <= 8 ? value : 1
    }
  }
  return null
}

/** The EXIF orientation that stands for "turn this many degrees clockwise to view". */
export function orientationForRotation(degrees: number): number {
  return degrees === 90 ? 6 : degrees === 180 ? 3 : degrees === 270 ? 8 : 1
}

export interface Pixels {
  /** 4 bytes per pixel, row by row. */
  pixels: Uint8Array
  width: number
  height: number
}

/** Turns (and for the mirrored orientations flips) stored pixels so the picture is upright. */
export function turnUpright(
  pixels: Uint8Array,
  width: number,
  height: number,
  orientation: number
): Pixels {
  if (orientation < 2 || orientation > 8) return { pixels, width, height }
  // whole pixels as 32-bit words; copy when the bytes do not start on a word boundary
  const aligned = pixels.byteOffset % 4 === 0 ? pixels : pixels.slice()
  const source = new Uint32Array(aligned.buffer, aligned.byteOffset, width * height)
  const swap = orientation >= 5
  const outWidth = swap ? height : width
  const outHeight = swap ? width : height
  const target = new Uint32Array(outWidth * outHeight)
  let out = 0
  for (let y = 0; y < outHeight; y++) {
    for (let x = 0; x < outWidth; x++) {
      let sx: number
      let sy: number
      switch (orientation) {
        case 2:
          sx = width - 1 - x
          sy = y
          break
        case 3:
          sx = width - 1 - x
          sy = height - 1 - y
          break
        case 4:
          sx = x
          sy = height - 1 - y
          break
        case 5:
          sx = y
          sy = x
          break
        case 6:
          sx = y
          sy = height - 1 - x
          break
        case 7:
          sx = width - 1 - y
          sy = height - 1 - x
          break
        default:
          sx = width - 1 - y
          sy = x
      }
      target[out++] = source[sy * width + sx]
    }
  }
  return { pixels: new Uint8Array(target.buffer), width: outWidth, height: outHeight }
}
