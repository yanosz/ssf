import { describe, expect, it } from 'vitest'
import { listingGone, statusFromGetItem } from './listingStatus'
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
})
