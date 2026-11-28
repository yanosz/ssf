/**
 * Phone upload (Id 29): the app serves a small page on the home network, the iPhone sends each
 * picture straight to the Mac. Pure parts here (tested); the server is src/main/phone/server.ts.
 */

/** Fixed, so a home-screen bookmark on the phone keeps working across app restarts. */
export const PHONE_UPLOAD_PORT = 47853

/** A full-resolution iPhone JPEG is well below this; anything bigger is not a phone picture. */
export const MAX_UPLOAD_BYTES = 30 * 1024 * 1024

/** Folder under the app's userData dir that receives the phone pictures. */
export const PHONE_UPLOAD_FOLDER = 'phone-uploads'

export type UploadExtension = 'jpg' | 'png' | 'heic' | 'heif'

/** What os.networkInterfaces() reports per address (family is a number in old Node versions). */
export interface NetworkAddress {
  address: string
  family: string | number
  internal: boolean
}

/**
 * Host name the phone uses to reach this Mac: the Bonjour name when the host name is one (it
 * survives a new DHCP address), otherwise the first LAN IPv4 address; null without a network.
 */
export function uploadHost(hostname: string, addresses: readonly NetworkAddress[]): string | null {
  if (hostname.toLowerCase().endsWith('.local')) return hostname
  return lanAddress(addresses)
}

/** First IPv4 address another device can reach (not loopback, not link-local); null if none. */
export function lanAddress(addresses: readonly NetworkAddress[]): string | null {
  const found = addresses.find(
    (a) =>
      (a.family === 'IPv4' || a.family === 4) && !a.internal && !a.address.startsWith('169.254.')
  )
  return found?.address ?? null
}

export function uploadUrl(host: string, port: number, token: string): string {
  return `http://${host}:${port}/u/${token}`
}

/**
 * Which route a request hits: GET serves the page, POST takes one picture. Anything else,
 * including a wrong token, is null (answered with a plain 404). Query strings are ignored.
 */
export function matchRoute(
  method: string | undefined,
  url: string | undefined,
  token: string
): 'page' | 'upload' | null {
  if (!url || !token) return null
  const path = url.split('?')[0].replace(/\/$/, '')
  if (!path.startsWith('/u/') || !sameSecret(path.slice(3), token)) return null
  if (method === 'GET') return 'page'
  if (method === 'POST') return 'upload'
  return null
}

/** String comparison whose duration does not depend on where the strings differ. */
export function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** Declared content types the upload accepts; the bytes decide the actual type. */
const ACCEPTED_CONTENT_TYPES = new Set([
  '',
  'application/octet-stream',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/heic',
  'image/heif'
])

/**
 * Checks an upload's headers before the body is read. Returns the HTTP status and a plain German
 * reason (shown on the phone), or null if the body may be read.
 */
export function rejectUpload(
  contentType: string | undefined,
  contentLength: string | undefined
): { status: number; message: string } | null {
  const type = (contentType ?? '').split(';')[0].trim().toLowerCase()
  if (!ACCEPTED_CONTENT_TYPES.has(type)) {
    return { status: 415, message: 'Nur Fotos (JPEG, HEIC, PNG).' }
  }
  if (contentLength !== undefined && Number(contentLength) > MAX_UPLOAD_BYTES) {
    return { status: 413, message: tooLargeMessage() }
  }
  if (contentLength !== undefined && Number(contentLength) === 0) {
    return { status: 400, message: 'Leere Datei.' }
  }
  return null
}

/** Plain German reason why the upload server did not start (Id 25, heuristic 9). */
export function serverErrorText(code: string | undefined): string {
  if (code === 'EADDRINUSE') {
    return (
      `Der Empfang für das Handy (Port ${PHONE_UPLOAD_PORT}) ist schon belegt, vermutlich läuft ` +
      'SSF ein zweites Mal. Das andere SSF beenden und dieses neu starten.'
    )
  }
  return `Der Empfang für das Handy ist nicht gestartet${code ? ` (${code})` : ''}. SSF neu starten.`
}

export function tooLargeMessage(): string {
  return `Zu groß (höchstens ${MAX_UPLOAD_BYTES / 1024 / 1024} MB).`
}

const HEIC_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx'])
const HEIF_BRANDS = new Set(['heif', 'mif1', 'msf1'])

/**
 * The picture type from the file's first bytes, which decides the stored extension; null for
 * anything that is not a JPEG, PNG or HEIC/HEIF. The client's name and content type are not
 * trusted.
 */
export function sniffImageType(head: Uint8Array): UploadExtension | null {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpg'
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (head.length >= 8 && png.every((byte, i) => head[i] === byte)) return 'png'
  if (head.length >= 12 && ascii(head, 4, 8) === 'ftyp') {
    const brand = ascii(head, 8, 12)
    if (HEIC_BRANDS.has(brand)) return 'heic'
    if (HEIF_BRANDS.has(brand)) return 'heif'
  }
  return null
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end))
}

/**
 * Stored file name, chosen by the server: local arrival time plus a counter, e.g.
 * "phone-20261128-143012-007.jpg". Never derived from anything the client sends.
 */
export function uploadFileName(at: Date, counter: number, ext: UploadExtension): string {
  const pad = (n: number, width = 2): string => String(n).padStart(width, '0')
  const date = `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}`
  const time = `${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}`
  return `phone-${date}-${time}-${pad(counter % 1000, 3)}.${ext}`
}

/** Appends newly arrived pictures to an offer's selection, like clicking them (Id 29). */
export function appendSelection(selected: readonly string[], arrived: readonly string[]): string[] {
  const added = arrived.filter((id, i) => !selected.includes(id) && arrived.indexOf(id) === i)
  return [...selected, ...added]
}
