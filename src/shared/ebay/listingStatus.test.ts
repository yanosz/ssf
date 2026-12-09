import { describe, expect, it } from 'vitest'
import {
  listingGone,
  relistedItemId,
  relistedStatus,
  statusFromGetItem
} from './listingStatus'
import { parseTradingResponse, type TradingResponse } from './xml'

/** GetItem answers as eBay production gave them on 2026-12-03 (shortened). */
const deleted = parseTradingResponse(
  `<GetItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Failure</Ack><Errors><ShortMessage>Artikel kann nicht aufgerufen werden.</ShortMessage><LongMessage>Auf den Artikel kann nicht zugegriffen werden, da entweder das Angebot entfernt wurde oder Sie nicht der Verkäufer sind.</LongMessage><ErrorCode>17</ErrorCode><SeverityCode>Error</SeverityCode><ErrorParameters ParamID="0"><Value>147712597745</Value></ErrorParameters><ErrorClassification>RequestError</ErrorClassification></Errors><Item/></GetItemResponse>`
)
const item = (status: string, sold: number, start: string): TradingResponse =>
  parseTradingResponse(
    `<GetItemResponse><Ack>Success</Ack><Item><ListingDetails><StartTime>${start}</StartTime></ListingDetails><SellingStatus><QuantitySold>${sold}</QuantitySold><ListingStatus>${status}</ListingStatus></SellingStatus></Item></GetItemResponse>`
  )
const failure = (code: string, severity = 'Error'): TradingResponse =>
  parseTradingResponse(
    `<EndItemResponse><Ack>Failure</Ack><Errors><ShortMessage>x</ShortMessage><ErrorCode>${code}</ErrorCode><SeverityCode>${severity}</SeverityCode></Errors></EndItemResponse>`
  )
const now = new Date('2026-12-03T18:00:00Z')

describe('listingGone', () => {
  it('is true for error 17, whatever the text says', () => {
    expect(listingGone(deleted)).toBe(true)
    expect(listingGone(failure('17'))).toBe(true)
  })

  it('is false for other errors, a warning 17, and normal answers', () => {
    // 1047: EndItem on a listing that has already ended
    expect(listingGone(failure('1047'))).toBe(false)
    expect(listingGone(failure('17', 'Warning'))).toBe(false)
    expect(listingGone(item('Completed', 0, '2026-11-30T11:06:58.000Z'))).toBe(false)
    expect(listingGone(item('Completed', 1, '2026-11-30T11:06:58.000Z'))).toBe(false)
    expect(listingGone(parseTradingResponse('<html>Bad Gateway</html>'))).toBe(false)
  })
})

describe('statusFromGetItem', () => {
  it('marks a listing that no longer exists as deleted', () => {
    expect(statusFromGetItem('scheduled', deleted, now)).toBe('deleted')
    expect(statusFromGetItem('live', deleted, now)).toBe('deleted')
  })

  it('tells a sale from an end without one; never deleted', () => {
    expect(statusFromGetItem('live', item('Completed', 1, '2026-11-29T16:56:02Z'), now)).toBe(
      'sold'
    )
    expect(statusFromGetItem('live', item('Completed', 0, '2026-11-30T11:06:58Z'), now)).toBe(
      'ended'
    )
    expect(statusFromGetItem('live', item('Ended', 0, '2026-11-30T11:06:58Z'), now)).toBe('ended')
  })

  it('goes live once the start has passed, stays scheduled before', () => {
    expect(statusFromGetItem('scheduled', item('Active', 0, '2026-12-01T10:00:00Z'), now)).toBe(
      'live'
    )
    expect(statusFromGetItem('scheduled', item('Active', 0, '2026-12-24T17:57:00Z'), now)).toBe(
      'scheduled'
    )
  })

  it('keeps the status on any other failure', () => {
    expect(statusFromGetItem('scheduled', failure('931'), now)).toBe('scheduled')
    expect(statusFromGetItem('live', parseTradingResponse('garbage'), now)).toBe('live')
  })

  it('keeps an ended offer ended, also when eBay no longer finds its listing', () => {
    expect(statusFromGetItem('ended', endedAuction, now)).toBe('ended')
    expect(statusFromGetItem('ended', deleted, now)).toBe('ended')
  })
})

/**
 * Production, 2026-12-09: the auction of the Besteckset, ended by hand and relisted on ebay.de a
 * minute later at a fixed price with Preisvorschlag; the relisted one sold on 2026-12-06. Also
 * the I Robot DVD, relisted the same way and still running. Shortened; the relisted listings name
 * their parent as RelistParentID, which is no relist.
 */
const relistedAuction = parseTradingResponse(
  `<GetItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack><Item><ListingDetails><StartTime>2026-11-30T11:06:58.000Z</StartTime><EndTime>2026-12-01T08:58:14.000Z</EndTime><RelistedItemID>147706462467</RelistedItemID><EndingReason>NotAvailable</EndingReason></ListingDetails><ListingType>Chinese</ListingType><SellingStatus><QuantitySold>0</QuantitySold><ListingStatus>Completed</ListingStatus></SellingStatus></Item></GetItemResponse>`
)
const relistSold = parseTradingResponse(
  `<GetItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack><Item><ListingDetails><StartTime>2026-12-01T08:59:19.000Z</StartTime><EndTime>2026-12-06T21:08:14.000Z</EndTime></ListingDetails><ListingType>FixedPriceItem</ListingType><RelistParentID>147705036807</RelistParentID><SellingStatus><QuantitySold>1</QuantitySold><ListingStatus>Completed</ListingStatus></SellingStatus></Item></GetItemResponse>`
)
const relistRunning = parseTradingResponse(
  `<GetItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack><Item><ListingDetails><StartTime>2026-12-01T19:41:41.000Z</StartTime><EndTime>2027-01-01T19:41:41.000Z</EndTime></ListingDetails><ListingType>FixedPriceItem</ListingType><RelistParentID>147705496741</RelistParentID><SellingStatus><QuantitySold>0</QuantitySold><ListingStatus>Active</ListingStatus></SellingStatus></Item></GetItemResponse>`
)
/** An auction that ended early without a relist (Joma Triathlonanzug). */
const endedAuction = parseTradingResponse(
  `<GetItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack><Item><ListingDetails><StartTime>2026-11-30T11:03:07.000Z</StartTime><EndTime>2026-11-30T12:39:39.000Z</EndTime><EndingReason>NotAvailable</EndingReason></ListingDetails><ListingType>Chinese</ListingType><SellingStatus><QuantitySold>0</QuantitySold><ListingStatus>Completed</ListingStatus></SellingStatus></Item></GetItemResponse>`
)
const later = new Date('2026-12-09T10:00:00Z')

describe('relistedItemId', () => {
  it('names the listing that took the place of an ended one', () => {
    expect(relistedItemId(relistedAuction)).toBe('147706462467')
  })

  it('is null without a relist, and for failures', () => {
    expect(relistedItemId(endedAuction)).toBeNull()
    expect(relistedItemId(relistSold)).toBeNull()
    expect(relistedItemId(relistRunning)).toBeNull()
    expect(relistedItemId(deleted)).toBeNull()
    expect(relistedItemId(parseTradingResponse('garbage'))).toBeNull()
  })
})

describe('relistedStatus', () => {
  it('is the status of the relisted listing: sold, live, ended', () => {
    expect(relistedStatus(relistSold, later)).toBe('sold')
    expect(relistedStatus(relistRunning, later)).toBe('live')
    expect(relistedStatus(endedAuction, later)).toBe('ended')
  })

  it('counts a relisted listing before its start as scheduled', () => {
    expect(relistedStatus(item('Active', 0, '2026-12-24T17:57:00Z'), later)).toBe('scheduled')
  })

  it('is deleted for a relisted listing deleted by hand', () => {
    expect(relistedStatus(deleted, later)).toBe('deleted')
  })

  it('is null when eBay could not be asked', () => {
    expect(relistedStatus(failure('931'), later)).toBeNull()
    expect(relistedStatus(parseTradingResponse('<html>Bad Gateway</html>'), later)).toBeNull()
  })
})
