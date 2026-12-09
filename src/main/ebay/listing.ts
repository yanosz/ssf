import { shell } from 'electron'
import {
  buildAddItemXml,
  buildEndItemXml,
  listingInputFromOffer,
  type ListingInput,
  type SellerSetup
} from '@shared/ebay/addItem'
import {
  listingGone,
  MAX_RELISTS,
  relistedItemId,
  relistedStatus,
  statusFromGetItem
} from '@shared/ebay/listingStatus'
import { errorText, type TradingResponse } from '@shared/ebay/xml'
import { scheduledStart } from '@shared/listingChecks'
import { mapLimit } from '@shared/mapLimit'
import { failureText, statusChanges, type StatusRefresh } from '@shared/statusRefresh'
import type { Offer, Picture } from '@shared/types'
import { loadConfig } from '../config'
import { ebayPictures } from '@shared/pictureVariant'
import { renderEbayImage, imageSize } from '../pictures/variants'
import * as store from '../store'
import { userAccessToken } from './auth'
import { ebayEnv } from './env'
import { ebayErrorMessage, tradingCall, uploadPicture } from './trading'

function itemUrl(itemId: string): string {
  return ebayEnv() === 'production'
    ? `https://www.ebay.de/itm/${itemId}`
    : `https://www.sandbox.ebay.de/itm/${itemId}`
}

/** PLZ and Ort from Einstellungen; a listing cannot do without them. */
async function sellerOrThrow(): Promise<SellerSetup> {
  const { seller } = await loadConfig()
  if (!seller.postalCode || !seller.city) {
    throw new Error('Postleitzahl und Ort fehlen (Einstellungen).')
  }
  return seller
}

/** Uploads the offer's pictures as ebayPictures lists them and returns eBay-hosted URLs. */
async function uploadPictures(
  offer: Offer,
  pictures: Map<string, Picture>,
  token: string
): Promise<string[]> {
  const urls: string[] = []
  for (const [index, spec] of ebayPictures(offer).entries()) {
    const jpeg = await renderEbayImage(spec, pictures)
    const { width, height } = imageSize(jpeg)
    if (Math.max(width, height) < 500) {
      throw new Error(
        `Bild „${pictures.get(spec.pictureId)?.fileName}“ ist zu klein für eBay (${width} × ${height} px, mindestens 500 px).`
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
  const setup = await sellerOrThrow()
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

/**
 * "Jetzt online stellen" (Id 9). A scheduled offer: end the scheduled listing and list again
 * without a schedule, with the pictures uploaded for it. If eBay no longer has the scheduled
 * listing (deleted on ebay.de), nothing is listed: the offer comes back as "deleted" and the
 * renderer asks whether to list it anew. A deleted offer: upload the pictures again (those of a
 * deleted listing may be gone) and list it without a schedule.
 */
export async function publishNow(offerId: string, pictures: Map<string, Picture>): Promise<Offer> {
  const offer = await store.getOffer(offerId)
  if (offer.status === 'deleted') {
    const setup = await sellerOrThrow()
    const token = await userAccessToken()
    const pictureUrls = await uploadPictures(offer, pictures, token)
    const input = listingInputFromOffer(offer, pictureUrls, setup, new Date(), null)
    return listNow({ ...offer, ebay: { ...offer.ebay, pictureUrls } }, input, token)
  }
  if (offer.status !== 'scheduled' || !offer.ebay.itemId) {
    throw new Error('Kein geplantes Angebot bei eBay.')
  }
  const setup = await sellerOrThrow()
  const token = await userAccessToken()
  // Built first: if the offer cannot be listed as it is (e.g. the ship-by day has passed), the
  // planned listing must still be there afterwards.
  const input = listingInputFromOffer(offer, offer.ebay.pictureUrls, setup, new Date(), null)
  const ended = await tradingCall('EndItem', buildEndItemXml(offer.ebay.itemId), token)
  if (listingGone(ended)) return markDeleted(offer)
  if (ended.ack === 'Failure')
    throw new Error(`Geplantes Angebot konnte nicht beendet werden:\n${errorText(ended)}`)
  return listNow(offer, input, token)
}

/** AddItem without a schedule; saves the offer as live and opens the listing. */
async function listNow(offer: Offer, input: ListingInput, token: string): Promise<Offer> {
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

/** eBay no longer has the listing (Id 9): the offer stops claiming it, keeping the item id. */
function markDeleted(offer: Offer): Promise<Offer> {
  return store.updateOffer(offer.id, (now) => ({
    ...now,
    status: 'deleted',
    ebay: { ...now.ebay, url: null, scheduledFor: null }
  }))
}

/**
 * "Verwerfen": end the scheduled listing on eBay; the offer stays in the app as discarded.
 * alreadyGone: eBay no longer had the listing (deleted on ebay.de), so there was nothing to end.
 */
export async function discardListing(
  offerId: string
): Promise<{ offer: Offer; alreadyGone: boolean }> {
  const offer = await store.getOffer(offerId)
  if (!offer.ebay.itemId) throw new Error('Kein geplantes Angebot bei eBay.')
  const token = await userAccessToken()
  const ended = await tradingCall('EndItem', buildEndItemXml(offer.ebay.itemId), token)
  const alreadyGone = listingGone(ended)
  if (ended.ack === 'Failure' && !alreadyGone)
    throw new Error(`Angebot konnte nicht beendet werden:\n${errorText(ended)}`)
  const saved = await store.saveOffer({
    ...offer,
    status: 'discarded',
    ebay: { ...offer.ebay, scheduledFor: null, url: alreadyGone ? null : offer.ebay.url }
  })
  return { offer: saved, alreadyGone }
}

/** GetItem with what the start refresh needs (Id 9). */
function statusRequestXml(itemId: string): string {
  return `<?xml version="1.0" encoding="utf-8"?><GetItemRequest xmlns="urn:ebay:apis:eBLBaseComponents"><ItemID>${itemId}</ItemID><OutputSelector>ListingStatus</OutputSelector><OutputSelector>QuantitySold</OutputSelector><OutputSelector>StartTime</OutputSelector><OutputSelector>RelistedItemID</OutputSelector></GetItemRequest>`
}

/** GetItem calls of the start refresh at a time: one after the other took several seconds. */
const PARALLEL_REQUESTS = 4

/** The start refresh that is running; a second call while it runs gets the same one. */
let refreshing: Promise<StatusRefresh> | null = null

/**
 * Asks eBay for every scheduled, live or ended offer whether it ended, sold, still runs, no
 * longer exists or was relisted (Id 9), saves what changed and says what changed and what could
 * not be asked. Runs once at a time: React's StrictMode starts the app's effects twice in dev.
 */
export function refreshStatuses(): Promise<StatusRefresh> {
  refreshing ??= askEbayForStatuses().finally(() => {
    refreshing = null
  })
  return refreshing
}

async function askEbayForStatuses(): Promise<StatusRefresh> {
  const startedAt = Date.now()
  const before = await store.listOffers()
  const open = before.filter(
    (o) =>
      (o.status === 'scheduled' || o.status === 'live' || o.status === 'ended') && o.ebay.itemId
  )
  if (open.length === 0) return { offers: before, asked: 0, changes: [], problem: null }
  let token: string
  try {
    token = await userAccessToken()
  } catch (error) {
    const problem = failureText(open.length, open.length, ebayErrorMessage(error))
    return { offers: before, asked: open.length, changes: [], problem }
  }
  // each offer is its own file and its saves are queued, so offers can be asked at once
  const failures = await mapLimit(open, PARALLEL_REQUESTS, async (offer) => {
    try {
      const item = await tradingCall('GetItem', statusRequestXml(offer.ebay.itemId!), token)
      if (relistedItemId(item)) return await followRelists(offer, item, token)
      await saveStatusFrom(offer, item)
      // an ended offer's listing may be gone from eBay after a while: no failure (Id 9)
      if (item.ack === 'Failure' && !listingGone(item) && offer.status !== 'ended')
        return errorText(item) || 'eBay hat das Angebot nicht genannt.'
      return null
    } catch (error) {
      console.error('status refresh failed', offer.ebay.itemId, error)
      return ebayErrorMessage(error)
    }
  })
  const offers = await store.listOffers()
  const changes = statusChanges(open, offers)
  const failed = failures.filter((reason): reason is string => reason !== null)
  const problem = failed.length > 0 ? failureText(failed.length, open.length, failed[0]) : null
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
  console.log(
    `status refresh: asked about ${open.length} offers in ${seconds} s, ${changes.length} changed, ${failed.length} failed`
  )
  return { offers, asked: open.length, changes, problem }
}

/**
 * The offer's listing was relisted, by hand on ebay.de or by eBay (Id 9): the offer follows it,
 * through a chain of relists up to MAX_RELISTS, and takes the item id, URL and status of the
 * newest listing. Price, format and everything else stay as the app has them. Returns why eBay
 * could not be asked about the newest listing, null when it could.
 */
async function followRelists(
  offer: Offer,
  item: TradingResponse,
  token: string
): Promise<string | null> {
  let itemId = offer.ebay.itemId!
  let answer = item
  for (let step = 0; step < MAX_RELISTS; step++) {
    const next = relistedItemId(answer)
    if (!next) break
    itemId = next
    answer = await tradingCall('GetItem', statusRequestXml(itemId), token)
  }
  const now = new Date()
  const status = relistedStatus(answer, now)
  if (!status) {
    console.error('status refresh: relisted item not readable', offer.ebay.itemId, '->', itemId)
    return errorText(answer) || 'eBay hat das neu eingestellte Angebot nicht genannt.'
  }
  console.log(`status refresh: ${offer.ebay.itemId} relisted as ${itemId}, now ${status}`)
  const started = answer.get('StartTime')
  const ran = status === 'live' || status === 'sold' || status === 'ended'
  await store.updateOffer(offer.id, (saved) => ({
    ...saved,
    status,
    ebay: {
      ...saved.ebay,
      itemId,
      url: status === 'deleted' ? null : itemUrl(itemId),
      scheduledFor: status === 'scheduled' ? started : null,
      liveSince: ran ? started : null
    }
  }))
  return null
}

/**
 * Saves what a GetItem answer (ListingStatus, QuantitySold, StartTime) on the offer's own listing
 * says: sold, ended, live or deleted (Id 9). Returns the offer as it is then.
 */
export async function saveStatusFrom(offer: Offer, item: TradingResponse): Promise<Offer> {
  const status = statusFromGetItem(offer.status, item, new Date())
  if (status === 'deleted') return markDeleted(offer)
  if (status === offer.status) return offer
  const started = item.get('StartTime')
  return store.updateOffer(offer.id, (saved) => ({
    ...saved,
    status,
    ebay: {
      ...saved.ebay,
      liveSince: status === 'live' ? (saved.ebay.liveSince ?? started) : saved.ebay.liveSince
    }
  }))
}
