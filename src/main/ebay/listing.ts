import { shell } from 'electron'
import { buildAddItemXml, buildEndItemXml, listingInputFromOffer } from '@shared/ebay/addItem'
import { errorText } from '@shared/ebay/xml'
import { scheduledStart } from '@shared/listingChecks'
import type { Offer, Picture } from '@shared/types'
import { loadConfig } from '../config'
import { renderUpload } from '../pictures/variants'
import * as store from '../store'
import { userAccessToken } from './auth'
import { tradingCall, tradingEnv, uploadPicture } from './trading'

function itemUrl(itemId: string): string {
  return tradingEnv() === 'production'
    ? `https://www.ebay.de/itm/${itemId}`
    : `https://www.sandbox.ebay.de/itm/${itemId}`
}

async function setupOrThrow(): Promise<{
  postalCode: string
  city: string
  paymentPolicyId: string
  returnPolicyId: string
}> {
  const config = await loadConfig()
  if (!config.ebaySetup || config.ebaySetup.env !== tradingEnv()) {
    throw new Error('eBay ist noch nicht eingerichtet (Einstellungen > eBay einrichten).')
  }
  if (!config.seller.postalCode || !config.seller.city) {
    throw new Error('Postleitzahl und Ort fehlen (Einstellungen).')
  }
  return { ...config.seller, ...config.ebaySetup }
}

/** Uploads the offer's pictures (variants where chosen) and returns eBay-hosted URLs. */
async function uploadPictures(
  offer: Offer,
  pictures: Map<string, Picture>,
  token: string
): Promise<string[]> {
  const urls: string[] = []
  for (const id of offer.pictureIds.slice(0, 12)) {
    const picture = pictures.get(id)
    if (!picture) throw new Error('Ein Bild ist nicht mehr im Ordner.')
    const jpeg = await renderUpload(picture, offer.pictureVariants[id] ?? null)
    urls.push(await uploadPicture(jpeg, `${offer.id}-${id}`, token))
  }
  return urls
}

/**
 * Creates the listing on eBay, scheduled 21 days ahead (Id 9): upload pictures, VerifyAddItem,
 * AddItem. Saves item id, URL and status "scheduled"; opens the listing in the browser.
 */
export async function createScheduledListing(
  offerId: string,
  pictures: Map<string, Picture>
): Promise<Offer> {
  const offer = await store.getOffer(offerId)
  const setup = await setupOrThrow()
  const token = await userAccessToken()
  const now = new Date()
  const start = scheduledStart(now)
  start.setSeconds(0, 0)
  const pictureUrls = await uploadPictures(offer, pictures, token)
  const input = listingInputFromOffer(offer, pictureUrls, setup, now, start.toISOString())

  const verify = await tradingCall('VerifyAddItem', buildAddItemXml('VerifyAddItem', input), token)
  if (verify.ack === 'Failure' || verify.ack === 'PartialFailure') {
    throw new Error(`eBay lehnt das Angebot ab:\n${errorText(verify)}`)
  }
  const added = await tradingCall('AddItem', buildAddItemXml('AddItem', input), token)
  const itemId = added.get('ItemID')
  if (!itemId) throw new Error(`eBay hat kein Angebot angelegt:\n${errorText(added)}`)

  const saved = await store.saveOffer({
    ...offer,
    status: 'scheduled',
    ebay: {
      itemId,
      url: itemUrl(itemId),
      scheduledFor: start.toISOString(),
      liveSince: null,
      pictureUrls
    }
  })
  void shell.openExternal(saved.ebay.url!)
  return saved
}

/** "Jetzt online stellen": end the scheduled listing and list again without a schedule. */
export async function publishNow(offerId: string): Promise<Offer> {
  const offer = await store.getOffer(offerId)
  if (!offer.ebay.itemId) throw new Error('Kein geplantes Angebot bei eBay.')
  const setup = await setupOrThrow()
  const token = await userAccessToken()
  const ended = await tradingCall('EndItem', buildEndItemXml(offer.ebay.itemId), token)
  if (ended.ack === 'Failure')
    throw new Error(`Geplantes Angebot konnte nicht beendet werden:\n${errorText(ended)}`)
  const input = listingInputFromOffer(offer, offer.ebay.pictureUrls, setup, new Date(), null)
  const added = await tradingCall('AddItem', buildAddItemXml('AddItem', input), token)
  const itemId = added.get('ItemID')
  if (!itemId) throw new Error(`eBay hat das Angebot nicht online gestellt:\n${errorText(added)}`)
  const saved = await store.saveOffer({
    ...offer,
    status: 'live',
    ebay: {
      ...offer.ebay,
      itemId,
      url: itemUrl(itemId),
      scheduledFor: null,
      liveSince: new Date().toISOString()
    }
  })
  void shell.openExternal(saved.ebay.url!)
  return saved
}

/** "Verwerfen": end the scheduled listing on eBay; the offer stays in the app as discarded. */
export async function discardListing(offerId: string): Promise<Offer> {
  const offer = await store.getOffer(offerId)
  if (!offer.ebay.itemId) throw new Error('Kein geplantes Angebot bei eBay.')
  const token = await userAccessToken()
  const ended = await tradingCall('EndItem', buildEndItemXml(offer.ebay.itemId), token)
  if (ended.ack === 'Failure')
    throw new Error(`Angebot konnte nicht beendet werden:\n${errorText(ended)}`)
  return store.saveOffer({
    ...offer,
    status: 'discarded',
    ebay: { ...offer.ebay, scheduledFor: null }
  })
}
