import { parseTradingResponse, type TradingResponse } from '@shared/ebay/xml'

const HOSTS = { sandbox: 'https://api.sandbox.ebay.com', production: 'https://api.ebay.com' }
const SITE_GERMANY = '77'
const COMPATIBILITY_LEVEL = '1365'

export function tradingEnv(): keyof typeof HOSTS {
  return process.env.EBAY_ENV === 'production' ? 'production' : 'sandbox'
}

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
  const response = await fetch(`${HOSTS[tradingEnv()]}/ws/api.dll`, {
    method: 'POST',
    headers: { ...headers(callName, token), 'Content-Type': 'text/xml' },
    body: xml
  })
  if (!response.ok) throw new Error(`eBay ${callName}: HTTP ${response.status}`)
  return parseTradingResponse(await response.text())
}

/** UploadSiteHostedPictures: JPEG bytes in, eBay-hosted URL out (valid 30 days unused). */
export async function uploadPicture(jpeg: Buffer, name: string, token: string): Promise<string> {
  const xml = `<?xml version="1.0" encoding="utf-8"?><UploadSiteHostedPicturesRequest xmlns="urn:ebay:apis:eBLBaseComponents"><PictureName>${name}</PictureName><ExtensionInDays>30</ExtensionInDays></UploadSiteHostedPicturesRequest>`
  const form = new FormData()
  form.append('XML Payload', new Blob([xml], { type: 'text/xml' }), 'payload.xml')
  form.append('dummy', new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' }), 'picture.jpg')
  const response = await fetch(`${HOSTS[tradingEnv()]}/ws/api.dll`, {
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
