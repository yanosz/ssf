import { describe, expect, it } from 'vitest'
import type { Offer } from '../types'
import {
  buildAddItemXml,
  buildReviseItemXml,
  buildReviseMinOfferXml,
  listingInputFromOffer
} from './addItem'
import {
  deletedFields,
  formatProblem,
  LISTING_PARTS,
  notRunningText,
  partsText,
  sentListingOf,
  unsentParts
} from './revise'

const offer = {
  id: 'o1',
  status: 'live',
  title: 'Butlers Tischkicker <Mini>',
  bullets: ['Maße: 51 x 31 cm'],
  description: 'Kleiner Tischkicker.',
  conditionText: 'Karton mit Lagerspuren',
  ebayCategory: { id: '22564', path: 'Sport > Kicker > Tische' },
  conditionId: '3000',
  format: 'fixedPrice',
  startPriceEur: 5,
  buyNowPriceEur: 12,
  durationDays: 10,
  shipByDate: '2026-12-16',
  aspects: [{ name: 'Marke', value: 'Butlers' }],
  dimensionsCm: { length: 51, width: 31, height: 10 },
  weightKg: 2.5,
  shippingCheapTierId: null,
  shippingInsuredTierId: null,
  pictureIds: ['a', 'b'],
  ebaySet: null,
  ebay: {
    itemId: '147707799336',
    url: 'https://www.ebay.de/itm/147707799336',
    scheduledFor: null,
    liveSince: '2026-12-01T19:49:58.000Z',
    pictureUrls: ['https://i.ebayimg.com/1.jpg', 'https://i.ebayimg.com/2.jpg']
  }
} as unknown as Offer

const setup = { postalCode: '10115', city: 'Berlin' }
const now = new Date(2026, 11, 12, 18)
/** The offer as it is right after it went to eBay. */
const sentNow = (o: Offer): Offer => ({ ...o, ebay: { ...o.ebay, sent: sentListingOf(o, now) } })

describe('unsentParts: what of a listed offer is only in the app (Id 9)', () => {
  it('does not know for an offer listed before the app kept what it sent', () => {
    expect(unsentParts(offer)).toBeNull()
  })
  it('finds nothing right after sending', () => {
    expect(unsentParts(sentNow(offer))).toEqual([])
  })
  it('names the parts that changed since', () => {
    const listed = sentNow(offer)
    expect(unsentParts({ ...listed, description: 'Neuer Satz.' })).toEqual(['description'])
    // the condition text is in the description too
    expect(unsentParts({ ...listed, conditionText: 'Neu' })).toEqual(['description', 'condition'])
    expect(unsentParts({ ...listed, buyNowPriceEur: 15, shipByDate: '2026-12-18' })).toEqual([
      'price',
      'shipping'
    ])
    expect(unsentParts({ ...listed, aspects: [{ name: 'Marke', value: 'Butler' }] })).toEqual([
      'specifics'
    ])
  })
  it('ignores what does not go to eBay: a specific without value, the duration of a fixed price', () => {
    const listed = sentNow(offer)
    const same = { ...listed, aspects: [...offer.aspects, { name: 'Farbe', value: ' ' }] }
    expect(unsentParts({ ...same, durationDays: 3 } as Offer)).toEqual([])
  })
  it('sees another picture set, and pictures it does not know count as changed', () => {
    const listed = sentNow(offer)
    expect(unsentParts({ ...listed, pictureIds: ['b', 'a'] })).toEqual(['pictures'])
    const unknown = {
      ...listed,
      ebay: { ...listed.ebay, sent: { ...listed.ebay.sent!, pictures: null } }
    }
    expect(unsentParts(unknown)).toEqual(['pictures'])
  })
  it('says the parts in plain German', () => {
    expect(partsText(['description'])).toBe('Beschreibung')
    expect(partsText(['title', 'description', 'pictures'])).toBe('Titel, Beschreibung und Bilder')
  })
})

describe('buildReviseItemXml: the listing changed on eBay (Id 9)', () => {
  const input = listingInputFromOffer(offer, offer.ebay.pictureUrls, setup, now, null)
  const all = buildReviseItemXml('147707799336', input, LISTING_PARTS)

  it('is the AddItem item for that listing, without schedule, format, location or returns', () => {
    expect(all.startsWith('<?xml version="1.0" encoding="utf-8"?><ReviseItemRequest')).toBe(true)
    expect(all).toContain('<ErrorLanguage>de_DE</ErrorLanguage>')
    expect(all).toContain(
      '<Item><ItemID>147707799336</ItemID><Title>Butlers Tischkicker &lt;Mini&gt;</Title>'
    )
    // the same description AddItem sends
    const description = /<Description>[\s\S]*?<\/Description>/.exec(
      buildAddItemXml('AddItem', input)
    )![0]
    expect(all).toContain(description)
    expect(all).toContain('<PrimaryCategory><CategoryID>22564</CategoryID></PrimaryCategory>')
    expect(all).toContain(
      '<ConditionID>3000</ConditionID><ConditionDescription>Karton mit Lagerspuren</ConditionDescription>'
    )
    expect(all).toContain(
      '<StartPrice>12.00</StartPrice><BestOfferDetails><BestOfferEnabled>true</BestOfferEnabled></BestOfferDetails><ListingDetails><MinimumBestOfferPrice>5.00</MinimumBestOfferPrice></ListingDetails>'
    )
    expect(all).toContain('<DispatchTimeMax>3</DispatchTimeMax>')
    expect(all).toContain('<ShippingDetails><ShippingType>Flat</ShippingType>')
    expect(all).toContain('<Name>Marke</Name><Value>Butlers</Value>')
    for (const absent of [
      'ScheduleTime',
      'ListingType',
      'Quantity',
      'ListingDuration',
      'ReturnPolicy',
      'PostalCode',
      'Location',
      'DeletedField'
    ]) {
      expect(all).not.toContain(`<${absent}>`)
    }
  })
  it('reuses the uploaded pictures', () => {
    expect(all).toContain(
      '<PictureDetails><PictureURL>https://i.ebayimg.com/1.jpg</PictureURL><PictureURL>https://i.ebayimg.com/2.jpg</PictureURL></PictureDetails>'
    )
  })
  it('sends new pictures when the set changed', () => {
    const fresh = listingInputFromOffer(offer, ['https://i.ebayimg.com/new.jpg'], setup, now, null)
    expect(buildReviseItemXml('1', fresh, ['pictures'])).toContain(
      '<Item><ItemID>1</ItemID><PictureDetails><PictureURL>https://i.ebayimg.com/new.jpg</PictureURL></PictureDetails></Item>'
    )
  })
  it('sends only the parts that changed', () => {
    const xml = buildReviseItemXml('1', input, ['description'])
    expect(xml).toMatch(/<Item><ItemID>1<\/ItemID><Description>[^]*<\/Description><\/Item>/)
    expect(xml).not.toContain('<Title>')
    expect(xml).not.toContain('<PictureDetails>')
  })
  it('sends handling time and shipping options together (Id 41)', () => {
    const xml = buildReviseItemXml('1', input, ['shipping'])
    expect(xml).toContain('<DispatchTimeMax>3</DispatchTimeMax><ShippingDetails>')
  })
  it('sends the carrier-neutral Paketversand at the lower price, no carrier by name (Id 8)', () => {
    // box 61 x 41 x 20 cm, 2.5 kg: DHL Paket 5 kg 7,69, Hermes L 10,99
    const xml = buildReviseItemXml('1', input, ['shipping'])
    expect(xml).toContain(
      '<ShippingServicePriority>1</ShippingServicePriority><ShippingService>DE_Paket</ShippingService><ShippingServiceCost>7.69</ShippingServiceCost>'
    )
    expect(xml).not.toContain('DE_DHLPaket')
    expect(xml).not.toContain('DE_HERMES')
    expect(sentListingOf(offer, now).description).toContain(
      '<p>Das Paket wird je nach Verfügbarkeit mit DHL oder Hermes gesendet. Versand an Packstation nur nach Absprache.</p>'
    )
  })
  it('finds description and shipping changed for a listing sent with the carriers side by side', () => {
    const sent = sentListingOf(offer, now)
    const before = {
      ...sent,
      description: sent.description.replace(/<p>Das Paket[^<]*<\/p>\n/, ''),
      shipping: [
        { service: 'DE_DHLPaket', costEur: 7.69 },
        { service: 'DE_HERMES_PAKET_NAT_LARGE', costEur: 10.99 },
        { service: 'DE_Pickup', costEur: 0 }
      ]
    }
    expect(unsentParts({ ...offer, ebay: { ...offer.ebay, sent: before } })).toEqual([
      'description',
      'shipping'
    ])
  })
  it('keeps the auction duration but not the format', () => {
    const auction = listingInputFromOffer(
      { ...offer, format: 'auction', buyNowPriceEur: 20 },
      [],
      setup,
      now,
      null
    )
    expect(buildReviseItemXml('1', auction, ['price'])).toContain(
      '<Item><ItemID>1</ItemID><StartPrice>5.00</StartPrice><BuyItNowPrice>20.00</BuyItNowPrice><ListingDuration>Days_10</ListingDuration></Item>'
    )
  })
  it('names removed fields as DeletedField', () => {
    expect(buildReviseItemXml('1', input, ['price'], ['Item.BuyItNowPrice'])).toContain(
      '<DeletedField>Item.BuyItNowPrice</DeletedField><Item>'
    )
  })
  it('sets the minimum for Preisvorschläge again in a call of its own', () => {
    expect(buildReviseMinOfferXml('1', 5)).toContain(
      '<Item><ItemID>1</ItemID><ListingDetails><MinimumBestOfferPrice>5.00</MinimumBestOfferPrice></ListingDetails></Item>'
    )
  })
})

describe('deletedFields', () => {
  const listed = sentNow(offer)
  it('removes what was sent and is gone now', () => {
    expect(deletedFields({ ...listed, startPriceEur: null }, ['price'], listed.ebay.sent)).toEqual([
      'Item.ListingDetails.MinimumBestOfferPrice'
    ])
    expect(
      deletedFields({ ...listed, conditionText: '' }, ['condition'], listed.ebay.sent)
    ).toEqual(['Item.ConditionDescription'])
    const auction = sentNow({ ...offer, format: 'auction', buyNowPriceEur: 20 })
    expect(
      deletedFields({ ...auction, buyNowPriceEur: null }, ['price'], auction.ebay.sent)
    ).toEqual(['Item.BuyItNowPrice'])
  })
  it('removes nothing without a record of what was sent, or for parts not sent', () => {
    expect(deletedFields({ ...offer, startPriceEur: null }, ['price'], undefined)).toEqual([])
    expect(deletedFields({ ...listed, startPriceEur: null }, ['title'], listed.ebay.sent)).toEqual(
      []
    )
  })
})

describe('what eBay cannot change', () => {
  it('refuses another format in plain German', () => {
    expect(formatProblem(offer, 'FixedPriceItem')).toBeNull()
    expect(formatProblem(offer, null)).toBeNull()
    expect(formatProblem(offer, 'Chinese')).toContain('Bei eBay läuft das Angebot als Auktion')
    expect(formatProblem({ format: 'auction' }, 'FixedPriceItem')).toContain(
      'Wähle im Schritt Preis wieder „Festpreis mit Preisvorschlag“'
    )
  })
  it('says why a listing that no longer runs is not changed', () => {
    expect(notRunningText('sold')).toBe(
      'Das Angebot ist bei eBay inzwischen verkauft. Nichts geändert.'
    )
  })
})
