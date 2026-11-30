import { describe, expect, it } from 'vitest'
import type { Offer } from '../types'
import {
  aspectValues,
  buildAddItemXml,
  buildEndItemXml,
  listedBuyNowPrice,
  listingInputFromOffer
} from './addItem'

const offer = {
  title: 'Skylar Anzug <XL>',
  bullets: ['Marke: Skylar'],
  description: 'Gut erhalten.',
  conditionText: 'Kleiner Fleck',
  ebayCategory: { id: '22416', path: 'Sport > Sonstige' },
  conditionId: '3000',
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

describe('listingInputFromOffer', () => {
  const input = listingInputFromOffer(
    offer,
    ['https://img/1.jpg'],
    setup,
    new Date(2026, 10, 6),
    '2026-11-27T10:00:00.000Z'
  )
  it('maps shipping to the low-cost option, a Hermes and a DHL parcel and pickup, cheapest first', () => {
    // box 35 x 28 x 12 cm, 0.4 kg
    expect(input.shippingServices).toEqual([
      { service: 'DE_DPBuecherWarensendung', costEur: 2.7 },
      { service: 'DE_HERMES_PAKET_NAT_SMALL', costEur: 5.79 },
      { service: 'DE_DHLPaket', costEur: 6.19 },
      { service: 'DE_Pickup', costEur: 0 }
    ])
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
      '<ShippingServicePriority>4</ShippingServicePriority><ShippingService>DE_Pickup</ShippingService><ShippingServiceCost>0.00</ShippingServiceCost>'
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

describe('Preisvorschlag (Id 34)', () => {
  const xmlFor = (o: Offer): string =>
    buildAddItemXml(
      'AddItem',
      listingInputFromOffer(o, ['https://img/1.jpg'], setup, new Date(2026, 10, 6), null)
    )
  it('is off unless I chose it, also for an auction without Sofort-Kaufen', () => {
    expect(xmlFor(offer)).not.toContain('BestOffer')
    expect(xmlFor({ ...offer, buyNowPriceEur: null })).not.toContain('BestOffer')
  })
  it('replaces Sofort-Kaufen and declines proposals below the start price', () => {
    const chosen = { ...offer, bestOffer: true }
    expect(listedBuyNowPrice(offer)).toBe(50)
    expect(listedBuyNowPrice(chosen)).toBeNull()
    const xml = xmlFor(chosen)
    expect(xml).not.toContain('<BuyItNowPrice>')
    expect(xml).toContain(
      '<BestOfferDetails><BestOfferEnabled>true</BestOfferEnabled></BestOfferDetails>'
    )
    expect(xml).toContain(
      '<ListingDetails><MinimumBestOfferPrice>20.00</MinimumBestOfferPrice></ListingDetails>'
    )
  })
  it('never goes out next to Sofort-Kaufen, whatever the input says', () => {
    const input = listingInputFromOffer(offer, [], setup, new Date(2026, 10, 6), null)
    expect(buildAddItemXml('AddItem', { ...input, bestOffer: true })).not.toContain('BestOffer')
  })
})
