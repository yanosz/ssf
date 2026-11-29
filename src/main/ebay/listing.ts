import { shell } from 'electron'
import { buildAddItemXml, buildEndItemXml, listingInputFromOffer } from '@shared/ebay/addItem'
import { errorText } from '@shared/ebay/xml'
import { scheduledStart } from '@shared/listingChecks'
import type { Offer, Picture } from '@shared/types'
import { loadConfig } from '../config'
import { ebayPictures } from '@shared/pictureVariant'
import { renderEbayPicture, imageSize } from '../pictures/variants'
import * as store from '../store'
import { userAccessToken } from './auth'
import { ensureSetup } from './setup'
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
  // The one-time account setup (Id 10) runs by itself with the first listing; having to find
  // "eBay einrichten" in Einstellungen first was a dead end. It does nothing once it is done.
  let config = await loadConfig()
  if (!config.ebaySetup || config.ebaySetup.env !== tradingEnv()) {
    try {
      config = await ensureSetup()
    } catch (error) {
      throw new Error(
        `Das eBay-Konto konnte nicht eingerichtet werden (Zahlungs- und Rücknahme-Richtlinie): ${
          error instanceof Error ? error.message : String(error)
        }`,
        { cause: error }
      )
    }
  }
  if (!config.ebaySetup) throw new Error('Das eBay-Konto ist nicht eingerichtet.')
  if (!config.seller.postalCode || !config.seller.city) {
    throw new Error('Postleitzahl und Ort fehlen (Einstellungen).')
  }
  return { ...config.seller, ...config.ebaySetup }
}

/** Uploads the offer's pictures as ebayPictures lists them and returns eBay-hosted URLs. */
async function uploadPictures(
  offer: Offer,
  pictures: Map<string, Picture>,
  token: string
): Promise<string[]> {
  const urls: string[] = []
  for (const [index, spec] of ebayPictures(offer).entries()) {
    const picture = pictures.get(spec.pictureId)
    if (!picture) throw new Error('Ein Bild ist nicht mehr im Ordner.')
    const jpeg = await renderEbayPicture(picture, spec)
    const { width, height } = imageSize(jpeg)
    if (Math.max(width, height) < 500) {
      throw new Error(
        `Bild „${picture.fileName}“ ist zu klein für eBay (${width} × ${height} px, mindestens 500 px).`
      )
    }
    urls.push(await uploadPicture(jpeg, `${offer.id}-${index}`, token))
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

/**
 * Asks eBay for every scheduled or live offer whether it ended, sold or still runs (Id 9),
 * and saves the new status. Errors for single items are logged, not thrown.
 */
export async function refreshStatuses(): Promise<Offer[]> {
  const offers = await store.listOffers()
  const open = offers.filter(
    (o) => (o.status === 'scheduled' || o.status === 'live') && o.ebay.itemId
  )
  if (open.length === 0) return offers
  let token: string
  try {
    token = await userAccessToken()
  } catch {
    return offers
  }
  for (const offer of open) {
    try {
      const xml = `<?xml version="1.0" encoding="utf-8"?><GetItemRequest xmlns="urn:ebay:apis:eBLBaseComponents"><ItemID>${offer.ebay.itemId}</ItemID><OutputSelector>ListingStatus</OutputSelector><OutputSelector>QuantitySold</OutputSelector><OutputSelector>StartTime</OutputSelector></GetItemRequest>`
      const item = await tradingCall('GetItem', xml, token)
      if (item.ack === 'Failure') continue
      const listingStatus = item.get('ListingStatus')
      const sold = Number(item.get('QuantitySold') ?? '0') > 0
      const started = item.get('StartTime')
      let status = offer.status
      if (listingStatus === 'Completed' || listingStatus === 'Ended')
        status = sold ? 'sold' : 'ended'
      else if (listingStatus === 'Active' && started && new Date(started) <= new Date())
        status = 'live'
      if (status !== offer.status) {
        await store.saveOffer({
          ...offer,
          status,
          ebay: {
            ...offer.ebay,
            liveSince: status === 'live' ? (offer.ebay.liveSince ?? started) : offer.ebay.liveSince
          }
        })
      }
    } catch (error) {
      console.error('status refresh failed', offer.ebay.itemId, error)
    }
  }
  return store.listOffers()
}
