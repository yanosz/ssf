import {
  buildGetHandlingXml,
  buildReviseHandlingXml,
  handlingDaysOf,
  shippingDetailsXml
} from '@shared/ebay/handlingTime'
import { errorText } from '@shared/ebay/xml'
import {
  handlingToAsk,
  type HandlingChange,
  type HandlingTime,
  type HandlingTimesRead
} from '@shared/handlingUpdate'
import * as store from '../store'
import { userAccessToken } from './auth'
import { saveStatusFrom } from './listing'
import { tradingCall } from './trading'

/** Bearbeitungszeiten (Id 41): what eBay has for the running fixed-price listings, and changing it. */

/**
 * An error as a German sentence for the page. The app's own errors are German already; a lost
 * connection (`fetch failed`) or an HTTP status from eBay is not.
 */
function message(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  if (error instanceof TypeError)
    return 'eBay ist nicht erreichbar. Besteht eine Internetverbindung?'
  const http = /HTTP (\d+)/.exec(text)
  return http
    ? `eBay antwortet gerade nicht richtig (HTTP ${http[1]}). Bitte später noch einmal.`
    : text
}

/**
 * Asks eBay for the handling time of every listing the page shows. The same answer says whether
 * the listing still runs: one that sold, ended or was deleted gets its new status and drops out.
 */
export async function readHandlingTimes(): Promise<HandlingTimesRead> {
  const candidates = handlingToAsk(await store.listOffers(), new Date())
  const times: Record<string, HandlingTime> = {}
  if (candidates.length > 0) {
    let token: string
    try {
      token = await userAccessToken()
    } catch (error) {
      return { offers: await store.listOffers(), times, error: message(error) }
    }
    await Promise.all(
      candidates.map(async (offer) => {
        try {
          const item = await tradingCall('GetItem', buildGetHandlingXml(offer.ebay.itemId!), token)
          const now = await saveStatusFrom(offer, item)
          if (now.status !== 'live') return
          const days = handlingDaysOf(item)
          times[offer.id] =
            item.ack === 'Failure'
              ? { days: null, error: errorText(item) || 'eBay hat das Angebot nicht genannt.' }
              : { days, error: days === null ? 'eBay nennt keine Bearbeitungszeit.' : null }
        } catch (error) {
          console.error('handling time: GetItem failed', offer.ebay.itemId, error)
          times[offer.id] = { days: null, error: message(error) }
        }
      })
    )
  }
  return { offers: await store.listOffers(), times, error: null }
}

/**
 * Sets the handling time of one running listing: ReviseItem with the shipping options eBay has
 * for it now, then GetItem again, because eBay answers Success also when it changed nothing.
 * The offer keeps `shipByDate`, the post-office day the time was counted to. A refusal comes back
 * as `error` in plain German, not as an exception: the page shows it with the row. A listing
 * that sold or ended meanwhile gets that status, as on start (Id 9).
 */
export async function setHandlingTime(
  offerId: string,
  days: number,
  shipByDate: string
): Promise<HandlingChange> {
  let offer = await store.getOffer(offerId)
  try {
    const itemId = offer.ebay.itemId
    if (!itemId || offer.status !== 'live') throw new Error('Das Angebot läuft nicht bei eBay.')
    const token = await userAccessToken()
    const before = await tradingCall('GetItem', buildGetHandlingXml(itemId), token)
    offer = await saveStatusFrom(offer, before)
    if (offer.status !== 'live') throw new Error('Das Angebot läuft nicht mehr bei eBay.')
    if (before.ack === 'Failure') {
      throw new Error(errorText(before) || 'eBay hat das Angebot nicht genannt.')
    }
    const revised = await tradingCall(
      'ReviseItem',
      buildReviseHandlingXml(itemId, days, shippingDetailsXml(before)),
      token
    )
    if (revised.ack === 'Failure' || revised.ack === 'PartialFailure') {
      throw new Error(`eBay lehnt die Änderung ab: ${errorText(revised)}`)
    }
    const after = handlingDaysOf(await tradingCall('GetItem', buildGetHandlingXml(itemId), token))
    console.log(
      `handling time ${itemId}: ${handlingDaysOf(before)} -> ${days} business days, eBay now says ${after}`
    )
    if (after !== days) {
      throw new Error(
        `eBay hat die Änderung angenommen, aber nicht übernommen: Dort ${
          after === null ? 'steht keine Bearbeitungszeit' : `stehen weiter ${after} Werktage`
        }.`
      )
    }
    offer = await store.saveOffer({ ...offer, shipByDate })
    return { offer, error: null }
  } catch (error) {
    console.error('handling time: change failed', offerId, error)
    return { offer, error: message(error) }
  }
}
