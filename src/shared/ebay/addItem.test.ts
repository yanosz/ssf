import { describe, expect, it } from 'vitest'
import { PRIVATE_SALE_LINE, SCOPE_LINE } from '../listingText'
import type { Offer } from '../types'
import {
  aspectValues,
  buildAddItemXml,
  buildEndItemXml,
  listingInputFromOffer,
  pricingFromOffer
} from './addItem'

const offer = {
  title: 'Skylar Anzug <XL>',
  bullets: ['Marke: Skylar'],
  description: 'Gut erhalten.',
  conditionText: 'Kleiner Fleck',
  ebayCategory: { id: '22416', path: 'Sport > Sonstige' },
  conditionId: '3000',
  format: 'auction',
  startPriceEur: 20,
  buyNowPriceEur: 50,
  durationDays: 7,
  shipByDate: '2026-11-09',
  aspects: [
    { name: 'Marke', value: 'Skylar' },
    { name: ' ', value: 'x' }
  ],
  dimensionsCm: { length: 25, width: 18, height: 2 },
  weightKg: 0.4,
  shippingCheapTierId: null,
  shippingInsuredTierId: null
} as unknown as Offer

const setup = { postalCode: '10115', city: 'Berlin' }

describe('listingInputFromOffer with a ship-by day that has passed (Id 26)', () => {
  it('refuses instead of promising to ship on the day of payment', () => {
    expect(() =>
      listingInputFromOffer(offer, ['https://img/1.jpg'], setup, new Date(2026, 10, 10), null)
    ).toThrow('Der Versandtag (9.11.2026) ist vorbei')
  })

  it('takes the ship-by day itself: handling time 0', () => {
    const input = listingInputFromOffer(offer, [], setup, new Date(2026, 10, 9, 18), null)
    expect(input.handlingDays).toBe(0)
  })
})

describe('listingInputFromOffer', () => {
  const input = listingInputFromOffer(
    offer,
    ['https://img/1.jpg'],
    setup,
    new Date(2026, 10, 6),
    '2026-11-27T10:00:00.000Z'
  )
  it('maps shipping to the low-cost option, one carrier-neutral parcel and pickup, cheapest first', () => {
    // box 35 x 28 x 12 cm, 0.4 kg: Hermes S 5,79 is cheaper than DHL Paket 2 kg 6,19
    expect(input.shippingServices).toEqual([
      { service: 'DE_DPBuecherWarensendung', costEur: 2.7 },
      { service: 'DE_Paket', costEur: 5.79 },
      { service: 'DE_Pickup', costEur: 0 }
    ])
  })
  it('says in the description how the parcel goes, before the private-sale line', () => {
    expect(input.descriptionHtml).toContain(
      `<p>${SCOPE_LINE}</p>\n<p>Das Paket wird je nach Verfügbarkeit mit DHL oder Hermes gesendet. Versand an Packstation nur nach Absprache.</p>\n<p>${PRIVATE_SALE_LINE}</p>`
    )
  })
  it('derives handling time from the ship-by date and drops empty aspects', () => {
    expect(input.handlingDays).toBe(1)
    expect(input.aspects).toEqual([{ name: 'Marke', value: 'Skylar' }])
  })
  it('refuses incomplete offers', () => {
    expect(() =>
      listingInputFromOffer({ ...offer, conditionId: null }, [], setup, new Date(), null)
    ).toThrow(/unvollständig/)
  })
})

describe('buildAddItemXml', () => {
  const input = listingInputFromOffer(
    offer,
    ['https://img/1.jpg'],
    setup,
    new Date(2026, 10, 6),
    null
  )
  const xml = buildAddItemXml('VerifyAddItem', input)
  it('is a VerifyAddItem request with escaped title and inline shipping', () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="utf-8"?><VerifyAddItemRequest')).toBe(true)
    expect(xml).toContain('<Title>Skylar Anzug &lt;XL&gt;</Title>')
    expect(xml).toContain('<BuyItNowPrice>50.00</BuyItNowPrice>')
    expect(xml).toContain('<ListingDuration>Days_7</ListingDuration>')
    expect(xml).not.toContain('<ScheduleTime>')
    expect(xml).toContain('<ConditionDescription>Kleiner Fleck</ConditionDescription>')
    expect(xml).toContain(
      '<ShippingServicePriority>2</ShippingServicePriority><ShippingService>DE_Paket</ShippingService><ShippingServiceCost>5.79</ShippingServiceCost>'
    )
    expect(xml).toContain(
      '<ShippingServicePriority>3</ShippingServicePriority><ShippingService>DE_Pickup</ShippingService><ShippingServiceCost>0.00</ShippingServiceCost>'
    )
    expect(xml).toContain('<Description>&lt;p&gt;Gut erhalten.&lt;/p&gt;\n&lt;ul&gt;')
    // no returns is part of the listing; no business policies are referenced
    expect(xml).toContain(
      '<ReturnPolicy><ReturnsAcceptedOption>ReturnsNotAccepted</ReturnsAcceptedOption></ReturnPolicy>'
    )
    expect(xml).not.toContain('SellerProfiles')
  })
  it('includes ScheduleTime when scheduled', () => {
    const scheduled = buildAddItemXml('AddItem', {
      ...input,
      scheduleTime: '2026-11-27T10:00:00.000Z'
    })
    expect(scheduled).toContain('<ScheduleTime>2026-11-27T10:00:00.000Z</ScheduleTime>')
  })
  it('builds EndItem', () => {
    expect(buildEndItemXml('123')).toContain(
      '<ItemID>123</ItemID><EndingReason>NotAvailable</EndingReason>'
    )
  })
})

describe('aspectValues', () => {
  const long = 'Laser, Arbeitslicht, Pendelhub, variable Drehzahl, werkzeugloser Sägeblattwechsel'
  it("keeps a value within eBay's 65 characters as it is, commas included", () => {
    expect(aspectValues('RGB, Warmweiß')).toEqual(['RGB, Warmweiß'])
    expect(aspectValues('  LED  ')).toEqual(['LED'])
    expect(aspectValues(' ')).toEqual([])
  })
  it('splits a longer list into several values', () => {
    expect(aspectValues(long)).toEqual([
      'Laser',
      'Arbeitslicht',
      'Pendelhub',
      'variable Drehzahl',
      'werkzeugloser Sägeblattwechsel'
    ])
    expect(aspectValues(`${long}; Laser`)).toHaveLength(5)
  })
  it('cuts a single over-long value at a word', () => {
    const sentence =
      'Sehr leistungsstarke Stichsäge mit vielen praktischen Funktionen für anspruchsvolle Heimwerker'
    const [value] = aspectValues(sentence)
    expect(value.length).toBeLessThanOrEqual(65)
    expect(sentence.startsWith(value)).toBe(true)
    expect(value.endsWith(' ')).toBe(false)
    expect(aspectValues('x'.repeat(80))).toEqual(['x'.repeat(65)])
  })
  it('goes into the listing as several values of one item specific', () => {
    const input = listingInputFromOffer(
      { ...offer, aspects: [{ name: 'Besonderheiten', value: long }] } as unknown as Offer,
      ['https://img/1.jpg'],
      setup,
      new Date(2026, 10, 6),
      null
    )
    expect(buildAddItemXml('VerifyAddItem', input)).toContain(
      '<NameValueList><Name>Besonderheiten</Name><Value>Laser</Value><Value>Arbeitslicht</Value><Value>Pendelhub</Value><Value>variable Drehzahl</Value><Value>werkzeugloser Sägeblattwechsel</Value></NameValueList>'
    )
  })
  it("leaves out an EAN that is only a shop's own article number", () => {
    const xml = (ean: string): string =>
      buildAddItemXml(
        'VerifyAddItem',
        listingInputFromOffer(
          {
            ...offer,
            aspects: [
              { name: 'Marke', value: 'DFB' },
              { name: 'EAN', value: ean }
            ]
          } as unknown as Offer,
          ['https://img/1.jpg'],
          setup,
          new Date(2026, 10, 6),
          null
        )
      )
    expect(xml('4061459079890')).toContain('<Name>EAN</Name><Value>4061459079890</Value>')
    expect(xml('23162655')).not.toContain('EAN')
    expect(xml('23162655')).toContain('<Name>Marke</Name>')
  })
})

describe('auction or fixed price with Preisvorschlag (Id 34)', () => {
  const xmlFor = (o: Offer): string =>
    buildAddItemXml(
      'AddItem',
      listingInputFromOffer(o, ['https://img/1.jpg'], setup, new Date(2026, 10, 6), null)
    )
  const fixed = { ...offer, format: 'fixedPrice' } as Offer

  it('lists an auction with start price, Sofort-Kaufen and duration, without Preisvorschlag', () => {
    const xml = xmlFor(offer)
    expect(xml).toContain(
      '<StartPrice>20.00</StartPrice><BuyItNowPrice>50.00</BuyItNowPrice><ListingType>Chinese</ListingType><ListingDuration>Days_7</ListingDuration>'
    )
    expect(xml).not.toContain('BestOffer')
    expect(xml).not.toContain('<Quantity>')
    // also not when the auction has no Sofort-Kaufen: eBay would take it, I did not ask for it
    const bare = xmlFor({ ...offer, buyNowPriceEur: null })
    expect(bare).not.toContain('BestOffer')
    expect(bare).not.toContain('<BuyItNowPrice>')
  })
  it('lists a fixed price with Preisvorschlag: the price, the minimum, until sold', () => {
    const xml = xmlFor(fixed)
    expect(xml).toContain(
      '<StartPrice>50.00</StartPrice>' +
        '<BestOfferDetails><BestOfferEnabled>true</BestOfferEnabled></BestOfferDetails>' +
        '<ListingDetails><MinimumBestOfferPrice>20.00</MinimumBestOfferPrice></ListingDetails>' +
        '<ListingType>FixedPriceItem</ListingType><Quantity>1</Quantity><ListingDuration>GTC</ListingDuration>'
    )
    // Sofort-Kaufen as a field of its own exists on auctions only, and so does the duration
    expect(xml).not.toContain('<BuyItNowPrice>')
    expect(xml).not.toContain('Days_')
  })
  it('leaves the minimum out when I set none', () => {
    const xml = xmlFor({ ...fixed, startPriceEur: null })
    expect(xml).toContain('<BestOfferEnabled>true</BestOfferEnabled>')
    expect(xml).not.toContain('MinimumBestOfferPrice')
    expect(xml).not.toContain('<ListingDetails>')
  })
  it('keeps the scheduled start for a fixed price', () => {
    const input = listingInputFromOffer(
      fixed,
      [],
      setup,
      new Date(2026, 10, 6),
      '2026-11-27T10:00:00.000Z'
    )
    expect(buildAddItemXml('AddItem', input)).toContain(
      '<ListingDuration>GTC</ListingDuration><ScheduleTime>2026-11-27T10:00:00.000Z</ScheduleTime>'
    )
  })
  it("maps the offer's two prices to the format", () => {
    expect(pricingFromOffer(offer)).toEqual({
      format: 'auction',
      startPriceEur: 20,
      buyNowPriceEur: 50,
      durationDays: 7
    })
    expect(pricingFromOffer(fixed)).toEqual({ format: 'fixedPrice', priceEur: 50, minOfferEur: 20 })
  })
  it('refuses an offer without the price its format needs', () => {
    expect(pricingFromOffer({ ...offer, startPriceEur: null })).toBeNull()
    expect(pricingFromOffer({ ...fixed, buyNowPriceEur: null })).toBeNull()
    expect(() => xmlFor({ ...fixed, buyNowPriceEur: null })).toThrow(/unvollständig/)
    // the other price is optional in both formats
    expect(pricingFromOffer({ ...offer, buyNowPriceEur: null })).not.toBeNull()
    expect(pricingFromOffer({ ...fixed, startPriceEur: null })).not.toBeNull()
  })
})
