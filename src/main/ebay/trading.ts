import { parseTradingResponse, type TradingResponse } from '@shared/ebay/xml'
import { bridgedFetch } from '../debug/bridge'
import { ebayApiHost, ebayEnv } from './env'

const MEDIA_UPLOAD_URL = 'https://apim.ebay.com/commerce/media/v1_beta/image/create_image_from_file'
const SITE_GERMANY = '77'
const COMPATIBILITY_LEVEL = '1365'

function headers(callName: string, token: string): Record<string, string> {
  return {
    'X-EBAY-API-IAF-TOKEN': token,
    'X-EBAY-API-SITEID': SITE_GERMANY,
    'X-EBAY-API-COMPATIBILITY-LEVEL': COMPATIBILITY_LEVEL,
    'X-EBAY-API-CALL-NAME': callName
  }
}

/** One Trading API call (XML in, parsed response out). Throws on transport errors only. */
export async function tradingCall(
  callName: string,
  xml: string,
  token: string
): Promise<TradingResponse> {
  const response = await bridgedFetch(callName, `${ebayApiHost()}/ws/api.dll`, {
    method: 'POST',
    headers: { ...headers(callName, token), 'Content-Type': 'text/xml' },
    body: xml
  })
  if (!response.ok) throw new Error(`eBay ${callName}: HTTP ${response.status}`)
  return parseTradingResponse(await response.text())
}

/**
 * Uploads a picture to eBay's picture hosting: JPEG bytes in, eBay-hosted URL out (valid 30 days
 * unused). Production uses the Media API: there the Trading call UploadSiteHostedPictures
 * answers HTTP 404 "Resource not found" for an OAuth user token, whatever the request looks
 * like (measured 2026-11-29; the same token passes GetUser). The sandbox keeps the Trading
 * call, which is what was verified there (2026-10-28).
 */
export async function uploadPicture(jpeg: Buffer, name: string, token: string): Promise<string> {
  return ebayEnv() === 'production'
    ? uploadViaMediaApi(jpeg, token)
    : uploadViaTrading(jpeg, name, token)
}

/** Media API createImageFromFile: multipart field "image", answers 201 with the hosted URL. */
async function uploadViaMediaApi(jpeg: Buffer, token: string): Promise<string> {
  const form = new FormData()
  form.append('image', new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' }), 'picture.jpg')
  const response = await bridgedFetch('media-upload', MEDIA_UPLOAD_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    body: form
  })
  const text = await response.text()
  let data: { imageUrl?: string; errors?: { message?: string; longMessage?: string }[] } = {}
  try {
    data = JSON.parse(text) as typeof data
  } catch {
    // no JSON body
  }
  if (!response.ok || !data.imageUrl) {
    const reason = data.errors?.[0]?.longMessage ?? data.errors?.[0]?.message
    throw new Error(`eBay Bildupload: ${reason ?? `HTTP ${response.status}`}`)
  }
  return data.imageUrl
}

async function uploadViaTrading(jpeg: Buffer, name: string, token: string): Promise<string> {
  const xml = `<?xml version="1.0" encoding="utf-8"?><UploadSiteHostedPicturesRequest xmlns="urn:ebay:apis:eBLBaseComponents"><PictureName>${name}</PictureName><ExtensionInDays>30</ExtensionInDays></UploadSiteHostedPicturesRequest>`
  const form = new FormData()
  form.append('XML Payload', new Blob([xml], { type: 'text/xml' }), 'payload.xml')
  form.append('dummy', new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' }), 'picture.jpg')
  const response = await bridgedFetch('UploadSiteHostedPictures', `${ebayApiHost()}/ws/api.dll`, {
    method: 'POST',
    headers: headers('UploadSiteHostedPictures', token),
    body: form
  })
  if (!response.ok) throw new Error(`eBay Bildupload: HTTP ${response.status}`)
  const parsed = parseTradingResponse(await response.text())
  const url = parsed.get('FullURL')
  if (!url) {
    throw new Error(
      `eBay Bildupload fehlgeschlagen: ${parsed.errors.map((e) => e.message).join(' ')}`
    )
  }
  return url
}

/**
 * An error as a German sentence for the page. The app's own errors are German already; a lost
 * connection (`fetch failed`) or an HTTP status from eBay is not.
 */
export function ebayErrorMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  if (error instanceof TypeError)
    return 'eBay ist nicht erreichbar. Besteht eine Internetverbindung?'
  const http = /HTTP (\d+)/.exec(text)
  return http
    ? `eBay antwortet gerade nicht richtig (HTTP ${http[1]}). Bitte später noch einmal.`
    : text
}
